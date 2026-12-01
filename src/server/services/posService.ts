import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  businesses,
  cashMovements,
  cashSessions,
  customers,
  heldTransactions,
  inventories,
  notifications,
  products,
  receivables,
  refunds,
  saleItems,
  salePayments,
  sales,
  stockMovements,
} from '../../db/schema.ts';

export interface CheckoutItemInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  discountAmount?: number;
  notes?: string;
}

export interface CheckoutPaymentInput {
  paymentMethodName: string;
  paymentType: string;
  amount: number;
  reference?: string;
}

export interface CheckoutInput {
  businessId: string;
  branchId: string;
  warehouseId: string;
  cashierId: string;
  cashierName: string;
  customerId?: string | null;
  orderType?: string;
  items: CheckoutItemInput[];
  transactionDiscount?: number;
  payments: CheckoutPaymentInput[];
  allowCreditSale?: boolean;
  dueDate?: string;
  notes?: string;
  idempotencyKey?: string;
  heldTransactionId?: string;
  canChangePrice?: boolean;
  canApplyDiscount?: boolean;
}

export async function checkoutTransaction(input: CheckoutInput) {
  if (!input.items || input.items.length === 0) {
    throw new Error('Keranjang belanja masih kosong.');
  }

  try {
    return await db.transaction(async (tx) => {
      if (input.idempotencyKey) {
        const [existing] = await tx
          .select()
          .from(sales)
          .where(
            and(
              eq(sales.businessId, input.businessId),
              eq(sales.idempotencyKey, input.idempotencyKey)
            )
          );
        if (existing) {
          const existingItems = await tx.select().from(saleItems).where(eq(saleItems.saleId, existing.id));
          const existingPayments = await tx.select().from(salePayments).where(eq(salePayments.saleId, existing.id));
          return { sale: existing, items: existingItems, payments: existingPayments, deduplicated: true };
        }
      }

      const [biz] = await tx.select().from(businesses).where(eq(businesses.id, input.businessId));
      if (!biz) throw new Error('Usaha tidak ditemukan.');

      let subtotal = 0;
      let costTotal = 0;
      const preparedItems: Array<{
        product: typeof products.$inferSelect;
        quantity: number;
        unitPrice: number;
        discountAmount: number;
        lineTotal: number;
        notes?: string;
      }> = [];

      for (const item of input.items) {
        const qty = Math.round(item.quantity);
        if (qty <= 0) throw new Error('Jumlah produk harus lebih dari 0.');

        const [prod] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, item.productId), eq(products.businessId, input.businessId)));
        if (!prod || !prod.isActive) {
          throw new Error('Produk tidak ditemukan atau sudah tidak aktif.');
        }

        let unitPrice = prod.sellingPrice;
        if (prod.wholesalePrice > 0 && qty >= prod.minWholesaleQty) {
          unitPrice = prod.wholesalePrice;
        }
        if (input.canChangePrice && item.unitPrice !== undefined && item.unitPrice >= 0) {
          unitPrice = Math.round(item.unitPrice);
        }

        const itemDiscount = input.canApplyDiscount
          ? Math.max(0, Math.round(item.discountAmount || 0))
          : 0;
        const grossLine = unitPrice * qty;
        if (itemDiscount > grossLine) {
          throw new Error(`Diskon item ${prod.name} melebihi total harga.`);
        }

        const lineTotal = grossLine - itemDiscount;
        subtotal += lineTotal;
        costTotal += prod.purchasePrice * qty;

        // Check stock if tracked
        if (prod.trackStock) {
          const [inv] = await tx
            .select()
            .from(inventories)
            .where(
              and(
                eq(inventories.warehouseId, input.warehouseId),
                eq(inventories.productId, prod.id)
              )
            );
          const available = inv?.quantity ?? 0;
          if (available < qty) {
            throw new Error(`Stok "${prod.name}" tidak mencukupi (tersedia ${available} ${prod.unit}).`);
          }
        }

        preparedItems.push({
          product: prod,
          quantity: qty,
          unitPrice,
          discountAmount: itemDiscount,
          lineTotal,
          notes: item.notes,
        });
      }

      const trxDiscount = input.canApplyDiscount
        ? Math.max(0, Math.round(input.transactionDiscount || 0))
        : 0;
      if (trxDiscount > subtotal) {
        throw new Error('Diskon transaksi melebihi subtotal.');
      }

      const discountedSubtotal = subtotal - trxDiscount;
      const taxTotal = biz.taxEnabled ? Math.round((discountedSubtotal * biz.taxRate) / 100) : 0;
      const grandTotal = discountedSubtotal + taxTotal;

      const validPayments = (input.payments || [])
        .filter((p) => p.amount > 0)
        .map((p) => ({
          ...p,
          amount: Math.round(p.amount),
        }));

      const paidTotal = validPayments.reduce((sum, p) => sum + p.amount, 0);

      if (paidTotal < grandTotal && !input.allowCreditSale) {
        throw new Error('Jumlah pembayaran kurang dari total tagihan.');
      }
      if (paidTotal < grandTotal && input.allowCreditSale && !input.customerId) {
        throw new Error('Transaksi piutang/sebagian wajib memilih pelanggan terdaftar.');
      }

      const changeTotal = paidTotal > grandTotal ? paidTotal - grandTotal : 0;
      const status =
        paidTotal >= grandTotal
          ? 'completed'
          : paidTotal > 0
          ? 'partial'
          : 'credit';

      // Check active cash session if exists
      const [activeSession] = await tx
        .select()
        .from(cashSessions)
        .where(
          and(
            eq(cashSessions.businessId, input.businessId),
            eq(cashSessions.branchId, input.branchId),
            eq(cashSessions.status, 'open')
          )
        );

      const trxNumber = `TRX-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(100000 + Math.random() * 900000)}`;

      const [saleRow] = await tx
        .insert(sales)
        .values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          cashSessionId: activeSession?.id || null,
          customerId: input.customerId || null,
          cashierId: input.cashierId,
          transactionNumber: trxNumber,
          idempotencyKey: input.idempotencyKey || null,
          orderType: input.orderType || 'retail',
          subtotal,
          discountTotal: trxDiscount,
          taxTotal,
          grandTotal,
          paidTotal,
          changeTotal,
          costTotal,
          status,
          notes: input.notes || null,
        })
        .returning();

      const insertedItems = await tx
        .insert(saleItems)
        .values(
          preparedItems.map((it) => ({
            saleId: saleRow.id,
            productId: it.product.id,
            productName: it.product.name,
            sku: it.product.sku,
            quantity: it.quantity,
            unit: it.product.unit,
            unitPrice: it.unitPrice,
            unitCost: it.product.purchasePrice,
            discountAmount: it.discountAmount,
            lineTotal: it.lineTotal,
            notes: it.notes || null,
          }))
        )
        .returning();

      let insertedPayments: Array<typeof salePayments.$inferSelect> = [];
      if (validPayments.length > 0) {
        insertedPayments = await tx
          .insert(salePayments)
          .values(
            validPayments.map((p) => ({
              saleId: saleRow.id,
              paymentMethodName: p.paymentMethodName,
              paymentType: p.paymentType,
              amount: p.amount,
              reference: p.reference || null,
            }))
          )
          .returning();
      }

      // Deduct inventory & write stock movements
      for (const it of preparedItems) {
        if (!it.product.trackStock) continue;
        const [inv] = await tx
          .select()
          .from(inventories)
          .where(
            and(
              eq(inventories.warehouseId, input.warehouseId),
              eq(inventories.productId, it.product.id)
            )
          );
        const newQty = (inv?.quantity ?? 0) - it.quantity;
        await tx
          .update(inventories)
          .set({ quantity: newQty, updatedAt: new Date() })
          .where(eq(inventories.id, inv!.id));

        await tx.insert(stockMovements).values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          productId: it.product.id,
          movementType: 'sale',
          quantityDelta: -it.quantity,
          balanceAfter: newQty,
          unit: it.product.unit,
          referenceType: 'sale',
          referenceId: saleRow.id,
          notes: `Penjualan ${trxNumber}`,
          actorId: input.cashierId,
        });

        if (newQty <= it.product.minStock) {
          await tx.insert(notifications).values({
            businessId: input.businessId,
            type: newQty === 0 ? 'out_of_stock' : 'low_stock',
            title: newQty === 0 ? 'Stok Produk Habis' : 'Stok Produk Menipis',
            message: `${it.product.name} tersisa ${newQty} ${it.product.unit}.`,
          });
        }
      }

      // Update cash session for net cash received (cash paid - change)
      if (activeSession) {
        const cashPaid = validPayments
          .filter((p) => p.paymentType === 'cash')
          .reduce((s, p) => s + p.amount, 0);
        const netCash = Math.max(0, cashPaid - changeTotal);
        if (netCash > 0) {
          await tx
            .update(cashSessions)
            .set({
              expectedClosingBalance: activeSession.expectedClosingBalance + netCash,
            })
            .where(eq(cashSessions.id, activeSession.id));

          await tx.insert(cashMovements).values({
            businessId: input.businessId,
            sessionId: activeSession.id,
            type: 'sale_cash',
            amount: netCash,
            description: `Penjualan Tunai ${trxNumber}`,
            actorId: input.cashierId,
          });
        }
      }

      // Handle credit receivable & loyalty points
      if (input.customerId) {
        const [cust] = await tx
          .select()
          .from(customers)
          .where(and(eq(customers.id, input.customerId), eq(customers.businessId, input.businessId)));
        if (cust) {
          const unpaid = Math.max(0, grandTotal - paidTotal);
          if (unpaid > 0) {
            if (cust.creditLimit > 0 && cust.receivableBalance + unpaid > cust.creditLimit) {
              throw new Error(`Limit kredit pelanggan ${cust.name} terlampaui.`);
            }
            await tx.insert(receivables).values({
              businessId: input.businessId,
              customerId: cust.id,
              saleId: saleRow.id,
              totalAmount: unpaid,
              paidAmount: 0,
              dueDate: input.dueDate || null,
              status: 'unpaid',
            });
          }

          const earnedPoints = Math.floor(grandTotal / 10000);
          await tx
            .update(customers)
            .set({
              receivableBalance: cust.receivableBalance + unpaid,
              loyaltyPoints: cust.loyaltyPoints + earnedPoints,
              updatedAt: new Date(),
            })
            .where(eq(customers.id, cust.id));
        }
      }

      if (input.heldTransactionId) {
        await tx
          .delete(heldTransactions)
          .where(
            and(
              eq(heldTransactions.id, input.heldTransactionId),
              eq(heldTransactions.businessId, input.businessId)
            )
          );
      }

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        branchId: input.branchId,
        actorId: input.cashierId,
        actorName: input.cashierName,
        action: 'checkout',
        entity: 'sale',
        entityId: saleRow.id,
        metadata: { transactionNumber: trxNumber, grandTotal, status },
      });

      return { sale: saleRow, items: insertedItems, payments: insertedPayments, deduplicated: false };
    });
  } catch (err: any) {
    console.error('checkoutTransaction failed:', err);
    throw new Error(err?.message || 'Gagal memproses pembayaran transaksi.', { cause: err });
  }
}

export async function listSalesHistory(businessId: string, filters?: { branchId?: string; status?: string }) {
  try {
    const conditions = [eq(sales.businessId, businessId)];
    if (filters?.branchId) conditions.push(eq(sales.branchId, filters.branchId));
    if (filters?.status && filters.status !== 'all') conditions.push(eq(sales.status, filters.status));

    const saleRows = await db
      .select()
      .from(sales)
      .where(and(...conditions))
      .orderBy(desc(sales.createdAt))
      .limit(200);

    if (saleRows.length === 0) return [];
    const saleIds = saleRows.map((s) => s.id);
    const itemsRows = await db.select().from(saleItems).where(inArray(saleItems.saleId, saleIds));
    const paymentRows = await db.select().from(salePayments).where(inArray(salePayments.saleId, saleIds));

    return saleRows.map((s) => ({
      ...s,
      items: itemsRows.filter((i) => i.saleId === s.id),
      payments: paymentRows.filter((p) => p.saleId === s.id),
    }));
  } catch (err) {
    console.error('listSalesHistory failed:', err);
    throw new Error('Gagal memuat riwayat transaksi.', { cause: err });
  }
}

export async function refundOrVoidSale(input: {
  businessId: string;
  saleId: string;
  actorId: string;
  actorName: string;
  mode: 'refund' | 'void';
  reason: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [sale] = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, input.saleId), eq(sales.businessId, input.businessId)));
      if (!sale) throw new Error('Transaksi tidak ditemukan.');
      if (sale.status === 'refunded' || sale.status === 'voided') {
        throw new Error('Transaksi ini sudah dibatalkan atau dikembalikan sebelumnya.');
      }

      const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
      for (const item of items) {
        if (!item.productId) continue;
        const [prod] = await tx.select().from(products).where(eq(products.id, item.productId));
        if (!prod || !prod.trackStock) continue;

        const [inv] = await tx
          .select()
          .from(inventories)
          .where(and(eq(inventories.warehouseId, sale.warehouseId), eq(inventories.productId, prod.id)));
        const newQty = (inv?.quantity ?? 0) + item.quantity;
        if (inv) {
          await tx
            .update(inventories)
            .set({ quantity: newQty, updatedAt: new Date() })
            .where(eq(inventories.id, inv.id));
        }
        await tx.insert(stockMovements).values({
          businessId: input.businessId,
          branchId: sale.branchId,
          warehouseId: sale.warehouseId,
          productId: prod.id,
          movementType: 'return',
          quantityDelta: item.quantity,
          balanceAfter: newQty,
          unit: prod.unit,
          referenceType: input.mode,
          referenceId: sale.id,
          notes: `${input.mode === 'void' ? 'Pembatalan' : 'Pengembalian'} ${sale.transactionNumber}: ${input.reason}`,
          actorId: input.actorId,
        });
      }

      const refundNumber = `RFD-${Date.now().toString().slice(-6)}`;
      const [refundRow] = await tx
        .insert(refunds)
        .values({
          businessId: input.businessId,
          saleId: sale.id,
          refundNumber,
          totalAmount: sale.paidTotal,
          reason: input.reason,
          actorId: input.actorId,
        })
        .returning();

      const newStatus = input.mode === 'void' ? 'voided' : 'refunded';
      const [updatedSale] = await tx
        .update(sales)
        .set({ status: newStatus, updatedAt: new Date() })
        .where(eq(sales.id, sale.id))
        .returning();

      if (sale.cashSessionId) {
        const payments = await tx.select().from(salePayments).where(eq(salePayments.saleId, sale.id));
        const cashAmount = Math.max(
          0,
          payments.filter((p) => p.paymentType === 'cash').reduce((s, p) => s + p.amount, 0) - sale.changeTotal
        );
        if (cashAmount > 0) {
          const [sess] = await tx.select().from(cashSessions).where(eq(cashSessions.id, sale.cashSessionId));
          if (sess && sess.status === 'open') {
            await tx
              .update(cashSessions)
              .set({ expectedClosingBalance: sess.expectedClosingBalance - cashAmount })
              .where(eq(cashSessions.id, sess.id));
            await tx.insert(cashMovements).values({
              businessId: input.businessId,
              sessionId: sess.id,
              type: 'refund_cash',
              amount: -cashAmount,
              description: `Refund ${sale.transactionNumber}`,
              actorId: input.actorId,
            });
          }
        }
      }

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        branchId: sale.branchId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: input.mode,
        entity: 'sale',
        entityId: sale.id,
        metadata: { transactionNumber: sale.transactionNumber, reason: input.reason, refundNumber },
      });

      return { sale: updatedSale, refund: refundRow };
    });
  } catch (err: any) {
    console.error('refundOrVoidSale failed:', err);
    throw new Error(err?.message || 'Gagal memproses pengembalian transaksi.', { cause: err });
  }
}
