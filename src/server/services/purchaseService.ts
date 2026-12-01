import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  inventories,
  payables,
  products,
  purchaseItems,
  purchases,
  stockMovements,
  suppliers,
} from '../../db/schema.ts';

export async function listPurchases(businessId: string) {
  try {
    const poRows = await db
      .select()
      .from(purchases)
      .where(eq(purchases.businessId, businessId))
      .orderBy(desc(purchases.createdAt))
      .limit(150);

    if (poRows.length === 0) return [];
    const poIds = poRows.map((p) => p.id);
    const items = await db.select().from(purchaseItems).where(inArray(purchaseItems.purchaseId, poIds));
    const supRows = await db.select().from(suppliers).where(eq(suppliers.businessId, businessId));

    return poRows.map((po) => ({
      ...po,
      supplierName: supRows.find((s) => s.id === po.supplierId)?.name || 'Pemasok',
      items: items.filter((i) => i.purchaseId === po.id),
    }));
  } catch (err) {
    console.error('listPurchases failed:', err);
    throw new Error('Gagal memuat daftar pembelian.', { cause: err });
  }
}

export async function createPurchaseOrder(input: {
  businessId: string;
  branchId: string;
  warehouseId: string;
  supplierId: string;
  actorId: string;
  actorName: string;
  discountTotal?: number;
  taxTotal?: number;
  paidTotal?: number;
  dueDate?: string;
  notes?: string;
  receiveImmediately?: boolean;
  items: Array<{ productId: string; quantity: number; unitCost: number }>;
}) {
  if (!input.items || input.items.length === 0) {
    throw new Error('Daftar item pembelian tidak boleh kosong.');
  }

  try {
    return await db.transaction(async (tx) => {
      const [sup] = await tx
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.id, input.supplierId), eq(suppliers.businessId, input.businessId)));
      if (!sup) throw new Error('Pemasok tidak ditemukan.');

      let subtotal = 0;
      const resolvedItems: Array<{ product: typeof products.$inferSelect; quantity: number; unitCost: number; lineTotal: number }> = [];

      for (const item of input.items) {
        const qty = Math.round(item.quantity);
        const cost = Math.max(0, Math.round(item.unitCost));
        if (qty <= 0) throw new Error('Jumlah pembelian harus lebih dari 0.');
        const [prod] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, item.productId), eq(products.businessId, input.businessId)));
        if (!prod) throw new Error('Produk tidak ditemukan.');

        const lineTotal = qty * cost;
        subtotal += lineTotal;
        resolvedItems.push({ product: prod, quantity: qty, unitCost: cost, lineTotal });
      }

      const discount = Math.max(0, Math.round(input.discountTotal || 0));
      const tax = Math.max(0, Math.round(input.taxTotal || 0));
      const grandTotal = Math.max(0, subtotal - discount + tax);
      const paidTotal = Math.min(grandTotal, Math.max(0, Math.round(input.paidTotal || 0)));
      const poNumber = `PO-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      const [po] = await tx
        .insert(purchases)
        .values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          supplierId: sup.id,
          purchaseNumber: poNumber,
          status: input.receiveImmediately ? 'received' : 'ordered',
          subtotal,
          discountTotal: discount,
          taxTotal: tax,
          grandTotal,
          paidTotal,
          notes: input.notes || null,
          createdBy: input.actorId,
          receivedAt: input.receiveImmediately ? new Date() : null,
        })
        .returning();

      await tx.insert(purchaseItems).values(
        resolvedItems.map((it) => ({
          purchaseId: po.id,
          productId: it.product.id,
          productName: it.product.name,
          quantityOrdered: it.quantity,
          quantityReceived: input.receiveImmediately ? it.quantity : 0,
          unitCost: it.unitCost,
          lineTotal: it.lineTotal,
        }))
      );

      if (input.receiveImmediately) {
        await applyGoodsReceiptTx(tx, {
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          purchaseId: po.id,
          purchaseNumber: poNumber,
          supplierId: sup.id,
          supplierPayableBalance: sup.payableBalance,
          grandTotal,
          paidTotal,
          dueDate: input.dueDate,
          actorId: input.actorId,
          items: resolvedItems.map((r) => ({
            productId: r.product.id,
            unit: r.product.unit,
            quantity: r.quantity,
            unitCost: r.unitCost,
          })),
        });
      }

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        branchId: input.branchId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: input.receiveImmediately ? 'purchase_receive' : 'purchase_create',
        entity: 'purchase',
        entityId: po.id,
        metadata: { purchaseNumber: poNumber, grandTotal },
      });

      return po;
    });
  } catch (err: any) {
    console.error('createPurchaseOrder failed:', err);
    throw new Error(err?.message || 'Gagal membuat purchase order.', { cause: err });
  }
}

async function applyGoodsReceiptTx(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  params: {
    businessId: string;
    branchId: string;
    warehouseId: string;
    purchaseId: string;
    purchaseNumber: string;
    supplierId: string;
    supplierPayableBalance: number;
    grandTotal: number;
    paidTotal: number;
    dueDate?: string;
    actorId: string;
    items: Array<{ productId: string; unit: string; quantity: number; unitCost: number }>;
  }
) {
  for (const item of params.items) {
    const [inv] = await tx
      .select()
      .from(inventories)
      .where(and(eq(inventories.warehouseId, params.warehouseId), eq(inventories.productId, item.productId)));

    const newQty = (inv?.quantity ?? 0) + item.quantity;
    if (inv) {
      await tx.update(inventories).set({ quantity: newQty, updatedAt: new Date() }).where(eq(inventories.id, inv.id));
    } else {
      await tx.insert(inventories).values({
        businessId: params.businessId,
        branchId: params.branchId,
        warehouseId: params.warehouseId,
        productId: item.productId,
        quantity: newQty,
      });
    }

    // Update latest product purchase cost
    await tx
      .update(products)
      .set({ purchasePrice: item.unitCost, updatedAt: new Date() })
      .where(eq(products.id, item.productId));

    await tx.insert(stockMovements).values({
      businessId: params.businessId,
      branchId: params.branchId,
      warehouseId: params.warehouseId,
      productId: item.productId,
      movementType: 'purchase',
      quantityDelta: item.quantity,
      balanceAfter: newQty,
      unit: item.unit,
      referenceType: 'purchase',
      referenceId: params.purchaseId,
      notes: `Penerimaan ${params.purchaseNumber}`,
      actorId: params.actorId,
    });
  }

  const unpaid = Math.max(0, params.grandTotal - params.paidTotal);
  if (unpaid > 0) {
    await tx.insert(payables).values({
      businessId: params.businessId,
      supplierId: params.supplierId,
      purchaseId: params.purchaseId,
      totalAmount: unpaid,
      paidAmount: 0,
      dueDate: params.dueDate || null,
      status: 'unpaid',
    });

    await tx
      .update(suppliers)
      .set({
        payableBalance: params.supplierPayableBalance + unpaid,
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, params.supplierId));
  }
}

export async function receivePurchaseOrder(input: {
  businessId: string;
  purchaseId: string;
  actorId: string;
  actorName: string;
  paidTotal?: number;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [po] = await tx
        .select()
        .from(purchases)
        .where(and(eq(purchases.id, input.purchaseId), eq(purchases.businessId, input.businessId)));
      if (!po) throw new Error('Purchase order tidak ditemukan.');
      if (po.status === 'received') throw new Error('Barang untuk PO ini sudah diterima.');

      const [sup] = await tx.select().from(suppliers).where(eq(suppliers.id, po.supplierId));
      const items = await tx.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, po.id));

      const receivedItems: Array<{ productId: string; unit: string; quantity: number; unitCost: number }> = [];
      for (const item of items) {
        const [prod] = await tx.select().from(products).where(eq(products.id, item.productId));
        await tx
          .update(purchaseItems)
          .set({ quantityReceived: item.quantityOrdered })
          .where(eq(purchaseItems.id, item.id));
        receivedItems.push({
          productId: item.productId,
          unit: prod?.unit || 'pcs',
          quantity: item.quantityOrdered,
          unitCost: item.unitCost,
        });
      }

      const finalPaid = input.paidTotal !== undefined ? Math.min(po.grandTotal, Math.max(0, Math.round(input.paidTotal))) : po.paidTotal;
      const [updatedPo] = await tx
        .update(purchases)
        .set({
          status: 'received',
          paidTotal: finalPaid,
          receivedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(purchases.id, po.id))
        .returning();

      await applyGoodsReceiptTx(tx, {
        businessId: po.businessId,
        branchId: po.branchId,
        warehouseId: po.warehouseId,
        purchaseId: po.id,
        purchaseNumber: po.purchaseNumber,
        supplierId: po.supplierId,
        supplierPayableBalance: sup?.payableBalance ?? 0,
        grandTotal: po.grandTotal,
        paidTotal: finalPaid,
        actorId: input.actorId,
        items: receivedItems,
      });

      await tx.insert(auditLogs).values({
        businessId: input.businessId,
        branchId: po.branchId,
        actorId: input.actorId,
        actorName: input.actorName,
        action: 'goods_receiving',
        entity: 'purchase',
        entityId: po.id,
        metadata: { purchaseNumber: po.purchaseNumber },
      });

      return updatedPo;
    });
  } catch (err: any) {
    console.error('receivePurchaseOrder failed:', err);
    throw new Error(err?.message || 'Gagal menerima barang pembelian.', { cause: err });
  }
}
