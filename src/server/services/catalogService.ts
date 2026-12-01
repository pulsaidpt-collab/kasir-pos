import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  inventories,
  productCategories,
  products,
  stockMovements,
  stockTransferItems,
  stockTransfers,
  warehouses,
} from '../../db/schema.ts';

export async function listProductsWithStock(businessId: string, warehouseId?: string) {
  try {
    const prodRows = await db
      .select()
      .from(products)
      .where(and(eq(products.businessId, businessId), isNull(products.deletedAt)))
      .orderBy(desc(products.createdAt));

    const catRows = await db
      .select()
      .from(productCategories)
      .where(eq(productCategories.businessId, businessId));

    const invRows = await db
      .select()
      .from(inventories)
      .where(
        warehouseId
          ? and(eq(inventories.businessId, businessId), eq(inventories.warehouseId, warehouseId))
          : eq(inventories.businessId, businessId)
      );

    return prodRows.map((p) => {
      const cat = catRows.find((c) => c.id === p.categoryId);
      const productInvs = invRows.filter((i) => i.productId === p.id);
      const totalStock = productInvs.reduce((sum, i) => sum + i.quantity, 0);
      return {
        ...p,
        categoryName: cat?.name || 'Tanpa Kategori',
        stock: totalStock,
        warehouseStocks: productInvs,
      };
    });
  } catch (err) {
    console.error('listProductsWithStock failed:', err);
    throw new Error('Gagal memuat daftar produk.', { cause: err });
  }
}

export async function createProductWithOpeningStock(input: {
  businessId: string;
  branchId: string;
  warehouseId: string;
  actorId: string;
  sku: string;
  barcode?: string;
  name: string;
  description?: string;
  brand?: string;
  categoryId?: string | null;
  productType?: string;
  unit?: string;
  purchasePrice: number;
  sellingPrice: number;
  wholesalePrice?: number;
  minWholesaleQty?: number;
  minStock?: number;
  maxStock?: number;
  trackStock?: boolean;
  openingStock?: number;
  variants?: Array<{ name: string; options: string[] }>;
  customFields?: Record<string, string>;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [prod] = await tx
        .insert(products)
        .values({
          businessId: input.businessId,
          categoryId: input.categoryId || null,
          sku: input.sku,
          barcode: input.barcode || null,
          name: input.name,
          description: input.description || null,
          brand: input.brand || null,
          productType: input.productType || 'product',
          unit: input.unit || 'pcs',
          purchasePrice: input.purchasePrice,
          sellingPrice: input.sellingPrice,
          wholesalePrice: input.wholesalePrice ?? 0,
          minWholesaleQty: input.minWholesaleQty ?? 1,
          minStock: input.minStock ?? 5,
          maxStock: input.maxStock ?? 1000,
          trackStock: input.trackStock ?? input.productType !== 'service',
          variants: input.variants || [],
          customFields: input.customFields || {},
        })
        .returning();

      const qty = Math.max(0, Math.round(input.openingStock ?? 0));
      await tx.insert(inventories).values({
        businessId: input.businessId,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        productId: prod.id,
        quantity: qty,
      });

      if (qty !== 0) {
        await tx.insert(stockMovements).values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          productId: prod.id,
          movementType: 'opening_stock',
          quantityDelta: qty,
          balanceAfter: qty,
          unit: prod.unit,
          referenceType: 'product_create',
          referenceId: prod.id,
          notes: 'Stok awal produk',
          actorId: input.actorId,
        });
      }

      return prod;
    });
  } catch (err) {
    console.error('createProductWithOpeningStock failed:', err);
    throw new Error('Gagal menambahkan produk baru.', { cause: err });
  }
}

export async function adjustInventoryLedger(input: {
  businessId: string;
  branchId: string;
  warehouseId: string;
  productId: string;
  actorId: string;
  movementType: 'adjustment' | 'opening_stock' | 'damage' | 'expired' | 'production' | 'consumption';
  quantityDelta: number;
  notes?: string;
  batchNumber?: string;
  expiryDate?: string;
}) {
  try {
    return await db.transaction(async (tx) => {
      const [prod] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, input.productId), eq(products.businessId, input.businessId)));
      if (!prod) {
        throw new Error('Produk tidak ditemukan.');
      }

      const [existingInv] = await tx
        .select()
        .from(inventories)
        .where(
          and(
            eq(inventories.businessId, input.businessId),
            eq(inventories.warehouseId, input.warehouseId),
            eq(inventories.productId, input.productId)
          )
        );

      const currentQty = existingInv?.quantity ?? 0;
      const newQty = currentQty + input.quantityDelta;
      if (newQty < 0) {
        throw new Error(`Stok tidak mencukupi. Sisa saat ini: ${currentQty} ${prod.unit}.`);
      }

      if (existingInv) {
        await tx
          .update(inventories)
          .set({
            quantity: newQty,
            batchNumber: input.batchNumber ?? existingInv.batchNumber,
            expiryDate: input.expiryDate ?? existingInv.expiryDate,
            updatedAt: new Date(),
          })
          .where(eq(inventories.id, existingInv.id));
      } else {
        await tx.insert(inventories).values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          productId: input.productId,
          quantity: newQty,
          batchNumber: input.batchNumber || null,
          expiryDate: input.expiryDate || null,
        });
      }

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          businessId: input.businessId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          productId: input.productId,
          movementType: input.movementType,
          quantityDelta: input.quantityDelta,
          balanceAfter: newQty,
          unit: prod.unit,
          referenceType: 'manual_adjustment',
          notes: input.notes || 'Penyesuaian stok',
          actorId: input.actorId,
        })
        .returning();

      return { balanceAfter: newQty, movement };
    });
  } catch (err: any) {
    console.error('adjustInventoryLedger failed:', err);
    throw new Error(err?.message || 'Gagal menyesuaikan stok barang.', { cause: err });
  }
}

export async function transferStockBetweenWarehouses(input: {
  businessId: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  actorId: string;
  notes?: string;
  items: Array<{ productId: string; quantity: number }>;
}) {
  if (input.fromWarehouseId === input.toWarehouseId) {
    throw new Error('Gudang asal dan tujuan harus berbeda.');
  }

  try {
    return await db.transaction(async (tx) => {
      const [fromWh] = await tx
        .select()
        .from(warehouses)
        .where(and(eq(warehouses.id, input.fromWarehouseId), eq(warehouses.businessId, input.businessId)));
      const [toWh] = await tx
        .select()
        .from(warehouses)
        .where(and(eq(warehouses.id, input.toWarehouseId), eq(warehouses.businessId, input.businessId)));

      if (!fromWh || !toWh) {
        throw new Error('Gudang asal atau tujuan tidak ditemukan.');
      }

      const transferNumber = `TRF-${Date.now().toString().slice(-6)}`;
      const [transfer] = await tx
        .insert(stockTransfers)
        .values({
          businessId: input.businessId,
          transferNumber,
          fromWarehouseId: fromWh.id,
          toWarehouseId: toWh.id,
          status: 'completed',
          notes: input.notes || '',
          createdBy: input.actorId,
        })
        .returning();

      for (const item of input.items) {
        if (item.quantity <= 0) throw new Error('Jumlah transfer harus lebih dari 0.');
        const [prod] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, item.productId), eq(products.businessId, input.businessId)));
        if (!prod) throw new Error('Produk tidak ditemukan.');

        const [fromInv] = await tx
          .select()
          .from(inventories)
          .where(and(eq(inventories.warehouseId, fromWh.id), eq(inventories.productId, item.productId)));

        const available = fromInv?.quantity ?? 0;
        if (available < item.quantity) {
          throw new Error(`Stok ${prod.name} di ${fromWh.name} tidak mencukupi (tersedia ${available}).`);
        }

        const newFromQty = available - item.quantity;
        await tx
          .update(inventories)
          .set({ quantity: newFromQty, updatedAt: new Date() })
          .where(eq(inventories.id, fromInv!.id));

        const [toInv] = await tx
          .select()
          .from(inventories)
          .where(and(eq(inventories.warehouseId, toWh.id), eq(inventories.productId, item.productId)));

        const newToQty = (toInv?.quantity ?? 0) + item.quantity;
        if (toInv) {
          await tx
            .update(inventories)
            .set({ quantity: newToQty, updatedAt: new Date() })
            .where(eq(inventories.id, toInv.id));
        } else {
          await tx.insert(inventories).values({
            businessId: input.businessId,
            branchId: toWh.branchId,
            warehouseId: toWh.id,
            productId: item.productId,
            quantity: newToQty,
          });
        }

        await tx.insert(stockTransferItems).values({
          transferId: transfer.id,
          productId: item.productId,
          quantity: item.quantity,
        });

        await tx.insert(stockMovements).values([
          {
            businessId: input.businessId,
            branchId: fromWh.branchId,
            warehouseId: fromWh.id,
            productId: item.productId,
            movementType: 'transfer_out',
            quantityDelta: -item.quantity,
            balanceAfter: newFromQty,
            unit: prod.unit,
            referenceType: 'stock_transfer',
            referenceId: transfer.id,
            notes: `Transfer ke ${toWh.name}`,
            actorId: input.actorId,
          },
          {
            businessId: input.businessId,
            branchId: toWh.branchId,
            warehouseId: toWh.id,
            productId: item.productId,
            movementType: 'transfer_in',
            quantityDelta: item.quantity,
            balanceAfter: newToQty,
            unit: prod.unit,
            referenceType: 'stock_transfer',
            referenceId: transfer.id,
            notes: `Transfer dari ${fromWh.name}`,
            actorId: input.actorId,
          },
        ]);
      }

      return transfer;
    });
  } catch (err: any) {
    console.error('transferStockBetweenWarehouses failed:', err);
    throw new Error(err?.message || 'Gagal memproses transfer stok.', { cause: err });
  }
}
