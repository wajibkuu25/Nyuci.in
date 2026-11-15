import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'laundry-db.json');
const TOKEN_MS = 21600 * 1000; // 6 jam

const STATUS = {
  DIPESAN: 'Dipesan',
  DITUGASKAN: 'Kurir ditugaskan',
  DIJEMPUT: 'Dijemput',
  MENUNGGU: 'Menunggu persetujuan',
  MENUJU_MITRA: 'Menuju mitra',
  DICUCI: 'Sedang dicuci',
  SIAP: 'Siap diambil',
  DIANTAR: 'Diantar',
  SELESAI: 'Selesai',
  MASALAH: 'Bermasalah',
  BATAL: 'Dibatalkan',
} as const;

type Peran = 'pelanggan' | 'driver' | 'mitra' | 'admin' | 'superadmin';

interface SessionUser {
  id: string;
  nama: string;
  peran: Peran;
  telepon: string;
}

interface DbData {
  Pengguna: Array<Record<string, unknown>>;
  Layanan: Array<Record<string, unknown>>;
  Pengaturan: Array<Record<string, unknown>>;
  Mitra: Array<Record<string, unknown>>;
  Mesin: Array<Record<string, unknown>>;
  Driver: Array<Record<string, unknown>>;
  Pesanan: Array<Record<string, unknown>>;
  Tugas: Array<Record<string, unknown>>;
  BuktiFoto: Array<Record<string, unknown>>;
  Tiket: Array<Record<string, unknown>>;
  Pembayaran: Array<Record<string, unknown>>;
  Promo: Array<Record<string, unknown>>;
  Log: Array<Record<string, unknown>>;
  Sesi: Record<string, { user: SessionUser; exp: number }>;
  FotoStore: Record<string, string>;
}

function nowStr(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60000 + 7 * 3600000); // Asia/Jakarta UTC+7
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function jamSekarang(): string {
  const d = new Date(Date.now() + 7 * 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function parseTanggal(v: unknown): Date | null {
  if (!v) return null;
  let s = String(v).trim();
  if (!s) return null;
  if (s.length <= 10) s += ' 00:00:00';
  const t = new Date(s.replace(' ', 'T') + '+07:00');
  return Number.isNaN(t.getTime()) ? null : t;
}

function menitLalu(v: unknown): number {
  const t = parseTanggal(v);
  return t ? (Date.now() - t.getTime()) / 60000 : Infinity;
}

function angka(v: unknown, def = 0): number {
  if (v === '' || v === null || v === undefined) return def;
  const n = Number(String(v).replace(',', '.'));
  return Number.isNaN(n) ? def : n;
}

function normTel(t: unknown): string {
  let s = String(t || '').replace(/\D/g, '');
  if (s.startsWith('62')) s = '0' + s.slice(2);
  else if (s.startsWith('8')) s = '0' + s;
  return s;
}

function jarakKm(a: number, b: number, c: number, d: number): number {
  const rad = Math.PI / 180;
  const dLat = (c - a) * rad;
  const dLng = (d - b) * rad;
  const x =
    Math.pow(Math.sin(dLat / 2), 2) +
    Math.cos(a * rad) * Math.cos(c * rad) * Math.pow(Math.sin(dLng / 2), 2);
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

function dalamJam(buka: unknown, tutup: unknown): boolean {
  const b = String(buka || '');
  const t = String(tutup || '');
  const n = jamSekarang();
  if (!b || !t) return true;
  if (b <= t) return b <= n && n <= t;
  return n >= b || n <= t;
}

function createInitialDb(): DbData {
  const now = nowStr();
  const earlier = nowStr(-25);
  return {
    Pengguna: [
      { id_pengguna: 'U0001', nama: 'Pengelola Utama', telepon: '081200000001', peran: 'superadmin', kode_akses: '111111', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0002', nama: 'Admin Operasional', telepon: '081200000002', peran: 'admin', kode_akses: '222222', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0003', nama: 'Budi Kurir', telepon: '081200000003', peran: 'driver', kode_akses: '333333', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0004', nama: 'Bu Rina (Bersih Kilat)', telepon: '081200000004', peran: 'mitra', kode_akses: '444444', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0005', nama: 'Bu Sari', telepon: '081200000005', peran: 'pelanggan', kode_akses: '555555', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0006', nama: 'Andi Kurir', telepon: '081200000006', peran: 'driver', kode_akses: '666666', status: 'aktif', dibuat: now },
      { id_pengguna: 'U0007', nama: 'Pak Joko (Segar Wangi)', telepon: '081200000007', peran: 'mitra', kode_akses: '777777', status: 'aktif', dibuat: now },
    ],
    Layanan: [
      { id_layanan: 'L0001', nama: 'Cuci Kering Lipat', satuan: 'kg', harga: 8000, minimum_order: 16000, aktif: 'ya' },
      { id_layanan: 'L0002', nama: 'Cuci + Setrika Rapi', satuan: 'kg', harga: 10000, minimum_order: 20000, aktif: 'ya' },
      { id_layanan: 'L0003', nama: 'Express 6 Jam', satuan: 'kg', harga: 15000, minimum_order: 30000, aktif: 'ya' },
      { id_layanan: 'L0004', nama: 'Bedcover & Selimut', satuan: 'potong', harga: 15000, minimum_order: 15000, aktif: 'ya' },
    ],
    Pengaturan: [
      { kunci: 'biaya_jemput_antar_dasar', nilai: 5000, keterangan: 'Ongkos jemput dan antar dasar per pesanan (Rp)' },
      { kunci: 'minimum_order', nilai: 15000, keterangan: 'Minimum biaya cuci per pesanan (Rp)' },
      { kunci: 'upah_per_tugas', nilai: 6000, keterangan: 'Upah driver per tahap tugas selesai (Rp)' },
      { kunci: 'batas_persetujuan_pelanggan_persen', nilai: 20, keterangan: 'Batas selisih berat (%) sebelum meminta persetujuan ulang pelanggan' },
      { kunci: 'toleransi_selisih_berat_persen', nilai: 10, keterangan: 'Batas selisih berat driver vs mitra (%) sebelum tiket peringatan dibuat' },
      { kunci: 'batas_terima_tugas_menit', nilai: 5, keterangan: 'Batas waktu pesanan menunggu driver (menit) sebelum muncul peringatan merah' },
      { kunci: 'batas_kedaluwarsa_status_mesin_menit', nilai: 120, keterangan: 'Batas waktu pembaruan status mesin mitra (menit)' },
      { kunci: 'batas_tiket_jam', nilai: 24, keterangan: 'Batas waktu penyelesaian tiket masalah (jam)' },
      { kunci: 'batas_refund_admin', nilai: 50000, keterangan: 'Batas kompensasi maksimal yang bisa disetujui Admin (Rp)' },
      { kunci: 'nomor_admin_wa', nilai: '081200000002', keterangan: 'Nomor WhatsApp admin untuk bantuan pelanggan' },
      { kunci: 'kebijakan_ganti_rugi', nilai: 'Penggantian maksimal 10x biaya cuci atau Rp 250.000 per pesanan yang disertai bukti foto serah-terima.', keterangan: 'Teks kebijakan ganti rugi yang disetujui pelanggan saat memesan' },
      { kunci: 'wilayah_terbatas_aktif', nilai: 'ya', keterangan: 'Batasi jangkauan layanan hanya ke wilayah aktif yang disetujui Super Admin (ya/tidak)' },
      { kunci: 'wilayah_nama', nilai: 'Surabaya Utara (Fokus Kec. Semampir)', keterangan: 'Nama zona layanan aktif yang tampil kepada pengguna' },
      { kunci: 'wilayah_pusat_lat', nilai: -7.2325, keterangan: 'Latitude titik pusat jangkauan (Kec. Semampir, Surabaya Utara)' },
      { kunci: 'wilayah_pusat_lng', nilai: 112.7485, keterangan: 'Longitude titik pusat jangkauan (Kec. Semampir, Surabaya Utara)' },
      { kunci: 'wilayah_radius_km', nilai: 3.5, keterangan: 'Radius maksimal penjemputan dari titik pusat (km)' },
      { kunci: 'wilayah_kecamatan_diizinkan', nilai: 'Semampir', keterangan: 'Daftar kecamatan yang dibuka (pisahkan dengan koma)' },
    ],
    Mitra: [
      {
        id_mitra: 'M0001',
        id_pengguna: 'U0004',
        nama_usaha: 'Laundry Bersih Kilat',
        alamat: 'Jl. Nyamplungan No. 18, Kec. Semampir, Surabaya Utara',
        lat: -7.2328,
        lng: 112.7482,
        jam_buka: '00:00',
        jam_tutup: '23:59',
        kapasitas_harian_kg: 120,
        kapasitas_terpakai_kg: 18,
        status_buka: 'buka',
        mou_status: 'disetujui',
        aktif: 'ya',
        bagi_hasil_persen: 15,
        update_terakhir: now,
      },
      {
        id_mitra: 'M0002',
        id_pengguna: 'U0007',
        nama_usaha: 'Laundry Segar Wangi',
        alamat: 'Jl. Wonokusumo No. 45, Kec. Semampir, Surabaya Utara',
        lat: -7.2275,
        lng: 112.7525,
        jam_buka: '00:00',
        jam_tutup: '23:59',
        kapasitas_harian_kg: 90,
        kapasitas_terpakai_kg: 12,
        status_buka: 'buka',
        mou_status: 'disetujui',
        aktif: 'ya',
        bagi_hasil_persen: 15,
        update_terakhir: now,
      },
    ],
    Mesin: [
      { id_mesin: 'MS0001', id_mitra: 'M0001', nomor: '1', status: 'kosong', selesai_pada: '', estimasi_baik: '', update_terakhir: now },
      { id_mesin: 'MS0002', id_mitra: 'M0001', nomor: '2', status: 'jalan', selesai_pada: nowStr(25), estimasi_baik: '', update_terakhir: now },
      { id_mesin: 'MS0003', id_mitra: 'M0001', nomor: '3', status: 'kosong', selesai_pada: '', estimasi_baik: '', update_terakhir: now },
      { id_mesin: 'MS0004', id_mitra: 'M0001', nomor: '4', status: 'rusak', selesai_pada: '', estimasi_baik: 'besok', update_terakhir: now },
      { id_mesin: 'MS0005', id_mitra: 'M0002', nomor: '1', status: 'kosong', selesai_pada: '', estimasi_baik: '', update_terakhir: now },
      { id_mesin: 'MS0006', id_mitra: 'M0002', nomor: '2', status: 'kosong', selesai_pada: '', estimasi_baik: '', update_terakhir: now },
    ],
    Driver: [
      {
        id_driver: 'D0001',
        id_pengguna: 'U0003',
        nama: 'Budi Kurir',
        telepon: '081200000003',
        kendaraan: 'Motor Honda Beat',
        plat: 'L 4321 SB',
        status_verifikasi: 'terverifikasi',
        status_online: 'online',
        lat_terakhir: -7.2342,
        lng_terakhir: 112.7491,
        saldo: 48000,
      },
      {
        id_driver: 'D0002',
        id_pengguna: 'U0006',
        nama: 'Andi Kurir',
        telepon: '081200000006',
        kendaraan: 'Motor Yamaha NMAX',
        plat: 'L 6789 SU',
        status_verifikasi: 'terverifikasi',
        status_online: 'online',
        lat_terakhir: -7.2295,
        lng_terakhir: 112.751,
        saldo: 24000,
      },
    ],
    Pesanan: [
      {
        id_pesanan: 'P0001',
        waktu_dibuat: earlier,
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Pegirian No. 12, Kec. Semampir, Surabaya Utara',
        patokan: 'Sebelah toko bangunan Pegirian',
        lat: -7.2335,
        lng: 112.7498,
        layanan: 'L0002',
        ukuran_perkiraan: 'sedang',
        berat_perkiraan_kg: 5,
        berat_jemput_kg: 5.2,
        berat_mitra_kg: 5.2,
        selisih_persen: 0,
        jumlah_potong: '',
        catatan: 'Pisahkan baju putih',
        foto_pelanggan_url: '',
        jendela_jemput: 'Hari ini, 09.00 - 10.00',
        estimasi_kembali: '',
        id_mitra: 'M0001',
        id_driver: 'D0001',
        status: STATUS.DICUCI,
        harga_perkiraan: 52000,
        biaya_antar: 5000,
        diskon: 0,
        total_final: '',
        metode_bayar: 'tunai',
        status_bayar: 'belum',
        kode_serah: '4821',
        rating: '',
        komentar: '',
      },
      {
        id_pesanan: 'P0002',
        waktu_dibuat: nowStr(-10),
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Sultan Iskandar Muda No. 27, Ujung, Kec. Semampir, Surabaya Utara',
        patokan: 'Pagar hitam sebelah warung',
        lat: -7.2268,
        lng: 112.7465,
        layanan: 'L0001',
        ukuran_perkiraan: 'kecil',
        berat_perkiraan_kg: 3,
        berat_jemput_kg: '',
        berat_mitra_kg: '',
        selisih_persen: '',
        jumlah_potong: '',
        catatan: 'Jangan disetrika',
        foto_pelanggan_url: '',
        jendela_jemput: 'Hari ini, 13.00 - 14.00',
        estimasi_kembali: '',
        id_mitra: 'M0001',
        id_driver: '',
        status: STATUS.DIPESAN,
        harga_perkiraan: 24000,
        biaya_antar: 5000,
        diskon: 0,
        total_final: '',
        metode_bayar: 'tunai',
        status_bayar: 'belum',
        kode_serah: '7394',
        rating: '',
        komentar: '',
      },
      {
        id_pesanan: 'P0003',
        waktu_dibuat: nowStr(-120),
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Pegirian No. 12, Kec. Semampir, Surabaya Utara',
        patokan: 'Depan gapura RT 03',
        lat: -7.2335,
        lng: 112.7498,
        layanan: 'L0001',
        ukuran_perkiraan: 'sedang',
        berat_perkiraan_kg: 5,
        berat_jemput_kg: 5,
        berat_mitra_kg: 5,
        selisih_persen: 0,
        jumlah_potong: '',
        catatan: '',
        foto_pelanggan_url: '',
        jendela_jemput: 'Kemarin, 15.00 - 16.00',
        estimasi_kembali: '',
        id_mitra: 'M0001',
        id_driver: 'D0001',
        status: STATUS.SELESAI,
        harga_perkiraan: 40000,
        biaya_antar: 5000,
        diskon: 0,
        total_final: 45000,
        metode_bayar: 'tunai',
        status_bayar: 'tunai_di_driver',
        kode_serah: '1902',
        rating: 5,
        komentar: 'Cepat, bersih, dan wangi!',
      },
      {
        id_pesanan: 'P0004',
        waktu_dibuat: nowStr(-1 * 24 * 60),
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Pegirian No. 12, Kec. Semampir, Surabaya Utara',
        patokan: 'Depan gapura RT 03',
        lat: -7.2335,
        lng: 112.7498,
        layanan: 'L0003',
        ukuran_perkiraan: 'kecil',
        berat_perkiraan_kg: 3,
        berat_jemput_kg: 3.5,
        berat_mitra_kg: 3.5,
        selisih_persen: 0,
        jumlah_potong: '',
        catatan: 'Butuh cepat',
        foto_pelanggan_url: '',
        jendela_jemput: '1 hari lalu',
        estimasi_kembali: '',
        id_mitra: 'M0002',
        id_driver: 'D0002',
        status: STATUS.SELESAI,
        harga_perkiraan: 52500,
        biaya_antar: 5000,
        diskon: 0,
        total_final: 57500,
        metode_bayar: 'qris',
        status_bayar: 'lunas',
        referensi_bayar: 'QRIS-NYUCI-88412',
        waktu_lunas: nowStr(-1 * 24 * 60 + 45),
        kode_serah: '6120',
        rating: 5,
        komentar: 'Ekspres tepat waktu.',
      },
      {
        id_pesanan: 'P0005',
        waktu_dibuat: nowStr(-2 * 24 * 60),
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Sultan Iskandar Muda No. 27, Ujung, Kec. Semampir, Surabaya Utara',
        patokan: 'Pagar hitam',
        lat: -7.2268,
        lng: 112.7465,
        layanan: 'L0004',
        ukuran_perkiraan: '',
        berat_perkiraan_kg: '',
        berat_jemput_kg: 4,
        berat_mitra_kg: 4,
        selisih_persen: 0,
        jumlah_potong: 3,
        catatan: 'Bedcover king size',
        foto_pelanggan_url: '',
        jendela_jemput: '2 hari lalu',
        estimasi_kembali: '',
        id_mitra: 'M0001',
        id_driver: 'D0001',
        status: STATUS.SELESAI,
        harga_perkiraan: 45000,
        biaya_antar: 5000,
        diskon: 0,
        total_final: 50000,
        metode_bayar: 'ewallet',
        status_bayar: 'lunas',
        referensi_bayar: 'GOPAY-99301',
        waktu_lunas: nowStr(-2 * 24 * 60 + 30),
        kode_serah: '3319',
        rating: 4,
        komentar: '',
      },
      {
        id_pesanan: 'P0006',
        waktu_dibuat: nowStr(-4 * 24 * 60),
        id_pelanggan: 'U0005',
        nama_pelanggan: 'Bu Sari',
        telepon: '081200000005',
        alamat_teks: 'Jl. Sidotopo Wetan No. 19, Kec. Semampir, Surabaya Utara',
        patokan: 'Dekat masjid Sidotopo',
        lat: -7.2312,
        lng: 112.7538,
        layanan: 'L0002',
        ukuran_perkiraan: 'besar',
        berat_perkiraan_kg: 8,
        berat_jemput_kg: 8.2,
        berat_mitra_kg: 8.2,
        selisih_persen: 0,
        jumlah_potong: '',
        catatan: '',
        foto_pelanggan_url: '',
        jendela_jemput: '4 hari lalu',
        estimasi_kembali: '',
        id_mitra: 'M0002',
        id_driver: 'D0002',
        status: STATUS.SELESAI,
        harga_perkiraan: 82000,
        biaya_antar: 5000,
        diskon: 0,
        total_final: 87000,
        metode_bayar: 'va',
        status_bayar: 'lunas',
        referensi_bayar: 'VA-BCA-44210',
        waktu_lunas: nowStr(-4 * 24 * 60 + 60),
        kode_serah: '8820',
        rating: 5,
        komentar: '',
      },
    ],
    Tugas: [
      {
        id_tugas: 'T0001',
        id_pesanan: 'P0002',
        jenis: 'jemput',
        id_driver: '',
        status: 'baru',
        upah: 6000,
        dibuat: nowStr(-10),
        diterima: '',
        selesai: '',
      },
      {
        id_tugas: 'T0002',
        id_pesanan: 'P0003',
        jenis: 'antar_ke_pelanggan',
        id_driver: 'D0001',
        status: 'selesai',
        upah: 6000,
        dibuat: nowStr(-120),
        diterima: nowStr(-90),
        selesai: nowStr(-60),
      },
      {
        id_tugas: 'T0003',
        id_pesanan: 'P0004',
        jenis: 'antar_ke_pelanggan',
        id_driver: 'D0002',
        status: 'selesai',
        upah: 6000,
        dibuat: nowStr(-1 * 24 * 60),
        diterima: nowStr(-1 * 24 * 60 + 15),
        selesai: nowStr(-1 * 24 * 60 + 90),
      },
      {
        id_tugas: 'T0004',
        id_pesanan: 'P0005',
        jenis: 'antar_ke_pelanggan',
        id_driver: 'D0001',
        status: 'selesai',
        upah: 6000,
        dibuat: nowStr(-2 * 24 * 60),
        diterima: nowStr(-2 * 24 * 60 + 20),
        selesai: nowStr(-2 * 24 * 60 + 120),
      },
      {
        id_tugas: 'T0005',
        id_pesanan: 'P0006',
        jenis: 'antar_ke_pelanggan',
        id_driver: 'D0002',
        status: 'selesai',
        upah: 6000,
        dibuat: nowStr(-4 * 24 * 60),
        diterima: nowStr(-4 * 24 * 60 + 20),
        selesai: nowStr(-4 * 24 * 60 + 140),
      },
    ],
    BuktiFoto: [],
    Tiket: [
      {
        id_tiket: 'K0001',
        id_pesanan: 'P0001',
        pelapor: 'U0005',
        kategori: 'catatan_khusus',
        deskripsi: 'Mohon pastikan kemeja putih dipisah dari pakaian gelap agar tidak luntur.',
        foto_url: '',
        status: 'diproses',
        penanggung_jawab: 'Admin Operasional',
        batas_waktu: nowStr(24 * 60),
        kompensasi: '',
        dibuat: earlier,
        selesai: '',
      },
    ],
    Pembayaran: [
      {
        id_bayar: 'Y0001',
        id_pesanan: 'P0003',
        metode: 'tunai',
        kanal: 'Tunai di Kurir',
        jumlah: 45000,
        status: 'tunai_di_driver',
        waktu: nowStr(-60),
      },
      {
        id_bayar: 'Y0002',
        id_pesanan: 'P0004',
        metode: 'qris',
        kanal: 'QRIS',
        jumlah: 57500,
        status: 'lunas',
        referensi: 'QRIS-NYUCI-88412',
        waktu: nowStr(-1 * 24 * 60 + 45),
      },
      {
        id_bayar: 'Y0003',
        id_pesanan: 'P0005',
        metode: 'ewallet',
        kanal: 'GoPay',
        jumlah: 50000,
        status: 'lunas',
        referensi: 'GOPAY-99301',
        waktu: nowStr(-2 * 24 * 60 + 30),
      },
      {
        id_bayar: 'Y0004',
        id_pesanan: 'P0006',
        metode: 'va',
        kanal: 'BCA Virtual Account',
        jumlah: 87000,
        status: 'lunas',
        referensi: 'VA-BCA-44210',
        waktu: nowStr(-4 * 24 * 60 + 60),
      },
    ],
    Promo: [],
    Log: [
      { waktu: now, pengguna: 'U0001', aksi: 'seed', tabel: 'Sistem', id_baris: 'INIT', nilai_sebelum: '', nilai_sesudah: 'Data awal dimuat' },
    ],
    Sesi: {},
    FotoStore: {},
  };
}

function loadDb(): DbData {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as DbData;
      if (parsed && Array.isArray(parsed.Pengguna) && Array.isArray(parsed.Pesanan)) {
        parsed.Sesi = parsed.Sesi || {};
        parsed.FotoStore = parsed.FotoStore || {};
        const fresh = createInitialDb();
        let changed = false;

        // Seed multi-day historical records if upgrading from initial 3-order DB
        if (parsed.Pesanan.length <= 3 && !parsed.Pesanan.some((p) => p.id_pesanan === 'P0004')) {
          for (const extraOrder of fresh.Pesanan.slice(3)) {
            parsed.Pesanan.push(extraOrder);
          }
          for (const extraPay of fresh.Pembayaran.slice(1)) {
            parsed.Pembayaran.push(extraPay);
          }
          for (const extraTask of fresh.Tugas.slice(1)) {
            parsed.Tugas.push(extraTask);
          }
          changed = true;
        }

        // Auto-inject Super Admin coverage restriction settings if absent
        for (const pg of fresh.Pengaturan) {
          if (!parsed.Pengaturan.some((x) => String(x.kunci) === String(pg.kunci))) {
            parsed.Pengaturan.push(pg);
            changed = true;
          }
        }

        // Migrate legacy Jakarta seed coordinates to Surabaya Utara / Kec. Semampir
        for (const seedM of fresh.Mitra) {
          const cur = parsed.Mitra.find((m) => String(m.id_mitra) === String(seedM.id_mitra));
          if (cur && angka(cur.lat, 0) > -7.0) {
            cur.alamat = seedM.alamat;
            cur.lat = seedM.lat;
            cur.lng = seedM.lng;
            changed = true;
          }
        }
        for (const seedD of fresh.Driver) {
          const cur = parsed.Driver.find((d) => String(d.id_driver) === String(seedD.id_driver));
          if (cur && angka(cur.lat_terakhir, 0) > -7.0) {
            cur.plat = seedD.plat;
            cur.lat_terakhir = seedD.lat_terakhir;
            cur.lng_terakhir = seedD.lng_terakhir;
            changed = true;
          }
        }
        for (const seedP of fresh.Pesanan) {
          const cur = parsed.Pesanan.find((p) => String(p.id_pesanan) === String(seedP.id_pesanan));
          if (cur && angka(cur.lat, 0) > -7.0) {
            cur.alamat_teks = seedP.alamat_teks;
            cur.patokan = seedP.patokan;
            cur.lat = seedP.lat;
            cur.lng = seedP.lng;
            changed = true;
          }
        }

        if (changed) saveDb(parsed);
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  const fresh = createInitialDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db: DbData): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

const db: DbData = loadDb();

function idBaru(tab: keyof DbData, awalan: string, kolom: string): string {
  const rows = db[tab] as Array<Record<string, unknown>>;
  let maks = 0;
  for (const r of rows) {
    const x = parseInt(String(r[kolom] || '').replace(/\D/g, ''), 10);
    if (!Number.isNaN(x) && x > maks) maks = x;
  }
  return awalan + String(maks + 1).padStart(4, '0');
}

function pengaturanMap(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const r of db.Pengaturan) {
    out[String(r.kunci)] = r.nilai;
  }
  return out;
}

function buildInfoPublik() {
  const c = pengaturanMap();
  const rawAktif = String(c.wilayah_terbatas_aktif ?? 'ya').trim().toLowerCase();
  const terbatasAktif = rawAktif !== 'tidak' && rawAktif !== 'false' && rawAktif !== '0';
  const rawKec = String(c.wilayah_kecamatan_diizinkan ?? 'Semampir');
  const kecList = rawKec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    kebijakan_ganti_rugi: String(c.kebijakan_ganti_rugi || ''),
    nomor_admin_wa: normTel(c.nomor_admin_wa),
    biaya_jemput_antar_dasar: angka(c.biaya_jemput_antar_dasar, 0),
    minimum_order: angka(c.minimum_order, 0),
    wilayah_terbatas_aktif: terbatasAktif,
    wilayah_nama: String(c.wilayah_nama || 'Surabaya Utara (Fokus Kec. Semampir)'),
    wilayah_pusat_lat: angka(c.wilayah_pusat_lat, -7.2325),
    wilayah_pusat_lng: angka(c.wilayah_pusat_lng, 112.7485),
    wilayah_radius_km: angka(c.wilayah_radius_km, 3.5),
    wilayah_kecamatan_diizinkan: kecList.length ? kecList : ['Semampir'],
  };
}

function validasiWilayahJangkauan(lat: number, lng: number, kecamatanRaw?: unknown): void {
  const info = buildInfoPublik();
  if (!info.wilayah_terbatas_aktif) return;

  const kec = String(kecamatanRaw || '').trim();
  if (kec) {
    const allowed = info.wilayah_kecamatan_diizinkan.some((item) => {
      const a = item.toLowerCase();
      const b = kec.toLowerCase();
      return a === b || b.includes(a);
    });
    if (!allowed) {
      throw new Error(
        `Maaf, untuk sementara Nyuci.in hanya beroperasi di ${info.wilayah_nama} (Kecamatan: ${info.wilayah_kecamatan_diizinkan.join(', ')}). Wilayah "${kec}" belum dibuka oleh Super Admin.`,
      );
    }
  }

  const jarak = jarakKm(lat, lng, info.wilayah_pusat_lat, info.wilayah_pusat_lng);
  if (jarak > info.wilayah_radius_km) {
    throw new Error(
      `Lokasi Anda berjarak ${jarak.toFixed(1)} km dari pusat layanan ${info.wilayah_nama} (batas ${info.wilayah_radius_km} km). Jangkauan wilayah lain sementara belum dibuka.`,
    );
  }
}

function addLog(u: SessionUser | null, aksi: string, tabel: string, id: string, sebelum: unknown, sesudah: unknown): void {
  db.Log.push({
    waktu: nowStr(),
    pengguna: u ? u.id : '',
    aksi,
    tabel,
    id_baris: id,
    nilai_sebelum: sebelum ?? '',
    nilai_sesudah: sesudah ?? '',
  });
}

function userDariToken(t: string | undefined): SessionUser | null {
  if (!t) return null;
  const sesi = db.Sesi[t];
  if (!sesi) return null;
  if (Date.now() > sesi.exp) {
    delete db.Sesi[t];
    saveDb(db);
    return null;
  }
  return sesi.user;
}

function driverDari(u: SessionUser) {
  return db.Driver.find((x) => String(x.id_pengguna) === String(u.id)) || null;
}

function mitraDari(u: SessionUser) {
  return db.Mitra.find((x) => String(x.id_pengguna) === String(u.id)) || null;
}

function isAdmin(u: SessionUser): boolean {
  return u.peran === 'admin' || u.peran === 'superadmin';
}

function ambilPesanan(id: unknown) {
  const p = db.Pesanan.find((x) => String(x.id_pesanan) === String(id));
  if (!p) throw new Error('Pesanan tidak ditemukan');
  return p;
}

function bolehLihat(p: Record<string, unknown>, u: SessionUser): boolean {
  if (isAdmin(u)) return true;
  if (u.peran === 'pelanggan') return String(p.id_pelanggan) === String(u.id);
  if (u.peran === 'driver') {
    const d = driverDari(u);
    return !!d && String(p.id_driver) === String(d.id_driver);
  }
  if (u.peran === 'mitra') {
    const m = mitraDari(u);
    return !!m && String(p.id_mitra) === String(m.id_mitra);
  }
  return false;
}

function bersih(p: Record<string, unknown>, u: SessionUser): Record<string, unknown> {
  const o = { ...p };
  if (!(u.peran === 'pelanggan' || isAdmin(u))) {
    delete o.kode_serah;
  }
  return o;
}

function infoMitra(id: unknown) {
  if (!id) return null;
  const m = db.Mitra.find((x) => String(x.id_mitra) === String(id));
  return m
    ? { id_mitra: m.id_mitra, nama_usaha: m.nama_usaha, alamat: m.alamat, lat: m.lat, lng: m.lng }
    : null;
}

function setStatus(p: Record<string, unknown>, status: string, u: SessionUser, ekstra?: Record<string, unknown>): void {
  const prev = p.status;
  p.status = status;
  if (ekstra) Object.assign(p, ekstra);
  addLog(u, 'status', 'Pesanan', String(p.id_pesanan), prev, status);
}

function simpanFoto(dataUrl: unknown, key: string): string {
  if (!dataUrl) return '';
  db.FotoStore[key] = String(dataUrl);
  return `local://foto/${key}`;
}

function simpanBukti(
  idPesanan: string,
  tahap: string,
  foto: unknown,
  kg: number | null,
  fotoTimbangan: unknown,
  u: SessionUser,
): string {
  const id = idBaru('BuktiFoto', 'B', 'id_bukti');
  db.BuktiFoto.push({
    id_bukti: id,
    id_pesanan: idPesanan,
    tahap,
    foto_url: simpanFoto(foto, `${idPesanan}_${tahap}_${id}`),
    berat_kg: kg === undefined || kg === null ? '' : kg,
    foto_timbangan_url: simpanFoto(fotoTimbangan, `${idPesanan}_${tahap}_timbangan_${id}`),
    diunggah_oleh: u.id,
    waktu: nowStr(),
  });
  return id;
}

function buatTugas(idPesanan: string, jenis: string, idDriver: unknown, status: string): void {
  const cfg = pengaturanMap();
  db.Tugas.push({
    id_tugas: idBaru('Tugas', 'T', 'id_tugas'),
    id_pesanan: idPesanan,
    jenis,
    id_driver: idDriver || '',
    status: status || 'baru',
    upah: angka(cfg.upah_per_tugas, 0),
    dibuat: nowStr(),
    diterima: idDriver ? nowStr() : '',
    selesai: '',
  });
}

function tugasSelesai(idPesanan: string, jenis: string): void {
  const t = db.Tugas.find(
    (x) => String(x.id_pesanan) === String(idPesanan) && x.jenis === jenis && x.status !== 'selesai',
  );
  if (!t) return;
  t.status = 'selesai';
  t.selesai = nowStr();
  const upah = angka(t.upah, 0);
  if (t.id_driver && upah > 0) {
    const dr = db.Driver.find((x) => String(x.id_driver) === String(t.id_driver));
    if (dr) dr.saldo = angka(dr.saldo, 0) + upah;
  }
}

function buatTiket(
  idPesanan: string,
  pelapor: string,
  kategori: string,
  deskripsi: unknown,
  foto?: unknown,
): string {
  const cfg = pengaturanMap();
  const id = idBaru('Tiket', 'K', 'id_tiket');
  db.Tiket.push({
    id_tiket: id,
    id_pesanan: idPesanan || '',
    pelapor,
    kategori,
    deskripsi: String(deskripsi || ''),
    foto_url: foto ? simpanFoto(foto, id) : '',
    status: 'baru',
    penanggung_jawab: '',
    batas_waktu: nowStr(angka(cfg.batas_tiket_jam, 24) * 60),
    kompensasi: '',
    dibuat: nowStr(),
    selesai: '',
  });
  return id;
}

function pilihMitra(lat: number, lng: number, kg: number, kecuali: string) {
  const batas = angka(pengaturanMap().batas_kedaluwarsa_status_mesin_menit, 120);
  const calon = db.Mitra.filter((m) => {
    if (kecuali && String(m.id_mitra) === String(kecuali)) return false;
    if (m.aktif !== 'ya' || m.mou_status !== 'disetujui' || m.status_buka !== 'buka') return false;
    if (!dalamJam(m.jam_buka, m.jam_tutup)) return false;
    if (angka(m.kapasitas_harian_kg, 0) - angka(m.kapasitas_terpakai_kg, 0) < kg) return false;
    if (menitLalu(m.update_terakhir) > batas) return false;
    return db.Mesin.some((x) => String(x.id_mitra) === String(m.id_mitra) && x.status !== 'rusak');
  }).map((m) => ({
    m,
    jarak: jarakKm(lat, lng, angka(m.lat, 0), angka(m.lng, 0)),
  }));
  calon.sort((a, b) => a.jarak - b.jarak);
  return calon[0]?.m || null;
}

function hitungHarga(lay: Record<string, unknown>, jumlah: number): number {
  const cfg = pengaturanMap();
  const dasar = Math.round(jumlah * angka(lay.harga, 0));
  return Math.max(dasar, angka(lay.minimum_order, 0), angka(cfg.minimum_order, 0));
}

function buatPesanan(
  d: Record<string, unknown>,
  pel: { id: string; nama: string; telepon: string },
  u: SessionUser,
) {
  const alamat = String(d.alamat_teks || '').trim();
  if (!alamat) throw new Error('Alamat belum diisi');
  const lat = Number(d.lat);
  const lng = Number(d.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || d.lat === '' || d.lng === '' || d.lat === undefined) {
    throw new Error('Titik lokasi belum dipilih');
  }
  validasiWilayahJangkauan(lat, lng, d.kecamatan);
  const lay = db.Layanan.find(
    (x) => String(x.id_layanan) === String(d.id_layanan) && x.aktif === 'ya',
  );
  if (!lay) throw new Error('Layanan tidak tersedia');
  const kg = angka(d.berat_perkiraan_kg, 0);
  const potong = angka(d.jumlah_potong, 0);
  const jumlah = lay.satuan === 'potong' ? potong : kg;
  if (jumlah <= 0) throw new Error('Jumlah cucian belum diisi');
  const cfg = pengaturanMap();
  const mitra = pilihMitra(lat, lng, kg, '');
  const id = idBaru('Pesanan', 'P', 'id_pesanan');
  const kode = String(1000 + Math.floor(Math.random() * 9000));
  const p: Record<string, unknown> = {
    id_pesanan: id,
    waktu_dibuat: nowStr(),
    id_pelanggan: pel.id,
    nama_pelanggan: pel.nama,
    telepon: pel.telepon,
    alamat_teks: alamat,
    patokan: d.patokan || '',
    lat,
    lng,
    layanan: lay.id_layanan,
    ukuran_perkiraan: d.ukuran_perkiraan || '',
    berat_perkiraan_kg: kg || '',
    berat_jemput_kg: '',
    berat_mitra_kg: '',
    selisih_persen: '',
    jumlah_potong: potong || '',
    catatan: d.catatan || '',
    foto_pelanggan_url: d.foto_base64 ? simpanFoto(d.foto_base64, `${id}_pelanggan`) : '',
    jendela_jemput: d.jendela_jemput || '',
    estimasi_kembali: d.estimasi_kembali || '',
    id_mitra: mitra ? mitra.id_mitra : '',
    id_driver: '',
    status: STATUS.DIPESAN,
    harga_perkiraan: hitungHarga(lay, jumlah),
    biaya_antar: angka(cfg.biaya_jemput_antar_dasar, 0),
    diskon: 0,
    total_final: '',
    metode_bayar: d.metode_bayar || 'tunai',
    status_bayar: 'belum',
    kode_serah: kode,
    rating: '',
    komentar: '',
  };
  db.Pesanan.push(p);
  if (mitra && kg > 0) {
    mitra.kapasitas_terpakai_kg = angka(mitra.kapasitas_terpakai_kg, 0) + kg;
  }
  buatTugas(id, 'jemput', '', 'baru');
  addLog(u, 'buat', 'Pesanan', id, '', STATUS.DIPESAN);
  return {
    id_pesanan: id,
    kode_serah: kode,
    harga_perkiraan: p.harga_perkiraan,
    biaya_antar: p.biaya_antar,
    id_mitra: p.id_mitra,
    peringatan: mitra ? '' : 'Belum ada laundry yang siap menerima. Admin akan mencarikan.',
  };
}

type ActionHandler = (d: Record<string, unknown>, u: SessionUser) => unknown;

const AKSI: Record<string, ActionHandler> = {
  login: (d) => {
    const tel = normTel(d.telepon);
    const kode = String(d.kode_akses || '');
    const u = db.Pengguna.find(
      (x) => normTel(x.telepon) === tel && String(x.kode_akses) === kode && x.status === 'aktif',
    );
    if (!u) throw new Error('Nomor HP atau kode salah');
    const token = crypto.randomUUID();
    const info: SessionUser = {
      id: String(u.id_pengguna),
      nama: String(u.nama),
      peran: u.peran as Peran,
      telepon: normTel(u.telepon),
    };
    db.Sesi[token] = { user: info, exp: Date.now() + TOKEN_MS };
    return { token, pengguna: info };
  },
  daftar: (d) => {
    const tel = normTel(d.telepon);
    const kode = String(d.kode_akses || '');
    if (tel.length < 9) throw new Error('Nomor HP tidak benar');
    if (!/^\d{4,6}$/.test(kode)) throw new Error('Kode akses harus 4 sampai 6 angka');
    if (!String(d.nama || '').trim()) throw new Error('Nama belum diisi');
    const info = buildInfoPublik();
    if (info.wilayah_terbatas_aktif && d.kecamatan) {
      const kec = String(d.kecamatan).trim();
      const allowed = info.wilayah_kecamatan_diizinkan.some((item) => {
        const a = item.toLowerCase();
        const b = kec.toLowerCase();
        return a === b || b.includes(a);
      });
      if (!allowed) {
        throw new Error(
          `Pendaftaran sementara hanya dibuka untuk ${info.wilayah_nama} (Kecamatan: ${info.wilayah_kecamatan_diizinkan.join(', ')}).`,
        );
      }
    }
    if (db.Pengguna.some((x) => normTel(x.telepon) === tel)) {
      throw new Error('Nomor ini sudah terdaftar. Silakan masuk.');
    }
    db.Pengguna.push({
      id_pengguna: idBaru('Pengguna', 'U', 'id_pengguna'),
      nama: String(d.nama).trim(),
      telepon: tel,
      peran: 'pelanggan',
      kode_akses: kode,
      status: 'aktif',
      dibuat: nowStr(),
    });
    return AKSI.login({ telepon: tel, kode_akses: kode }, { id: '', nama: '', peran: 'pelanggan', telepon: '' });
  },
  keluar: () => true,
  saya: (_d, u) => u,
  layanan_daftar: () => db.Layanan.filter((x) => x.aktif === 'ya'),
  info_publik: () => buildInfoPublik(),
  foto_ambil: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Anda tidak boleh melihat foto ini');
    let url = '';
    if (d.jenis === 'pelanggan') {
      url = String(p.foto_pelanggan_url || '');
    } else {
      const b = db.BuktiFoto.find(
        (x) => String(x.id_bukti) === String(d.id_bukti) && String(x.id_pesanan) === String(p.id_pesanan),
      );
      if (!b) throw new Error('Foto tidak ditemukan');
      url = String(d.jenis === 'timbangan' ? b.foto_timbangan_url : b.foto_url);
    }
    const key = url.replace('local://foto/', '');
    const dataUrl = db.FotoStore[key];
    if (!dataUrl) throw new Error('Foto tidak ada');
    return { data_url: dataUrl };
  },
  pesanan_detail: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Anda tidak boleh melihat pesanan ini');
    return {
      pesanan: bersih(p, u),
      mitra: infoMitra(p.id_mitra),
      bukti: db.BuktiFoto.filter((x) => String(x.id_pesanan) === String(p.id_pesanan)).map((x) => ({
        id_bukti: x.id_bukti,
        tahap: x.tahap,
        berat_kg: x.berat_kg,
        waktu: x.waktu,
        ada_foto: !!x.foto_url,
        ada_timbangan: !!x.foto_timbangan_url,
      })),
    };
  },

  // Pelanggan
  pesanan_buat: (d, u) => buatPesanan(d, { id: u.id, nama: u.nama, telepon: u.telepon }, u),
  pesanan_saya: (_d, u) =>
    db.Pesanan.filter((x) => String(x.id_pelanggan) === String(u.id))
      .sort((a, b) => String(b.id_pesanan).localeCompare(String(a.id_pesanan)))
      .map((x) => bersih(x, u)),
  pesanan_batal: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Bukan pesanan Anda');
    if (p.status !== STATUS.DIPESAN && p.status !== STATUS.DITUGASKAN) {
      throw new Error('Pesanan sudah dijemput, tidak bisa dibatalkan. Hubungi admin.');
    }
    setStatus(p, STATUS.BATAL, u);
    return { status: STATUS.BATAL };
  },
  setuju_harga: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (String(p.id_pelanggan) !== String(u.id)) throw new Error('Bukan pesanan Anda');
    if (p.status !== STATUS.MENUNGGU) throw new Error('Pesanan tidak sedang menunggu persetujuan');
    if (d.setuju) {
      setStatus(p, STATUS.DIJEMPUT, u);
      return { status: STATUS.DIJEMPUT };
    }
    setStatus(p, STATUS.MASALAH, u);
    buatTiket(String(p.id_pesanan), u.id, 'tidak_setuju_harga', 'Pelanggan tidak setuju harga setelah ditimbang');
    return { status: STATUS.MASALAH };
  },
  rating_beri: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (String(p.id_pelanggan) !== String(u.id)) throw new Error('Bukan pesanan Anda');
    if (p.status !== STATUS.SELESAI) throw new Error('Rating bisa diberi setelah cucian diterima');
    const r = Math.round(angka(d.rating, 0));
    if (r < 1 || r > 5) throw new Error('Rating 1 sampai 5');
    p.rating = r;
    p.komentar = d.komentar || '';
    if (r <= 3) buatTiket(String(p.id_pesanan), u.id, 'rating_rendah', d.komentar || `Rating ${r}`);
    return { rating: r };
  },
  komplain: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Bukan pesanan Anda');
    return {
      id_tiket: buatTiket(
        String(p.id_pesanan),
        u.id,
        String(d.kategori || 'komplain'),
        d.deskripsi,
        d.foto_base64,
      ),
    };
  },

  // Gabungan
  driver_semua: (d, u) => ({
    drv: AKSI.driver_saya(d, u),
    tersedia: AKSI.tugas_tersedia(d, u),
    saya: AKSI.tugas_saya(d, u),
  }),
  mitra_semua: (d, u) => ({
    mit: AKSI.mitra_status(d, u),
    masuk: AKSI.mitra_masuk(d, u),
  }),
  admin_semua: (d, u) => ({
    papan: AKSI.admin_papan(d, u),
    tiket: AKSI.admin_tiket_daftar(d, u),
    kap: AKSI.admin_kapasitas(d, u),
    drivers: AKSI.admin_driver_daftar(d, u),
  }),

  // Driver
  driver_saya: (_d, u) => {
    const dr = driverDari(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    return dr;
  },
  online_set: (d, u) => {
    const dr = driverDari(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    if (d.online && dr.status_verifikasi !== 'terverifikasi') {
      throw new Error('Akun Anda belum diverifikasi admin');
    }
    dr.status_online = d.online ? 'online' : 'offline';
    return { status_online: dr.status_online };
  },
  lokasi_set: (d, u) => {
    const dr = driverDari(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    dr.lat_terakhir = Number(d.lat);
    dr.lng_terakhir = Number(d.lng);
    return true;
  },
  tugas_tersedia: (_d, u) => {
    const dr = driverDari(u);
    if (!dr || dr.status_online !== 'online') return [];
    return db.Tugas.filter((t) => t.jenis === 'jemput' && t.status === 'baru' && !t.id_driver)
      .map((t) => {
        const p = db.Pesanan.find((x) => String(x.id_pesanan) === String(t.id_pesanan));
        if (!p || p.status !== STATUS.DIPESAN) return null;
        const jarak =
          dr.lat_terakhir !== '' && dr.lat_terakhir !== undefined
            ? jarakKm(angka(dr.lat_terakhir, 0), angka(dr.lng_terakhir, 0), angka(p.lat, 0), angka(p.lng, 0))
            : null;
        return {
          id_tugas: t.id_tugas,
          id_pesanan: p.id_pesanan,
          alamat_teks: p.alamat_teks,
          patokan: p.patokan,
          lat: p.lat,
          lng: p.lng,
          berat_perkiraan_kg: p.berat_perkiraan_kg,
          jendela_jemput: p.jendela_jemput,
          upah: t.upah,
          jarak_km: jarak === null ? null : Math.round(jarak * 10) / 10,
        };
      })
      .filter(Boolean);
  },
  tugas_terima: (d, u) => {
    const dr = driverDari(u);
    if (!dr || dr.status_online !== 'online') throw new Error('Anda sedang offline');
    const t = db.Tugas.find((x) => String(x.id_tugas) === String(d.id_tugas));
    if (!t) throw new Error('Tugas tidak ditemukan');
    if (t.id_driver) throw new Error('Tugas sudah diambil driver lain');
    const p = ambilPesanan(t.id_pesanan);
    if (p.status !== STATUS.DIPESAN) throw new Error('Pesanan sudah tidak tersedia');
    t.id_driver = dr.id_driver;
    t.status = 'diterima';
    t.diterima = nowStr();
    setStatus(p, STATUS.DITUGASKAN, u, { id_driver: dr.id_driver });
    return { id_pesanan: p.id_pesanan };
  },
  tugas_saya: (_d, u) => {
    const dr = driverDari(u);
    if (!dr) return [];
    return db.Pesanan.filter(
      (p) => String(p.id_driver) === String(dr.id_driver) && p.status !== STATUS.SELESAI && p.status !== STATUS.BATAL,
    ).map((p) => ({ ...bersih(p, u), mitra: infoMitra(p.id_mitra) }));
  },
  jemput_selesai: (d, u) => {
    const dr = driverDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DITUGASKAN) throw new Error('Pesanan tidak sedang menunggu dijemput');
    if (String(d.kode_serah) !== String(p.kode_serah)) {
      throw new Error('Kode serah-terima salah. Minta kode dari pelanggan.');
    }
    const kg = angka(d.berat_kg, 0);
    if (kg <= 0) throw new Error('Berat belum diisi');
    if (!d.foto_base64) throw new Error('Foto cucian wajib');
    if (!d.foto_timbangan_base64) throw new Error('Foto angka timbangan wajib');
    simpanBukti(String(p.id_pesanan), 'jemput', d.foto_base64, kg, d.foto_timbangan_base64, u);
    const cfg = pengaturanMap();
    const perk = angka(p.berat_perkiraan_kg, 0);
    const selisih = perk > 0 ? Math.round((Math.abs(kg - perk) / perk) * 1000) / 10 : 0;
    const lay = db.Layanan.find((x) => String(x.id_layanan) === String(p.layanan));
    const ekstra: Record<string, unknown> = { berat_jemput_kg: kg };
    if (lay && lay.satuan === 'kg') ekstra.harga_perkiraan = hitungHarga(lay, kg);
    const perlu = selisih > angka(cfg.batas_persetujuan_pelanggan_persen, 20);
    setStatus(p, perlu ? STATUS.MENUNGGU : STATUS.DIJEMPUT, u, ekstra);
    tugasSelesai(String(p.id_pesanan), 'jemput');
    buatTugas(String(p.id_pesanan), 'antar_ke_mitra', dr.id_driver, 'diterima');
    return {
      status: perlu ? STATUS.MENUNGGU : STATUS.DIJEMPUT,
      selisih_persen: selisih,
      harga: ekstra.harga_perkiraan || p.harga_perkiraan,
    };
  },
  berangkat_ke_mitra: (d, u) => {
    const dr = driverDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DIJEMPUT) throw new Error('Cucian belum siap diantar ke laundry');
    if (!p.id_mitra) throw new Error('Pesanan belum punya laundry tujuan. Hubungi admin.');
    setStatus(p, STATUS.MENUJU_MITRA, u);
    return { status: STATUS.MENUJU_MITRA };
  },
  serah_mitra: (d, u) => {
    const dr = driverDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.MENUJU_MITRA) throw new Error('Pesanan tidak sedang menuju laundry');
    if (!d.foto_base64) throw new Error('Foto serah-terima wajib');
    simpanBukti(String(p.id_pesanan), 'serah_mitra', d.foto_base64, null, '', u);
    tugasSelesai(String(p.id_pesanan), 'antar_ke_mitra');
    return { ok: true };
  },
  ambil_selesai: (d, u) => {
    const dr = driverDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.SIAP) throw new Error('Cucian belum siap diambil');
    if (!d.foto_base64) throw new Error('Foto cucian bersih wajib');
    simpanBukti(String(p.id_pesanan), 'ambil', d.foto_base64, null, '', u);
    setStatus(p, STATUS.DIANTAR, u);
    tugasSelesai(String(p.id_pesanan), 'ambil');
    buatTugas(String(p.id_pesanan), 'antar_ke_pelanggan', dr.id_driver, 'diterima');
    return { status: STATUS.DIANTAR };
  },
  antar_selesai: (d, u) => {
    const dr = driverDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DIANTAR) throw new Error('Cucian belum dalam perjalanan ke pelanggan');
    if (String(d.kode_serah) !== String(p.kode_serah)) {
      throw new Error('Kode serah-terima salah. Minta kode dari pelanggan.');
    }
    if (!d.foto_base64) throw new Error('Foto bukti diterima wajib');
    simpanBukti(String(p.id_pesanan), 'antar', d.foto_base64, null, '', u);
    const total = angka(p.harga_perkiraan, 0) + angka(p.biaya_antar, 0) - angka(p.diskon, 0);
    const sudahLunas = p.status_bayar === 'lunas';
    const tunai = p.metode_bayar === 'tunai';
    const nextStatusBayar = sudahLunas ? 'lunas' : tunai ? 'tunai_di_driver' : 'menunggu';
    setStatus(p, STATUS.SELESAI, u, {
      total_final: total,
      status_bayar: nextStatusBayar,
    });
    if (!sudahLunas) {
      db.Pembayaran.push({
        id_bayar: idBaru('Pembayaran', 'Y', 'id_bayar'),
        id_pesanan: p.id_pesanan,
        metode: p.metode_bayar,
        kanal: tunai ? 'Tunai di Kurir' : String(p.metode_bayar || 'digital').toUpperCase(),
        jumlah: total,
        status: nextStatusBayar,
        waktu: nowStr(),
      });
    }
    tugasSelesai(String(p.id_pesanan), 'antar_ke_pelanggan');
    return { status: STATUS.SELESAI, total_final: total, status_bayar: nextStatusBayar };
  },
  pembayaran_buat_tagihan: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Anda tidak punya akses ke pesanan ini');
    if (p.status === STATUS.BATAL) throw new Error('Pesanan sudah dibatalkan');
    if (p.status_bayar === 'lunas') {
      const existingPaid = db.Pembayaran.find(
        (x) => String(x.id_pesanan) === String(p.id_pesanan) && x.status === 'lunas',
      );
      if (existingPaid) return existingPaid;
    }
    const metode = ['qris', 'ewallet', 'va'].includes(String(d.metode || p.metode_bayar))
      ? String(d.metode || p.metode_bayar)
      : 'qris';
    const kanal = String(
      d.kanal ||
        (metode === 'qris' ? 'QRIS' : metode === 'ewallet' ? 'GoPay' : 'BCA Virtual Account'),
    );
    p.metode_bayar = metode;
    const jumlah =
      angka(p.total_final, 0) ||
      angka(p.harga_perkiraan, 0) + angka(p.biaya_antar, 0) - angka(p.diskon, 0);
    const numId = String(p.id_pesanan).replace(/\D/g, '').padStart(4, '0');
    const kodeBayar =
      metode === 'va'
        ? `8801${numId}${String(p.telepon || '0812').slice(-6)}`
        : metode === 'ewallet'
          ? `EW-${numId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
          : `QRIS-NYUCI-${numId}-${jumlah}`;
    const qrPayload = `00020101021226580014ID.CO.NYUCI.IN011593600503000${numId}520472115303360540${jumlah}5802ID5908NYUCI.IN6007JAKARTA62100506${p.id_pesanan}6304`;

    let tagihan = db.Pembayaran.find(
      (x) => String(x.id_pesanan) === String(p.id_pesanan) && x.status === 'menunggu',
    );
    if (tagihan) {
      tagihan.metode = metode;
      tagihan.kanal = kanal;
      tagihan.jumlah = jumlah;
      tagihan.kode_bayar = kodeBayar;
      tagihan.qr_payload = qrPayload;
      tagihan.batas_waktu = nowStr(60);
    } else {
      tagihan = {
        id_bayar: idBaru('Pembayaran', 'Y', 'id_bayar'),
        id_pesanan: p.id_pesanan,
        metode,
        kanal,
        jumlah,
        kode_bayar: kodeBayar,
        qr_payload: qrPayload,
        status: 'menunggu',
        batas_waktu: nowStr(60),
        waktu: nowStr(),
      };
      db.Pembayaran.push(tagihan);
    }
    p.status_bayar = 'menunggu';
    addLog(u, 'tagihan_digital', 'Pembayaran', String(tagihan.id_bayar), '', `${metode}:${jumlah}`);
    return tagihan;
  },
  pembayaran_konfirmasi: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Anda tidak punya akses ke pesanan ini');
    const jumlah =
      angka(p.total_final, 0) ||
      angka(p.harga_perkiraan, 0) + angka(p.biaya_antar, 0) - angka(p.diskon, 0);
    let tagihan = db.Pembayaran.find(
      (x) =>
        String(x.id_pesanan) === String(p.id_pesanan) &&
        (!d.id_bayar || String(x.id_bayar) === String(d.id_bayar)),
    );
    const ref = `PAY-${String(p.id_pesanan)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const waktuLunas = nowStr();
    if (!tagihan) {
      tagihan = {
        id_bayar: idBaru('Pembayaran', 'Y', 'id_bayar'),
        id_pesanan: p.id_pesanan,
        metode: d.metode || p.metode_bayar || 'qris',
        kanal: d.kanal || 'QRIS',
        jumlah,
        kode_bayar: ref,
        qr_payload: '',
        status: 'lunas',
        referensi: ref,
        waktu: waktuLunas,
        waktu_lunas: waktuLunas,
      };
      db.Pembayaran.push(tagihan);
    } else {
      tagihan.status = 'lunas';
      tagihan.jumlah = jumlah;
      tagihan.referensi = ref;
      tagihan.waktu_lunas = waktuLunas;
    }
    p.status_bayar = 'lunas';
    p.referensi_bayar = ref;
    p.waktu_lunas = waktuLunas;
    addLog(u, 'lunas_digital', 'Pesanan', String(p.id_pesanan), 'menunggu', ref);
    return tagihan;
  },
  lapor_kendala: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    if (!bolehLihat(p, u)) throw new Error('Ini bukan tugas Anda');
    return {
      id_tiket: buatTiket(
        String(p.id_pesanan),
        u.id,
        String(d.kategori || 'kendala_driver'),
        d.deskripsi,
        d.foto_base64,
      ),
    };
  },

  // Mitra
  mitra_status: (_d, u) => {
    const m = mitraDari(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    return {
      mitra: m,
      mesin: db.Mesin.filter((x) => String(x.id_mitra) === String(m.id_mitra)),
      sisa_kapasitas_kg: angka(m.kapasitas_harian_kg, 0) - angka(m.kapasitas_terpakai_kg, 0),
    };
  },
  mesin_set: (d, u) => {
    const m = mitraDari(u);
    const x = db.Mesin.find((r) => String(r.id_mesin) === String(d.id_mesin));
    if (!m || !x || String(x.id_mitra) !== String(m.id_mitra)) throw new Error('Mesin ini bukan milik Anda');
    if (!['kosong', 'jalan', 'rusak'].includes(String(d.status))) throw new Error('Status mesin tidak dikenal');
    const prev = x.status;
    x.status = d.status;
    x.selesai_pada = d.status === 'jalan' ? nowStr(angka(d.menit, 30)) : '';
    x.estimasi_baik = d.status === 'rusak' ? d.estimasi_baik || 'belum tahu' : '';
    x.update_terakhir = nowStr();
    m.update_terakhir = nowStr();
    addLog(u, 'mesin', 'Mesin', String(x.id_mesin), prev, d.status);
    return { status: x.status, selesai_pada: x.selesai_pada, estimasi_baik: x.estimasi_baik };
  },
  mitra_buka: (d, u) => {
    const m = mitraDari(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    m.status_buka = d.buka ? 'buka' : 'tutup';
    m.update_terakhir = nowStr();
    if (d.kapasitas_harian_kg !== undefined && d.kapasitas_harian_kg !== '') {
      m.kapasitas_harian_kg = angka(d.kapasitas_harian_kg, 0);
    }
    return { status_buka: m.status_buka, kapasitas_harian_kg: m.kapasitas_harian_kg };
  },
  mitra_konfirmasi: (_d, u) => {
    const m = mitraDari(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    m.update_terakhir = nowStr();
    if (m.status_buka === 'tidak_diketahui') m.status_buka = 'buka';
    return { status_buka: m.status_buka, update_terakhir: m.update_terakhir };
  },
  mitra_masuk: (_d, u) => {
    const m = mitraDari(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    return db.Pesanan.filter(
      (p) =>
        String(p.id_mitra) === String(m.id_mitra) &&
        [STATUS.MENUJU_MITRA, STATUS.DICUCI, STATUS.SIAP].includes(String(p.status) as typeof STATUS.DICUCI),
    ).map((p) => bersih(p, u));
  },
  mitra_terima: (d, u) => {
    const m = mitraDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if (p.status !== STATUS.MENUJU_MITRA) throw new Error('Cucian belum diantar driver');
    const kg = angka(d.berat_kg, 0);
    if (kg <= 0) throw new Error('Berat belum diisi');
    simpanBukti(String(p.id_pesanan), 'terima_mitra', d.foto_base64 || '', kg, '', u);
    const kj = angka(p.berat_jemput_kg, 0);
    const selisih = kj > 0 ? Math.round((Math.abs(kg - kj) / kj) * 1000) / 10 : 0;
    setStatus(p, STATUS.DICUCI, u, { berat_mitra_kg: kg, selisih_persen: selisih });
    const tol = angka(pengaturanMap().toleransi_selisih_berat_persen, 10);
    if (selisih > tol) {
      buatTiket(
        String(p.id_pesanan),
        u.id,
        'selisih_berat',
        `Berat driver ${kj} kg, berat mitra ${kg} kg (selisih ${selisih}%)`,
      );
    }
    return { status: STATUS.DICUCI, selisih_persen: selisih };
  },
  mitra_tolak: (d, u) => {
    const m = mitraDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if (![STATUS.DIPESAN, STATUS.DITUGASKAN, STATUS.DIJEMPUT, STATUS.MENUJU_MITRA].includes(String(p.status) as typeof STATUS.DIPESAN)) {
      throw new Error('Pesanan sudah dikerjakan, tidak bisa ditolak');
    }
    if (!String(d.alasan || '').trim()) throw new Error('Alasan menolak wajib diisi');
    const baru = pilihMitra(
      angka(p.lat, 0),
      angka(p.lng, 0),
      angka(p.berat_jemput_kg, angka(p.berat_perkiraan_kg, 0)),
      String(m.id_mitra),
    );
    p.id_mitra = baru ? baru.id_mitra : '';
    addLog(u, 'tolak', 'Pesanan', String(p.id_pesanan), m.id_mitra, baru ? baru.id_mitra : '');
    buatTiket(
      String(p.id_pesanan),
      u.id,
      'mitra_menolak',
      String(d.alasan) + (baru ? ` (dialihkan ke ${baru.nama_usaha})` : ' (belum ada mitra pengganti)'),
    );
    return { dialihkan_ke: baru ? baru.id_mitra : '' };
  },
  mitra_selesai: (d, u) => {
    const m = mitraDari(u);
    const p = ambilPesanan(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if (p.status !== STATUS.DICUCI) throw new Error('Cucian belum sedang dicuci');
    if (!d.foto_base64) throw new Error('Foto cucian bersih wajib');
    simpanBukti(String(p.id_pesanan), 'selesai', d.foto_base64, null, '', u);
    setStatus(p, STATUS.SIAP, u);
    if (p.id_driver) buatTugas(String(p.id_pesanan), 'ambil', p.id_driver, 'diterima');
    else buatTugas(String(p.id_pesanan), 'ambil', '', 'baru');
    return { status: STATUS.SIAP };
  },

  // Admin
  admin_papan: () => {
    const cfg = pengaturanMap();
    const semua = [...db.Pesanan]
      .sort((a, b) => String(b.id_pesanan).localeCompare(String(a.id_pesanan)))
      .slice(0, 300);
    const peringatan: Array<Record<string, unknown>> = [];
    for (const p of semua) {
      if (p.status === STATUS.DIPESAN && menitLalu(p.waktu_dibuat) > angka(cfg.batas_terima_tugas_menit, 5)) {
        peringatan.push({ tingkat: 'merah', id_pesanan: p.id_pesanan, pesan: 'Belum ada driver yang menerima' });
      }
      if (p.status === STATUS.MENUNGGU) {
        peringatan.push({ tingkat: 'kuning', id_pesanan: p.id_pesanan, pesan: 'Menunggu persetujuan pelanggan' });
      }
      if (
        [STATUS.DICUCI, STATUS.SIAP, STATUS.DIANTAR, STATUS.MENUJU_MITRA, STATUS.DIJEMPUT].includes(String(p.status) as typeof STATUS.DICUCI) &&
        angka(p.selisih_persen, 0) > angka(cfg.toleransi_selisih_berat_persen, 10)
      ) {
        peringatan.push({ tingkat: 'kuning', id_pesanan: p.id_pesanan, pesan: 'Selisih berat melewati toleransi' });
      }
      if (p.status !== STATUS.SELESAI && p.status !== STATUS.BATAL && p.status !== STATUS.DIPESAN && !p.id_mitra) {
        peringatan.push({ tingkat: 'merah', id_pesanan: p.id_pesanan, pesan: 'Belum punya laundry tujuan' });
      }
    }
    for (const m of db.Mitra) {
      if (m.aktif === 'ya' && m.status_buka === 'buka' && menitLalu(m.update_terakhir) > angka(cfg.batas_kedaluwarsa_status_mesin_menit, 120)) {
        peringatan.push({ tingkat: 'kuning', id_mitra: m.id_mitra, pesan: `${m.nama_usaha} belum memperbarui status mesin` });
      }
    }
    return { pesanan: semua, peringatan };
  },
  admin_kapasitas: () => ({ mitra: db.Mitra, mesin: db.Mesin }),
  admin_driver_daftar: () => db.Driver,
  admin_driver_verifikasi: (d, u) => {
    const dr = db.Driver.find((x) => String(x.id_driver) === String(d.id_driver));
    if (!dr) throw new Error('Driver tidak ditemukan');
    const prev = dr.status_verifikasi;
    dr.status_verifikasi = d.terverifikasi ? 'terverifikasi' : 'belum';
    addLog(u, 'verifikasi', 'Driver', String(dr.id_driver), prev, dr.status_verifikasi);
    return true;
  },
  admin_tugaskan_driver: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    const dr = db.Driver.find((x) => String(x.id_driver) === String(d.id_driver));
    if (!dr) throw new Error('Driver tidak ditemukan');
    const tugas = db.Tugas.find((t) => String(t.id_pesanan) === String(p.id_pesanan) && t.status !== 'selesai');
    if (tugas) {
      tugas.id_driver = dr.id_driver;
      tugas.status = 'diterima';
      tugas.diterima = nowStr();
    } else {
      buatTugas(String(p.id_pesanan), 'jemput', dr.id_driver, 'diterima');
    }
    const prev = p.id_driver;
    p.id_driver = dr.id_driver;
    if (p.status === STATUS.DIPESAN) setStatus(p, STATUS.DITUGASKAN, u);
    addLog(u, 'tugaskan_driver', 'Pesanan', String(p.id_pesanan), prev, dr.id_driver);
    return true;
  },
  admin_tugaskan_mitra: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    const m = db.Mitra.find((x) => String(x.id_mitra) === String(d.id_mitra));
    if (!m) throw new Error('Mitra tidak ditemukan');
    const prev = p.id_mitra;
    p.id_mitra = m.id_mitra;
    addLog(u, 'tugaskan_mitra', 'Pesanan', String(p.id_pesanan), prev, m.id_mitra);
    return true;
  },
  admin_pesan_untuk: (d, u) => {
    const tel = normTel(d.telepon);
    if (tel.length < 9) throw new Error('Nomor HP pelanggan tidak benar');
    let pel = db.Pengguna.find((x) => normTel(x.telepon) === tel);
    if (!pel) {
      const id = idBaru('Pengguna', 'U', 'id_pengguna');
      pel = {
        id_pengguna: id,
        nama: d.nama || 'Pelanggan',
        telepon: tel,
        peran: 'pelanggan',
        kode_akses: String(1000 + Math.floor(Math.random() * 9000)),
        status: 'aktif',
        dibuat: nowStr(),
      };
      db.Pengguna.push(pel);
    }
    return buatPesanan(
      d,
      { id: String(pel.id_pengguna), nama: String(pel.nama), telepon: tel },
      u,
    );
  },
  admin_batal: (d, u) => {
    const p = ambilPesanan(d.id_pesanan);
    setStatus(p, STATUS.BATAL, u);
    return true;
  },
  admin_tiket_daftar: () =>
    [...db.Tiket].sort((a, b) => String(b.id_tiket).localeCompare(String(a.id_tiket))),
  admin_tiket_ubah: (d, u) => {
    const t = db.Tiket.find((x) => String(x.id_tiket) === String(d.id_tiket));
    if (!t) throw new Error('Tiket tidak ditemukan');
    const cfg = pengaturanMap();
    if (
      u.peran === 'admin' &&
      d.kompensasi !== undefined &&
      d.kompensasi !== '' &&
      cfg.batas_refund_admin !== '' &&
      angka(d.kompensasi, 0) > angka(cfg.batas_refund_admin, 0)
    ) {
      throw new Error('Kompensasi melewati batas admin. Minta persetujuan super admin.');
    }
    const prev = t.status;
    if (d.status !== undefined) t.status = d.status;
    if (d.penanggung_jawab !== undefined) t.penanggung_jawab = d.penanggung_jawab;
    if (d.kompensasi !== undefined) t.kompensasi = d.kompensasi;
    if (d.status === 'selesai') t.selesai = nowStr();
    addLog(u, 'tiket', 'Tiket', String(t.id_tiket), prev, JSON.stringify({ status: t.status, kompensasi: t.kompensasi }));
    return true;
  },

  // Super Admin
  super_daftar: (d) => {
    const tab = String(d.tab || '') as keyof DbData;
    const allowed = ['Layanan', 'Pengaturan', 'Promo', 'Mitra', 'Mesin', 'Pengguna', 'Driver', 'Pembayaran', 'Log'];
    if (!allowed.includes(tab)) throw new Error('Tab tidak diizinkan');
    const rows = db[tab] as Array<Record<string, unknown>>;
    return rows.map((r) => {
      if (tab === 'Pengguna') {
        const clone = { ...r };
        delete clone.kode_akses;
        return clone;
      }
      return r;
    });
  },
  super_simpan: (d, u) => {
    const peta: Record<string, [keyof DbData, string, string]> = {
      Layanan: ['Layanan', 'id_layanan', 'L'],
      Pengaturan: ['Pengaturan', 'kunci', ''],
      Promo: ['Promo', 'id_promo', 'R'],
      Mitra: ['Mitra', 'id_mitra', 'M'],
      Mesin: ['Mesin', 'id_mesin', 'MS'],
      Pengguna: ['Pengguna', 'id_pengguna', 'U'],
      Driver: ['Driver', 'id_driver', 'D'],
    };
    const cfg = peta[String(d.tab || '')];
    if (!cfg) throw new Error('Tab tidak boleh diubah dari sini');
    const [tab, kolom, awalan] = cfg;
    const baris = { ...((d.data as Record<string, unknown>) || {}) };
    if (!baris[kolom]) {
      if (!awalan) throw new Error('Kunci wajib diisi');
      baris[kolom] = idBaru(tab, awalan, kolom);
    }
    const rows = db[tab] as Array<Record<string, unknown>>;
    const existing = rows.find((x) => String(x[kolom]) === String(baris[kolom]));
    if (existing) {
      Object.assign(existing, baris);
      addLog(u, 'ubah', String(d.tab), String(baris[kolom]), '', JSON.stringify(baris));
    } else {
      rows.push(baris);
      addLog(u, 'tambah', String(d.tab), String(baris[kolom]), '', JSON.stringify(baris));
    }
    return { [kolom]: baris[kolom] };
  },
  super_laporan: () => {
    const hitung: Record<string, number> = {};
    for (const p of db.Pesanan) {
      const st = String(p.status);
      hitung[st] = (hitung[st] || 0) + 1;
    }
    const selesai = db.Pesanan.filter((p) => p.status === STATUS.SELESAI);
    const rated = selesai.filter((p) => p.rating !== '' && p.rating !== undefined);
    return {
      total_pesanan: db.Pesanan.length,
      per_status: hitung,
      pendapatan_selesai: selesai.reduce((acc, p) => acc + angka(p.total_final, 0), 0),
      rata_rating: rated.length
        ? Math.round((rated.reduce((acc, p) => acc + angka(p.rating, 0), 0) / rated.length) * 10) / 10
        : null,
      tiket_terbuka: db.Tiket.filter((t) => t.status !== 'selesai').length,
    };
  },
  super_analisa_pendapatan: (d) => {
    const periode = (['semua', '7hari', 'hari_ini'].includes(String(d.periode))
      ? String(d.periode)
      : 'semua') as 'semua' | '7hari' | 'hari_ini';

    const todayStr = nowStr().slice(0, 10);
    const sevenDaysAgo = new Date(Date.now() - 6 * 86400000 + 7 * 3600000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const cutoff7d = `${sevenDaysAgo.getUTCFullYear()}-${pad(sevenDaysAgo.getUTCMonth() + 1)}-${pad(sevenDaysAgo.getUTCDate())}`;

    const dalamPeriode = (waktu: unknown) => {
      const tgl = String(waktu || '').slice(0, 10);
      if (periode === 'hari_ini') return tgl === todayStr;
      if (periode === '7hari') return tgl >= cutoff7d;
      return true;
    };

    const pesananPeriode = db.Pesanan.filter(
      (p) => p.status !== STATUS.BATAL && dalamPeriode(p.waktu_dibuat),
    );
    const pesananRealisasi = pesananPeriode.filter(
      (p) => p.status === STATUS.SELESAI || p.status_bayar === 'lunas',
    );
    const pesananPipeline = pesananPeriode.filter(
      (p) => p.status !== STATUS.SELESAI && p.status_bayar !== 'lunas',
    );

    let pendapatanCuci = 0;
    let pendapatanAntar = 0;
    let totalKotor = 0;
    let estimasiKomisiPlatform = 0;
    let totalLunasDigital = 0;
    let totalTunai = 0;

    const mitraMap: Record<
      string,
      {
        id_mitra: string;
        nama_usaha: string;
        jumlah_pesanan: number;
        pendapatan_cuci: number;
        bagi_hasil_persen: number;
        komisi_platform: number;
        hak_mitra: number;
      }
    > = {};

    for (const m of db.Mitra) {
      mitraMap[String(m.id_mitra)] = {
        id_mitra: String(m.id_mitra),
        nama_usaha: String(m.nama_usaha),
        jumlah_pesanan: 0,
        pendapatan_cuci: 0,
        bagi_hasil_persen: angka(m.bagi_hasil_persen, 15),
        komisi_platform: 0,
        hak_mitra: 0,
      };
    }

    const layananMap: Record<
      string,
      {
        id_layanan: string;
        nama: string;
        satuan: string;
        jumlah_pesanan: number;
        total_unit: number;
        pendapatan: number;
        persen: number;
      }
    > = {};

    for (const l of db.Layanan) {
      layananMap[String(l.id_layanan)] = {
        id_layanan: String(l.id_layanan),
        nama: String(l.nama),
        satuan: String(l.satuan),
        jumlah_pesanan: 0,
        total_unit: 0,
        pendapatan: 0,
        persen: 0,
      };
    }

    const metodeLabels: Record<string, string> = {
      tunai: 'Tunai di Kurir',
      qris: 'QRIS',
      ewallet: 'E-Wallet',
      va: 'Virtual Account',
    };
    const metodeMap: Record<
      string,
      { metode: string; label: string; jumlah_transaksi: number; total: number; lunas: number }
    > = {
      tunai: { metode: 'tunai', label: metodeLabels.tunai, jumlah_transaksi: 0, total: 0, lunas: 0 },
      qris: { metode: 'qris', label: metodeLabels.qris, jumlah_transaksi: 0, total: 0, lunas: 0 },
      ewallet: { metode: 'ewallet', label: metodeLabels.ewallet, jumlah_transaksi: 0, total: 0, lunas: 0 },
      va: { metode: 'va', label: metodeLabels.va, jumlah_transaksi: 0, total: 0, lunas: 0 },
    };

    for (const p of pesananRealisasi) {
      const cuci = Math.max(0, angka(p.harga_perkiraan, 0) - angka(p.diskon, 0));
      const antar = angka(p.biaya_antar, 0);
      const total = angka(p.total_final, 0) || cuci + antar;

      pendapatanCuci += cuci;
      pendapatanAntar += antar;
      totalKotor += total;

      const mKey = String(p.id_mitra || '');
      const mInfo = mitraMap[mKey];
      const persenBagi = mInfo ? mInfo.bagi_hasil_persen : 15;
      const komisi = Math.round((cuci * persenBagi) / 100);
      estimasiKomisiPlatform += komisi;

      if (mInfo) {
        mInfo.jumlah_pesanan += 1;
        mInfo.pendapatan_cuci += cuci;
        mInfo.komisi_platform += komisi;
        mInfo.hak_mitra += cuci - komisi;
      }

      const lKey = String(p.layanan || '');
      if (layananMap[lKey]) {
        const lay = layananMap[lKey];
        lay.jumlah_pesanan += 1;
        lay.total_unit +=
          lay.satuan === 'potong'
            ? angka(p.jumlah_potong, 0)
            : angka(p.berat_mitra_kg, angka(p.berat_jemput_kg, angka(p.berat_perkiraan_kg, 0)));
        lay.pendapatan += total;
      }

      const met = String(p.metode_bayar || 'tunai');
      if (!metodeMap[met]) {
        metodeMap[met] = {
          metode: met,
          label: metodeLabels[met] || met.toUpperCase(),
          jumlah_transaksi: 0,
          total: 0,
          lunas: 0,
        };
      }
      metodeMap[met].jumlah_transaksi += 1;
      metodeMap[met].total += total;
      if (p.status_bayar === 'lunas' || p.status_bayar === 'tunai_di_driver') {
        metodeMap[met].lunas += total;
      }

      if (met === 'tunai') totalTunai += total;
      else if (p.status_bayar === 'lunas') totalLunasDigital += total;
    }

    const totalUpahDriver = db.Tugas.filter(
      (t) => t.status === 'selesai' && dalamPeriode(t.selesai || t.dibuat),
    ).reduce((acc, t) => acc + angka(t.upah, 0), 0);

    const pipelineBerjalan = pesananPipeline.reduce(
      (acc, p) => acc + angka(p.harga_perkiraan, 0) + angka(p.biaya_antar, 0) - angka(p.diskon, 0),
      0,
    );

    const perLayanan = Object.values(layananMap).map((l) => ({
      ...l,
      total_unit: Math.round(l.total_unit * 10) / 10,
      persen: totalKotor > 0 ? Math.round((l.pendapatan / totalKotor) * 1000) / 10 : 0,
    }));
    perLayanan.sort((a, b) => b.pendapatan - a.pendapatan);

    const perMitra = Object.values(mitraMap).sort((a, b) => b.pendapatan_cuci - a.pendapatan_cuci);

    const trenHarian: Array<{
      tanggal: string;
      label: string;
      jumlah_pesanan: number;
      pendapatan: number;
      digital: number;
      tunai: number;
    }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const dt = new Date(Date.now() - offset * 86400000 + 7 * 3600000);
      const ymd = `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
      const label = `${pad(dt.getUTCDate())}/${pad(dt.getUTCMonth() + 1)}`;
      const rows = db.Pesanan.filter(
        (p) =>
          p.status !== STATUS.BATAL &&
          (p.status === STATUS.SELESAI || p.status_bayar === 'lunas') &&
          String(p.waktu_dibuat || '').slice(0, 10) === ymd,
      );
      let dayTotal = 0;
      let dayDigital = 0;
      let dayTunai = 0;
      for (const r of rows) {
        const val = angka(r.total_final, 0) || angka(r.harga_perkiraan, 0) + angka(r.biaya_antar, 0);
        dayTotal += val;
        if (r.metode_bayar === 'tunai') dayTunai += val;
        else dayDigital += val;
      }
      trenHarian.push({
        tanggal: ymd,
        label,
        jumlah_pesanan: rows.length,
        pendapatan: dayTotal,
        digital: dayDigital,
        tunai: dayTunai,
      });
    }

    return {
      periode,
      ringkasan: {
        total_pendapatan_kotor: totalKotor,
        pendapatan_cuci: pendapatanCuci,
        pendapatan_antar: pendapatanAntar,
        estimasi_komisi_platform: estimasiKomisiPlatform,
        hak_mitra_bersih: pendapatanCuci - estimasiKomisiPlatform,
        total_upah_driver: totalUpahDriver,
        rata_rata_nilai_pesanan:
          pesananRealisasi.length > 0 ? Math.round(totalKotor / pesananRealisasi.length) : 0,
        jumlah_pesanan_pendapatan: pesananRealisasi.length,
        pipeline_berjalan: pipelineBerjalan,
        total_lunas_digital: totalLunasDigital,
        total_tunai: totalTunai,
      },
      per_metode: Object.values(metodeMap),
      per_layanan: perLayanan,
      per_mitra: perMitra,
      tren_harian: trenHarian,
    };
  },
  pesanan_ekspor_sheet: () => {
    const cols = [
      'id_pesanan', 'waktu_dibuat', 'id_pelanggan', 'nama_pelanggan', 'telepon',
      'alamat_teks', 'patokan', 'lat', 'lng', 'layanan', 'ukuran_perkiraan',
      'berat_perkiraan_kg', 'jumlah_potong', 'catatan', 'foto_pelanggan_url',
      'jendela_jemput', 'estimasi_kembali', 'id_mitra', 'id_driver', 'status',
      'berat_jemput_kg', 'berat_mitra_kg', 'selisih_persen', 'harga_perkiraan',
      'biaya_antar', 'diskon', 'total_final', 'metode_bayar', 'status_bayar',
      'kode_serah', 'rating', 'komentar',
    ];
    const esc = (v: unknown) => {
      const s = v === undefined || v === null ? '' : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      cols.join(','),
      ...db.Pesanan.map((p) =>
        cols.map((c) => esc((p as unknown as Record<string, unknown>)[c])).join(','),
      ),
    ];
    return { csv: lines.join('\n'), jumlah: db.Pesanan.length };
  },
  pesanan_impor_sheet: (d) => {
    const csv = String(d.csv || '').trim();
    if (!csv) throw new Error('Isi CSV kosong');
    const parseCsvLine = (line: string): string[] => {
      const out: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur);
      return out;
    };
    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV hanya berisi header tanpa baris pesanan');
    const headers = parseCsvLine(lines[0]).map((h) => h.trim());
    if (!headers.includes('id_pesanan')) {
      throw new Error('Header CSV tidak cocok dengan format sheet Pesanan (kolom id_pesanan wajib ada)');
    }
    let inserted = 0;
    let updated = 0;
    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i]);
      const rowObj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        rowObj[h] = vals[idx] ?? '';
      });
      const id = String(rowObj.id_pesanan || '').trim();
      if (!id) continue;
      const existing = db.Pesanan.find((p) => String(p.id_pesanan) === id);
      const normalized = {
        id_pesanan: id,
        waktu_dibuat: String(rowObj.waktu_dibuat || nowStr()),
        id_pelanggan: String(rowObj.id_pelanggan || ''),
        nama_pelanggan: String(rowObj.nama_pelanggan || 'Pelanggan'),
        telepon: normTel(rowObj.telepon),
        alamat_teks: String(rowObj.alamat_teks || ''),
        patokan: String(rowObj.patokan || ''),
        lat: angka(rowObj.lat, -7.2325),
        lng: angka(rowObj.lng, 112.7485),
        layanan: String(rowObj.layanan || 'L0001'),
        ukuran_perkiraan: String(rowObj.ukuran_perkiraan || ''),
        berat_perkiraan_kg: rowObj.berat_perkiraan_kg === '' ? '' : angka(rowObj.berat_perkiraan_kg, 0),
        jumlah_potong: rowObj.jumlah_potong === '' ? '' : angka(rowObj.jumlah_potong, 0),
        catatan: String(rowObj.catatan || ''),
        foto_pelanggan_url: String(rowObj.foto_pelanggan_url || ''),
        jendela_jemput: String(rowObj.jendela_jemput || ''),
        estimasi_kembali: String(rowObj.estimasi_kembali || ''),
        id_mitra: String(rowObj.id_mitra || ''),
        id_driver: String(rowObj.id_driver || ''),
        status: String(rowObj.status || STATUS.DIPESAN),
        berat_jemput_kg: rowObj.berat_jemput_kg === '' ? '' : angka(rowObj.berat_jemput_kg, 0),
        berat_mitra_kg: rowObj.berat_mitra_kg === '' ? '' : angka(rowObj.berat_mitra_kg, 0),
        selisih_persen: rowObj.selisih_persen === '' ? '' : angka(rowObj.selisih_persen, 0),
        harga_perkiraan: angka(rowObj.harga_perkiraan, 0),
        biaya_antar: angka(rowObj.biaya_antar, 0),
        diskon: angka(rowObj.diskon, 0),
        total_final: rowObj.total_final === '' ? '' : angka(rowObj.total_final, 0),
        metode_bayar: String(rowObj.metode_bayar || 'tunai'),
        status_bayar: String(rowObj.status_bayar || 'belum'),
        kode_serah: String(rowObj.kode_serah || ''),
        rating: rowObj.rating === '' ? '' : angka(rowObj.rating, 0),
        komentar: String(rowObj.komentar || ''),
      };
      if (existing) {
        Object.assign(existing, normalized);
        updated++;
      } else {
        db.Pesanan.push(normalized);
        inserted++;
      }
    }
    return { inserted, updated, total: inserted + updated };
  },
  super_wilayah_set: (d, u) => {
    const aktif = Boolean(d.wilayah_terbatas_aktif);
    const nama = String(d.wilayah_nama || 'Surabaya Utara (Fokus Kec. Semampir)').trim();
    const pusatLat = angka(d.wilayah_pusat_lat, -7.2325);
    const pusatLng = angka(d.wilayah_pusat_lng, 112.7485);
    const radiusKm = Math.max(0.5, angka(d.wilayah_radius_km, 3.5));
    const kecArr = Array.isArray(d.wilayah_kecamatan_diizinkan)
      ? d.wilayah_kecamatan_diizinkan.map((x) => String(x).trim()).filter(Boolean)
      : String(d.wilayah_kecamatan_diizinkan || 'Semampir')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);

    if (aktif && kecArr.length === 0) {
      throw new Error('Pilih minimal satu kecamatan yang dibuka.');
    }

    const updates: Array<[string, string | number]> = [
      ['wilayah_terbatas_aktif', aktif ? 'ya' : 'tidak'],
      ['wilayah_nama', nama],
      ['wilayah_pusat_lat', pusatLat],
      ['wilayah_pusat_lng', pusatLng],
      ['wilayah_radius_km', radiusKm],
      ['wilayah_kecamatan_diizinkan', kecArr.join(', ')],
    ];

    for (const [kunci, nilai] of updates) {
      const row = db.Pengaturan.find((x) => String(x.kunci) === kunci);
      if (row) {
        row.nilai = nilai;
      } else {
        db.Pengaturan.push({ kunci, nilai, keterangan: kunci });
      }
    }

    addLog(
      u,
      'wilayah',
      'Pengaturan',
      'wilayah_jangkauan',
      '',
      JSON.stringify({ aktif, nama, radiusKm, kecArr }),
    );
    return buildInfoPublik();
  },
};

const HAK: Record<string, string[]> = {
  keluar: ['*'],
  saya: ['*'],
  layanan_daftar: ['*'],
  info_publik: ['*'],
  foto_ambil: ['*'],
  pesanan_detail: ['*'],
  pesanan_buat: ['pelanggan'],
  pesanan_saya: ['pelanggan'],
  pesanan_batal: ['pelanggan'],
  setuju_harga: ['pelanggan'],
  rating_beri: ['pelanggan'],
  komplain: ['pelanggan', 'admin', 'superadmin'],
  pembayaran_buat_tagihan: ['pelanggan', 'admin', 'superadmin'],
  pembayaran_konfirmasi: ['pelanggan', 'admin', 'superadmin'],
  driver_semua: ['driver'],
  mitra_semua: ['mitra'],
  admin_semua: ['admin', 'superadmin'],
  driver_saya: ['driver'],
  online_set: ['driver'],
  lokasi_set: ['driver'],
  tugas_tersedia: ['driver'],
  tugas_terima: ['driver'],
  tugas_saya: ['driver'],
  jemput_selesai: ['driver'],
  berangkat_ke_mitra: ['driver'],
  serah_mitra: ['driver'],
  ambil_selesai: ['driver'],
  antar_selesai: ['driver'],
  lapor_kendala: ['driver', 'mitra'],
  mitra_status: ['mitra'],
  mesin_set: ['mitra'],
  mitra_buka: ['mitra'],
  mitra_konfirmasi: ['mitra'],
  mitra_masuk: ['mitra'],
  mitra_terima: ['mitra'],
  mitra_tolak: ['mitra'],
  mitra_selesai: ['mitra'],
  admin_papan: ['admin', 'superadmin'],
  admin_kapasitas: ['admin', 'superadmin'],
  admin_driver_daftar: ['admin', 'superadmin'],
  admin_driver_verifikasi: ['admin', 'superadmin'],
  admin_tugaskan_driver: ['admin', 'superadmin'],
  admin_tugaskan_mitra: ['admin', 'superadmin'],
  admin_pesan_untuk: ['admin', 'superadmin'],
  admin_batal: ['admin', 'superadmin'],
  admin_tiket_daftar: ['admin', 'superadmin'],
  admin_tiket_ubah: ['admin', 'superadmin'],
  pesanan_ekspor_sheet: ['admin', 'superadmin'],
  pesanan_impor_sheet: ['admin', 'superadmin'],
  super_daftar: ['superadmin'],
  super_simpan: ['superadmin'],
  super_laporan: ['superadmin'],
  super_analisa_pendapatan: ['superadmin'],
  super_wilayah_set: ['superadmin'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  app.use(express.text({ limit: '15mb', type: 'text/plain' }));

  app.get('/api/gas', (_req: Request, res: Response) => {
    res.json({ ok: true, pesan: 'API Nyuci.in aktif (Lingkungan Lokal)' });
  });

  app.post('/api/gas-test', async (req: Request, res: Response) => {
    const rawTarget = String(req.body?.target || '').trim();
    if (!rawTarget || rawTarget === '/api/gas') {
      res.json({
        ok: true,
        resolvedUrl: '/api/gas',
        pesan: 'Server Lokal Nyuci.in aktif dan siap digunakan.',
      });
      return;
    }

    let resolvedUrl = rawTarget;
    if (/^AKfy[a-zA-Z0-9_-]{20,}$/.test(rawTarget)) {
      resolvedUrl = `https://script.google.com/macros/s/${rawTarget}/exec`;
    } else if (/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/?$/.test(rawTarget)) {
      resolvedUrl = `${rawTarget.replace(/\/$/, '')}/exec`;
    }

    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+/.test(resolvedUrl)) {
      res.json({
        ok: false,
        resolvedUrl,
        pesan: 'Format ID Penerapan atau URL Apps Script tidak dikenali.',
      });
      return;
    }

    try {
      const getRes = await fetch(resolvedUrl, { redirect: 'follow' });
      const getText = await getRes.text();
      if (getText.includes('accounts.google.com') || getText.includes('ServiceLogin')) {
        res.json({
          ok: false,
          resolvedUrl,
          needsAnyoneAccess: true,
          pesan: 'Web App Apps Script membutuhkan akses publik ("Siapa saja" / Anyone).',
        });
        return;
      }
      if (getText.includes('Script function not found: doGet')) {
        res.json({
          ok: false,
          resolvedUrl,
          missingCodeGs: true,
          pesan:
            'Deployment Apps Script aktif & bisa dijangkau, tetapi file Code.gs (fungsi doGet & doPost) belum dipasang atau versi deployment belum diperbarui.',
        });
        return;
      }
      const parsed = JSON.parse(getText) as { ok?: boolean; pesan?: string; spreadsheet?: string };
      if (parsed.ok) {
        res.json({
          ok: true,
          resolvedUrl,
          spreadsheet: parsed.spreadsheet || '',
          pesan: `${parsed.pesan || 'Apps Script terhubung'}${parsed.spreadsheet ? ` · Sheet: ${parsed.spreadsheet}` : ''}`,
        });
        return;
      }
      res.json({ ok: false, resolvedUrl, pesan: 'Respons Apps Script tidak valid.' });
    } catch (err) {
      res.json({
        ok: false,
        resolvedUrl,
        pesan: err instanceof Error ? err.message : 'Gagal menghubungi Google Apps Script.',
      });
    }
  });

  app.post('/api/gas', (req: Request, res: Response) => {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const aksi = String(body?.aksi || '');
      const fn = AKSI[aksi];
      if (!fn) {
        res.json({ ok: false, error: 'Aksi tidak dikenal' });
        return;
      }
      let user: SessionUser | null = null;
      if (aksi !== 'login' && aksi !== 'daftar' && aksi !== 'info_publik') {
        user = userDariToken(body?.token);
        if (!user) {
          res.json({ ok: false, error: 'Sesi habis. Silakan masuk lagi.', kode: 'SESI' });
          return;
        }
        const hak = HAK[aksi] || [];
        if (!hak.includes('*') && !hak.includes(user.peran)) {
          res.json({ ok: false, error: 'Anda tidak punya akses untuk ini' });
          return;
        }
      }
      const data = fn((body?.data || {}) as Record<string, unknown>, user as SessionUser);
      saveDb(db);
      res.json({ ok: true, data });
    } catch (err) {
      res.json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nyuci.in berjalan di http://localhost:${PORT}`);
  });
}

startServer();
