import { db } from '../../db/index.ts';
import {
  customers,
  expenses,
  gamingConsoles,
  hotelRooms,
  inventories,
  laundryOrders,
  productCategories,
  products,
  rentalItems,
  restaurantTables,
  saleItems,
  salePayments,
  sales,
  serviceBookings,
  stockMovements,
  suppliers,
  workshopOrders,
} from '../../db/schema.ts';
import { createBusinessWithDefaults } from './businessService.ts';
import { todayIsoJakarta } from '../../shared/format.ts';

export async function createDemoBusinessForUser(params: {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  businessType?: string;
  name?: string;
}) {
  const bType = params.businessType || 'minimarket';
  const bizName =
    params.name ||
    (bType === 'restoran' || bType === 'cafe'
      ? 'Kopi & Dapur Nusantara'
      : bType === 'laundry'
      ? 'Kilat Bersih Laundry'
      : bType === 'bengkel_motor'
      ? 'Bengkel Maju Jaya'
      : bType === 'game_center'
      ? 'Arena PS5 Nusantara'
      : bType === 'hotel'
      ? 'Penginapan Senja Asri'
      : 'Toko Serba Ada Nusantara');

  const { business, branch, warehouse } = await createBusinessWithDefaults({
    ownerId: params.ownerId,
    ownerName: params.ownerName,
    ownerEmail: params.ownerEmail,
    name: bizName,
    businessType: bType,
    address: 'Jl. Jenderal Sudirman No. 48, Jakarta Pusat',
    phone: '021-5550198',
    taxEnabled: bType === 'restoran' || bType === 'cafe',
    taxRate: 11,
  });

  await db.transaction(async (tx) => {
    const isFnB = ['restoran', 'cafe', 'coffee_shop', 'bakery', 'makanan'].includes(bType);

    const [cat1, cat2, cat3] = await tx
      .insert(productCategories)
      .values(
        isFnB
          ? [
              { businessId: business.id, name: 'Minuman Kopi' },
              { businessId: business.id, name: 'Makanan Utama' },
              { businessId: business.id, name: 'Camilan & Roti' },
            ]
          : [
              { businessId: business.id, name: 'Kebutuhan Harian' },
              { businessId: business.id, name: 'Minuman & Makanan' },
              { businessId: business.id, name: 'Perlengkapan Rumah' },
            ]
      )
      .returning();

    const sampleProducts = isFnB
      ? [
          { sku: 'FNB-001', barcode: '8991001001', name: 'Kopi Susu Gula Aren', cat: cat1.id, buy: 8000, sell: 22000, stock: 80, unit: 'cup' },
          { sku: 'FNB-002', barcode: '8991001002', name: 'Americano Dingin', cat: cat1.id, buy: 6000, sell: 18000, stock: 75, unit: 'cup' },
          { sku: 'FNB-003', barcode: '8991001003', name: 'Nasi Goreng Kampung', cat: cat2.id, buy: 14000, sell: 32000, stock: 45, unit: 'porsi' },
          { sku: 'FNB-004', barcode: '8991001004', name: 'Mie Tek-Tek Spesial', cat: cat2.id, buy: 12000, sell: 28000, stock: 40, unit: 'porsi' },
          { sku: 'FNB-005', barcode: '8991001005', name: 'Croissant Mentega', cat: cat3.id, buy: 9000, sell: 24000, stock: 25, unit: 'pcs' },
          { sku: 'FNB-006', barcode: '8991001006', name: 'Kentang Goreng Renyah', cat: cat3.id, buy: 7500, sell: 19000, stock: 50, unit: 'porsi' },
        ]
      : [
          { sku: 'RTL-001', barcode: '8992001001', name: 'Beras Pandan Wangi 5kg', cat: cat1.id, buy: 62000, sell: 74000, stock: 42, unit: 'sak' },
          { sku: 'RTL-002', barcode: '8992001002', name: 'Minyak Goreng Premium 2L', cat: cat1.id, buy: 31000, sell: 36500, stock: 58, unit: 'pouch' },
          { sku: 'RTL-003', barcode: '8992001003', name: 'Air Mineral 600ml', cat: cat2.id, buy: 2200, sell: 4000, stock: 120, unit: 'botol' },
          { sku: 'RTL-004', barcode: '8992001004', name: 'Teh Hijau Botol 350ml', cat: cat2.id, buy: 3800, sell: 6500, stock: 64, unit: 'botol' },
          { sku: 'RTL-005', barcode: '8992001005', name: 'Sabun Cuci Piring 750ml', cat: cat3.id, buy: 11500, sell: 16000, stock: 4, unit: 'botol' },
          { sku: 'RTL-006', barcode: '8992001006', name: 'Tisu Wajah 250 Lembar', cat: cat3.id, buy: 8500, sell: 12500, stock: 0, unit: 'pack' },
        ];

    const insertedProducts = await tx
      .insert(products)
      .values(
        sampleProducts.map((p) => ({
          businessId: business.id,
          categoryId: p.cat,
          sku: p.sku,
          barcode: p.barcode,
          name: p.name,
          unit: p.unit,
          purchasePrice: p.buy,
          sellingPrice: p.sell,
          wholesalePrice: Math.round(p.sell * 0.9),
          minWholesaleQty: 5,
          minStock: 8,
          trackStock: true,
        }))
      )
      .returning();

    for (let i = 0; i < insertedProducts.length; i++) {
      const prod = insertedProducts[i];
      const qty = sampleProducts[i].stock;
      await tx.insert(inventories).values({
        businessId: business.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        productId: prod.id,
        quantity: qty,
      });
      await tx.insert(stockMovements).values({
        businessId: business.id,
        branchId: branch.id,
        warehouseId: warehouse.id,
        productId: prod.id,
        movementType: 'opening_stock',
        quantityDelta: qty,
        balanceAfter: qty,
        unit: prod.unit,
        referenceType: 'demo_seed',
        notes: 'Stok awal demo',
        actorId: params.ownerId,
      });
    }

    const [cust1, cust2] = await tx
      .insert(customers)
      .values([
        {
          businessId: business.id,
          name: 'Budi Santoso',
          phone: '081234567890',
          email: 'budi.santoso@contoh.id',
          address: 'Jl. Melati No. 12, Jakarta',
          customerGroup: 'Member',
          loyaltyPoints: 120,
          creditLimit: 2000000,
        },
        {
          businessId: business.id,
          name: 'Siti Rahayu',
          phone: '081987654321',
          email: 'siti.rahayu@contoh.id',
          address: 'Jl. Kenanga No. 5, Depok',
          customerGroup: 'Grosir',
          loyaltyPoints: 340,
          creditLimit: 5000000,
        },
      ])
      .returning();

    await tx.insert(suppliers).values([
      {
        businessId: business.id,
        name: 'PT Sumber Makmur Jaya',
        contactPerson: 'Hendra Wijaya',
        phone: '021-88992211',
        email: 'order@sumbermakmur.co.id',
        address: 'Kawasan Industri Pulogadung, Jakarta Timur',
      },
      {
        businessId: business.id,
        name: 'CV Mitra Distribusi Utama',
        contactPerson: 'Rina Kusuma',
        phone: '021-77665544',
        email: 'sales@mitradistribusi.id',
        address: 'Jl. Raya Bogor Km 24, Jakarta',
      },
    ]);

    // Insert 3 realistic historical sales for dashboard charts & reports
    const now = Date.now();
    const demoSalesData = [
      {
        trx: 'TRX-DEMO-001',
        customerId: cust1.id,
        method: 'QRIS',
        type: 'qris',
        items: [
          { prod: insertedProducts[0], qty: 2 },
          { prod: insertedProducts[2], qty: 3 },
        ],
        offsetHours: 1,
      },
      {
        trx: 'TRX-DEMO-002',
        customerId: cust2.id,
        method: 'Tunai',
        type: 'cash',
        items: [
          { prod: insertedProducts[1], qty: 1 },
          { prod: insertedProducts[3], qty: 2 },
        ],
        offsetHours: 3,
      },
      {
        trx: 'TRX-DEMO-003',
        customerId: null,
        method: 'Transfer Bank',
        type: 'bank_transfer',
        items: [{ prod: insertedProducts[0], qty: 4 }],
        offsetHours: 26,
      },
    ];

    for (const ds of demoSalesData) {
      const subtotal = ds.items.reduce((acc, it) => acc + it.prod.sellingPrice * it.qty, 0);
      const costTotal = ds.items.reduce((acc, it) => acc + it.prod.purchasePrice * it.qty, 0);
      const createdAt = new Date(now - ds.offsetHours * 3600_000);
      const [saleRow] = await tx
        .insert(sales)
        .values({
          businessId: business.id,
          branchId: branch.id,
          warehouseId: warehouse.id,
          customerId: ds.customerId,
          cashierId: params.ownerId,
          transactionNumber: ds.trx,
          subtotal,
          grandTotal: subtotal,
          paidTotal: subtotal,
          costTotal,
          status: 'completed',
          createdAt,
          updatedAt: createdAt,
        })
        .returning();

      await tx.insert(saleItems).values(
        ds.items.map((it) => ({
          saleId: saleRow.id,
          productId: it.prod.id,
          productName: it.prod.name,
          sku: it.prod.sku,
          quantity: it.qty,
          unit: it.prod.unit,
          unitPrice: it.prod.sellingPrice,
          unitCost: it.prod.purchasePrice,
          lineTotal: it.prod.sellingPrice * it.qty,
        }))
      );

      await tx.insert(salePayments).values({
        saleId: saleRow.id,
        paymentMethodName: ds.method,
        paymentType: ds.type,
        amount: subtotal,
        createdAt,
      });
    }

    await tx.insert(expenses).values([
      {
        businessId: business.id,
        branchId: branch.id,
        category: 'Listrik & Air',
        description: 'Pembayaran tagihan listrik bulanan',
        amount: 450000,
        paymentMethod: 'Transfer Bank',
        expenseDate: todayIsoJakarta(),
        actorId: params.ownerId,
      },
    ]);

    // Vertical module demo records based on type
    if (isFnB) {
      await tx.insert(restaurantTables).values([
        { businessId: business.id, branchId: branch.id, tableNumber: 'Meja 01', capacity: 4, area: 'Indoor', status: 'available' },
        { businessId: business.id, branchId: branch.id, tableNumber: 'Meja 02', capacity: 2, area: 'Indoor', status: 'available' },
        { businessId: business.id, branchId: branch.id, tableNumber: 'Meja 03', capacity: 6, area: 'Teras', status: 'available' },
      ]);
    } else if (bType === 'laundry') {
      await tx.insert(laundryOrders).values([
        {
          businessId: business.id,
          branchId: branch.id,
          orderNumber: 'LDR-001',
          customerName: 'Andi Pratama',
          customerPhone: '081299887766',
          serviceType: 'Cuci Kering Setrika',
          weightKg: '4.5',
          totalAmount: 36000,
          paymentStatus: 'lunas',
          status: 'dicuci',
          estimatedDone: todayIsoJakarta(),
        },
      ]);
    } else if (bType === 'barbershop' || bType === 'salon' || bType === 'jasa') {
      await tx.insert(serviceBookings).values([
        {
          businessId: business.id,
          branchId: branch.id,
          customerName: 'Rizky Ramadhan',
          serviceName: 'Potong Rambut & Cuci',
          durationMinutes: 45,
          price: 55000,
          scheduledAt: `${todayIsoJakarta()} 14:00`,
          status: 'menunggu',
        },
      ]);
    } else if (bType === 'bengkel_motor' || bType === 'bengkel_mobil') {
      await tx.insert(workshopOrders).values([
        {
          businessId: business.id,
          branchId: branch.id,
          orderNumber: 'SRV-001',
          plateNumber: 'B 4512 KLP',
          vehicleBrand: 'Honda',
          vehicleModel: 'Vario 160',
          customerName: 'Agus Setiawan',
          mechanicName: 'Dedi',
          laborFee: 65000,
          partsCost: 115000,
          totalAmount: 180000,
          status: 'dikerjakan',
        },
      ]);
    } else if (bType === 'game_center') {
      await tx.insert(gamingConsoles).values([
        { businessId: business.id, branchId: branch.id, consoleName: 'PS5-01', consoleType: 'PS5', roomName: 'VIP Room A', hourlyRate: 25000, status: 'tersedia' },
        { businessId: business.id, branchId: branch.id, consoleName: 'PS5-02', consoleType: 'PS5', roomName: 'Reguler', hourlyRate: 18000, status: 'tersedia' },
        { businessId: business.id, branchId: branch.id, consoleName: 'PS4-01', consoleType: 'PS4 Pro', roomName: 'Reguler', hourlyRate: 12000, status: 'tersedia' },
      ]);
    } else if (bType === 'rental_barang' || bType === 'rental_kendaraan') {
      await tx.insert(rentalItems).values([
        { businessId: business.id, branchId: branch.id, code: 'RNT-01', name: 'Unit Sewa Standar 01', category: 'Utama', dailyRate: 150000, depositAmount: 200000, status: 'tersedia' },
      ]);
    } else if (bType === 'hotel' || bType === 'penginapan') {
      await tx.insert(hotelRooms).values([
        { businessId: business.id, branchId: branch.id, roomNumber: '101', roomType: 'Deluxe Queen', nightlyRate: 450000, status: 'tersedia' },
        { businessId: business.id, branchId: branch.id, roomNumber: '102', roomType: 'Standard Twin', nightlyRate: 320000, status: 'tersedia' },
      ]);
    }
  });

  return business;
}
