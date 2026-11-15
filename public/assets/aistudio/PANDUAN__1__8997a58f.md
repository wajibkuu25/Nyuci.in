# Panduan Memasang Backend Laundry Terpadu

Database sudah dibuat di Google Sheets: **Database Laundry Terpadu** (16 tab, ada data CONTOH).
Backend ini adalah satu file `Code.gs` yang menjadi pintu antara aplikasi dan Sheets.

## Langkah pasang (sekitar 5 menit)

1. Buka https://script.google.com dengan akun yang **memiliki** spreadsheet, lalu klik **Proyek baru**.
2. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi file `Code.gs` dari saya. Beri nama proyek, misalnya "Laundry Terpadu API".
3. (Disarankan) Klik ikon roda gigi **Setelan proyek**, centang **Tampilkan file manifes appsscript.json**, buka file itu dan isi sesuai `appsscript.json` dari saya.
4. Pilih fungsi `pasangJadwal` di menu atas lalu klik **Jalankan**. Setujui izin akses (Sheets, Drive, pemicu waktu). Ini memasang pengecekan status mesin tiap 30 menit dan reset kapasitas tiap tengah malam.
5. Klik **Deploy > Deployment baru > Jenis: Aplikasi web**.
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
6. Salin **URL aplikasi web** (berakhiran `/exec`).
7. Tes: buka URL itu di browser. Jika muncul `{"ok":true,"pesan":"API Laundry Terpadu aktif"}`, backend siap.
8. Tempel URL itu di layar pertama aplikasi web (`index.html`).

Setiap kali Anda mengubah `Code.gs`, buat **Deployment baru (versi baru)** agar perubahan berlaku.

## Akun contoh (hapus atau ganti sebelum dipakai sungguhan)

| Peran | Nomor HP | Kode akses |
| --- | --- | --- |
| Super Admin | 081200000001 | 111111 |
| Admin | 081200000002 | 222222 |
| Driver | 081200000003 | 333333 |
| Mitra | 081200000004 | 444444 |
| Pelanggan | 081200000005 | 555555 |

Ganti kode akses di tab **Pengguna**. Pelanggan baru bisa mendaftar sendiri dari aplikasi.

## Yang perlu Anda isi di Sheets

- Tab **Layanan**: harga CONTOH (8.000 sampai 15.000) perlu diganti keputusan Anda.
- Tab **Pengaturan**: `biaya_jemput_antar_dasar`, `minimum_order`, `upah_per_tugas`, `batas_refund_admin` masih kosong.
- Tab **Mitra**: `bagi_hasil_persen` kosong; koordinat (lat, lng) dan jam buka mitra harus sesuai kondisi nyata.

## Batasan yang perlu Anda tahu (versi uji coba)

- **Kecepatan:** Sheets membaca seluruh tab setiap permintaan. Nyaman untuk puluhan pesanan per hari; jika lebih ramai, perlu pindah ke database sungguhan.
- **Real-time:** aplikasi memeriksa data berkala (polling), bukan push instan.
- **Keamanan:** kode akses disimpan apa adanya di Sheets dan akses API terbuka untuk siapa saja yang punya URL (dijaga lewat login). Jangan bagikan URL secara luas dan jangan bagikan spreadsheet ke publik. Penyimpanan kode yang di-hash, pembatasan percobaan masuk, dan OTP WhatsApp perlu ditambah sebelum peluncuran sungguhan.
- **Nomor telepon:** belum disamarkan; driver melihat nomor pelanggan. Penyamaran nomor perlu layanan telepon perantara (Tahap 2).
- **Foto:** disimpan privat di folder Drive "Foto Laundry Terpadu" milik Anda; aplikasi mengambilnya lewat API dengan pengecekan hak akses.
- **Pembayaran digital (QRIS, e-wallet):** belum terhubung. Saat ini yang tercatat metode tunai atau status "menunggu".
- **Promo, MOU digital, rute gabungan:** Tahap 3 dan 4 di PRD; tab Promo sudah ada tapi belum dipakai saat memesan.

## Memasang aplikasi web (PWA)
1. Unggah isi folder `web/` (index.html, manifest.json, sw.js, icon-192.png, icon-512.png) ke hosting statis gratis, misalnya Netlify Drop (drag & drop folder) atau GitHub Pages. Harus https.
2. Buka alamat situsnya di HP. Pada layar pertama tempel URL Apps Script yang berakhiran /exec, lalu Simpan.
3. Masuk dengan akun contoh (lihat tabel akun di atas), lalu di Chrome pilih "Tambahkan ke layar utama".
4. Opsional: isi Kunci Google Maps agar pelanggan bisa menggeser pin lokasi.
5. Setelah uji coba, ganti semua kode_akses contoh di tab Pengguna dan isi harga serta Pengaturan yang masih kosong.
