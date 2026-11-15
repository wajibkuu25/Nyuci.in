/**
 * NYUCI.IN - Backend Google Apps Script (Terintegrasi Database nyuci.in)
 * Satu pintu API: doGet() & doPost({aksi, token, data}).
 *
 * CARA PASANG CEPAT:
 * 1. Buka Google Sheet "Database nyuci.in" -> Ekstensi -> Apps Script.
 * 2. Ganti seluruh isi Code.gs dengan file ini lalu Simpan.
 * 3. Klik Terapkan (Deploy) -> Kelola penerapan -> Edit -> Versi: Versi baru -> Terapkan.
 *    (Atau gunakan Deployment ID Anda: AKfycby2d91kMjuQfvK_c2Yfh4-604w-D518jaJgEeKFdvzLYBEXRxGD594UwqLf7YRcrmU9gg)
 */

const SS_ID = ''; // Kosongkan jika dipasang dari Ekstensi > Apps Script di Google Sheet "Database nyuci.in", atau isi ID Spreadsheet di sini.
const ZONA = 'Asia/Jakarta';
const TOKEN_DETIK = 21600; // 6 jam
const FOLDER_FOTO = 'Foto Nyuci.in';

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
};

// Header resmi tab Pesanan sesuai Database nyuci.in
const PESANAN_HEADERS = [
  'id_pesanan', 'waktu_dibuat', 'id_pelanggan', 'nama_pelanggan', 'telepon',
  'alamat_teks', 'patokan', 'lat', 'lng', 'layanan', 'ukuran_perkiraan',
  'berat_perkiraan_kg', 'jumlah_potong', 'catatan', 'foto_pelanggan_url',
  'jendela_jemput', 'estimasi_kembali', 'id_mitra', 'id_driver', 'status',
  'berat_jemput_kg', 'berat_mitra_kg', 'selisih_persen', 'harga_perkiraan',
  'biaya_antar', 'diskon', 'total_final', 'metode_bayar', 'status_bayar',
  'kode_serah', 'rating', 'komentar',
];

/* ===================== PINTU MASUK ===================== */

function doGet() {
  let infoSheet = 'belum terhubung';
  try {
    infoSheet = ss_().getName();
  } catch (err) {
    infoSheet = String(err && err.message ? err.message : err);
  }
  return json_({
    ok: true,
    pesan: 'API Nyuci.in aktif',
    spreadsheet: infoSheet,
    versi: '2.0',
  });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Permintaan tidak valid' });
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const aksi = req.aksi;
    const fn = AKSI[aksi];
    if (!fn) return json_({ ok: false, error: 'Aksi tidak dikenal' });
    let user = null;
    if (aksi !== 'login' && aksi !== 'daftar' && aksi !== 'info_publik') {
      user = userDariToken_(req.token);
      if (!user) return json_({ ok: false, error: 'Sesi habis. Silakan masuk lagi.', kode: 'SESI' });
      const hak = HAK[aksi] || [];
      if (hak.indexOf('*') < 0 && hak.indexOf(user.peran) < 0) {
        return json_({ ok: false, error: 'Anda tidak punya akses untuk ini' });
      }
    }
    return json_({ ok: true, data: fn(req.data || {}, user) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (x) {
      /* abaikan */
    }
  }
}

/* ===================== UTILITAS ===================== */

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function sekarang_() {
  return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm:ss');
}
function tambahMenit_(menit) {
  return Utilities.formatDate(new Date(Date.now() + menit * 60000), ZONA, 'yyyy-MM-dd HH:mm:ss');
}
function tanggal_(v) {
  if (v instanceof Date) return v;
  if (v === '' || v === null || v === undefined) return null;
  let s = String(v).trim();
  if (s.length <= 10) s += ' 00:00:00';
  const t = new Date(s.replace(' ', 'T') + '+07:00');
  return isNaN(t.getTime()) ? null : t;
}
function menitLalu_(v) {
  const t = tanggal_(v);
  return t ? (Date.now() - t.getTime()) / 60000 : Infinity;
}
function angka_(v, def) {
  if (v === '' || v === null || v === undefined) return def;
  const n = Number(String(v).replace(',', '.'));
  return isNaN(n) ? def : n;
}
function normTel_(t) {
  let s = String(t || '').replace(/\D/g, '');
  if (s.indexOf('62') === 0) s = '0' + s.slice(2);
  else if (s.charAt(0) === '8') s = '0' + s;
  return s;
}
function jarakKm_(a, b, c, d) {
  const rad = Math.PI / 180;
  const dLat = (c - a) * rad;
  const dLng = (d - b) * rad;
  const x =
    Math.pow(Math.sin(dLat / 2), 2) +
    Math.cos(a * rad) * Math.cos(c * rad) * Math.pow(Math.sin(dLng / 2), 2);
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}
function jamSekarang_() {
  return Utilities.formatDate(new Date(), ZONA, 'HH:mm');
}
function dalamJam_(buka, tutup) {
  const b = String(buka || '');
  const t = String(tutup || '');
  const n = jamSekarang_();
  if (!b || !t) return true;
  return b <= n && n <= t;
}

/* ===================== AKSES SHEETS ===================== */

function ss_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const propId = PropertiesService.getScriptProperties().getProperty('SS_ID');
  const targetId = SS_ID || propId || '';
  if (targetId) return SpreadsheetApp.openById(targetId);
  throw new Error(
    'Spreadsheet belum terhubung. Buka Google Sheet Database nyuci.in -> Ekstensi -> Apps Script, atau isi konstanta SS_ID di Code.gs.',
  );
}

function tab_(n) {
  const s = ss_().getSheetByName(n);
  if (!s) throw new Error('Tab tidak ditemukan: ' + n);
  return s;
}

function baca_(n) {
  const s = tab_(n);
  const v = s.getDataRange().getValues();
  if (!v.length) return [];
  const h = v.shift();
  const out = [];
  v.forEach(function (r, i) {
    if (String(r[0]) === '') return;
    const o = { _baris: i + 2 };
    h.forEach(function (k, j) {
      o[k] = r[j];
    });
    out.push(o);
  });
  return out;
}

function header_(n) {
  const s = tab_(n);
  const lastCol = s.getLastColumn();
  if (lastCol <= 0) {
    if (n === 'Pesanan') {
      s.getRange(1, 1, 1, PESANAN_HEADERS.length).setValues([PESANAN_HEADERS]);
      return PESANAN_HEADERS.slice();
    }
    return [];
  }
  return s.getRange(1, 1, 1, lastCol).getValues()[0];
}

function pastikanKolom_(n, kolomList) {
  const s = tab_(n);
  const h = header_(n);
  kolomList.forEach(function (k) {
    if (h.indexOf(k) < 0) {
      s.getRange(1, h.length + 1).setValue(k);
      h.push(k);
    }
  });
  return h;
}

function tambah_(n, o) {
  const h = header_(n);
  tab_(n).appendRow(
    h.map(function (k) {
      return o[k] === undefined ? '' : o[k];
    }),
  );
  return o;
}

function ubah_(n, baris, perubahan) {
  const s = tab_(n);
  const h = pastikanKolom_(n, Object.keys(perubahan));
  Object.keys(perubahan).forEach(function (k) {
    const c = h.indexOf(k);
    if (c >= 0) s.getRange(baris, c + 1).setValue(perubahan[k]);
  });
}

function idBaru_(n, awalan, kolom) {
  let maks = 0;
  baca_(n).forEach(function (r) {
    const x = parseInt(String(r[kolom]).replace(/\D/g, ''), 10);
    if (!isNaN(x) && x > maks) maks = x;
  });
  return awalan + ('0000' + (maks + 1)).slice(-4);
}

function pengaturan_() {
  const o = {};
  baca_('Pengaturan').forEach(function (r) {
    o[r.kunci] = r.nilai;
  });
  return o;
}

function buildInfoPublik_() {
  const c = pengaturan_();
  const rawAktif = String(c.wilayah_terbatas_aktif === undefined ? 'ya' : c.wilayah_terbatas_aktif).trim().toLowerCase();
  const terbatasAktif = rawAktif !== 'tidak' && rawAktif !== 'false' && rawAktif !== '0';
  const rawKec = String(c.wilayah_kecamatan_diizinkan === undefined ? 'Semampir' : c.wilayah_kecamatan_diizinkan);
  const kecList = rawKec
    .split(',')
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return !!s; });
  return {
    kebijakan_ganti_rugi: c.kebijakan_ganti_rugi || '',
    nomor_admin_wa: normTel_(c.nomor_admin_wa),
    biaya_jemput_antar_dasar: angka_(c.biaya_jemput_antar_dasar, 5000),
    minimum_order: angka_(c.minimum_order, 15000),
    wilayah_terbatas_aktif: terbatasAktif,
    wilayah_nama: String(c.wilayah_nama || 'Surabaya Utara (Fokus Kec. Semampir)'),
    wilayah_pusat_lat: angka_(c.wilayah_pusat_lat, -7.2325),
    wilayah_pusat_lng: angka_(c.wilayah_pusat_lng, 112.7485),
    wilayah_radius_km: angka_(c.wilayah_radius_km, 3.5),
    wilayah_kecamatan_diizinkan: kecList.length ? kecList : ['Semampir'],
  };
}

function validasiWilayahJangkauan_(lat, lng, kecamatanRaw) {
  const info = buildInfoPublik_();
  if (!info.wilayah_terbatas_aktif) return;

  const kec = String(kecamatanRaw || '').trim();
  if (kec) {
    const allowed = info.wilayah_kecamatan_diizinkan.some(function (item) {
      const a = String(item).toLowerCase();
      const b = kec.toLowerCase();
      return a === b || b.indexOf(a) >= 0;
    });
    if (!allowed) {
      throw new Error(
        'Maaf, untuk sementara Nyuci.in hanya beroperasi di ' +
          info.wilayah_nama +
          ' (Kecamatan: ' +
          info.wilayah_kecamatan_diizinkan.join(', ') +
          '). Wilayah "' +
          kec +
          '" belum dibuka oleh Super Admin.',
      );
    }
  }

  const jarak = jarakKm_(lat, lng, info.wilayah_pusat_lat, info.wilayah_pusat_lng);
  if (jarak > info.wilayah_radius_km) {
    throw new Error(
      'Lokasi Anda berjarak ' +
        jarak.toFixed(1) +
        ' km dari pusat layanan ' +
        info.wilayah_nama +
        ' (batas ' +
        info.wilayah_radius_km +
        ' km). Jangkauan wilayah lain sementara belum dibuka.',
    );
  }
}

function log_(u, aksi, tabel, id, sebelum, sesudah) {
  try {
    tambah_('Log', {
      waktu: sekarang_(),
      pengguna: u ? u.id : '',
      aksi: aksi,
      tabel: tabel,
      id_baris: id,
      nilai_sebelum: sebelum,
      nilai_sesudah: sesudah,
    });
  } catch (err) {
    /* abaikan jika tab Log belum tersedia */
  }
}

/* ===================== PENGGUNA & SESI ===================== */

function userDariToken_(t) {
  if (!t) return null;
  const s = CacheService.getScriptCache().get('t_' + t);
  return s ? JSON.parse(s) : null;
}
function driverDari_(u) {
  return baca_('Driver').filter(function (x) {
    return String(x.id_pengguna) === String(u.id);
  })[0] || null;
}
function mitraDari_(u) {
  return baca_('Mitra').filter(function (x) {
    return String(x.id_pengguna) === String(u.id);
  })[0] || null;
}
function admin_(u) {
  return u.peran === 'admin' || u.peran === 'superadmin';
}

function ambilPesanan_(id) {
  const p = baca_('Pesanan').filter(function (x) {
    return String(x.id_pesanan) === String(id);
  })[0];
  if (!p) throw new Error('Pesanan tidak ditemukan');
  return p;
}
function bolehLihat_(p, u) {
  if (admin_(u)) return true;
  if (u.peran === 'pelanggan') return String(p.id_pelanggan) === String(u.id);
  if (u.peran === 'driver') {
    const d = driverDari_(u);
    return !!d && String(p.id_driver) === String(d.id_driver);
  }
  if (u.peran === 'mitra') {
    const m = mitraDari_(u);
    return !!m && String(p.id_mitra) === String(m.id_mitra);
  }
  return false;
}
function bersih_(p, u) {
  const o = {};
  Object.keys(p).forEach(function (k) {
    o[k] = p[k];
  });
  if (!(u.peran === 'pelanggan' || admin_(u))) delete o.kode_serah;
  return o;
}
function infoMitra_(id) {
  if (!id) return null;
  const m = baca_('Mitra').filter(function (x) {
    return String(x.id_mitra) === String(id);
  })[0];
  return m
    ? { id_mitra: m.id_mitra, nama_usaha: m.nama_usaha, alamat: m.alamat, lat: m.lat, lng: m.lng }
    : null;
}
function setStatus_(p, status, u, ekstra) {
  const ubah = { status: status };
  Object.keys(ekstra || {}).forEach(function (k) {
    ubah[k] = ekstra[k];
  });
  ubah_('Pesanan', p._baris, ubah);
  log_(u, 'status', 'Pesanan', p.id_pesanan, p.status, status);
}

/* ===================== FOTO ===================== */

function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_FOTO);
  if (it.hasNext()) return it.next();
  const legacy = DriveApp.getFoldersByName('Foto Laundry Terpadu');
  if (legacy.hasNext()) return legacy.next();
  return DriveApp.createFolder(FOLDER_FOTO);
}
function simpanFoto_(dataUrl, nama) {
  if (!dataUrl) return '';
  const m = String(dataUrl).match(/^data:(.+?);base64,(.+)$/);
  const mime = m ? m[1] : 'image/jpeg';
  const blob = Utilities.newBlob(
    Utilities.base64Decode(m ? m[2] : dataUrl),
    mime,
    nama + '.jpg',
  );
  return 'https://drive.google.com/file/d/' + folder_().createFile(blob).getId() + '/view';
}
function simpanBukti_(idPesanan, tahap, foto, kg, fotoTimbangan, u) {
  const id = idBaru_('BuktiFoto', 'B', 'id_bukti');
  tambah_('BuktiFoto', {
    id_bukti: id,
    id_pesanan: idPesanan,
    tahap: tahap,
    foto_url: simpanFoto_(foto, idPesanan + '_' + tahap),
    berat_kg: kg === undefined || kg === null ? '' : kg,
    foto_timbangan_url: simpanFoto_(fotoTimbangan, idPesanan + '_' + tahap + '_timbangan'),
    diunggah_oleh: u.id,
    waktu: sekarang_(),
  });
  return id;
}
function idFile_(url) {
  const m = String(url || '').match(/\/d\/([^\/]+)/);
  return m ? m[1] : '';
}

/* ===================== TUGAS & TIKET ===================== */

function buatTugas_(idPesanan, jenis, idDriver, status) {
  const cfg = pengaturan_();
  tambah_('Tugas', {
    id_tugas: idBaru_('Tugas', 'T', 'id_tugas'),
    id_pesanan: idPesanan,
    jenis: jenis,
    id_driver: idDriver || '',
    status: status || 'baru',
    upah: angka_(cfg.upah_per_tugas, 6000),
    dibuat: sekarang_(),
    diterima: idDriver ? sekarang_() : '',
    selesai: '',
  });
}
function tugasSelesai_(idPesanan, jenis) {
  const t = baca_('Tugas').filter(function (x) {
    return String(x.id_pesanan) === String(idPesanan) && x.jenis === jenis && x.status !== 'selesai';
  })[0];
  if (!t) return;
  ubah_('Tugas', t._baris, { status: 'selesai', selesai: sekarang_() });
  const upah = angka_(t.upah, 0);
  if (t.id_driver && upah > 0) {
    const dr = baca_('Driver').filter(function (x) {
      return String(x.id_driver) === String(t.id_driver);
    })[0];
    if (dr) ubah_('Driver', dr._baris, { saldo: angka_(dr.saldo, 0) + upah });
  }
}
function buatTiket_(idPesanan, pelapor, kategori, deskripsi, foto) {
  const cfg = pengaturan_();
  const id = idBaru_('Tiket', 'K', 'id_tiket');
  tambah_('Tiket', {
    id_tiket: id,
    id_pesanan: idPesanan || '',
    pelapor: pelapor,
    kategori: kategori,
    deskripsi: deskripsi || '',
    foto_url: foto ? simpanFoto_(foto, id) : '',
    status: 'baru',
    penanggung_jawab: '',
    batas_waktu: tambahMenit_(angka_(cfg.batas_tiket_jam, 24) * 60),
    kompensasi: '',
    dibuat: sekarang_(),
    selesai: '',
  });
  return id;
}

/* ===================== PEMILIHAN MITRA ===================== */

function pilihMitra_(lat, lng, kg, kecuali) {
  const batas = angka_(pengaturan_().batas_kedaluwarsa_status_mesin_menit, 120);
  const mesin = baca_('Mesin');
  const calon = baca_('Mitra').filter(function (m) {
    if (kecuali && String(m.id_mitra) === String(kecuali)) return false;
    if (m.aktif !== 'ya' || m.mou_status !== 'disetujui' || m.status_buka !== 'buka') return false;
    if (!dalamJam_(m.jam_buka, m.jam_tutup)) return false;
    if (angka_(m.kapasitas_harian_kg, 0) - angka_(m.kapasitas_terpakai_kg, 0) < kg) return false;
    if (menitLalu_(m.update_terakhir) > batas) return false;
    return mesin.some(function (x) {
      return String(x.id_mitra) === String(m.id_mitra) && x.status !== 'rusak';
    });
  });
  calon.forEach(function (m) {
    m._jarak = jarakKm_(lat, lng, angka_(m.lat, 0), angka_(m.lng, 0));
  });
  calon.sort(function (a, b) {
    return a._jarak - b._jarak;
  });
  return calon[0] || null;
}
function pakaiKapasitas_(mitra, kg) {
  ubah_('Mitra', mitra._baris, {
    kapasitas_terpakai_kg: angka_(mitra.kapasitas_terpakai_kg, 0) + kg,
  });
}

/* ===================== PESANAN ===================== */

function hitungHarga_(lay, jumlah) {
  const cfg = pengaturan_();
  const dasar = Math.round(jumlah * angka_(lay.harga, 0));
  return Math.max(dasar, angka_(lay.minimum_order, 0), angka_(cfg.minimum_order, 0));
}

function buatPesanan_(d, pel, u) {
  const alamat = String(d.alamat_teks || '').trim();
  if (!alamat) throw new Error('Alamat belum diisi');
  const lat = Number(d.lat);
  const lng = Number(d.lng);
  if (isNaN(lat) || isNaN(lng) || d.lat === '' || d.lng === '' || d.lat === undefined) {
    throw new Error('Titik lokasi belum dipilih');
  }
  validasiWilayahJangkauan_(lat, lng, d.kecamatan);
  const lay = baca_('Layanan').filter(function (x) {
    return String(x.id_layanan) === String(d.id_layanan) && x.aktif === 'ya';
  })[0];
  if (!lay) throw new Error('Layanan tidak tersedia');
  const kg = angka_(d.berat_perkiraan_kg, 0);
  const potong = angka_(d.jumlah_potong, 0);
  const jumlah = lay.satuan === 'potong' ? potong : kg;
  if (jumlah <= 0) throw new Error('Jumlah cucian belum diisi');
  const cfg = pengaturan_();
  const mitra = pilihMitra_(lat, lng, kg, '');
  const id = idBaru_('Pesanan', 'P', 'id_pesanan');
  const metode = ['tunai', 'qris', 'ewallet', 'va'].indexOf(d.metode_bayar) >= 0 ? d.metode_bayar : 'tunai';
  const p = {
    id_pesanan: id,
    waktu_dibuat: sekarang_(),
    id_pelanggan: pel.id,
    nama_pelanggan: pel.nama,
    telepon: pel.telepon,
    alamat_teks: alamat,
    patokan: d.patokan || '',
    lat: lat,
    lng: lng,
    layanan: lay.id_layanan,
    ukuran_perkiraan: d.ukuran_perkiraan || '',
    berat_perkiraan_kg: kg || '',
    jumlah_potong: potong || '',
    catatan: d.catatan || '',
    foto_pelanggan_url: d.foto_base64 ? simpanFoto_(d.foto_base64, id + '_pelanggan') : '',
    jendela_jemput: d.jendela_jemput || '',
    estimasi_kembali: d.estimasi_kembali || '',
    id_mitra: mitra ? mitra.id_mitra : '',
    id_driver: '',
    status: STATUS.DIPESAN,
    harga_perkiraan: hitungHarga_(lay, jumlah),
    biaya_antar: angka_(cfg.biaya_jemput_antar_dasar, 5000),
    diskon: 0,
    metode_bayar: metode,
    status_bayar: metode === 'tunai' ? 'belum' : 'menunggu',
    kode_serah: String(1000 + Math.floor(Math.random() * 9000)),
  };
  tambah_('Pesanan', p);
  if (mitra && kg > 0) pakaiKapasitas_(mitra, kg);
  buatTugas_(id, 'jemput', '', 'baru');
  log_(u, 'buat', 'Pesanan', id, '', STATUS.DIPESAN);
  return {
    id_pesanan: id,
    kode_serah: p.kode_serah,
    harga_perkiraan: p.harga_perkiraan,
    biaya_antar: p.biaya_antar,
    id_mitra: p.id_mitra,
    peringatan: mitra ? '' : 'Belum ada laundry yang siap menerima. Admin akan mencarikan.',
  };
}

function jumlahTagihanPesanan_(p) {
  const totalFinal = angka_(p.total_final, 0);
  if (totalFinal > 0) return totalFinal;
  return Math.max(0, angka_(p.harga_perkiraan, 0) + angka_(p.biaya_antar, 0) - angka_(p.diskon, 0));
}

function kodeBayarUntuk_(idPesanan, metode, kanal, jumlah) {
  const numPart = String(idPesanan).replace(/\D/g, '').padStart(4, '0');
  if (metode === 'va') {
    const prefix = String(kanal).indexOf('BRI') >= 0
      ? '88810'
      : String(kanal).indexOf('BNI') >= 0
        ? '88080'
        : String(kanal).indexOf('Mandiri') >= 0
          ? '89508'
          : '88001';
    return prefix + '0812' + numPart;
  }
  if (metode === 'ewallet') {
    return 'NYUCI-' + String(kanal || 'EWALLET').toUpperCase() + '-' + numPart;
  }
  return 'QRIS-NYUCI-' + numPart + '-' + jumlah;
}

/* ===================== DAFTAR AKSI ===================== */

const AKSI = {
  /* ---- umum ---- */
  login: function (d) {
    const tel = normTel_(d.telepon);
    const kode = String(d.kode_akses || '');
    const u = baca_('Pengguna').filter(function (x) {
      return normTel_(x.telepon) === tel && String(x.kode_akses) === kode && x.status === 'aktif';
    })[0];
    if (!u) throw new Error('Nomor HP atau kode salah');
    const token = Utilities.getUuid();
    const info = { id: u.id_pengguna, nama: u.nama, peran: u.peran, telepon: normTel_(u.telepon) };
    CacheService.getScriptCache().put('t_' + token, JSON.stringify(info), TOKEN_DETIK);
    return { token: token, pengguna: info };
  },
  daftar: function (d) {
    const tel = normTel_(d.telepon);
    const kode = String(d.kode_akses || '');
    if (tel.length < 9) throw new Error('Nomor HP tidak benar');
    if (!/^\d{4,6}$/.test(kode)) throw new Error('Kode akses harus 4 sampai 6 angka');
    if (!String(d.nama || '').trim()) throw new Error('Nama belum diisi');
    const info = buildInfoPublik_();
    if (info.wilayah_terbatas_aktif && d.kecamatan) {
      const kec = String(d.kecamatan).trim();
      const allowed = info.wilayah_kecamatan_diizinkan.some(function (item) {
        const a = String(item).toLowerCase();
        const b = kec.toLowerCase();
        return a === b || b.indexOf(a) >= 0;
      });
      if (!allowed) {
        throw new Error(
          'Pendaftaran sementara hanya dibuka untuk ' +
            info.wilayah_nama +
            ' (Kecamatan: ' +
            info.wilayah_kecamatan_diizinkan.join(', ') +
            ').',
        );
      }
    }
    if (
      baca_('Pengguna').some(function (x) {
        return normTel_(x.telepon) === tel;
      })
    ) {
      throw new Error('Nomor ini sudah terdaftar. Silakan masuk.');
    }
    tambah_('Pengguna', {
      id_pengguna: idBaru_('Pengguna', 'U', 'id_pengguna'),
      nama: String(d.nama).trim(),
      telepon: tel,
      peran: 'pelanggan',
      kode_akses: kode,
      status: 'aktif',
      dibuat: sekarang_(),
    });
    return AKSI.login({ telepon: tel, kode_akses: kode });
  },
  keluar: function () {
    return true;
  },
  saya: function (d, u) {
    return u;
  },
  layanan_daftar: function () {
    return baca_('Layanan').filter(function (x) {
      return x.aktif === 'ya';
    });
  },
  info_publik: function () {
    return buildInfoPublik_();
  },
  foto_ambil: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (!bolehLihat_(p, u)) throw new Error('Anda tidak boleh melihat foto ini');
    let url = '';
    if (d.jenis === 'pelanggan') url = p.foto_pelanggan_url;
    else {
      const b = baca_('BuktiFoto').filter(function (x) {
        return String(x.id_bukti) === String(d.id_bukti) && String(x.id_pesanan) === String(p.id_pesanan);
      })[0];
      if (!b) throw new Error('Foto tidak ditemukan');
      url = d.jenis === 'timbangan' ? b.foto_timbangan_url : b.foto_url;
    }
    const id = idFile_(url);
    if (!id) throw new Error('Foto tidak ada');
    const blob = DriveApp.getFileById(id).getBlob();
    return {
      data_url: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()),
    };
  },
  pesanan_detail: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (!bolehLihat_(p, u)) throw new Error('Anda tidak boleh melihat pesanan ini');
    return {
      pesanan: bersih_(p, u),
      mitra: infoMitra_(p.id_mitra),
      bukti: baca_('BuktiFoto')
        .filter(function (x) {
          return String(x.id_pesanan) === String(p.id_pesanan);
        })
        .map(function (x) {
          return {
            id_bukti: x.id_bukti,
            tahap: x.tahap,
            berat_kg: x.berat_kg,
            waktu: x.waktu,
            ada_foto: !!x.foto_url,
            ada_timbangan: !!x.foto_timbangan_url,
          };
        }),
    };
  },

  /* ---- pelanggan & pembayaran digital ---- */
  pesanan_buat: function (d, u) {
    return buatPesanan_(d, { id: u.id, nama: u.nama, telepon: u.telepon }, u);
  },
  pesanan_saya: function (d, u) {
    return baca_('Pesanan')
      .filter(function (x) {
        return String(x.id_pelanggan) === String(u.id);
      })
      .sort(function (a, b) {
        return String(b.id_pesanan).localeCompare(String(a.id_pesanan));
      })
      .map(function (x) {
        return bersih_(x, u);
      });
  },
  pesanan_batal: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (!bolehLihat_(p, u)) throw new Error('Bukan pesanan Anda');
    if ([STATUS.DIPESAN, STATUS.DITUGASKAN].indexOf(p.status) < 0) {
      throw new Error('Pesanan sudah dijemput, tidak bisa dibatalkan. Hubungi admin.');
    }
    setStatus_(p, STATUS.BATAL, u);
    return { status: STATUS.BATAL };
  },
  setuju_harga: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (String(p.id_pelanggan) !== String(u.id)) throw new Error('Bukan pesanan Anda');
    if (p.status !== STATUS.MENUNGGU) throw new Error('Pesanan tidak sedang menunggu persetujuan');
    if (d.setuju) {
      setStatus_(p, STATUS.DIJEMPUT, u);
      return { status: STATUS.DIJEMPUT };
    }
    setStatus_(p, STATUS.MASALAH, u);
    buatTiket_(p.id_pesanan, u.id, 'tidak_setuju_harga', 'Pelanggan tidak setuju harga setelah ditimbang');
    return { status: STATUS.MASALAH };
  },
  rating_beri: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (String(p.id_pelanggan) !== String(u.id)) throw new Error('Bukan pesanan Anda');
    if (p.status !== STATUS.SELESAI) throw new Error('Rating bisa diberi setelah cucian diterima');
    const r = Math.round(angka_(d.rating, 0));
    if (r < 1 || r > 5) throw new Error('Rating 1 sampai 5');
    ubah_('Pesanan', p._baris, { rating: r, komentar: d.komentar || '' });
    if (r <= 3) buatTiket_(p.id_pesanan, u.id, 'rating_rendah', d.komentar || 'Rating ' + r);
    return { rating: r };
  },
  komplain: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (!bolehLihat_(p, u)) throw new Error('Bukan pesanan Anda');
    return {
      id_tiket: buatTiket_(p.id_pesanan, u.id, d.kategori || 'komplain', d.deskripsi, d.foto_base64),
    };
  },
  pembayaran_buat_tagihan: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (u.peran === 'pelanggan' && String(p.id_pelanggan) !== String(u.id)) {
      throw new Error('Ini bukan pesanan Anda');
    }
    if (p.status === STATUS.BATAL) throw new Error('Pesanan sudah dibatalkan');
    const metode = ['qris', 'ewallet', 'va'].indexOf(d.metode) >= 0 ? d.metode : 'qris';
    const kanal = String(d.kanal || (metode === 'qris' ? 'QRIS' : metode === 'ewallet' ? 'GoPay' : 'BCA Virtual Account'));
    const jumlah = jumlahTagihanPesanan_(p);

    if (p.status_bayar === 'lunas') {
      const lunas = baca_('Pembayaran').filter(function (x) {
        return String(x.id_pesanan) === String(p.id_pesanan) && x.status === 'lunas';
      })[0];
      if (lunas) return lunas;
    }

    const existing = baca_('Pembayaran').filter(function (x) {
      return String(x.id_pesanan) === String(p.id_pesanan) && x.metode === metode && x.status === 'menunggu';
    })[0];

    const kodeBayar = kodeBayarUntuk_(p.id_pesanan, metode, kanal, jumlah);
    const qrPayload = '00020101021226620014ID.NYUCIIN.PAY0215' + p.id_pesanan + '5406' + jumlah + '5802ID5908NYUCI.IN';
    const batasWaktu = tambahMenit_(1440);

    pastikanKolom_('Pembayaran', ['kanal', 'kode_bayar', 'qr_payload', 'batas_waktu', 'referensi', 'waktu_lunas']);

    if (existing) {
      ubah_('Pembayaran', existing._baris, {
        kanal: kanal,
        jumlah: jumlah,
        kode_bayar: kodeBayar,
        qr_payload: qrPayload,
        batas_waktu: batasWaktu,
        waktu: sekarang_(),
      });
      ubah_('Pesanan', p._baris, { metode_bayar: metode, status_bayar: 'menunggu' });
      return {
        id_bayar: existing.id_bayar,
        id_pesanan: p.id_pesanan,
        metode: metode,
        kanal: kanal,
        jumlah: jumlah,
        kode_bayar: kodeBayar,
        qr_payload: qrPayload,
        status: 'menunggu',
        batas_waktu: batasWaktu,
      };
    }

    const inv = {
      id_bayar: idBaru_('Pembayaran', 'Y', 'id_bayar'),
      id_pesanan: p.id_pesanan,
      metode: metode,
      kanal: kanal,
      jumlah: jumlah,
      kode_bayar: kodeBayar,
      qr_payload: qrPayload,
      status: 'menunggu',
      batas_waktu: batasWaktu,
      waktu: sekarang_(),
    };
    tambah_('Pembayaran', inv);
    ubah_('Pesanan', p._baris, { metode_bayar: metode, status_bayar: 'menunggu' });
    return inv;
  },
  pembayaran_konfirmasi: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (u.peran === 'pelanggan' && String(p.id_pelanggan) !== String(u.id)) {
      throw new Error('Ini bukan pesanan Anda');
    }
    if (p.status === STATUS.BATAL) throw new Error('Pesanan sudah dibatalkan');

    const metode = ['qris', 'ewallet', 'va'].indexOf(d.metode) >= 0
      ? d.metode
      : ['qris', 'ewallet', 'va'].indexOf(p.metode_bayar) >= 0
        ? p.metode_bayar
        : 'qris';
    const kanal = String(d.kanal || (metode === 'qris' ? 'QRIS' : metode === 'ewallet' ? 'GoPay' : 'BCA Virtual Account'));
    const jumlah = jumlahTagihanPesanan_(p);
    const ref = 'PAY-' + p.id_pesanan + '-' + Utilities.getUuid().slice(0, 6).toUpperCase();
    const waktuLunas = sekarang_();
    const kodeBayar = kodeBayarUntuk_(p.id_pesanan, metode, kanal, jumlah);
    const qrPayload = '00020101021226620014ID.NYUCIIN.PAY0215' + p.id_pesanan + '5406' + jumlah;

    pastikanKolom_('Pembayaran', ['kanal', 'kode_bayar', 'qr_payload', 'batas_waktu', 'referensi', 'waktu_lunas']);

    const byId = baca_('Pembayaran').filter(function (x) {
      return (d.id_bayar && String(x.id_bayar) === String(d.id_bayar)) ||
        (String(x.id_pesanan) === String(p.id_pesanan) && x.status !== 'lunas');
    })[0];

    let idBayar;
    if (byId) {
      idBayar = byId.id_bayar;
      ubah_('Pembayaran', byId._baris, {
        metode: metode,
        kanal: kanal,
        jumlah: jumlah,
        status: 'lunas',
        referensi: ref,
        waktu_lunas: waktuLunas,
        waktu: waktuLunas,
      });
    } else {
      idBayar = idBaru_('Pembayaran', 'Y', 'id_bayar');
      tambah_('Pembayaran', {
        id_bayar: idBayar,
        id_pesanan: p.id_pesanan,
        metode: metode,
        kanal: kanal,
        jumlah: jumlah,
        kode_bayar: kodeBayar,
        qr_payload: qrPayload,
        status: 'lunas',
        referensi: ref,
        waktu_lunas: waktuLunas,
        waktu: waktuLunas,
      });
    }

    ubah_('Pesanan', p._baris, {
      metode_bayar: metode,
      status_bayar: 'lunas',
      referensi_bayar: ref,
      waktu_lunas: waktuLunas,
    });
    log_(u, 'bayar_digital', 'Pesanan', p.id_pesanan, p.status_bayar, 'lunas:' + ref);

    return {
      id_bayar: idBayar,
      id_pesanan: p.id_pesanan,
      metode: metode,
      kanal: kanal,
      jumlah: jumlah,
      kode_bayar: kodeBayar,
      qr_payload: qrPayload,
      status: 'lunas',
      batas_waktu: waktuLunas,
      referensi: ref,
      waktu_lunas: waktuLunas,
    };
  },

  /* ---- gabungan ---- */
  driver_semua: function (d, u) {
    return { drv: AKSI.driver_saya(d, u), tersedia: AKSI.tugas_tersedia(d, u), saya: AKSI.tugas_saya(d, u) };
  },
  mitra_semua: function (d, u) {
    return { mit: AKSI.mitra_status(d, u), masuk: AKSI.mitra_masuk(d, u) };
  },
  admin_semua: function (d, u) {
    return {
      papan: AKSI.admin_papan(d, u),
      tiket: AKSI.admin_tiket_daftar(d, u),
      kap: AKSI.admin_kapasitas(d, u),
      drivers: AKSI.admin_driver_daftar(d, u),
    };
  },

  /* ---- driver ---- */
  driver_saya: function (d, u) {
    const dr = driverDari_(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    return dr;
  },
  online_set: function (d, u) {
    const dr = driverDari_(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    if (d.online && dr.status_verifikasi !== 'terverifikasi') {
      throw new Error('Akun Anda belum diverifikasi admin');
    }
    ubah_('Driver', dr._baris, { status_online: d.online ? 'online' : 'offline' });
    return { status_online: d.online ? 'online' : 'offline' };
  },
  lokasi_set: function (d, u) {
    const dr = driverDari_(u);
    if (!dr) throw new Error('Akun driver belum terdaftar');
    ubah_('Driver', dr._baris, { lat_terakhir: Number(d.lat), lng_terakhir: Number(d.lng) });
    return true;
  },
  tugas_tersedia: function (d, u) {
    const dr = driverDari_(u);
    if (!dr || dr.status_online !== 'online') return [];
    const psn = baca_('Pesanan');
    return baca_('Tugas')
      .filter(function (t) {
        return t.jenis === 'jemput' && t.status === 'baru' && !t.id_driver;
      })
      .map(function (t) {
        const p = psn.filter(function (x) {
          return String(x.id_pesanan) === String(t.id_pesanan);
        })[0];
        if (!p || p.status !== STATUS.DIPESAN) return null;
        const jarak =
          dr.lat_terakhir !== '' && dr.lat_terakhir !== undefined
            ? jarakKm_(angka_(dr.lat_terakhir, 0), angka_(dr.lng_terakhir, 0), angka_(p.lat, 0), angka_(p.lng, 0))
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
      .filter(function (x) {
        return x;
      });
  },
  tugas_terima: function (d, u) {
    const dr = driverDari_(u);
    if (!dr || dr.status_online !== 'online') throw new Error('Anda sedang offline');
    const t = baca_('Tugas').filter(function (x) {
      return String(x.id_tugas) === String(d.id_tugas);
    })[0];
    if (!t) throw new Error('Tugas tidak ditemukan');
    if (t.id_driver) throw new Error('Tugas sudah diambil driver lain');
    const p = ambilPesanan_(t.id_pesanan);
    if (p.status !== STATUS.DIPESAN) throw new Error('Pesanan sudah tidak tersedia');
    ubah_('Tugas', t._baris, { id_driver: dr.id_driver, status: 'diterima', diterima: sekarang_() });
    setStatus_(p, STATUS.DITUGASKAN, u, { id_driver: dr.id_driver });
    return { id_pesanan: p.id_pesanan };
  },
  tugas_saya: function (d, u) {
    const dr = driverDari_(u);
    if (!dr) return [];
    return baca_('Pesanan')
      .filter(function (p) {
        return String(p.id_driver) === String(dr.id_driver) && [STATUS.SELESAI, STATUS.BATAL].indexOf(p.status) < 0;
      })
      .map(function (p) {
        const o = bersih_(p, u);
        o.mitra = infoMitra_(p.id_mitra);
        return o;
      });
  },
  jemput_selesai: function (d, u) {
    const dr = driverDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DITUGASKAN) throw new Error('Pesanan tidak sedang menunggu dijemput');
    if (String(d.kode_serah) !== String(p.kode_serah)) {
      throw new Error('Kode serah-terima salah. Minta kode dari pelanggan.');
    }
    const kg = angka_(d.berat_kg, 0);
    if (kg <= 0) throw new Error('Berat belum diisi');
    if (!d.foto_base64) throw new Error('Foto cucian wajib');
    if (!d.foto_timbangan_base64) throw new Error('Foto angka timbangan wajib');
    simpanBukti_(p.id_pesanan, 'jemput', d.foto_base64, kg, d.foto_timbangan_base64, u);
    const cfg = pengaturan_();
    const perk = angka_(p.berat_perkiraan_kg, 0);
    const selisih = perk > 0 ? Math.round((Math.abs(kg - perk) / perk) * 1000) / 10 : 0;
    const lay = baca_('Layanan').filter(function (x) {
      return String(x.id_layanan) === String(p.layanan);
    })[0];
    const ekstra = { berat_jemput_kg: kg };
    if (lay && lay.satuan === 'kg') ekstra.harga_perkiraan = hitungHarga_(lay, kg);
    const perlu = selisih > angka_(cfg.batas_persetujuan_pelanggan_persen, 20);
    setStatus_(p, perlu ? STATUS.MENUNGGU : STATUS.DIJEMPUT, u, ekstra);
    tugasSelesai_(p.id_pesanan, 'jemput');
    buatTugas_(p.id_pesanan, 'antar_ke_mitra', dr.id_driver, 'diterima');
    return {
      status: perlu ? STATUS.MENUNGGU : STATUS.DIJEMPUT,
      selisih_persen: selisih,
      harga: ekstra.harga_perkiraan || p.harga_perkiraan,
    };
  },
  berangkat_ke_mitra: function (d, u) {
    const dr = driverDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DIJEMPUT) throw new Error('Cucian belum siap diantar ke laundry');
    if (!p.id_mitra) throw new Error('Pesanan belum punya laundry tujuan. Hubungi admin.');
    setStatus_(p, STATUS.MENUJU_MITRA, u);
    return { status: STATUS.MENUJU_MITRA };
  },
  serah_mitra: function (d, u) {
    const dr = driverDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.MENUJU_MITRA) throw new Error('Pesanan tidak sedang menuju laundry');
    if (!d.foto_base64) throw new Error('Foto serah-terima wajib');
    simpanBukti_(p.id_pesanan, 'serah_mitra', d.foto_base64, null, '', u);
    tugasSelesai_(p.id_pesanan, 'antar_ke_mitra');
    return { ok: true };
  },
  ambil_selesai: function (d, u) {
    const dr = driverDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.SIAP) throw new Error('Cucian belum siap diambil');
    if (!d.foto_base64) throw new Error('Foto cucian bersih wajib');
    simpanBukti_(p.id_pesanan, 'ambil', d.foto_base64, null, '', u);
    setStatus_(p, STATUS.DIANTAR, u);
    tugasSelesai_(p.id_pesanan, 'ambil');
    buatTugas_(p.id_pesanan, 'antar_ke_pelanggan', dr.id_driver, 'diterima');
    return { status: STATUS.DIANTAR };
  },
  antar_selesai: function (d, u) {
    const dr = driverDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!dr || String(p.id_driver) !== String(dr.id_driver)) throw new Error('Ini bukan tugas Anda');
    if (p.status !== STATUS.DIANTAR) throw new Error('Cucian belum dalam perjalanan ke pelanggan');
    if (String(d.kode_serah) !== String(p.kode_serah)) {
      throw new Error('Kode serah-terima salah. Minta kode dari pelanggan.');
    }
    if (!d.foto_base64) throw new Error('Foto bukti diterima wajib');
    simpanBukti_(p.id_pesanan, 'antar', d.foto_base64, null, '', u);
    const total = angka_(p.harga_perkiraan, 0) + angka_(p.biaya_antar, 0) - angka_(p.diskon, 0);
    const sudahLunas = p.status_bayar === 'lunas';
    const tunai = p.metode_bayar === 'tunai';
    const nextBayarStatus = sudahLunas ? 'lunas' : tunai ? 'tunai_di_driver' : 'menunggu';
    setStatus_(p, STATUS.SELESAI, u, { total_final: total, status_bayar: nextBayarStatus });
    if (!sudahLunas) {
      tambah_('Pembayaran', {
        id_bayar: idBaru_('Pembayaran', 'Y', 'id_bayar'),
        id_pesanan: p.id_pesanan,
        metode: p.metode_bayar || 'tunai',
        jumlah: total,
        status: nextBayarStatus,
        waktu: sekarang_(),
      });
    }
    tugasSelesai_(p.id_pesanan, 'antar_ke_pelanggan');
    return { status: STATUS.SELESAI, total_final: total, status_bayar: nextBayarStatus };
  },
  lapor_kendala: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    if (!bolehLihat_(p, u)) throw new Error('Ini bukan tugas Anda');
    return {
      id_tiket: buatTiket_(p.id_pesanan, u.id, d.kategori || 'kendala_driver', d.deskripsi, d.foto_base64),
    };
  },

  /* ---- mitra ---- */
  mitra_status: function (d, u) {
    const m = mitraDari_(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    return {
      mitra: m,
      mesin: baca_('Mesin').filter(function (x) {
        return String(x.id_mitra) === String(m.id_mitra);
      }),
      sisa_kapasitas_kg: angka_(m.kapasitas_harian_kg, 0) - angka_(m.kapasitas_terpakai_kg, 0),
    };
  },
  mesin_set: function (d, u) {
    const m = mitraDari_(u);
    const x = baca_('Mesin').filter(function (r) {
      return String(r.id_mesin) === String(d.id_mesin);
    })[0];
    if (!m || !x || String(x.id_mitra) !== String(m.id_mitra)) throw new Error('Mesin ini bukan milik Anda');
    if (['kosong', 'jalan', 'rusak'].indexOf(d.status) < 0) throw new Error('Status mesin tidak dikenal');
    const ubah = { status: d.status, selesai_pada: '', estimasi_baik: '', update_terakhir: sekarang_() };
    if (d.status === 'jalan') ubah.selesai_pada = tambahMenit_(angka_(d.menit, 30));
    if (d.status === 'rusak') ubah.estimasi_baik = d.estimasi_baik || 'belum tahu';
    ubah_('Mesin', x._baris, ubah);
    ubah_('Mitra', m._baris, { update_terakhir: sekarang_() });
    log_(u, 'mesin', 'Mesin', x.id_mesin, x.status, d.status);
    return ubah;
  },
  mitra_buka: function (d, u) {
    const m = mitraDari_(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    const ubah = { status_buka: d.buka ? 'buka' : 'tutup', update_terakhir: sekarang_() };
    if (d.kapasitas_harian_kg !== undefined && d.kapasitas_harian_kg !== '') {
      ubah.kapasitas_harian_kg = angka_(d.kapasitas_harian_kg, 0);
    }
    ubah_('Mitra', m._baris, ubah);
    return ubah;
  },
  mitra_konfirmasi: function (d, u) {
    const m = mitraDari_(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    const ubah = { update_terakhir: sekarang_() };
    if (m.status_buka === 'tidak_diketahui') ubah.status_buka = 'buka';
    ubah_('Mitra', m._baris, ubah);
    return ubah;
  },
  mitra_masuk: function (d, u) {
    const m = mitraDari_(u);
    if (!m) throw new Error('Akun mitra belum terdaftar');
    return baca_('Pesanan')
      .filter(function (p) {
        return String(p.id_mitra) === String(m.id_mitra) && [STATUS.MENUJU_MITRA, STATUS.DICUCI, STATUS.SIAP].indexOf(p.status) >= 0;
      })
      .map(function (p) {
        return bersih_(p, u);
      });
  },
  mitra_terima: function (d, u) {
    const m = mitraDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if (p.status !== STATUS.MENUJU_MITRA) throw new Error('Cucian belum diantar driver');
    const kg = angka_(d.berat_kg, 0);
    if (kg <= 0) throw new Error('Berat belum diisi');
    simpanBukti_(p.id_pesanan, 'terima_mitra', d.foto_base64 || '', kg, '', u);
    const kj = angka_(p.berat_jemput_kg, 0);
    const selisih = kj > 0 ? Math.round((Math.abs(kg - kj) / kj) * 1000) / 10 : 0;
    setStatus_(p, STATUS.DICUCI, u, { berat_mitra_kg: kg, selisih_persen: selisih });
    const tol = angka_(pengaturan_().toleransi_selisih_berat_persen, 10);
    if (selisih > tol) {
      buatTiket_(p.id_pesanan, u.id, 'selisih_berat', 'Berat driver ' + kj + ' kg, berat mitra ' + kg + ' kg (selisih ' + selisih + '%)');
    }
    return { status: STATUS.DICUCI, selisih_persen: selisih };
  },
  mitra_tolak: function (d, u) {
    const m = mitraDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if ([STATUS.DIPESAN, STATUS.DITUGASKAN, STATUS.DIJEMPUT, STATUS.MENUJU_MITRA].indexOf(p.status) < 0) {
      throw new Error('Pesanan sudah dikerjakan, tidak bisa ditolak');
    }
    if (!String(d.alasan || '').trim()) throw new Error('Alasan menolak wajib diisi');
    const baru = pilihMitra_(
      angka_(p.lat, 0),
      angka_(p.lng, 0),
      angka_(p.berat_jemput_kg, angka_(p.berat_perkiraan_kg, 0)),
      m.id_mitra,
    );
    ubah_('Pesanan', p._baris, { id_mitra: baru ? baru.id_mitra : '' });
    log_(u, 'tolak', 'Pesanan', p.id_pesanan, m.id_mitra, baru ? baru.id_mitra : '');
    buatTiket_(
      p.id_pesanan,
      u.id,
      'mitra_menolak',
      d.alasan + (baru ? ' (dialihkan ke ' + baru.nama_usaha + ')' : ' (belum ada mitra pengganti)'),
    );
    return { dialihkan_ke: baru ? baru.id_mitra : '' };
  },
  mitra_selesai: function (d, u) {
    const m = mitraDari_(u);
    const p = ambilPesanan_(d.id_pesanan);
    if (!m || String(p.id_mitra) !== String(m.id_mitra)) throw new Error('Pesanan ini bukan untuk laundry Anda');
    if (p.status !== STATUS.DICUCI) throw new Error('Cucian belum sedang dicuci');
    if (!d.foto_base64) throw new Error('Foto cucian bersih wajib');
    simpanBukti_(p.id_pesanan, 'selesai', d.foto_base64, null, '', u);
    setStatus_(p, STATUS.SIAP, u);
    if (p.id_driver) buatTugas_(p.id_pesanan, 'ambil', p.id_driver, 'diterima');
    else buatTugas_(p.id_pesanan, 'ambil', '', 'baru');
    return { status: STATUS.SIAP };
  },

  /* ---- admin ---- */
  admin_papan: function () {
    const cfg = pengaturan_();
    const semua = baca_('Pesanan')
      .sort(function (a, b) {
        return String(b.id_pesanan).localeCompare(String(a.id_pesanan));
      })
      .slice(0, 300);
    const peringatan = [];
    semua.forEach(function (p) {
      if (p.status === STATUS.DIPESAN && menitLalu_(p.waktu_dibuat) > angka_(cfg.batas_terima_tugas_menit, 5)) {
        peringatan.push({ tingkat: 'merah', id_pesanan: p.id_pesanan, pesan: 'Belum ada driver yang menerima' });
      }
      if (p.status === STATUS.MENUNGGU) {
        peringatan.push({ tingkat: 'kuning', id_pesanan: p.id_pesanan, pesan: 'Menunggu persetujuan pelanggan' });
      }
      if (
        [STATUS.DICUCI, STATUS.SIAP, STATUS.DIANTAR, STATUS.MENUJU_MITRA, STATUS.DIJEMPUT].indexOf(p.status) >= 0 &&
        angka_(p.selisih_persen, 0) > angka_(cfg.toleransi_selisih_berat_persen, 10)
      ) {
        peringatan.push({ tingkat: 'kuning', id_pesanan: p.id_pesanan, pesan: 'Selisih berat melewati toleransi' });
      }
      if (p.status !== STATUS.SELESAI && p.status !== STATUS.BATAL && p.status !== STATUS.DIPESAN && !p.id_mitra) {
        peringatan.push({ tingkat: 'merah', id_pesanan: p.id_pesanan, pesan: 'Belum punya laundry tujuan' });
      }
    });
    baca_('Mitra').forEach(function (m) {
      if (
        m.aktif === 'ya' &&
        m.status_buka === 'buka' &&
        menitLalu_(m.update_terakhir) > angka_(cfg.batas_kedaluwarsa_status_mesin_menit, 120)
      ) {
        peringatan.push({
          tingkat: 'kuning',
          id_mitra: m.id_mitra,
          pesan: m.nama_usaha + ' belum memperbarui status mesin',
        });
      }
    });
    return { pesanan: semua, peringatan: peringatan };
  },
  admin_kapasitas: function () {
    return { mitra: baca_('Mitra'), mesin: baca_('Mesin') };
  },
  admin_driver_daftar: function () {
    return baca_('Driver');
  },
  admin_driver_verifikasi: function (d, u) {
    const dr = baca_('Driver').filter(function (x) {
      return String(x.id_driver) === String(d.id_driver);
    })[0];
    if (!dr) throw new Error('Driver tidak ditemukan');
    ubah_('Driver', dr._baris, { status_verifikasi: d.terverifikasi ? 'terverifikasi' : 'belum' });
    log_(u, 'verifikasi', 'Driver', dr.id_driver, dr.status_verifikasi, d.terverifikasi ? 'terverifikasi' : 'belum');
    return true;
  },
  admin_tugaskan_driver: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    const dr = baca_('Driver').filter(function (x) {
      return String(x.id_driver) === String(d.id_driver);
    })[0];
    if (!dr) throw new Error('Driver tidak ditemukan');
    const tugas = baca_('Tugas').filter(function (t) {
      return String(t.id_pesanan) === String(p.id_pesanan) && t.status !== 'selesai';
    })[0];
    if (tugas) ubah_('Tugas', tugas._baris, { id_driver: dr.id_driver, status: 'diterima', diterima: sekarang_() });
    else buatTugas_(p.id_pesanan, 'jemput', dr.id_driver, 'diterima');
    ubah_('Pesanan', p._baris, { id_driver: dr.id_driver });
    if (p.status === STATUS.DIPESAN) setStatus_(p, STATUS.DITUGASKAN, u);
    log_(u, 'tugaskan_driver', 'Pesanan', p.id_pesanan, p.id_driver, dr.id_driver);
    return true;
  },
  admin_tugaskan_mitra: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    const m = baca_('Mitra').filter(function (x) {
      return String(x.id_mitra) === String(d.id_mitra);
    })[0];
    if (!m) throw new Error('Mitra tidak ditemukan');
    ubah_('Pesanan', p._baris, { id_mitra: m.id_mitra });
    log_(u, 'tugaskan_mitra', 'Pesanan', p.id_pesanan, p.id_mitra, m.id_mitra);
    return true;
  },
  admin_pesan_untuk: function (d, u) {
    const tel = normTel_(d.telepon);
    if (tel.length < 9) throw new Error('Nomor HP pelanggan tidak benar');
    let pel = baca_('Pengguna').filter(function (x) {
      return normTel_(x.telepon) === tel;
    })[0];
    if (!pel) {
      const id = idBaru_('Pengguna', 'U', 'id_pengguna');
      tambah_('Pengguna', {
        id_pengguna: id,
        nama: d.nama || 'Pelanggan',
        telepon: tel,
        peran: 'pelanggan',
        kode_akses: String(1000 + Math.floor(Math.random() * 9000)),
        status: 'aktif',
        dibuat: sekarang_(),
      });
      pel = { id_pengguna: id, nama: d.nama || 'Pelanggan', telepon: tel };
    }
    return buatPesanan_(d, { id: pel.id_pengguna, nama: pel.nama, telepon: tel }, u);
  },
  admin_batal: function (d, u) {
    const p = ambilPesanan_(d.id_pesanan);
    setStatus_(p, STATUS.BATAL, u);
    return true;
  },
  admin_tiket_daftar: function () {
    return baca_('Tiket').sort(function (a, b) {
      return String(b.id_tiket).localeCompare(String(a.id_tiket));
    });
  },
  admin_tiket_ubah: function (d, u) {
    const t = baca_('Tiket').filter(function (x) {
      return String(x.id_tiket) === String(d.id_tiket);
    })[0];
    if (!t) throw new Error('Tiket tidak ditemukan');
    const ubah = {};
    ['status', 'penanggung_jawab', 'kompensasi'].forEach(function (k) {
      if (d[k] !== undefined) ubah[k] = d[k];
    });
    if (d.status === 'selesai') ubah.selesai = sekarang_();
    if (
      admin_(u) &&
      u.peran === 'admin' &&
      d.kompensasi !== undefined &&
      angka_(d.kompensasi, 0) > angka_(pengaturan_().batas_refund_admin, 0) &&
      pengaturan_().batas_refund_admin !== ''
    ) {
      throw new Error('Kompensasi melewati batas admin. Minta persetujuan super admin.');
    }
    ubah_('Tiket', t._baris, ubah);
    log_(u, 'tiket', 'Tiket', t.id_tiket, t.status, JSON.stringify(ubah));
    return true;
  },

  /* ---- super admin ---- */
  super_daftar: function (d) {
    if (['Layanan', 'Pengaturan', 'Promo', 'Mitra', 'Mesin', 'Pengguna', 'Driver', 'Pembayaran', 'Log'].indexOf(d.tab) < 0) {
      throw new Error('Tab tidak diizinkan');
    }
    return baca_(d.tab).map(function (r) {
      if (d.tab === 'Pengguna') delete r.kode_akses;
      return r;
    });
  },
  super_simpan: function (d, u) {
    const peta = {
      Layanan: ['id_layanan', 'L'],
      Pengaturan: ['kunci', ''],
      Promo: ['id_promo', 'R'],
      Mitra: ['id_mitra', 'M'],
      Mesin: ['id_mesin', 'MS'],
      Pengguna: ['id_pengguna', 'U'],
      Driver: ['id_driver', 'D'],
    };
    const cfg = peta[d.tab];
    if (!cfg) throw new Error('Tab tidak boleh diubah dari sini');
    const kolom = cfg[0];
    const baris = d.data || {};
    if (!baris[kolom]) {
      if (!cfg[1]) throw new Error('Kunci wajib diisi');
      baris[kolom] = idBaru_(d.tab, cfg[1], kolom);
    }
    const ada = baca_(d.tab).filter(function (x) {
      return String(x[kolom]) === String(baris[kolom]);
    })[0];
    if (ada) {
      ubah_(d.tab, ada._baris, baris);
      log_(u, 'ubah', d.tab, baris[kolom], '', JSON.stringify(baris));
    } else {
      tambah_(d.tab, baris);
      log_(u, 'tambah', d.tab, baris[kolom], '', JSON.stringify(baris));
    }
    return { [kolom]: baris[kolom] };
  },
  super_laporan: function () {
    const psn = baca_('Pesanan');
    const hitung = {};
    psn.forEach(function (p) {
      hitung[p.status] = (hitung[p.status] || 0) + 1;
    });
    const selesai = psn.filter(function (p) {
      return p.status === STATUS.SELESAI;
    });
    const rating = selesai.filter(function (p) {
      return p.rating !== '';
    });
    return {
      total_pesanan: psn.length,
      per_status: hitung,
      pendapatan_selesai: selesai.reduce(function (a, p) {
        return a + angka_(p.total_final, 0);
      }, 0),
      rata_rating: rating.length
        ? Math.round((rating.reduce(function (a, p) { return a + angka_(p.rating, 0); }, 0) / rating.length) * 10) / 10
        : null,
      tiket_terbuka: baca_('Tiket').filter(function (t) {
        return t.status !== 'selesai';
      }).length,
    };
  },
  super_analisa_pendapatan: function (d) {
    const periode = d.periode === 'hari_ini' || d.periode === '7hari' ? d.periode : 'semua';
    const now = new Date();
    const todayStr = Utilities.formatDate(now, ZONA, 'yyyy-MM-dd');
    const sevenDaysAgoMs = now.getTime() - 6 * 86400000;

    function dalamPeriode(p) {
      if (periode === 'semua') return true;
      const t = tanggal_(p.waktu_dibuat);
      if (!t) return false;
      const tStr = Utilities.formatDate(t, ZONA, 'yyyy-MM-dd');
      if (periode === 'hari_ini') return tStr === todayStr;
      return t.getTime() >= sevenDaysAgoMs;
    }

    const allOrders = baca_('Pesanan').filter(dalamPeriode);
    const revenueOrders = allOrders.filter(function (p) {
      return p.status === STATUS.SELESAI || p.status_bayar === 'lunas';
    });
    const activePipelineOrders = allOrders.filter(function (p) {
      return [STATUS.SELESAI, STATUS.BATAL].indexOf(p.status) < 0 && p.status_bayar !== 'lunas';
    });

    const mitras = baca_('Mitra');
    const mitraMap = {};
    mitras.forEach(function (m) {
      mitraMap[m.id_mitra] = m;
    });
    const layananList = baca_('Layanan');
    const layananMap = {};
    layananList.forEach(function (l) {
      layananMap[l.id_layanan] = l;
    });

    let totalKotor = 0;
    let pendapatanCuci = 0;
    let pendapatanAntar = 0;
    let komisiPlatform = 0;
    let hakMitraBersih = 0;
    let totalDigital = 0;
    let totalTunai = 0;

    const methodAgg = {
      qris: { metode: 'qris', label: 'QRIS', jumlah_transaksi: 0, total: 0, lunas: 0 },
      ewallet: { metode: 'ewallet', label: 'E-Wallet', jumlah_transaksi: 0, total: 0, lunas: 0 },
      va: { metode: 'va', label: 'Virtual Account', jumlah_transaksi: 0, total: 0, lunas: 0 },
      tunai: { metode: 'tunai', label: 'Tunai di Kurir', jumlah_transaksi: 0, total: 0, lunas: 0 },
    };
    const layananAgg = {};
    const mitraAgg = {};

    revenueOrders.forEach(function (p) {
      const total = jumlahTagihanPesanan_(p);
      const antar = angka_(p.biaya_antar, 0);
      const cuci = Math.max(0, total - antar);
      const mitra = mitraMap[p.id_mitra];
      const bagiHasilPct = mitra ? angka_(mitra.bagi_hasil_persen, 80) : 80;
      const hakMitra = Math.round((cuci * bagiHasilPct) / 100);
      const komisi = cuci - hakMitra;

      totalKotor += total;
      pendapatanCuci += cuci;
      pendapatanAntar += antar;
      hakMitraBersih += hakMitra;
      komisiPlatform += komisi;

      const mKey = methodAgg[p.metode_bayar] ? p.metode_bayar : 'tunai';
      methodAgg[mKey].jumlah_transaksi += 1;
      methodAgg[mKey].total += total;
      if (p.status_bayar === 'lunas' || mKey !== 'tunai') {
        methodAgg[mKey].lunas += total;
      }
      if (mKey === 'tunai') totalTunai += total;
      else totalDigital += total;

      const lay = layananMap[p.layanan];
      const lId = p.layanan || 'L0001';
      if (!layananAgg[lId]) {
        layananAgg[lId] = {
          id_layanan: lId,
          nama: lay ? lay.nama : lId,
          satuan: lay ? lay.satuan : 'kg',
          jumlah_pesanan: 0,
          total_unit: 0,
          pendapatan: 0,
        };
      }
      const unit = lay && lay.satuan === 'potong'
        ? angka_(p.jumlah_potong, 1)
        : angka_(p.berat_mitra_kg, angka_(p.berat_jemput_kg, angka_(p.berat_perkiraan_kg, 0)));
      layananAgg[lId].jumlah_pesanan += 1;
      layananAgg[lId].total_unit = Math.round((layananAgg[lId].total_unit + unit) * 10) / 10;
      layananAgg[lId].pendapatan += total;

      const mId = p.id_mitra || 'TANPA_MITRA';
      if (!mitraAgg[mId]) {
        mitraAgg[mId] = {
          id_mitra: mId,
          nama_usaha: mitra ? mitra.nama_usaha : 'Belum Ditentukan',
          jumlah_pesanan: 0,
          pendapatan_cuci: 0,
          bagi_hasil_persen: bagiHasilPct,
          komisi_platform: 0,
          hak_mitra: 0,
        };
      }
      mitraAgg[mId].jumlah_pesanan += 1;
      mitraAgg[mId].pendapatan_cuci += cuci;
      mitraAgg[mId].komisi_platform += komisi;
      mitraAgg[mId].hak_mitra += hakMitra;
    });

    const totalUpahDriver = baca_('Tugas')
      .filter(function (t) { return t.status === 'selesai'; })
      .reduce(function (a, t) { return a + angka_(t.upah, 0); }, 0);

    const pipelineBerjalan = activePipelineOrders.reduce(function (a, p) {
      return a + jumlahTagihanPesanan_(p);
    }, 0);

    const trenHarian = [];
    for (let i = 6; i >= 0; i--) {
      const dayDate = new Date(now.getTime() - i * 86400000);
      const ymd = Utilities.formatDate(dayDate, ZONA, 'yyyy-MM-dd');
      const dayOrders = baca_('Pesanan').filter(function (p) {
        if (!(p.status === STATUS.SELESAI || p.status_bayar === 'lunas')) return false;
        const dt = tanggal_(p.waktu_dibuat);
        return dt ? Utilities.formatDate(dt, ZONA, 'yyyy-MM-dd') === ymd : false;
      });
      let dayTotal = 0;
      let dayDigital = 0;
      let dayTunai = 0;
      dayOrders.forEach(function (p) {
        const val = jumlahTagihanPesanan_(p);
        dayTotal += val;
        if (p.metode_bayar && p.metode_bayar !== 'tunai') dayDigital += val;
        else dayTunai += val;
      });
      trenHarian.push({
        tanggal: ymd,
        label: Utilities.formatDate(dayDate, ZONA, 'dd/MM'),
        jumlah_pesanan: dayOrders.length,
        pendapatan: dayTotal,
        digital: dayDigital,
        tunai: dayTunai,
      });
    }

    const perLayanan = Object.keys(layananAgg)
      .map(function (k) {
        const x = layananAgg[k];
        return {
          id_layanan: x.id_layanan,
          nama: x.nama,
          satuan: x.satuan,
          jumlah_pesanan: x.jumlah_pesanan,
          total_unit: x.total_unit,
          pendapatan: x.pendapatan,
          persen: totalKotor > 0 ? Math.round((x.pendapatan / totalKotor) * 100) : 0,
        };
      })
      .sort(function (a, b) {
        return b.pendapatan - a.pendapatan;
      });

    const perMitra = Object.keys(mitraAgg)
      .map(function (k) {
        return mitraAgg[k];
      })
      .sort(function (a, b) {
        return b.pendapatan_cuci - a.pendapatan_cuci;
      });

    return {
      periode: periode,
      ringkasan: {
        total_pendapatan_kotor: totalKotor,
        pendapatan_cuci: pendapatanCuci,
        pendapatan_antar: pendapatanAntar,
        estimasi_komisi_platform: komisiPlatform,
        hak_mitra_bersih: hakMitraBersih,
        total_upah_driver: totalUpahDriver,
        rata_rata_nilai_pesanan: revenueOrders.length ? Math.round(totalKotor / revenueOrders.length) : 0,
        jumlah_pesanan_pendapatan: revenueOrders.length,
        pipeline_berjalan: pipelineBerjalan,
        total_lunas_digital: totalDigital,
        total_tunai: totalTunai,
      },
      per_metode: ['qris', 'ewallet', 'va', 'tunai'].map(function (k) {
        return methodAgg[k];
      }),
      per_layanan: perLayanan,
      per_mitra: perMitra,
      tren_harian: trenHarian,
    };
  },
  super_wilayah_set: function (d, u) {
    const aktif = Boolean(d.wilayah_terbatas_aktif);
    const nama = String(d.wilayah_nama || 'Surabaya Utara (Fokus Kec. Semampir)').trim();
    const pusatLat = angka_(d.wilayah_pusat_lat, -7.2325);
    const pusatLng = angka_(d.wilayah_pusat_lng, 112.7485);
    const radiusKm = Math.max(0.5, angka_(d.wilayah_radius_km, 3.5));
    const kecArr = Array.isArray(d.wilayah_kecamatan_diizinkan)
      ? d.wilayah_kecamatan_diizinkan.map(function (x) { return String(x).trim(); }).filter(Boolean)
      : String(d.wilayah_kecamatan_diizinkan || 'Semampir')
          .split(',')
          .map(function (x) { return x.trim(); })
          .filter(Boolean);

    if (aktif && kecArr.length === 0) {
      throw new Error('Pilih minimal satu kecamatan yang dibuka.');
    }

    const updates = [
      ['wilayah_terbatas_aktif', aktif ? 'ya' : 'tidak'],
      ['wilayah_nama', nama],
      ['wilayah_pusat_lat', pusatLat],
      ['wilayah_pusat_lng', pusatLng],
      ['wilayah_radius_km', radiusKm],
      ['wilayah_kecamatan_diizinkan', kecArr.join(', ')],
    ];

    const rows = baca_('Pengaturan');
    updates.forEach(function (pair) {
      const k = pair[0];
      const v = pair[1];
      const existing = rows.filter(function (x) { return String(x.kunci) === k; })[0];
      if (existing) {
        ubah_('Pengaturan', existing._baris, { nilai: v });
      } else {
        tambah_('Pengaturan', { kunci: k, nilai: v, keterangan: k });
      }
    });

    log_(u, 'wilayah', 'Pengaturan', 'wilayah_jangkauan', '', JSON.stringify({ aktif: aktif, nama: nama, radiusKm: radiusKm, kecArr: kecArr }));
    return buildInfoPublik_();
  },
};

/* ===================== HAK AKSES PER PERAN ===================== */

const HAK = {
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
  super_daftar: ['superadmin'],
  super_simpan: ['superadmin'],
  super_laporan: ['superadmin'],
  super_analisa_pendapatan: ['superadmin'],
  super_wilayah_set: ['superadmin'],
};

/* ===================== PEKERJAAN BERKALA ===================== */

function cekBerkala() {
  const batas = angka_(pengaturan_().batas_kedaluwarsa_status_mesin_menit, 120);
  baca_('Mitra').forEach(function (m) {
    if (m.aktif === 'ya' && m.status_buka === 'buka' && menitLalu_(m.update_terakhir) > batas) {
      ubah_('Mitra', m._baris, { status_buka: 'tidak_diketahui' });
    }
  });
}
function resetHarian() {
  baca_('Mitra').forEach(function (m) {
    ubah_('Mitra', m._baris, { kapasitas_terpakai_kg: 0 });
  });
}
function pasangJadwal() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('cekBerkala').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('resetHarian').timeBased().atHour(0).everyDays(1).inTimezone(ZONA).create();
}
