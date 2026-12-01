import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    username: text('username'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    isSuperAdmin: boolean('is_super_admin').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    lastLoginAt: timestamp('last_login_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('users_email_idx').on(t.email)]
);

export const loginHistory = pgTable(
  'login_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    businessId: uuid('business_id'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    status: text('status').default('success').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('login_history_user_idx').on(t.userId)]
);

export const businesses = pgTable(
  'businesses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: uuid('owner_id')
      .references(() => users.id)
      .notNull(),
    name: text('name').notNull(),
    businessType: text('business_type').notNull(),
    logoUrl: text('logo_url'),
    address: text('address'),
    phone: text('phone'),
    email: text('email'),
    currency: text('currency').default('IDR').notNull(),
    timezone: text('timezone').default('Asia/Jakarta').notNull(),
    taxEnabled: boolean('tax_enabled').default(false).notNull(),
    taxName: text('tax_name').default('PPN').notNull(),
    taxRate: integer('tax_rate').default(11).notNull(),
    receiptHeader: text('receipt_header'),
    receiptFooter: text('receipt_footer').default('Terima kasih atas kunjungan Anda').notNull(),
    receiptWidth: text('receipt_width').default('80mm').notNull(),
    inventoryMode: text('inventory_mode').default('track').notNull(),
    pricingMode: text('pricing_mode').default('standard').notNull(),
    customFieldsSchema: jsonb('custom_fields_schema').$type<Array<{ key: string; label: string; type: string }>>().default([]),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('businesses_owner_idx').on(t.ownerId)]
);

export const businessModules = pgTable(
  'business_modules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key').notNull(),
    isEnabled: boolean('is_enabled').default(true).notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().default({}),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('business_modules_biz_key_uidx').on(t.businessId, t.moduleKey)]
);

export const branches = pgTable(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    address: text('address'),
    phone: text('phone'),
    isMain: boolean('is_main').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('branches_biz_idx').on(t.businessId)]
);

export const warehouses = pgTable(
  'warehouses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    location: text('location'),
    isDefault: boolean('is_default').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('warehouses_biz_idx').on(t.businessId)]
);

export const roles = pgTable(
  'roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    isSystem: boolean('is_system').default(false).notNull(),
    isProtectedOwner: boolean('is_protected_owner').default(false).notNull(),
    permissions: jsonb('permissions').$type<string[]>().default([]).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('roles_biz_slug_uidx').on(t.businessId, t.slug)]
);

export const businessMembers = pgTable(
  'business_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    invitedEmail: text('invited_email'),
    name: text('name').notNull(),
    username: text('username'),
    phone: text('phone'),
    roleId: uuid('role_id')
      .references(() => roles.id)
      .notNull(),
    pinHash: text('pin_hash'),
    status: text('status').default('active').notNull(),
    branchAccessMode: text('branch_access_mode').default('all').notNull(),
    allowedBranchIds: jsonb('allowed_branch_ids').$type<string[]>().default([]).notNull(),
    allowedWarehouseIds: jsonb('allowed_warehouse_ids').$type<string[]>().default([]).notNull(),
    allowedModules: jsonb('allowed_modules').$type<string[] | null>().default(null),
    sessionRevokedAt: timestamp('session_revoked_at'),
    lastActiveAt: timestamp('last_active_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('business_members_biz_idx').on(t.businessId),
    index('business_members_user_idx').on(t.userId),
  ]
);

export const employees = pgTable(
  'employees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    memberId: uuid('member_id').references(() => businessMembers.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    position: text('position'),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    commissionRate: integer('commission_rate').default(0).notNull(),
    status: text('status').default('active').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('employees_biz_idx').on(t.businessId)]
);

export const productCategories = pgTable(
  'product_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('product_categories_biz_idx').on(t.businessId)]
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: uuid('category_id').references(() => productCategories.id, { onDelete: 'set null' }),
    sku: text('sku').notNull(),
    barcode: text('barcode'),
    name: text('name').notNull(),
    description: text('description'),
    brand: text('brand'),
    productType: text('product_type').default('product').notNull(),
    unit: text('unit').default('pcs').notNull(),
    purchasePrice: bigint('purchase_price', { mode: 'number' }).default(0).notNull(),
    sellingPrice: bigint('selling_price', { mode: 'number' }).notNull(),
    wholesalePrice: bigint('wholesale_price', { mode: 'number' }).default(0).notNull(),
    minWholesaleQty: integer('min_wholesale_qty').default(1).notNull(),
    minStock: integer('min_stock').default(5).notNull(),
    maxStock: integer('max_stock').default(1000).notNull(),
    trackStock: boolean('track_stock').default(true).notNull(),
    imageUrl: text('image_url'),
    variants: jsonb('variants').$type<Array<{ name: string; options: string[] }>>().default([]),
    customFields: jsonb('custom_fields').$type<Record<string, string>>().default({}),
    isActive: boolean('is_active').default(true).notNull(),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    index('products_biz_idx').on(t.businessId),
    index('products_barcode_idx').on(t.businessId, t.barcode),
    uniqueIndex('products_biz_sku_uidx').on(t.businessId, t.sku),
  ]
);

export const inventories = pgTable(
  'inventories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    warehouseId: uuid('warehouse_id')
      .references(() => warehouses.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    quantity: integer('quantity').default(0).notNull(),
    reservedQuantity: integer('reserved_quantity').default(0).notNull(),
    batchNumber: text('batch_number'),
    expiryDate: text('expiry_date'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('inventories_wh_prod_uidx').on(t.warehouseId, t.productId),
    index('inventories_biz_idx').on(t.businessId),
  ]
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    warehouseId: uuid('warehouse_id')
      .references(() => warehouses.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    movementType: text('movement_type').notNull(),
    quantityDelta: integer('quantity_delta').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    unit: text('unit').default('pcs').notNull(),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    notes: text('notes'),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('stock_movements_biz_idx').on(t.businessId, t.createdAt)]
);

export const stockTransfers = pgTable(
  'stock_transfers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    transferNumber: text('transfer_number').notNull(),
    fromWarehouseId: uuid('from_warehouse_id')
      .references(() => warehouses.id)
      .notNull(),
    toWarehouseId: uuid('to_warehouse_id')
      .references(() => warehouses.id)
      .notNull(),
    status: text('status').default('completed').notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('stock_transfers_biz_idx').on(t.businessId)]
);

export const stockTransferItems = pgTable('stock_transfer_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  transferId: uuid('transfer_id')
    .references(() => stockTransfers.id, { onDelete: 'cascade' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id)
    .notNull(),
  quantity: integer('quantity').notNull(),
});

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    customerGroup: text('customer_group').default('Umum').notNull(),
    loyaltyPoints: integer('loyalty_points').default(0).notNull(),
    creditLimit: bigint('credit_limit', { mode: 'number' }).default(0).notNull(),
    receivableBalance: bigint('receivable_balance', { mode: 'number' }).default(0).notNull(),
    discountPercent: integer('discount_percent').default(0).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('customers_biz_idx').on(t.businessId)]
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    contactPerson: text('contact_person'),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    payableBalance: bigint('payable_balance', { mode: 'number' }).default(0).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('suppliers_biz_idx').on(t.businessId)]
);

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
  },
  (t) => [index('payment_methods_biz_idx').on(t.businessId)]
);

export const cashSessions = pgTable(
  'cash_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    cashierId: uuid('cashier_id')
      .references(() => users.id)
      .notNull(),
    openingBalance: bigint('opening_balance', { mode: 'number' }).notNull(),
    expectedClosingBalance: bigint('expected_closing_balance', { mode: 'number' }).default(0).notNull(),
    actualClosingBalance: bigint('actual_closing_balance', { mode: 'number' }),
    discrepancy: bigint('discrepancy', { mode: 'number' }),
    status: text('status').default('open').notNull(),
    notes: text('notes'),
    openedAt: timestamp('opened_at').defaultNow().notNull(),
    closedAt: timestamp('closed_at'),
  },
  (t) => [index('cash_sessions_biz_idx').on(t.businessId, t.status)]
);

export const cashMovements = pgTable(
  'cash_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: uuid('session_id')
      .references(() => cashSessions.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    description: text('description'),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('cash_movements_session_idx').on(t.sessionId)]
);

export const sales = pgTable(
  'sales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id)
      .notNull(),
    warehouseId: uuid('warehouse_id')
      .references(() => warehouses.id)
      .notNull(),
    cashSessionId: uuid('cash_session_id').references(() => cashSessions.id, { onDelete: 'set null' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    cashierId: uuid('cashier_id')
      .references(() => users.id)
      .notNull(),
    transactionNumber: text('transaction_number').notNull(),
    idempotencyKey: text('idempotency_key'),
    orderType: text('order_type').default('retail').notNull(),
    subtotal: bigint('subtotal', { mode: 'number' }).notNull(),
    discountTotal: bigint('discount_total', { mode: 'number' }).default(0).notNull(),
    taxTotal: bigint('tax_total', { mode: 'number' }).default(0).notNull(),
    grandTotal: bigint('grand_total', { mode: 'number' }).notNull(),
    paidTotal: bigint('paid_total', { mode: 'number' }).notNull(),
    changeTotal: bigint('change_total', { mode: 'number' }).default(0).notNull(),
    costTotal: bigint('cost_total', { mode: 'number' }).default(0).notNull(),
    status: text('status').default('completed').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('sales_biz_trx_uidx').on(t.businessId, t.transactionNumber),
    index('sales_biz_created_idx').on(t.businessId, t.createdAt),
    index('sales_idempotency_idx').on(t.businessId, t.idempotencyKey),
  ]
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleId: uuid('sale_id')
      .references(() => sales.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    productName: text('product_name').notNull(),
    sku: text('sku'),
    quantity: integer('quantity').notNull(),
    unit: text('unit').default('pcs').notNull(),
    unitPrice: bigint('unit_price', { mode: 'number' }).notNull(),
    unitCost: bigint('unit_cost', { mode: 'number' }).default(0).notNull(),
    discountAmount: bigint('discount_amount', { mode: 'number' }).default(0).notNull(),
    lineTotal: bigint('line_total', { mode: 'number' }).notNull(),
    notes: text('notes'),
  },
  (t) => [index('sale_items_sale_idx').on(t.saleId)]
);

export const salePayments = pgTable(
  'sale_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleId: uuid('sale_id')
      .references(() => sales.id, { onDelete: 'cascade' })
      .notNull(),
    paymentMethodName: text('payment_method_name').notNull(),
    paymentType: text('payment_type').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    reference: text('reference'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('sale_payments_sale_idx').on(t.saleId)]
);

export const heldTransactions = pgTable(
  'held_transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    cashierId: uuid('cashier_id')
      .references(() => users.id)
      .notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    label: text('label').notNull(),
    cartPayload: jsonb('cart_payload').$type<Record<string, unknown>>().notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('held_transactions_biz_idx').on(t.businessId)]
);

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    saleId: uuid('sale_id')
      .references(() => sales.id)
      .notNull(),
    refundNumber: text('refund_number').notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    reason: text('reason').notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('refunds_biz_idx').on(t.businessId)]
);

export const purchases = pgTable(
  'purchases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id)
      .notNull(),
    warehouseId: uuid('warehouse_id')
      .references(() => warehouses.id)
      .notNull(),
    supplierId: uuid('supplier_id')
      .references(() => suppliers.id)
      .notNull(),
    purchaseNumber: text('purchase_number').notNull(),
    status: text('status').default('ordered').notNull(),
    subtotal: bigint('subtotal', { mode: 'number' }).notNull(),
    discountTotal: bigint('discount_total', { mode: 'number' }).default(0).notNull(),
    taxTotal: bigint('tax_total', { mode: 'number' }).default(0).notNull(),
    grandTotal: bigint('grand_total', { mode: 'number' }).notNull(),
    paidTotal: bigint('paid_total', { mode: 'number' }).default(0).notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    receivedAt: timestamp('received_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('purchases_biz_idx').on(t.businessId)]
);

export const purchaseItems = pgTable('purchase_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  purchaseId: uuid('purchase_id')
    .references(() => purchases.id, { onDelete: 'cascade' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id)
    .notNull(),
  productName: text('product_name').notNull(),
  quantityOrdered: integer('quantity_ordered').notNull(),
  quantityReceived: integer('quantity_received').default(0).notNull(),
  unitCost: bigint('unit_cost', { mode: 'number' }).notNull(),
  lineTotal: bigint('line_total', { mode: 'number' }).notNull(),
});

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    category: text('category').notNull(),
    description: text('description').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').default('Tunai').notNull(),
    expenseDate: text('expense_date').notNull(),
    isRecurring: boolean('is_recurring').default(false).notNull(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('expenses_biz_idx').on(t.businessId)]
);

export const receivables = pgTable(
  'receivables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: uuid('customer_id')
      .references(() => customers.id)
      .notNull(),
    saleId: uuid('sale_id')
      .references(() => sales.id)
      .notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    paidAmount: bigint('paid_amount', { mode: 'number' }).default(0).notNull(),
    dueDate: text('due_date'),
    status: text('status').default('unpaid').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('receivables_biz_idx').on(t.businessId)]
);

export const receivablePayments = pgTable('receivable_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  receivableId: uuid('receivable_id')
    .references(() => receivables.id, { onDelete: 'cascade' })
    .notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  paymentMethod: text('payment_method').notNull(),
  notes: text('notes'),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payables = pgTable(
  'payables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    supplierId: uuid('supplier_id')
      .references(() => suppliers.id)
      .notNull(),
    purchaseId: uuid('purchase_id')
      .references(() => purchases.id)
      .notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    paidAmount: bigint('paid_amount', { mode: 'number' }).default(0).notNull(),
    dueDate: text('due_date'),
    status: text('status').default('unpaid').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('payables_biz_idx').on(t.businessId)]
);

export const payablePayments = pgTable('payable_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  payableId: uuid('payable_id')
    .references(() => payables.id, { onDelete: 'cascade' })
    .notNull(),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  paymentMethod: text('payment_method').notNull(),
  notes: text('notes'),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id').references(() => businesses.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id'),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorName: text('actor_name'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('audit_logs_biz_idx').on(t.businessId, t.createdAt)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('notifications_biz_idx').on(t.businessId)]
);

// Business-specific operational modules
export const restaurantTables = pgTable(
  'restaurant_tables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    tableNumber: text('table_number').notNull(),
    capacity: integer('capacity').default(4).notNull(),
    area: text('area').default('Utama').notNull(),
    status: text('status').default('available').notNull(),
    currentOrderId: uuid('current_order_id'),
  },
  (t) => [index('restaurant_tables_biz_idx').on(t.businessId)]
);

export const kitchenOrders = pgTable(
  'kitchen_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    tableId: uuid('table_id').references(() => restaurantTables.id, { onDelete: 'set null' }),
    orderNumber: text('order_number').notNull(),
    orderType: text('order_type').default('dine_in').notNull(),
    customerName: text('customer_name'),
    items: jsonb('items').$type<Array<{ name: string; qty: number; price: number; modifiers?: string; notes?: string }>>().default([]).notNull(),
    status: text('status').default('baru').notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).default(0).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('kitchen_orders_biz_idx').on(t.businessId)]
);

export const serviceBookings = pgTable(
  'service_bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    employeeId: uuid('employee_id').references(() => employees.id, { onDelete: 'set null' }),
    serviceName: text('service_name').notNull(),
    durationMinutes: integer('duration_minutes').default(45).notNull(),
    price: bigint('price', { mode: 'number' }).default(0).notNull(),
    scheduledAt: text('scheduled_at').notNull(),
    status: text('status').default('menunggu').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('service_bookings_biz_idx').on(t.businessId)]
);

export const laundryOrders = pgTable(
  'laundry_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    orderNumber: text('order_number').notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone'),
    serviceType: text('service_type').notNull(),
    isExpress: boolean('is_express').default(false).notNull(),
    weightKg: text('weight_kg').default('0').notNull(),
    itemCount: integer('item_count').default(0).notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    paymentStatus: text('payment_status').default('belum_lunas').notNull(),
    status: text('status').default('diterima').notNull(),
    estimatedDone: text('estimated_done'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('laundry_orders_biz_idx').on(t.businessId)]
);

export const workshopOrders = pgTable(
  'workshop_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    orderNumber: text('order_number').notNull(),
    plateNumber: text('plate_number').notNull(),
    vehicleBrand: text('vehicle_brand').notNull(),
    vehicleModel: text('vehicle_model').notNull(),
    customerName: text('customer_name').notNull(),
    mechanicName: text('mechanic_name'),
    laborFee: bigint('labor_fee', { mode: 'number' }).default(0).notNull(),
    partsCost: bigint('parts_cost', { mode: 'number' }).default(0).notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).default(0).notNull(),
    checklist: jsonb('checklist').$type<Array<{ task: string; done: boolean }>>().default([]),
    warrantyDays: integer('warranty_days').default(7).notNull(),
    status: text('status').default('antri').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('workshop_orders_biz_idx').on(t.businessId)]
);

export const rentalItems = pgTable(
  'rental_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category'),
    dailyRate: bigint('daily_rate', { mode: 'number' }).notNull(),
    depositAmount: bigint('deposit_amount', { mode: 'number' }).default(0).notNull(),
    status: text('status').default('tersedia').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('rental_items_biz_idx').on(t.businessId)]
);

export const rentalContracts = pgTable(
  'rental_contracts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    rentalItemId: uuid('rental_item_id')
      .references(() => rentalItems.id, { onDelete: 'cascade' })
      .notNull(),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone'),
    startDate: text('start_date').notNull(),
    dueDate: text('due_date').notNull(),
    returnedAt: text('returned_at'),
    depositPaid: bigint('deposit_paid', { mode: 'number' }).default(0).notNull(),
    rentalFee: bigint('rental_fee', { mode: 'number' }).notNull(),
    lateFee: bigint('late_fee', { mode: 'number' }).default(0).notNull(),
    damageFee: bigint('damage_fee', { mode: 'number' }).default(0).notNull(),
    status: text('status').default('aktif').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('rental_contracts_biz_idx').on(t.businessId)]
);

export const gamingConsoles = pgTable(
  'gaming_consoles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    consoleName: text('console_name').notNull(),
    consoleType: text('console_type').default('PS5').notNull(),
    roomName: text('room_name').default('Reguler').notNull(),
    hourlyRate: bigint('hourly_rate', { mode: 'number' }).notNull(),
    status: text('status').default('tersedia').notNull(),
    activeSessionId: uuid('active_session_id'),
  },
  (t) => [index('gaming_consoles_biz_idx').on(t.businessId)]
);

export const gamingSessions = pgTable(
  'gaming_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    consoleId: uuid('console_id')
      .references(() => gamingConsoles.id, { onDelete: 'cascade' })
      .notNull(),
    customerName: text('customer_name').default('Tamu').notNull(),
    startedAt: timestamp('started_at').notNull(),
    pausedAt: timestamp('paused_at'),
    accumulatedPausedSeconds: integer('accumulated_paused_seconds').default(0).notNull(),
    endedAt: timestamp('ended_at'),
    packageMinutes: integer('package_minutes'),
    hourlyRate: bigint('hourly_rate', { mode: 'number' }).notNull(),
    snackTotal: bigint('snack_total', { mode: 'number' }).default(0).notNull(),
    totalBill: bigint('total_bill', { mode: 'number' }).default(0).notNull(),
    status: text('status').default('active').notNull(),
  },
  (t) => [index('gaming_sessions_biz_idx').on(t.businessId)]
);

export const hotelRooms = pgTable(
  'hotel_rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    branchId: uuid('branch_id')
      .references(() => branches.id, { onDelete: 'cascade' })
      .notNull(),
    roomNumber: text('room_number').notNull(),
    roomType: text('room_type').notNull(),
    nightlyRate: bigint('nightly_rate', { mode: 'number' }).notNull(),
    status: text('status').default('tersedia').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('hotel_rooms_biz_idx').on(t.businessId)]
);

export const hotelBookings = pgTable(
  'hotel_bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    businessId: uuid('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    roomId: uuid('room_id')
      .references(() => hotelRooms.id, { onDelete: 'cascade' })
      .notNull(),
    guestName: text('guest_name').notNull(),
    guestPhone: text('guest_phone'),
    checkInDate: text('check_in_date').notNull(),
    checkOutDate: text('check_out_date').notNull(),
    nights: integer('nights').default(1).notNull(),
    deposit: bigint('deposit', { mode: 'number' }).default(0).notNull(),
    additionalCharges: bigint('additional_charges', { mode: 'number' }).default(0).notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    status: text('status').default('dipesan').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('hotel_bookings_biz_idx').on(t.businessId)]
);
