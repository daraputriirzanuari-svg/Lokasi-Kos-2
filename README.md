# WebGIS Pemetaan Kos UBB

Aplikasi WebGIS untuk mencari dan memetakan rumah kos di sekitar Universitas Bangka Belitung (UBB), Desa Balunijuk, Kecamatan Merawang. Peta menampilkan lokasi kos, zona keamanan, fasilitas kampus, serta informasi akses dan pengajuan survey.

## Fitur Utama

### Mahasiswa / Pencari Kos

- Menjelajahi kos pada peta interaktif dan mencari berdasarkan nama, kategori, harga, keamanan, ketersediaan kamar, serta jarak ke kampus.
- Melihat rute jalan kaki dari kos ke Gerbang Utama UBB beserta jarak, waktu tempuh, dan kondisi jalan.
- Menyalakan atau mematikan layer titik warung makan, laundry, serta minimarket/ATM di sekitar Balunijuk.
- Menyimpan kos ke favorit dan membandingkan hingga tiga pilihan berdasarkan foto, kategori, harga, jarak, zona keamanan, kamar, dan fasilitas.
- Menghubungi pemilik kos melalui WhatsApp menggunakan nomor telepon pemilik pada data kos.
- Mengajukan survey atau booking kamar, melihat balasan Admin, dan mengirim laporan keamanan.

### Pemilik Kos / Owner

- Mengelola daftar kos milik sendiri dan melihat status verifikasinya.
- Menambahkan atau mengubah informasi kos, titik lokasi, rute akses, foto utama melalui URL, dan galeri foto JPG/PNG/WEBP dengan keterangan.
- Memperbarui jumlah kamar yang tersedia.

### Admin

- Melihat ringkasan statistik kos, kamar tersedia, dan pengajuan survey.
- Memverifikasi atau menolak pendaftaran kos.
- Mengelola zona keamanan dan landmark kampus.
- Memproses pengajuan survey serta mengirim balasan kepada mahasiswa.
- Meninjau laporan kondisi keamanan/penerangan jalan dan mengubah statusnya menjadi **Diproses** atau **Selesai**.
- Mengirim pemberitahuan tindak lanjut laporan keamanan dari Admin kepada pemilik kos; pemilik dapat melihat dan menandai pesan sudah dibaca di dashboard.

Laporan keamanan mahasiswa dan ulasan rating merupakan jenis data yang berbeda pada tabel `security_reports`. Fasilitas sekitar kos adalah data sampel presentasi pada tabel `surrounding_facilities`; koordinatnya merupakan contoh area Balunijuk dan dapat diperbarui sesuai survei lapangan.

## Teknologi

- **Frontend:** React, Vite, Tailwind CSS, Axios, Lucide React, Leaflet.js, React-Leaflet.
- **Backend:** Node.js, Express.js, MySQL2, Multer, CORS, Dotenv, Bcryptjs, dan JSON Web Token (JWT).
- **Database:** MySQL 8 dengan dukungan data spasial. Laragon dan phpMyAdmin dapat digunakan untuk menjalankan MySQL dan mengimpor seed database.

## Struktur Folder

```text
.
├── backend/
│   ├── database_full.sql
│   ├── .env.example
│   ├── package.json
│   ├── migrations/
│   ├── uploads/
│   └── src/
├── frontend/
│   ├── .env.example
│   ├── package.json
│   └── src/
└── README.md
```

`backend/database_full.sql` berisi skema dan data awal untuk database `pemetaan_kos_ubb_new`, termasuk tabel `kos_photos`, fasilitas sekitar, kondisi jalan pada rute, dan kolom status laporan keamanan. Skrip ini menghapus lalu membuat ulang tabel saat diimpor; cadangkan data sebelum mengimpor ulang.

## Instalasi dan Menjalankan Secara Lokal

### Persiapan database

1. Jalankan MySQL melalui Laragon, lalu buka phpMyAdmin.
2. Pilih menu **Import**, pilih `backend/database_full.sql`, kemudian jalankan proses impor.
3. Skrip akan membuat database `pemetaan_kos_ubb_new` dan tabel-tabel aplikasi. **Perhatian:** skrip menghapus dan membuat ulang tabel aplikasi yang ada, sehingga data lama pada tabel tersebut akan hilang. Cadangkan data terlebih dahulu jika diperlukan.

Jika database WebGIS sudah berisi data yang ingin dipertahankan, jangan impor skrip reset tersebut. Jalankan migrasi yang belum diterapkan satu kali pada database yang sudah ada: `backend/migrations/upgrade_security_reports_facilities.sql` untuk kondisi jalan, jenis/status laporan, dan fasilitas sampel; `backend/migrations/add_owner_security_notices.sql` untuk kolom pemberitahuan keamanan; `backend/migrations/add_kos_photos.sql` untuk galeri foto kos; serta `backend/migrations/setup_multi_owner_accounts.sql` untuk menyiapkan akun demo dan pemilik kos yang berbeda. Migrasi akun demo aman dijalankan ulang dan akan mengatur ulang sandi akun demo ke kredensial yang dicantumkan di bawah.

### Konfigurasi backend

1. Salin `backend/.env.example` menjadi `backend/.env`.
2. Sesuaikan nilai konfigurasi dengan MySQL lokal. Contoh konfigurasi standar Laragon:

   ```dotenv
   PORT=5000
   CLIENT_ORIGIN=http://localhost:5173
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=pemetaan_kos_ubb_new
   JWT_SECRET=ganti-dengan-secret-acak-yang-panjang
   JWT_EXPIRES_IN=1d
   ```

   Isi `DB_PASSWORD` jika akun MySQL Anda menggunakan kata sandi. Gunakan `JWT_SECRET` yang kuat untuk lingkungan selain pengembangan lokal.
3. Buka terminal pertama di folder `backend`, lalu instal dependensi dan jalankan server:

   ```bash
   cd backend
   npm install
   npm start
   ```

   API berjalan pada `http://localhost:5000`.

Foto unggahan disimpan pada `backend/uploads/` dan disajikan melalui path `/uploads/`. Folder dibuat otomatis saat backend berjalan; file gambar dibatasi JPG/PNG/WEBP, maksimal 5 MB per file dan 10 file per sekali unggah. Endpoint pengelolaan Owner menggunakan `/api/owner/houses/:id/photos` (GET/POST) serta `/api/owner/houses/:id/photos/:photoId` (DELETE), dan memeriksa kepemilikan kos.

### Konfigurasi frontend

1. Salin `frontend/.env.example` menjadi `frontend/.env` jika URL API atau email bantuan Admin perlu diubah. Nilai lokal bawaan:

   ```dotenv
   VITE_API_URL=http://localhost:5000/api
   VITE_ADMIN_SUPPORT_EMAIL=admin@ubb.test
   ```
2. Buka terminal kedua pada folder proyek, lalu instal dependensi dan jalankan Vite:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. Buka alamat yang ditampilkan Vite, biasanya `http://localhost:5173`.

Pastikan MySQL dan server backend tetap berjalan saat menggunakan frontend. Terminal backend dan frontend dijalankan secara terpisah.

## Akun Demo

Setiap akun demo memiliki kata sandi berbeda. Data ini tersedia langsung pada `backend/database_full.sql`; untuk database lama, jalankan `backend/migrations/setup_multi_owner_accounts.sql`.

| Peran | Email | Kata sandi |
|---|---|---|
| Admin | `admin@ubb.test` | `AdminUBB#2026` |
| Owner 1 | `owner@ubb.test` | `OwnerSatu#2026` |
| Owner 2 | `ratna.owner@ubb.test` | `OwnerDua#2026` |
| Owner 3 | `hendra.owner@ubb.test` | `OwnerTiga#2026` |
| Owner 4 | `sumiati.owner@ubb.test` | `OwnerEmpat#2026` |
| Owner 5 | `rusli.owner@ubb.test` | `OwnerLima#2026` |
| Mahasiswa | `student@ubb.test` | `Mahasiswa#2026` |

Akun Owner mengelola kelompok kos yang berbeda. Login memerlukan email dan kata sandi; pendaftaran akun baru tersedia untuk Mahasiswa dan Pemilik Kos. Endpoint login tersedia di `POST /api/login` dan kompatibel dengan `POST /api/auth/login`. Akun demo hanya untuk pengujian lokal; jangan gunakan kredensial demo untuk deployment publik.
