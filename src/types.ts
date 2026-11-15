export type Peran = 'pelanggan' | 'driver' | 'mitra' | 'admin' | 'superadmin';

export type MetodeBayar = 'tunai' | 'qris' | 'ewallet' | 'va';

export interface User {
  id: string;
  nama: string;
  peran: Peran;
  telepon: string;
}

export interface Layanan {
  id_layanan: string;
  nama: string;
  satuan: 'kg' | 'potong';
  harga: number;
  minimum_order: number;
  aktif: string;
}

export interface InfoPublik {
  kebijakan_ganti_rugi: string;
  nomor_admin_wa: string;
  biaya_jemput_antar_dasar: number;
  minimum_order: number;
  wilayah_terbatas_aktif: boolean;
  wilayah_nama: string;
  wilayah_pusat_lat: number;
  wilayah_pusat_lng: number;
  wilayah_radius_km: number;
  wilayah_kecamatan_diizinkan: string[];
}

export interface MitraInfo {
  id_mitra: string;
  nama_usaha: string;
  alamat: string;
  lat: number;
  lng: number;
}

export interface MitraFull extends MitraInfo {
  id_pengguna: string;
  jam_buka: string;
  jam_tutup: string;
  kapasitas_harian_kg: number;
  kapasitas_terpakai_kg: number;
  status_buka: 'buka' | 'tutup' | 'tidak_diketahui';
  mou_status: string;
  aktif: string;
  bagi_hasil_persen?: number;
  update_terakhir: string;
}

export interface Mesin {
  id_mesin: string;
  id_mitra: string;
  nomor: string;
  status: 'kosong' | 'jalan' | 'rusak';
  selesai_pada: string;
  estimasi_baik: string;
  update_terakhir: string;
}

export interface Driver {
  id_driver: string;
  id_pengguna: string;
  nama: string;
  telepon: string;
  kendaraan: string;
  plat: string;
  status_verifikasi: string;
  status_online: 'online' | 'offline';
  lat_terakhir: number;
  lng_terakhir: number;
  saldo: number;
}

export interface Pesanan {
  id_pesanan: string;
  waktu_dibuat: string;
  id_pelanggan: string;
  nama_pelanggan: string;
  telepon: string;
  alamat_teks: string;
  patokan: string;
  lat: number;
  lng: number;
  layanan: string;
  ukuran_perkiraan: string;
  berat_perkiraan_kg: number | string;
  berat_jemput_kg?: number | string;
  berat_mitra_kg?: number | string;
  selisih_persen?: number | string;
  jumlah_potong: number | string;
  catatan: string;
  jendela_jemput: string;
  id_mitra: string;
  id_driver: string;
  status: string;
  harga_perkiraan: number;
  biaya_antar: number;
  diskon: number;
  total_final?: number | string;
  metode_bayar: string;
  status_bayar: string;
  referensi_bayar?: string;
  waktu_lunas?: string;
  kode_serah?: string;
  rating?: number | string;
  komentar?: string;
  mitra?: MitraInfo | null;
}

export interface BuktiFoto {
  id_bukti: string;
  tahap: string;
  berat_kg: number | string;
  waktu: string;
  ada_foto: boolean;
  ada_timbangan: boolean;
}

export interface PesananDetail {
  pesanan: Pesanan;
  mitra: MitraInfo | null;
  bukti: BuktiFoto[];
}

export interface TugasTersedia {
  id_tugas: string;
  id_pesanan: string;
  alamat_teks: string;
  patokan: string;
  lat: number;
  lng: number;
  berat_perkiraan_kg: number | string;
  jendela_jemput: string;
  upah: number;
  jarak_km: number | null;
}

export interface Tiket {
  id_tiket: string;
  id_pesanan: string;
  pelapor: string;
  kategori: string;
  deskripsi: string;
  status: string;
  penanggung_jawab: string;
  batas_waktu: string;
  kompensasi: number | string;
  dibuat: string;
  selesai: string;
}

export interface Peringatan {
  tingkat: 'merah' | 'kuning';
  id_pesanan?: string;
  id_mitra?: string;
  pesan: string;
}

export interface PengaturanItem {
  kunci: string;
  nilai: string | number;
  keterangan: string;
}

export interface Laporan {
  total_pesanan: number;
  per_status: Record<string, number>;
  pendapatan_selesai: number;
  rata_rating: number | null;
  tiket_terbuka: number;
}

export interface TagihanDigital {
  id_bayar: string;
  id_pesanan: string;
  metode: MetodeBayar;
  kanal: string;
  jumlah: number;
  kode_bayar: string;
  qr_payload: string;
  status: 'menunggu' | 'lunas';
  batas_waktu: string;
  referensi?: string;
  waktu_lunas?: string;
}

export interface AnalisaPendapatan {
  periode: 'semua' | '7hari' | 'hari_ini';
  ringkasan: {
    total_pendapatan_kotor: number;
    pendapatan_cuci: number;
    pendapatan_antar: number;
    estimasi_komisi_platform: number;
    hak_mitra_bersih: number;
    total_upah_driver: number;
    rata_rata_nilai_pesanan: number;
    jumlah_pesanan_pendapatan: number;
    pipeline_berjalan: number;
    total_lunas_digital: number;
    total_tunai: number;
  };
  per_metode: Array<{
    metode: string;
    label: string;
    jumlah_transaksi: number;
    total: number;
    lunas: number;
  }>;
  per_layanan: Array<{
    id_layanan: string;
    nama: string;
    satuan: string;
    jumlah_pesanan: number;
    total_unit: number;
    pendapatan: number;
    persen: number;
  }>;
  per_mitra: Array<{
    id_mitra: string;
    nama_usaha: string;
    jumlah_pesanan: number;
    pendapatan_cuci: number;
    bagi_hasil_persen: number;
    komisi_platform: number;
    hak_mitra: number;
  }>;
  tren_harian: Array<{
    tanggal: string;
    label: string;
    jumlah_pesanan: number;
    pendapatan: number;
    digital: number;
    tunai: number;
  }>;
}
