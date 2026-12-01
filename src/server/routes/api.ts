import { Router } from 'express';
import { z } from 'zod';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  branches,
  businesses,
  businessModules,
  customers,
  employees,
  expenses,
  gamingConsoles,
  heldTransactions,
  hotelBookings,
  hotelRooms,
  kitchenOrders,
  laundryOrders,
  notifications,
  paymentMethods,
  productCategories,
  products,
  rentalContracts,
  rentalItems,
  restaurantTables,
  serviceBookings,
  stockMovements,
  suppliers,
  warehouses,
  workshopOrders,
} from '../../db/schema.ts';
import { recordLoginEvent, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  assertBranchAccess,
  assertWarehouseAccess,
  hasPermission,
  requireBusinessAccess,
  requireModule,
  requirePermission,
  writeAuditLog,
  type TenantRequest,
} from '../middleware/tenant.ts';
import { createBusinessWithDefaults, listUserBusinesses } from '../services/businessService.ts';
import { createDemoBusinessForUser } from '../services/demoSeedService.ts';
import {
  adjustInventoryLedger,
  createProductWithOpeningStock,
  listProductsWithStock,
  transferStockBetweenWarehouses,
} from '../services/catalogService.ts';
import { checkoutTransaction, listSalesHistory, refundOrVoidSale } from '../services/posService.ts';
import { createPurchaseOrder, listPurchases, receivePurchaseOrder } from '../services/purchaseService.ts';
import {
  closeCashSession,
  listFinanceOverview,
  openCashSession,
  payPayable,
  payReceivable,
  recordCashMovement,
} from '../services/financeService.ts';
import { getDashboardAndReports } from '../services/reportService.ts';
import {
  createOrUpdateCustomRole,
  inviteOrCreateMember,
  listAuditAndLoginLogs,
  listBusinessUsersAndRoles,
  updateMemberAccess,
} from '../services/userRbacService.ts';
import {
  controlGamingSession,
  createKitchenOrder,
  listVerticalModuleData,
  startGamingSession,
} from '../services/moduleService.ts';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

apiRouter.use(requireAuth);

apiRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    const userBusinesses = await listUserBusinesses(user.id);
    await recordLoginEvent(user.id, req, userBusinesses[0]?.id);
    res.json({ user, businesses: userBusinesses });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat profil pengguna.' });
  }
});

const createBusinessSchema = z.object({
  name: z.string().min(2, 'Nama usaha minimal 2 karakter').max(120),
  businessType: z.string().min(2).max(50),
  address: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().email('Format email tidak valid').optional().or(z.literal('')),
  taxEnabled: z.boolean().optional(),
  taxRate: z.number().min(0).max(50).optional(),
  branchName: z.string().max(100).optional(),
  warehouseName: z.string().max(100).optional(),
  enabledModules: z.array(z.string()).optional(),
});

apiRouter.post('/businesses', async (req: AuthRequest, res) => {
  const parsed = createBusinessSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data usaha tidak valid.' });
  }
  try {
    const user = req.appUser!;
    const created = await createBusinessWithDefaults({
      ownerId: user.id,
      ownerName: user.name,
      ownerEmail: user.email,
      ...parsed.data,
    });
    await writeAuditLog({
      businessId: created.business.id,
      branchId: created.branch.id,
      actorId: user.id,
      actorName: user.name,
      action: 'business_create',
      entity: 'business',
      entityId: created.business.id,
      metadata: { name: created.business.name, businessType: created.business.businessType },
      ipAddress: req.ip,
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal membuat usaha.' });
  }
});

apiRouter.post('/businesses/demo', async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    const businessType = typeof req.body?.businessType === 'string' ? req.body.businessType : 'minimarket';
    const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : undefined;
    const biz = await createDemoBusinessForUser({
      ownerId: user.id,
      ownerName: user.name,
      ownerEmail: user.email,
      businessType,
      name,
    });
    res.status(201).json({ business: biz });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal membuat bisnis demo.' });
  }
});

// Tenant-scoped routes
apiRouter.use('/businesses/:businessId', requireBusinessAccess);

apiRouter.get('/businesses/:businessId/bootstrap', async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    const [modRows, branchRows, whRows, pmRows, catRows, notifRows] = await Promise.all([
      db.select().from(businessModules).where(eq(businessModules.businessId, t.businessId)),
      db.select().from(branches).where(and(eq(branches.businessId, t.businessId), eq(branches.isActive, true))),
      db.select().from(warehouses).where(and(eq(warehouses.businessId, t.businessId), eq(warehouses.isActive, true))),
      db.select().from(paymentMethods).where(and(eq(paymentMethods.businessId, t.businessId), eq(paymentMethods.isActive, true))),
      db.select().from(productCategories).where(eq(productCategories.businessId, t.businessId)),
      db.select().from(notifications).where(eq(notifications.businessId, t.businessId)).orderBy(desc(notifications.createdAt)).limit(20),
    ]);

    const visibleBranches = t.isOwner || t.branchAccessMode === 'all'
      ? branchRows
      : branchRows.filter((b) => t.allowedBranchIds.includes(b.id));
    const visibleWarehouses = t.isOwner || t.branchAccessMode === 'all'
      ? whRows
      : whRows.filter((w) => t.allowedWarehouseIds.length === 0 || t.allowedWarehouseIds.includes(w.id));

    res.json({
      business: t.business,
      isOwner: t.isOwner,
      role: t.role,
      permissions: Array.from(t.permissions),
      modules: modRows,
      allowedModulesForUser: t.allowedModulesForUser,
      branches: visibleBranches,
      warehouses: visibleWarehouses,
      paymentMethods: pmRows,
      categories: catRows,
      notifications: notifRows,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat konfigurasi usaha.' });
  }
});

apiRouter.patch('/businesses/:businessId/settings', requirePermission('settings.manage'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120).optional(),
    businessType: z.string().min(2).max(50).optional(),
    address: z.string().max(300).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().max(120).optional(),
    currency: z.string().max(10).optional(),
    timezone: z.string().max(60).optional(),
    taxEnabled: z.boolean().optional(),
    taxName: z.string().max(30).optional(),
    taxRate: z.number().min(0).max(50).optional(),
    receiptHeader: z.string().max(300).optional(),
    receiptFooter: z.string().max(300).optional(),
    receiptWidth: z.enum(['58mm', '80mm', 'A4']).optional(),
    customFieldsSchema: z.array(z.object({ key: z.string(), label: z.string(), type: z.string() })).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Pengaturan tidak valid.' });

  try {
    const t = req.tenant!;
    const [updated] = await db
      .update(businesses)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(businesses.id, t.businessId))
      .returning();

    await writeAuditLog({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'settings_update',
      entity: 'business',
      entityId: t.businessId,
      metadata: parsed.data,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal menyimpan pengaturan.' });
  }
});

apiRouter.put('/businesses/:businessId/modules', requirePermission('settings.modules'), async (req: TenantRequest, res) => {
  const schema = z.object({
    modules: z.array(z.object({ moduleKey: z.string(), isEnabled: z.boolean() })),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Format modul tidak valid.' });

  try {
    const t = req.tenant!;
    for (const m of parsed.data.modules) {
      await db
        .insert(businessModules)
        .values({ businessId: t.businessId, moduleKey: m.moduleKey, isEnabled: m.isEnabled })
        .onConflictDoUpdate({
          target: [businessModules.businessId, businessModules.moduleKey],
          set: { isEnabled: m.isEnabled, updatedAt: new Date() },
        });
    }
    await writeAuditLog({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'modules_update',
      entity: 'business_modules',
      metadata: { count: parsed.data.modules.length },
      ipAddress: req.ip,
    });
    const rows = await db.select().from(businessModules).where(eq(businessModules.businessId, t.businessId));
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memperbarui modul.' });
  }
});

apiRouter.post('/businesses/:businessId/branches', requirePermission('settings.branches'), async (req: TenantRequest, res) => {
  const schema = z.object({
    code: z.string().min(2).max(20),
    name: z.string().min(2).max(100),
    address: z.string().max(300).optional(),
    phone: z.string().max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data cabang tidak valid.' });

  try {
    const t = req.tenant!;
    const result = await db.transaction(async (tx) => {
      const [br] = await tx
        .insert(branches)
        .values({ businessId: t.businessId, ...parsed.data })
        .returning();
      const [wh] = await tx
        .insert(warehouses)
        .values({
          businessId: t.businessId,
          branchId: br.id,
          code: `GDG-${parsed.data.code}`,
          name: `Gudang ${parsed.data.name}`,
          location: parsed.data.address || parsed.data.name,
          isDefault: false,
        })
        .returning();
      return { branch: br, warehouse: wh };
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal membuat cabang baru.' });
  }
});

apiRouter.post('/businesses/:businessId/warehouses', requirePermission('settings.branches'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    code: z.string().min(2).max(20),
    name: z.string().min(2).max(100),
    location: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data gudang tidak valid.' });

  try {
    const t = req.tenant!;
    const [wh] = await db
      .insert(warehouses)
      .values({ businessId: t.businessId, ...parsed.data })
      .returning();
    res.status(201).json(wh);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal menambah gudang.' });
  }
});

apiRouter.post('/businesses/:businessId/notifications/read-all', async (req: TenantRequest, res) => {
  try {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.businessId, req.tenant!.businessId));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal memperbarui notifikasi.' });
  }
});

// Dashboard & Reports
apiRouter.get('/businesses/:businessId/dashboard', async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId !== 'all' ? req.query.branchId : undefined;
    if (branchId && !assertBranchAccess(t, branchId)) {
      return res.status(403).json({ error: 'Akses cabang ditolak.' });
    }
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
    const includeProfit = hasPermission(t, 'reports.view_profit');

    const report = await getDashboardAndReports({
      businessId: t.businessId,
      branchId,
      startDate,
      endDate,
      includeProfit,
    });
    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat dashboard.' });
  }
});

// Products & Categories
apiRouter.get('/businesses/:businessId/products', requirePermission('products.view'), async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined;
    if (warehouseId && !assertWarehouseAccess(t, warehouseId)) {
      return res.status(403).json({ error: 'Akses gudang ditolak.' });
    }
    const list = await listProductsWithStock(t.businessId, warehouseId);
    const hideCost = !hasPermission(t, 'products.view_cost');
    res.json(hideCost ? list.map((p) => ({ ...p, purchasePrice: 0 })) : list);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat produk.' });
  }
});

apiRouter.post('/businesses/:businessId/categories', requirePermission('products.create'), async (req: TenantRequest, res) => {
  const schema = z.object({ name: z.string().min(1).max(80), description: z.string().max(200).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nama kategori wajib diisi.' });
  try {
    const [cat] = await db
      .insert(productCategories)
      .values({ businessId: req.tenant!.businessId, ...parsed.data })
      .returning();
    res.status(201).json(cat);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal menambah kategori.' });
  }
});

apiRouter.post('/businesses/:businessId/products', requirePermission('products.create'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    warehouseId: z.string().uuid(),
    sku: z.string().min(1).max(60),
    barcode: z.string().max(80).optional(),
    name: z.string().min(1).max(160),
    description: z.string().max(500).optional(),
    brand: z.string().max(80).optional(),
    categoryId: z.string().uuid().nullable().optional(),
    productType: z.enum(['product', 'service', 'composite', 'bundle', 'raw_material', 'finished_good']).optional(),
    unit: z.string().min(1).max(20).optional(),
    purchasePrice: z.number().min(0),
    sellingPrice: z.number().min(0),
    wholesalePrice: z.number().min(0).optional(),
    minWholesaleQty: z.number().min(1).optional(),
    minStock: z.number().min(0).optional(),
    maxStock: z.number().min(0).optional(),
    trackStock: z.boolean().optional(),
    openingStock: z.number().min(0).optional(),
    variants: z.array(z.object({ name: z.string(), options: z.array(z.string()) })).optional(),
    customFields: z.record(z.string(), z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data produk tidak valid.' });

  try {
    const t = req.tenant!;
    if (!assertBranchAccess(t, parsed.data.branchId) || !assertWarehouseAccess(t, parsed.data.warehouseId)) {
      return res.status(403).json({ error: 'Akses cabang atau gudang ditolak.' });
    }
    const created = await createProductWithOpeningStock({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      ...parsed.data,
    });
    await writeAuditLog({
      businessId: t.businessId,
      branchId: parsed.data.branchId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'product_create',
      entity: 'product',
      entityId: created.id,
      metadata: { name: created.name, sku: created.sku },
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal menyimpan produk.' });
  }
});

apiRouter.patch('/businesses/:businessId/products/:productId', requirePermission('products.update'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(160).optional(),
    barcode: z.string().max(80).nullable().optional(),
    categoryId: z.string().uuid().nullable().optional(),
    unit: z.string().max(20).optional(),
    purchasePrice: z.number().min(0).optional(),
    sellingPrice: z.number().min(0).optional(),
    wholesalePrice: z.number().min(0).optional(),
    minWholesaleQty: z.number().min(1).optional(),
    minStock: z.number().min(0).optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data pembaruan produk tidak valid.' });
  try {
    const t = req.tenant!;
    const [updated] = await db
      .update(products)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(products.id, req.params.productId), eq(products.businessId, t.businessId)))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memperbarui produk.' });
  }
});

apiRouter.delete('/businesses/:businessId/products/:productId', requirePermission('products.delete'), async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    await db
      .update(products)
      .set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(products.id, req.params.productId), eq(products.businessId, t.businessId)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal mengarsipkan produk.' });
  }
});

// Inventory Ledger & Transfers
apiRouter.get('/businesses/:businessId/inventory/movements', requirePermission('inventory.view'), async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    const rows = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.businessId, t.businessId))
      .orderBy(desc(stockMovements.createdAt))
      .limit(120);
    const prodRows = await db
      .select({ id: products.id, name: products.name, sku: products.sku })
      .from(products)
      .where(and(eq(products.businessId, t.businessId), isNull(products.deletedAt)));
    const whRows = await db.select().from(warehouses).where(eq(warehouses.businessId, t.businessId));

    res.json(
      rows.map((m) => ({
        ...m,
        productName: prodRows.find((p) => p.id === m.productId)?.name || 'Produk',
        warehouseName: whRows.find((w) => w.id === m.warehouseId)?.name || 'Gudang',
      }))
    );
  } catch {
    res.status(500).json({ error: 'Gagal memuat riwayat mutasi stok.' });
  }
});

apiRouter.post('/businesses/:businessId/inventory/adjust', requirePermission('inventory.adjust'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    warehouseId: z.string().uuid(),
    productId: z.string().uuid(),
    movementType: z.enum(['adjustment', 'opening_stock', 'damage', 'expired', 'production', 'consumption']),
    quantityDelta: z.number().int().refine((v) => v !== 0, 'Perubahan stok tidak boleh 0'),
    notes: z.string().max(250).optional(),
    batchNumber: z.string().max(60).optional(),
    expiryDate: z.string().max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data penyesuaian tidak valid.' });

  try {
    const t = req.tenant!;
    if (!assertBranchAccess(t, parsed.data.branchId) || !assertWarehouseAccess(t, parsed.data.warehouseId)) {
      return res.status(403).json({ error: 'Akses cabang atau gudang ditolak.' });
    }
    const result = await adjustInventoryLedger({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      ...parsed.data,
    });
    await writeAuditLog({
      businessId: t.businessId,
      branchId: parsed.data.branchId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'stock_adjustment',
      entity: 'inventory',
      entityId: parsed.data.productId,
      metadata: { delta: parsed.data.quantityDelta, type: parsed.data.movementType },
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menyesuaikan stok.' });
  }
});

apiRouter.post('/businesses/:businessId/inventory/transfer', requirePermission('inventory.transfer'), async (req: TenantRequest, res) => {
  const schema = z.object({
    fromWarehouseId: z.string().uuid(),
    toWarehouseId: z.string().uuid(),
    notes: z.string().max(250).optional(),
    items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().positive() })).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data transfer stok tidak valid.' });
  try {
    const t = req.tenant!;
    if (!assertWarehouseAccess(t, parsed.data.fromWarehouseId)) {
      return res.status(403).json({ error: 'Akses gudang asal ditolak.' });
    }
    const trf = await transferStockBetweenWarehouses({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      ...parsed.data,
    });
    await writeAuditLog({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'stock_transfer',
      entity: 'stock_transfer',
      entityId: trf.id,
      metadata: { transferNumber: trf.transferNumber },
    });
    res.status(201).json(trf);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal memproses transfer stok.' });
  }
});

// POS & Checkout & Holds & Sales
apiRouter.post('/businesses/:businessId/pos/checkout', requireModule('pos'), requirePermission('pos.create'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    warehouseId: z.string().uuid(),
    customerId: z.string().uuid().nullable().optional(),
    orderType: z.string().max(30).optional(),
    items: z
      .array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.number().int().positive(),
          unitPrice: z.number().min(0).optional(),
          discountAmount: z.number().min(0).optional(),
          notes: z.string().max(200).optional(),
        })
      )
      .min(1),
    transactionDiscount: z.number().min(0).optional(),
    payments: z.array(
      z.object({
        paymentMethodName: z.string().min(1),
        paymentType: z.string().min(1),
        amount: z.number().min(0),
        reference: z.string().max(100).optional(),
      })
    ),
    allowCreditSale: z.boolean().optional(),
    dueDate: z.string().max(30).optional(),
    notes: z.string().max(300).optional(),
    idempotencyKey: z.string().max(120).optional(),
    heldTransactionId: z.string().uuid().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data checkout tidak valid.' });

  try {
    const t = req.tenant!;
    if (!assertBranchAccess(t, parsed.data.branchId) || !assertWarehouseAccess(t, parsed.data.warehouseId)) {
      return res.status(403).json({ error: 'Akses cabang atau gudang ditolak.' });
    }
    const result = await checkoutTransaction({
      businessId: t.businessId,
      cashierId: req.appUser!.id,
      cashierName: req.appUser!.name,
      canChangePrice: hasPermission(t, 'pos.change_price'),
      canApplyDiscount: hasPermission(t, 'pos.discount'),
      ...parsed.data,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menyelesaikan transaksi.' });
  }
});

apiRouter.get('/businesses/:businessId/pos/holds', requirePermission('pos.view'), async (req: TenantRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(heldTransactions)
      .where(eq(heldTransactions.businessId, req.tenant!.businessId))
      .orderBy(desc(heldTransactions.createdAt));
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat transaksi tertunda.' });
  }
});

apiRouter.post('/businesses/:businessId/pos/holds', requirePermission('pos.hold'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    customerId: z.string().uuid().nullable().optional(),
    label: z.string().min(1).max(100),
    cartPayload: z.record(z.string(), z.unknown()),
    notes: z.string().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data transaksi tunda tidak valid.' });
  try {
    const [row] = await db
      .insert(heldTransactions)
      .values({
        businessId: req.tenant!.businessId,
        cashierId: req.appUser!.id,
        ...parsed.data,
      })
      .returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: 'Gagal menunda transaksi.' });
  }
});

apiRouter.delete('/businesses/:businessId/pos/holds/:holdId', requirePermission('pos.hold'), async (req: TenantRequest, res) => {
  try {
    await db
      .delete(heldTransactions)
      .where(and(eq(heldTransactions.id, req.params.holdId), eq(heldTransactions.businessId, req.tenant!.businessId)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus transaksi tertunda.' });
  }
});

apiRouter.get('/businesses/:businessId/sales', requirePermission('transactions.view'), async (req: TenantRequest, res) => {
  try {
    const t = req.tenant!;
    const branchId = typeof req.query.branchId === 'string' && req.query.branchId !== 'all' ? req.query.branchId : undefined;
    if (branchId && !assertBranchAccess(t, branchId)) {
      return res.status(403).json({ error: 'Akses cabang ditolak.' });
    }
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const list = await listSalesHistory(t.businessId, { branchId, status });
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat riwayat transaksi.' });
  }
});

apiRouter.post('/businesses/:businessId/sales/:saleId/reverse', async (req: TenantRequest, res) => {
  const schema = z.object({ mode: z.enum(['refund', 'void']), reason: z.string().min(2).max(200) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Alasan pembatalan/pengembalian wajib diisi.' });
  const requiredPerm = parsed.data.mode === 'void' ? 'pos.void' : 'pos.refund';
  if (!hasPermission(req.tenant!, requiredPerm)) {
    return res.status(403).json({ error: `Anda tidak memiliki izin (${requiredPerm}).` });
  }
  try {
    const result = await refundOrVoidSale({
      businessId: req.tenant!.businessId,
      saleId: req.params.saleId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      mode: parsed.data.mode,
      reason: parsed.data.reason,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal memproses pengembalian.' });
  }
});

// Customers & Suppliers
apiRouter.get('/businesses/:businessId/customers', requirePermission('customers.view'), async (req: TenantRequest, res) => {
  try {
    const rows = await db.select().from(customers).where(eq(customers.businessId, req.tenant!.businessId)).orderBy(desc(customers.createdAt));
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat pelanggan.' });
  }
});

apiRouter.post('/businesses/:businessId/customers', requirePermission('customers.manage'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(120),
    phone: z.string().max(40).optional(),
    email: z.string().max(120).optional(),
    address: z.string().max(250).optional(),
    customerGroup: z.string().max(50).optional(),
    creditLimit: z.number().min(0).optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    notes: z.string().max(250).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
  try {
    const [row] = await db.insert(customers).values({ businessId: req.tenant!.businessId, ...parsed.data }).returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: 'Gagal menyimpan pelanggan.' });
  }
});

apiRouter.get('/businesses/:businessId/suppliers', requirePermission('suppliers.view'), async (req: TenantRequest, res) => {
  try {
    const rows = await db.select().from(suppliers).where(eq(suppliers.businessId, req.tenant!.businessId)).orderBy(desc(suppliers.createdAt));
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat pemasok.' });
  }
});

apiRouter.post('/businesses/:businessId/suppliers', requirePermission('suppliers.manage'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(1).max(120),
    contactPerson: z.string().max(100).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().max(120).optional(),
    address: z.string().max(250).optional(),
    notes: z.string().max(250).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nama pemasok wajib diisi.' });
  try {
    const [row] = await db.insert(suppliers).values({ businessId: req.tenant!.businessId, ...parsed.data }).returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: 'Gagal menyimpan pemasok.' });
  }
});

// Purchases
apiRouter.get('/businesses/:businessId/purchases', requirePermission('purchases.view'), async (req: TenantRequest, res) => {
  try {
    const list = await listPurchases(req.tenant!.businessId);
    res.json(list);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat pembelian.' });
  }
});

apiRouter.post('/businesses/:businessId/purchases', requirePermission('purchases.create'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid(),
    warehouseId: z.string().uuid(),
    supplierId: z.string().uuid(),
    discountTotal: z.number().min(0).optional(),
    taxTotal: z.number().min(0).optional(),
    paidTotal: z.number().min(0).optional(),
    dueDate: z.string().max(30).optional(),
    notes: z.string().max(250).optional(),
    receiveImmediately: z.boolean().optional(),
    items: z.array(z.object({ productId: z.string().uuid(), quantity: z.number().int().positive(), unitCost: z.number().min(0) })).min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data pembelian tidak valid.' });
  try {
    const t = req.tenant!;
    if (!assertBranchAccess(t, parsed.data.branchId) || !assertWarehouseAccess(t, parsed.data.warehouseId)) {
      return res.status(403).json({ error: 'Akses cabang/gudang ditolak.' });
    }
    const po = await createPurchaseOrder({
      businessId: t.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.status(201).json(po);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal membuat pembelian.' });
  }
});

apiRouter.post('/businesses/:businessId/purchases/:purchaseId/receive', requirePermission('purchases.receive'), async (req: TenantRequest, res) => {
  try {
    const po = await receivePurchaseOrder({
      businessId: req.tenant!.businessId,
      purchaseId: req.params.purchaseId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      paidTotal: typeof req.body?.paidTotal === 'number' ? req.body.paidTotal : undefined,
    });
    res.json(po);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menerima barang.' });
  }
});

// Finance, Cash Sessions, Expenses, Receivables & Payables
apiRouter.get('/businesses/:businessId/finance', async (req: TenantRequest, res) => {
  try {
    const data = await listFinanceOverview(req.tenant!.businessId);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat data keuangan.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/cash-sessions/open', requirePermission('finance.manage_cash'), async (req: TenantRequest, res) => {
  const schema = z.object({ branchId: z.string().uuid(), openingBalance: z.number().min(0), notes: z.string().max(200).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Modal awal shift tidak valid.' });
  try {
    const sess = await openCashSession({
      businessId: req.tenant!.businessId,
      cashierId: req.appUser!.id,
      cashierName: req.appUser!.name,
      ...parsed.data,
    });
    res.status(201).json(sess);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal membuka shift.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/cash-sessions/:sessionId/movement', requirePermission('finance.manage_cash'), async (req: TenantRequest, res) => {
  const schema = z.object({ type: z.enum(['cash_in', 'cash_out']), amount: z.number().positive(), description: z.string().min(2).max(200) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data mutasi kas tidak valid.' });
  try {
    const result = await recordCashMovement({
      businessId: req.tenant!.businessId,
      sessionId: req.params.sessionId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal mencatat kas.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/cash-sessions/:sessionId/close', requirePermission('finance.manage_cash'), async (req: TenantRequest, res) => {
  const schema = z.object({ actualClosingBalance: z.number().min(0), notes: z.string().max(250).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Saldo aktual kas wajib diisi.' });
  try {
    const closed = await closeCashSession({
      businessId: req.tenant!.businessId,
      sessionId: req.params.sessionId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.json(closed);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menutup shift.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/expenses', requirePermission('finance.manage_expenses'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid().optional(),
    category: z.string().min(1).max(80),
    description: z.string().min(2).max(250),
    amount: z.number().positive(),
    paymentMethod: z.string().min(1).max(50),
    expenseDate: z.string().min(8).max(20),
    isRecurring: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data pengeluaran tidak valid.' });
  try {
    const [exp] = await db
      .insert(expenses)
      .values({
        businessId: req.tenant!.businessId,
        actorId: req.appUser!.id,
        ...parsed.data,
        amount: Math.round(parsed.data.amount),
      })
      .returning();
    await writeAuditLog({
      businessId: req.tenant!.businessId,
      branchId: parsed.data.branchId || null,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      action: 'expense_create',
      entity: 'expense',
      entityId: exp.id,
      metadata: { category: exp.category, amount: exp.amount },
    });
    res.status(201).json(exp);
  } catch {
    res.status(500).json({ error: 'Gagal menyimpan pengeluaran.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/receivables/:id/pay', requirePermission('finance.manage_receivables'), async (req: TenantRequest, res) => {
  const schema = z.object({ amount: z.number().positive(), paymentMethod: z.string().min(1), notes: z.string().max(200).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nominal pembayaran piutang tidak valid.' });
  try {
    const updated = await payReceivable({
      businessId: req.tenant!.businessId,
      receivableId: req.params.id,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal membayar piutang.' });
  }
});

apiRouter.post('/businesses/:businessId/finance/payables/:id/pay', requirePermission('finance.manage_payables'), async (req: TenantRequest, res) => {
  const schema = z.object({ amount: z.number().positive(), paymentMethod: z.string().min(1), notes: z.string().max(200).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Nominal pembayaran hutang tidak valid.' });
  try {
    const updated = await payPayable({
      businessId: req.tenant!.businessId,
      payableId: req.params.id,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal membayar hutang.' });
  }
});

// User Management, Roles, Employees, Audit Logs
apiRouter.get('/businesses/:businessId/users', requirePermission('users.view'), async (req: TenantRequest, res) => {
  try {
    const data = await listBusinessUsersAndRoles(req.tenant!.businessId);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat pengguna.' });
  }
});

apiRouter.post('/businesses/:businessId/users', requirePermission('users.create'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120),
    email: z.string().email('Email tidak valid'),
    username: z.string().max(60).optional(),
    phone: z.string().max(40).optional(),
    roleId: z.string().uuid(),
    branchAccessMode: z.enum(['all', 'specific']).optional(),
    allowedBranchIds: z.array(z.string().uuid()).optional(),
    allowedWarehouseIds: z.array(z.string().uuid()).optional(),
    allowedModules: z.array(z.string()).nullable().optional(),
    pin: z.string().min(4).max(8).optional().or(z.literal('')),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengguna tidak valid.' });
  try {
    const member = await inviteOrCreateMember({
      businessId: req.tenant!.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
      pin: parsed.data.pin || undefined,
    });
    res.status(201).json(member);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menambahkan pengguna.' });
  }
});

apiRouter.patch('/businesses/:businessId/users/:memberId', requirePermission('users.update'), async (req: TenantRequest, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120).optional(),
    username: z.string().max(60).optional(),
    phone: z.string().max(40).optional(),
    roleId: z.string().uuid().optional(),
    status: z.enum(['active', 'inactive', 'suspended']).optional(),
    branchAccessMode: z.enum(['all', 'specific']).optional(),
    allowedBranchIds: z.array(z.string().uuid()).optional(),
    allowedWarehouseIds: z.array(z.string().uuid()).optional(),
    allowedModules: z.array(z.string()).nullable().optional(),
    pin: z.string().min(4).max(8).optional(),
    revokeSession: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data pembaruan pengguna tidak valid.' });
  try {
    const updated = await updateMemberAccess({
      businessId: req.tenant!.businessId,
      memberId: req.params.memberId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      actorIsOwner: req.tenant!.isOwner,
      ...parsed.data,
    });
    res.json(updated);
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Gagal memperbarui pengguna.' });
  }
});

apiRouter.post('/businesses/:businessId/roles', requirePermission('users.manage_roles'), async (req: TenantRequest, res) => {
  const schema = z.object({
    roleId: z.string().uuid().optional(),
    name: z.string().min(2).max(80),
    description: z.string().max(200).optional(),
    permissions: z.array(z.string()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data peran tidak valid.' });
  try {
    const role = await createOrUpdateCustomRole({
      businessId: req.tenant!.businessId,
      actorId: req.appUser!.id,
      actorName: req.appUser!.name,
      ...parsed.data,
    });
    res.status(201).json(role);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal menyimpan peran.' });
  }
});

apiRouter.get('/businesses/:businessId/employees', requirePermission('employees.view'), async (req: TenantRequest, res) => {
  try {
    const rows = await db.select().from(employees).where(eq(employees.businessId, req.tenant!.businessId)).orderBy(desc(employees.createdAt));
    res.json(rows);
  } catch {
    res.status(500).json({ error: 'Gagal memuat data pegawai.' });
  }
});

apiRouter.post('/businesses/:businessId/employees', requirePermission('employees.manage'), async (req: TenantRequest, res) => {
  const schema = z.object({
    branchId: z.string().uuid().optional(),
    name: z.string().min(2).max(120),
    position: z.string().max(80).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().max(120).optional(),
    address: z.string().max(250).optional(),
    commissionRate: z.number().min(0).max(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Data pegawai tidak valid.' });
  try {
    const [row] = await db.insert(employees).values({ businessId: req.tenant!.businessId, ...parsed.data }).returning();
    res.status(201).json(row);
  } catch {
    res.status(500).json({ error: 'Gagal menambahkan pegawai.' });
  }
});

apiRouter.get('/businesses/:businessId/audit-logs', requirePermission('users.view'), async (req: TenantRequest, res) => {
  try {
    const data = await listAuditAndLoginLogs(req.tenant!.businessId);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Gagal memuat audit log.' });
  }
});

// Vertical Industry Modules API
apiRouter.get('/businesses/:businessId/modules/:moduleKey/data', async (req: TenantRequest, res) => {
  try {
    const data = await listVerticalModuleData(req.tenant!.businessId, req.params.moduleKey);
    res.json(data);
  } catch {
    res.status(500).json({ error: 'Gagal memuat data modul.' });
  }
});

apiRouter.post('/businesses/:businessId/modules/restaurant/tables', requireModule('restaurant'), async (req: TenantRequest, res) => {
  const { branchId, tableNumber, capacity, area } = req.body || {};
  if (!branchId || !tableNumber) return res.status(400).json({ error: 'Nomor meja wajib diisi.' });
  const [row] = await db
    .insert(restaurantTables)
    .values({ businessId: req.tenant!.businessId, branchId, tableNumber, capacity: Number(capacity) || 4, area: area || 'Utama' })
    .returning();
  res.status(201).json(row);
});

apiRouter.post('/businesses/:businessId/modules/restaurant/orders', requireModule('restaurant'), async (req: TenantRequest, res) => {
  const { branchId, tableId, orderType, customerName, items, notes } = req.body || {};
  if (!branchId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Pesanan dapur wajib memiliki minimal 1 item.' });
  }
  const order = await createKitchenOrder({
    businessId: req.tenant!.businessId,
    branchId,
    tableId,
    orderType: orderType || 'dine_in',
    customerName,
    items,
    notes,
  });
  res.status(201).json(order);
});

apiRouter.patch('/businesses/:businessId/modules/restaurant/orders/:orderId', requireModule('restaurant'), async (req: TenantRequest, res) => {
  const { status } = req.body || {};
  const [updated] = await db
    .update(kitchenOrders)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(kitchenOrders.id, req.params.orderId), eq(kitchenOrders.businessId, req.tenant!.businessId)))
    .returning();
  if (updated?.tableId && (status === 'selesai' || status === 'dibatalkan')) {
    await db
      .update(restaurantTables)
      .set({ status: 'available', currentOrderId: null })
      .where(eq(restaurantTables.id, updated.tableId));
  }
  res.json(updated);
});

apiRouter.post('/businesses/:businessId/modules/booking', requireModule('booking'), async (req: TenantRequest, res) => {
  const { branchId, customerName, serviceName, durationMinutes, price, scheduledAt, notes } = req.body || {};
  if (!branchId || !customerName || !serviceName || !scheduledAt) {
    return res.status(400).json({ error: 'Lengkapi pelanggan, layanan, dan jadwal.' });
  }
  const [row] = await db
    .insert(serviceBookings)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      customerName,
      serviceName,
      durationMinutes: Number(durationMinutes) || 45,
      price: Number(price) || 0,
      scheduledAt,
      notes,
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.patch('/businesses/:businessId/modules/booking/:id', requireModule('booking'), async (req: TenantRequest, res) => {
  const [row] = await db
    .update(serviceBookings)
    .set({ status: req.body.status })
    .where(and(eq(serviceBookings.id, req.params.id), eq(serviceBookings.businessId, req.tenant!.businessId)))
    .returning();
  res.json(row);
});

apiRouter.post('/businesses/:businessId/modules/laundry', requireModule('laundry'), async (req: TenantRequest, res) => {
  const { branchId, customerName, customerPhone, serviceType, isExpress, weightKg, itemCount, totalAmount, estimatedDone, notes } = req.body || {};
  if (!branchId || !customerName || !serviceType) return res.status(400).json({ error: 'Data order laundry tidak lengkap.' });
  const [row] = await db
    .insert(laundryOrders)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      orderNumber: `LDR-${Date.now().toString().slice(-5)}`,
      customerName,
      customerPhone: customerPhone || '',
      serviceType,
      isExpress: Boolean(isExpress),
      weightKg: String(weightKg || '0'),
      itemCount: Number(itemCount) || 0,
      totalAmount: Math.round(Number(totalAmount) || 0),
      estimatedDone: estimatedDone || '',
      notes: notes || '',
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.patch('/businesses/:businessId/modules/laundry/:id', requireModule('laundry'), async (req: TenantRequest, res) => {
  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (req.body.status) updateData.status = req.body.status;
  if (req.body.paymentStatus) updateData.paymentStatus = req.body.paymentStatus;
  const [row] = await db
    .update(laundryOrders)
    .set(updateData)
    .where(and(eq(laundryOrders.id, req.params.id), eq(laundryOrders.businessId, req.tenant!.businessId)))
    .returning();
  res.json(row);
});

apiRouter.post('/businesses/:businessId/modules/workshop', requireModule('workshop'), async (req: TenantRequest, res) => {
  const { branchId, plateNumber, vehicleBrand, vehicleModel, customerName, mechanicName, laborFee, partsCost, warrantyDays, notes } = req.body || {};
  if (!branchId || !plateNumber || !customerName) return res.status(400).json({ error: 'Nomor polisi dan nama pelanggan wajib diisi.' });
  const labor = Math.round(Number(laborFee) || 0);
  const parts = Math.round(Number(partsCost) || 0);
  const [row] = await db
    .insert(workshopOrders)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      orderNumber: `SRV-${Date.now().toString().slice(-5)}`,
      plateNumber: String(plateNumber).toUpperCase(),
      vehicleBrand: vehicleBrand || '-',
      vehicleModel: vehicleModel || '-',
      customerName,
      mechanicName: mechanicName || '',
      laborFee: labor,
      partsCost: parts,
      totalAmount: labor + parts,
      warrantyDays: Number(warrantyDays) || 7,
      notes: notes || '',
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.patch('/businesses/:businessId/modules/workshop/:id', requireModule('workshop'), async (req: TenantRequest, res) => {
  const [row] = await db
    .update(workshopOrders)
    .set({ status: req.body.status, updatedAt: new Date() })
    .where(and(eq(workshopOrders.id, req.params.id), eq(workshopOrders.businessId, req.tenant!.businessId)))
    .returning();
  res.json(row);
});

apiRouter.post('/businesses/:businessId/modules/rental/items', requireModule('rental'), async (req: TenantRequest, res) => {
  const { branchId, code, name, category, dailyRate, depositAmount } = req.body || {};
  if (!branchId || !code || !name) return res.status(400).json({ error: 'Kode dan nama unit sewa wajib diisi.' });
  const [row] = await db
    .insert(rentalItems)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      code,
      name,
      category: category || 'Umum',
      dailyRate: Math.round(Number(dailyRate) || 0),
      depositAmount: Math.round(Number(depositAmount) || 0),
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.post('/businesses/:businessId/modules/rental/contracts', requireModule('rental'), async (req: TenantRequest, res) => {
  const { rentalItemId, customerName, customerPhone, startDate, dueDate, depositPaid, rentalFee, notes } = req.body || {};
  if (!rentalItemId || !customerName || !startDate || !dueDate) {
    return res.status(400).json({ error: 'Data kontrak sewa belum lengkap.' });
  }
  const created = await db.transaction(async (tx) => {
    const [item] = await tx
      .select()
      .from(rentalItems)
      .where(and(eq(rentalItems.id, rentalItemId), eq(rentalItems.businessId, req.tenant!.businessId)));
    if (!item || item.status !== 'tersedia') throw new Error('Unit sewa sedang tidak tersedia.');

    const [contract] = await tx
      .insert(rentalContracts)
      .values({
        businessId: req.tenant!.businessId,
        rentalItemId,
        customerName,
        customerPhone: customerPhone || '',
        startDate,
        dueDate,
        depositPaid: Math.round(Number(depositPaid) || 0),
        rentalFee: Math.round(Number(rentalFee) || item.dailyRate),
        status: 'aktif',
        notes: notes || '',
      })
      .returning();
    await tx.update(rentalItems).set({ status: 'disewa' }).where(eq(rentalItems.id, rentalItemId));
    return contract;
  });
  res.status(201).json(created);
});

apiRouter.post('/businesses/:businessId/modules/rental/contracts/:id/checkin', requireModule('rental'), async (req: TenantRequest, res) => {
  const { lateFee, damageFee } = req.body || {};
  const result = await db.transaction(async (tx) => {
    const [contract] = await tx
      .select()
      .from(rentalContracts)
      .where(and(eq(rentalContracts.id, req.params.id), eq(rentalContracts.businessId, req.tenant!.businessId)));
    if (!contract) throw new Error('Kontrak sewa tidak ditemukan.');
    const [updated] = await tx
      .update(rentalContracts)
      .set({
        status: 'selesai',
        returnedAt: new Date().toISOString().slice(0, 10),
        lateFee: Math.round(Number(lateFee) || 0),
        damageFee: Math.round(Number(damageFee) || 0),
      })
      .where(eq(rentalContracts.id, contract.id))
      .returning();
    await tx.update(rentalItems).set({ status: 'tersedia' }).where(eq(rentalItems.id, contract.rentalItemId));
    return updated;
  });
  res.json(result);
});

apiRouter.post('/businesses/:businessId/modules/gaming/consoles', requireModule('gaming'), async (req: TenantRequest, res) => {
  const { branchId, consoleName, consoleType, roomName, hourlyRate } = req.body || {};
  if (!branchId || !consoleName) return res.status(400).json({ error: 'Nama konsol wajib diisi.' });
  const [row] = await db
    .insert(gamingConsoles)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      consoleName,
      consoleType: consoleType || 'PS5',
      roomName: roomName || 'Reguler',
      hourlyRate: Math.round(Number(hourlyRate) || 20000),
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.post('/businesses/:businessId/modules/gaming/sessions/start', requireModule('gaming'), async (req: TenantRequest, res) => {
  try {
    const sess = await startGamingSession({
      businessId: req.tenant!.businessId,
      consoleId: req.body.consoleId,
      customerName: req.body.customerName,
      packageMinutes: req.body.packageMinutes ? Number(req.body.packageMinutes) : null,
    });
    res.status(201).json(sess);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal memulai sesi konsol.' });
  }
});

apiRouter.post('/businesses/:businessId/modules/gaming/sessions/:sessionId/action', requireModule('gaming'), async (req: TenantRequest, res) => {
  try {
    const sess = await controlGamingSession({
      businessId: req.tenant!.businessId,
      sessionId: req.params.sessionId,
      action: req.body.action,
      snackAmount: req.body.snackAmount ? Number(req.body.snackAmount) : undefined,
    });
    res.json(sess);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gagal memperbarui sesi konsol.' });
  }
});

apiRouter.post('/businesses/:businessId/modules/hotel/rooms', requireModule('hotel'), async (req: TenantRequest, res) => {
  const { branchId, roomNumber, roomType, nightlyRate } = req.body || {};
  if (!branchId || !roomNumber) return res.status(400).json({ error: 'Nomor kamar wajib diisi.' });
  const [row] = await db
    .insert(hotelRooms)
    .values({
      businessId: req.tenant!.businessId,
      branchId,
      roomNumber,
      roomType: roomType || 'Standard',
      nightlyRate: Math.round(Number(nightlyRate) || 300000),
    })
    .returning();
  res.status(201).json(row);
});

apiRouter.post('/businesses/:businessId/modules/hotel/bookings', requireModule('hotel'), async (req: TenantRequest, res) => {
  const { roomId, guestName, guestPhone, checkInDate, checkOutDate, nights, deposit } = req.body || {};
  if (!roomId || !guestName || !checkInDate || !checkOutDate) {
    return res.status(400).json({ error: 'Data reservasi kamar tidak lengkap.' });
  }
  const created = await db.transaction(async (tx) => {
    const [room] = await tx
      .select()
      .from(hotelRooms)
      .where(and(eq(hotelRooms.id, roomId), eq(hotelRooms.businessId, req.tenant!.businessId)));
    if (!room) throw new Error('Kamar tidak ditemukan.');
    const numNights = Math.max(1, Number(nights) || 1);
    const [booking] = await tx
      .insert(hotelBookings)
      .values({
        businessId: req.tenant!.businessId,
        roomId,
        guestName,
        guestPhone: guestPhone || '',
        checkInDate,
        checkOutDate,
        nights: numNights,
        deposit: Math.round(Number(deposit) || 0),
        totalAmount: room.nightlyRate * numNights,
        status: 'check_in',
      })
      .returning();
    await tx.update(hotelRooms).set({ status: 'terisi' }).where(eq(hotelRooms.id, roomId));
    return booking;
  });
  res.status(201).json(created);
});

apiRouter.post('/businesses/:businessId/modules/hotel/bookings/:id/checkout', requireModule('hotel'), async (req: TenantRequest, res) => {
  const additional = Math.round(Number(req.body?.additionalCharges) || 0);
  const result = await db.transaction(async (tx) => {
    const [booking] = await tx
      .select()
      .from(hotelBookings)
      .where(and(eq(hotelBookings.id, req.params.id), eq(hotelBookings.businessId, req.tenant!.businessId)));
    if (!booking) throw new Error('Reservasi tidak ditemukan.');
    const [updated] = await tx
      .update(hotelBookings)
      .set({
        status: 'check_out',
        additionalCharges: booking.additionalCharges + additional,
        totalAmount: booking.totalAmount + additional,
      })
      .where(eq(hotelBookings.id, booking.id))
      .returning();
    await tx.update(hotelRooms).set({ status: 'dibersihkan' }).where(eq(hotelRooms.id, booking.roomId));
    return updated;
  });
  res.json(result);
});

apiRouter.patch('/businesses/:businessId/modules/hotel/rooms/:id', requireModule('hotel'), async (req: TenantRequest, res) => {
  const [row] = await db
    .update(hotelRooms)
    .set({ status: req.body.status })
    .where(and(eq(hotelRooms.id, req.params.id), eq(hotelRooms.businessId, req.tenant!.businessId)))
    .returning();
  res.json(row);
});
