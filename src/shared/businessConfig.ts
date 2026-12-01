export interface BusinessTypeDef {
  id: string;
  label: string;
  category: string;
  description: string;
  defaultModules: string[];
  workflowLabel: string;
}

export interface ModuleDef {
  key: string;
  label: string;
  category: 'inti' | 'operasional' | 'industri';
  description: string;
  icon: string;
}

export interface PermissionDef {
  key: string;
  label: string;
}

export interface PermissionGroupDef {
  group: string;
  label: string;
  permissions: PermissionDef[];
}

export const MODULES_CATALOG: ModuleDef[] = [
  { key: 'pos', label: 'Kasir (POS)', category: 'inti', description: 'Transaksi cepat, barcode, diskon, pembayaran, dan struk.', icon: 'point_of_sale' },
  { key: 'transactions', label: 'Transaksi', category: 'inti', description: 'Riwayat penjualan, detail, pengembalian, dan pembatalan.', icon: 'receipt_long' },
  { key: 'products', label: 'Produk & Jasa', category: 'inti', description: 'Katalog produk, varian, kategori, barcode, dan harga bertingkat.', icon: 'inventory_2' },
  { key: 'inventory', label: 'Stok Barang', category: 'inti', description: 'Buku besar stok, penyesuaian, opname, dan transfer gudang.', icon: 'warehouse' },
  { key: 'purchases', label: 'Pembelian', category: 'operasional', description: 'Purchase order, penerimaan barang, dan hutang pemasok.', icon: 'shopping_bag' },
  { key: 'customers', label: 'Pelanggan', category: 'operasional', description: 'CRM pelanggan, poin loyalitas, limit kredit, dan riwayat.', icon: 'group' },
  { key: 'suppliers', label: 'Pemasok', category: 'operasional', description: 'Data pemasok, kontak, riwayat pembelian, dan saldo hutang.', icon: 'local_shipping' },
  { key: 'finance', label: 'Keuangan & Kas', category: 'operasional', description: 'Shift kasir, pengeluaran, piutang, dan hutang usaha.', icon: 'account_balance_wallet' },
  { key: 'reports', label: 'Laporan', category: 'operasional', description: 'Laporan penjualan, laba, stok, kas, dan ekspor CSV.', icon: 'bar_chart' },
  { key: 'employees', label: 'Pegawai', category: 'operasional', description: 'Profil pegawai, penugasan cabang, dan komisi.', icon: 'badge' },
  { key: 'users', label: 'Manajemen Pengguna', category: 'operasional', description: 'Akun pengguna, peran, matriks izin, akses cabang, dan log audit.', icon: 'admin_panel_settings' },
  { key: 'restaurant', label: 'Restoran & Kafe (KDS)', category: 'industri', description: 'Manajemen meja, pesanan dapur/bar, dan status sajian.', icon: 'restaurant' },
  { key: 'booking', label: 'Antrian & Booking Jasa', category: 'industri', description: 'Jadwal booking, antrian walk-in, dan komisi kapster/staf.', icon: 'event_available' },
  { key: 'laundry', label: 'Operasional Laundry', category: 'industri', description: 'Order kiloan/satuan, layanan kilat, dan pelacakan status cucian.', icon: 'local_laundry_service' },
  { key: 'workshop', label: 'Servis Bengkel', category: 'industri', description: 'Data kendaraan, nopol, mekanik, suku cadang, dan garansi.', icon: 'build' },
  { key: 'rental', label: 'Rental & Sewa', category: 'industri', description: 'Ketersediaan unit, kontrak sewa, deposit, dan denda keterlambatan.', icon: 'key' },
  { key: 'gaming', label: 'Game Center & Billing', category: 'industri', description: 'Manajemen konsol, timer real-time server, dan tagihan paket.', icon: 'sports_esports' },
  { key: 'hotel', label: 'Hotel & Penginapan', category: 'industri', description: 'Status kamar, reservasi, check-in, check-out, dan biaya tambahan.', icon: 'hotel' },
  { key: 'wholesale', label: 'Grosir & Distributor', category: 'industri', description: 'Harga grosir bertingkat, minimal pembelian, dan agen.', icon: 'pallet' },
];

const CORE_DEFAULT = ['pos', 'transactions', 'products', 'inventory', 'purchases', 'customers', 'suppliers', 'finance', 'reports', 'employees', 'users'];

export const BUSINESS_TYPES: BusinessTypeDef[] = [
  { id: 'retail', label: 'Toko Retail', category: 'Ritel & Perdagangan', description: 'Penjualan eceran modern dengan barcode dan stok multi-gudang.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Kasir Cepat & Stok' },
  { id: 'kelontong', label: 'Toko Kelontong', category: 'Ritel & Perdagangan', description: 'Usaha sembako harian dengan satuan eceran dan grosir.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Kasir Harian & Hutang' },
  { id: 'minimarket', label: 'Minimarket', category: 'Ritel & Perdagangan', description: 'Ritel cepat dengan pemindai barcode dan kontrol shift kasir.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Barcode & Shift Kasir' },
  { id: 'grosir', label: 'Grosir', category: 'Ritel & Perdagangan', description: 'Penjualan partai besar dengan harga bertingkat dan piutang.', defaultModules: [...CORE_DEFAULT, 'wholesale'], workflowLabel: 'Harga Grosir & Piutang' },
  { id: 'distributor', label: 'Distributor', category: 'Ritel & Perdagangan', description: 'Distribusi multi-gudang, pemasok, dan manajemen kredit pelanggan.', defaultModules: [...CORE_DEFAULT, 'wholesale'], workflowLabel: 'Multi-Gudang & Distribusi' },
  { id: 'fashion', label: 'Toko Fashion', category: 'Ritel & Perdagangan', description: 'Produk pakaian dengan varian ukuran dan warna.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Varian Ukuran & Warna' },
  { id: 'elektronik', label: 'Toko Elektronik', category: 'Ritel & Perdagangan', description: 'Penjualan gadget dan elektronik dengan nomor seri dan garansi.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'SKU & Garansi Produk' },
  { id: 'bangunan', label: 'Toko Bangunan', category: 'Ritel & Perdagangan', description: 'Material bangunan dengan satuan beragam dan kredit proyek.', defaultModules: [...CORE_DEFAULT, 'wholesale'], workflowLabel: 'Satuan Material & Kredit' },
  { id: 'apotek', label: 'Apotek', category: 'Ritel & Perdagangan', description: 'Obat dan alat kesehatan dengan pelacakan batch dan kadaluarsa.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Kontrol Batch & Kadaluarsa' },
  { id: 'restoran', label: 'Restoran', category: 'Kuliner & F&B', description: 'Meja makan, pesanan dine-in/takeaway, dan layar dapur (KDS).', defaultModules: [...CORE_DEFAULT, 'restaurant'], workflowLabel: 'Meja & Layar Dapur' },
  { id: 'cafe', label: 'Cafe', category: 'Kuliner & F&B', description: 'Menu minuman, modifier ukuran/gula/es, dan tampilan bar.', defaultModules: [...CORE_DEFAULT, 'restaurant'], workflowLabel: 'Bar Display & Modifier' },
  { id: 'coffee_shop', label: 'Coffee Shop', category: 'Kuliner & F&B', description: 'Kedai kopi cepat dengan antrian pesanan dan kustomisasi rasa.', defaultModules: [...CORE_DEFAULT, 'restaurant'], workflowLabel: 'Order Cepat & Modifier' },
  { id: 'bakery', label: 'Bakery & Roti', category: 'Kuliner & F&B', description: 'Penjualan roti segar harian, stok bahan baku, dan pesanan.', defaultModules: [...CORE_DEFAULT, 'restaurant'], workflowLabel: 'Stok Harian & Etalase' },
  { id: 'makanan', label: 'Bisnis Makanan', category: 'Kuliner & F&B', description: 'Usaha kuliner umum, katering, dan pesan antar.', defaultModules: [...CORE_DEFAULT, 'restaurant'], workflowLabel: 'Order Makanan & Takeaway' },
  { id: 'barbershop', label: 'Barbershop', category: 'Jasa & Perawatan', description: 'Layanan potong rambut, antrian walk-in, booking, dan komisi kapster.', defaultModules: [...CORE_DEFAULT, 'booking'], workflowLabel: 'Antrian & Komisi Kapster' },
  { id: 'salon', label: 'Salon Kecantikan', category: 'Jasa & Perawatan', description: 'Booking perawatan, penjadwalan terapis, dan produk kecantikan.', defaultModules: [...CORE_DEFAULT, 'booking'], workflowLabel: 'Booking & Jadwal Terapis' },
  { id: 'laundry', label: 'Laundry', category: 'Jasa & Perawatan', description: 'Order kiloan/satuan, layanan ekspres, dan status pencucian.', defaultModules: [...CORE_DEFAULT, 'laundry'], workflowLabel: 'Order & Status Cucian' },
  { id: 'bengkel_motor', label: 'Bengkel Motor', category: 'Otomotif & Bengkel', description: 'Servis motor, plat nomor, daftar mekanik, dan suku cadang.', defaultModules: [...CORE_DEFAULT, 'workshop'], workflowLabel: 'Order Servis & Suku Cadang' },
  { id: 'bengkel_mobil', label: 'Bengkel Mobil', category: 'Otomotif & Bengkel', description: 'Perawatan mobil, checklist pemeriksaan, biaya jasa, dan garansi.', defaultModules: [...CORE_DEFAULT, 'workshop'], workflowLabel: 'Checklist Servis & Garansi' },
  { id: 'rental_barang', label: 'Rental Barang', category: 'Sewa & Hiburan', description: 'Sewa perlengkapan kamera, tenda, atau alat dengan deposit.', defaultModules: [...CORE_DEFAULT, 'rental'], workflowLabel: 'Kontrak Sewa & Deposit' },
  { id: 'rental_kendaraan', label: 'Rental Kendaraan', category: 'Sewa & Hiburan', description: 'Sewa mobil/motor harian dengan jadwal ketersediaan dan denda.', defaultModules: [...CORE_DEFAULT, 'rental'], workflowLabel: 'Jadwal Unit & Denda' },
  { id: 'game_center', label: 'PlayStation Game Center', category: 'Sewa & Hiburan', description: 'Billing konsol PS4/PS5 dengan timer real-time dan penjualan snack.', defaultModules: [...CORE_DEFAULT, 'gaming'], workflowLabel: 'Timer Konsol & Billing' },
  { id: 'hotel', label: 'Hotel', category: 'Akomodasi & Khusus', description: 'Manajemen kamar, reservasi, check-in/out, dan biaya tambahan.', defaultModules: [...CORE_DEFAULT, 'hotel'], workflowLabel: 'Kamar & Check-In/Out' },
  { id: 'penginapan', label: 'Penginapan / Homestay', category: 'Akomodasi & Khusus', description: 'Sewa kamar harian/mingguan, deposit tamu, dan invoice.', defaultModules: [...CORE_DEFAULT, 'hotel'], workflowLabel: 'Booking Kamar & Tamu' },
  { id: 'pet_shop', label: 'Pet Shop', category: 'Akomodasi & Khusus', description: 'Pakan hewan, aksesoris, serta layanan grooming terintegrasi.', defaultModules: [...CORE_DEFAULT, 'booking'], workflowLabel: 'Produk Hewan & Grooming' },
  { id: 'furniture', label: 'Toko Furniture', category: 'Akomodasi & Khusus', description: 'Penjualan mebel, pembayaran cicilan/DP, dan pengiriman gudang.', defaultModules: [...CORE_DEFAULT, 'wholesale'], workflowLabel: 'Piutang & Multi-Gudang' },
  { id: 'jasa', label: 'Bisnis Jasa', category: 'Jasa & Perawatan', description: 'Layanan jasa profesional dengan booking dan penagihan.', defaultModules: [...CORE_DEFAULT, 'booking'], workflowLabel: 'Katalog Jasa & Booking' },
  { id: 'online_seller', label: 'Online Seller', category: 'Ritel & Perdagangan', description: 'Manajemen stok terpusat, pemasok, dan pengiriman pesanan.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Stok Gudang & Pesanan' },
  { id: 'custom', label: 'Bisnis Custom', category: 'Akomodasi & Khusus', description: 'Konfigurasi bebas modul dan field khusus sesuai alur usaha Anda.', defaultModules: [...CORE_DEFAULT], workflowLabel: 'Alur Kerja Kustom' },
];

export const PERMISSION_GROUPS: PermissionGroupDef[] = [
  {
    group: 'pos',
    label: 'Kasir (POS)',
    permissions: [
      { key: 'pos.view', label: 'Akses Layar Kasir' },
      { key: 'pos.create', label: 'Buat Transaksi Penjualan' },
      { key: 'pos.change_price', label: 'Ubah Harga Saat Transaksi' },
      { key: 'pos.discount', label: 'Berikan Diskon' },
      { key: 'pos.hold', label: 'Tunda & Lanjutkan Transaksi' },
      { key: 'pos.refund', label: 'Proses Pengembalian (Refund)' },
      { key: 'pos.void', label: 'Batalkan Transaksi (Void)' },
    ],
  },
  {
    group: 'transactions',
    label: 'Riwayat Transaksi',
    permissions: [
      { key: 'transactions.view', label: 'Lihat Riwayat Transaksi' },
      { key: 'transactions.export', label: 'Ekspor Data Transaksi' },
    ],
  },
  {
    group: 'products',
    label: 'Produk & Katalog',
    permissions: [
      { key: 'products.view', label: 'Lihat Daftar Produk' },
      { key: 'products.create', label: 'Tambah Produk Baru' },
      { key: 'products.update', label: 'Ubah Data Produk' },
      { key: 'products.delete', label: 'Arsipkan / Hapus Produk' },
      { key: 'products.view_cost', label: 'Lihat Harga Modal (HPP)' },
    ],
  },
  {
    group: 'inventory',
    label: 'Stok Barang & Gudang',
    permissions: [
      { key: 'inventory.view', label: 'Lihat Saldo & Riwayat Stok' },
      { key: 'inventory.adjust', label: 'Penyesuaian Stok' },
      { key: 'inventory.opname', label: 'Stock Opname' },
      { key: 'inventory.transfer', label: 'Transfer Antar Gudang' },
      { key: 'inventory.valuation', label: 'Lihat Valuasi Nilai Stok' },
    ],
  },
  {
    group: 'purchases',
    label: 'Pembelian & Pemasok',
    permissions: [
      { key: 'purchases.view', label: 'Lihat Purchase Order' },
      { key: 'purchases.create', label: 'Buat Purchase Order' },
      { key: 'purchases.receive', label: 'Terima Barang (Goods Receiving)' },
      { key: 'suppliers.view', label: 'Lihat Data Pemasok' },
      { key: 'suppliers.manage', label: 'Kelola Data Pemasok' },
    ],
  },
  {
    group: 'customers',
    label: 'Pelanggan (CRM)',
    permissions: [
      { key: 'customers.view', label: 'Lihat Data Pelanggan' },
      { key: 'customers.manage', label: 'Tambah & Ubah Pelanggan' },
    ],
  },
  {
    group: 'finance',
    label: 'Keuangan, Kas, Piutang & Hutang',
    permissions: [
      { key: 'finance.view_cash', label: 'Lihat Shift & Kasir' },
      { key: 'finance.manage_cash', label: 'Buka/Tutup Shift & Kas Masuk/Keluar' },
      { key: 'finance.view_expenses', label: 'Lihat Pengeluaran' },
      { key: 'finance.manage_expenses', label: 'Catat & Kelola Pengeluaran' },
      { key: 'finance.view_receivables', label: 'Lihat Piutang Pelanggan' },
      { key: 'finance.manage_receivables', label: 'Terima Pembayaran Piutang' },
      { key: 'finance.view_payables', label: 'Lihat Hutang Pemasok' },
      { key: 'finance.manage_payables', label: 'Bayar Hutang Pemasok' },
    ],
  },
  {
    group: 'reports',
    label: 'Laporan & Analitik',
    permissions: [
      { key: 'reports.view_sales', label: 'Lihat Laporan Penjualan' },
      { key: 'reports.view_profit', label: 'Lihat Laporan Laba Kotor & Bersih' },
      { key: 'reports.view_finance', label: 'Lihat Laporan Keuangan & Kas' },
      { key: 'reports.export', label: 'Unduh / Ekspor Laporan' },
    ],
  },
  {
    group: 'users',
    label: 'Pegawai, Pengguna & Keamanan',
    permissions: [
      { key: 'employees.view', label: 'Lihat Data Pegawai' },
      { key: 'employees.manage', label: 'Kelola Pegawai' },
      { key: 'users.view', label: 'Lihat Daftar Pengguna' },
      { key: 'users.create', label: 'Tambah / Undang Pengguna' },
      { key: 'users.update', label: 'Ubah Akses & Peran Pengguna' },
      { key: 'users.deactivate', label: 'Nonaktifkan / Cabut Sesi Pengguna' },
      { key: 'users.manage_roles', label: 'Buat & Atur Peran Kustom' },
    ],
  },
  {
    group: 'settings',
    label: 'Pengaturan Usaha & Cabang',
    permissions: [
      { key: 'settings.view', label: 'Lihat Pengaturan Usaha' },
      { key: 'settings.manage', label: 'Ubah Profil, Pajak & Struk' },
      { key: 'settings.modules', label: 'Aktifkan / Nonaktifkan Modul Usaha' },
      { key: 'settings.branches', label: 'Kelola Cabang & Gudang' },
    ],
  },
];

export const ALL_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));

export const DEFAULT_ROLE_TEMPLATES: Record<string, { name: string; description: string; isProtectedOwner?: boolean; permissions: string[] }> = {
  owner: {
    name: 'Owner',
    description: 'Pemilik akun usaha dengan kendali penuh yang dilindungi.',
    isProtectedOwner: true,
    permissions: ALL_PERMISSIONS,
  },
  admin: {
    name: 'Admin',
    description: 'Admin operasional harian sesuai batas izin dari Owner.',
    permissions: ALL_PERMISSIONS.filter((p) => p !== 'users.manage_roles' && p !== 'settings.modules'),
  },
  manager: {
    name: 'Manajer',
    description: 'Mengelola operasional kasir, stok, pembelian, dan laporan penjualan.',
    permissions: [
      'pos.view', 'pos.create', 'pos.discount', 'pos.hold', 'pos.refund',
      'transactions.view', 'transactions.export',
      'products.view', 'products.create', 'products.update', 'products.view_cost',
      'inventory.view', 'inventory.adjust', 'inventory.opname', 'inventory.transfer', 'inventory.valuation',
      'purchases.view', 'purchases.create', 'purchases.receive',
      'suppliers.view', 'suppliers.manage',
      'customers.view', 'customers.manage',
      'finance.view_cash', 'finance.manage_cash', 'finance.view_expenses', 'finance.manage_expenses',
      'finance.view_receivables', 'finance.manage_receivables', 'finance.view_payables',
      'reports.view_sales', 'reports.view_profit', 'reports.export',
      'employees.view',
    ],
  },
  cashier: {
    name: 'Kasir',
    description: 'Akses terbatas untuk transaksi kasir, shift, produk, dan pelanggan.',
    permissions: [
      'pos.view', 'pos.create', 'pos.hold',
      'transactions.view',
      'products.view',
      'inventory.view',
      'customers.view', 'customers.manage',
      'finance.view_cash', 'finance.manage_cash',
    ],
  },
  staff: {
    name: 'Pegawai',
    description: 'Staf operasional dengan akses produk dan inventori dasar.',
    permissions: [
      'products.view',
      'inventory.view', 'inventory.adjust',
      'customers.view',
    ],
  },
};

export function getBusinessTypeMeta(typeId: string): BusinessTypeDef {
  return BUSINESS_TYPES.find((t) => t.id === typeId) || BUSINESS_TYPES[0];
}
