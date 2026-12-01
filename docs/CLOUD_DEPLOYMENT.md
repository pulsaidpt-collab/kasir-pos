# Panduan Deployment & Backup — Universal POS Indonesia

Aplikasi **Universal POS Indonesia** dirancang untuk berjalan di **Google Cloud Run** dengan database **Google Cloud SQL (PostgreSQL)** dan autentikasi **Firebase Authentication (Google OAuth)**.

## 1. Arsitektur Produksi Google Cloud

- **Compute**: Cloud Run (Node.js 22+, menjalankan `npm run build` lalu `npm run start` (`tsx server.ts`) pada port `3000` atau `PORT` sesuai environment Cloud Run).
- **Database**: Cloud SQL PostgreSQL (region `asia-southeast1`), diakses secara privat melalui Cloud SQL Auth Proxy / Unix socket atau Private IP VPC menggunakan variabel environment `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, dan `SQL_DB_NAME`.
- **Autentikasi**: Firebase Authentication (Google Sign-In). ID Token dikirim via header `Authorization: Bearer <token>` dan diverifikasi di server menggunakan `firebase-admin`.
- **Manajemen Rahasia (Secret Manager)**: Simpan `SQL_PASSWORD` dan `SQL_ADMIN_PASSWORD` di **Google Cloud Secret Manager**, lalu mount sebagai environment variable di Cloud Run. Jangan pernah menyimpan kredensial pada `.env.example` atau kode sumber.
- **Penyimpanan File (Cloud Storage - Opsional)**: Untuk lampiran struk PDF atau foto produk berskala besar, gunakan bucket Cloud Storage privat dengan Signed URL.

## 2. Langkah Deployment ke Cloud Run

1. Bangun aplikasi secara lokal atau via Cloud Build:
   ```bash
   npm ci
   npm run build
   ```
2. Pastikan variabel environment berikut dikonfigurasi pada service Cloud Run:
   - `NODE_ENV=production`
   - `SQL_HOST=/cloudsql/<PROJECT_ID>:<REGION>:<INSTANCE_NAME>` (atau IP privat Cloud SQL)
   - `SQL_USER=<app_db_user>`
   - `SQL_PASSWORD=<dari_secret_manager>`
   - `SQL_DB_NAME=<database_name>`
3. Lampirkan koneksi Cloud SQL pada revisi Cloud Run agar Cloud SQL Auth Proxy aktif otomatis.

## 3. Strategi Backup & Point-in-Time Recovery (PITR)

> Catatan penting: Cadangan otomatis tingkat infrastruktur harus diaktifkan langsung melalui Google Cloud Console pada instance Cloud SQL Anda.

- Aktifkan **Automated daily backups** (retensi minimal 7–30 hari) pada instance Cloud SQL `asia-southeast1`.
- Aktifkan **Point-in-Time Recovery (PITR)** dengan Write-Ahead Log (WAL) archiving untuk pemulihan transaksi hingga ke detik sebelum insiden.
- Lakukan ekspor berkala (`pg_dump` terenkripsi ke Cloud Storage bucket dengan Versioning) sebelum melakukan migrasi skema besar.

## 4. Mode Offline & Idempotensi Kasir

- Setiap permintaan checkout ke `POST /api/businesses/:businessId/pos/checkout` mendukung `idempotencyKey` (disimpan dengan unique index `(business_id, idempotency_key)` di tabel `sales`).
- Jika terjadi gangguan koneksi di kasir, antrean transaksi offline di sisi klien dapat mengirim ulang payload dengan `idempotencyKey` yang sama tanpa risiko pengurangan stok ganda atau pencatatan penjualan duplikat.
