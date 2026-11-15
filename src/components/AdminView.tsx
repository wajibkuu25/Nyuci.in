import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, ShieldCheck } from 'lucide-react';
import { formatRp, petaLihatUrl, STATUS_LABEL } from '../lib/api';
import type {
  Driver,
  Laporan,
  Layanan,
  Mesin,
  MitraFull,
  PengaturanItem,
  Peringatan,
  Pesanan,
  PesananDetail,
  Tiket,
} from '../types';
import { BottomSheetModal, HintBox, StatusLabel } from './UiPrimitives';

interface AdminViewProps {
  isSuperAdmin: boolean;
  papan: { pesanan: Pesanan[]; peringatan: Peringatan[] };
  tiket: Tiket[];
  kap: { mitra: MitraFull[]; mesin: Mesin[] };
  drivers: Driver[];
  layanan: Layanan[];
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, bad?: boolean) => void;
}

type AdmTab = 'perhatian' | 'pesanan' | 'tiket' | 'mitra' | 'baru' | 'laporan' | 'atur';

export const AdminView: React.FC<AdminViewProps> = ({
  isSuperAdmin,
  papan,
  tiket,
  kap,
  drivers,
  layanan,
  onApi,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<AdmTab>('perhatian');
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState<PesananDetail | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // Superadmin data
  const [laporan, setLaporan] = useState<Laporan | null>(null);
  const [layananAll, setLayananAll] = useState<Layanan[]>([]);
  const [pengaturan, setPengaturan] = useState<PengaturanItem[]>([]);

  // Sub-modals
  const [assignDriverId, setAssignDriverId] = useState<string | null>(null);
  const [selectedDriver, setSelectedDriver] = useState('');
  const [assignMitraId, setAssignMitraId] = useState<string | null>(null);
  const [selectedMitra, setSelectedMitra] = useState('');
  const [tiketModal, setTiketModal] = useState<Tiket | null>(null);
  const [tiketStatus, setTiketStatus] = useState('diproses');
  const [tiketPic, setTiketPic] = useState('');
  const [tiketKomp, setTiketKomp] = useState('');

  // Admin order on behalf
  const [orderTel, setOrderTel] = useState('');
  const [orderNama, setOrderNama] = useState('');
  const [orderAlamat, setOrderAlamat] = useState('');
  const [orderPatokan, setOrderPatokan] = useState('');
  const [orderKoord, setOrderKoord] = useState('-6.1952, 106.8204');
  const [orderLay, setOrderLay] = useState(layanan[0]?.id_layanan || '');
  const [orderBerat, setOrderBerat] = useState('');

  // Superadmin edit modals
  const [layModal, setLayModal] = useState<Partial<Layanan> | null>(null);
  const [pgModal, setPgModal] = useState<PengaturanItem | null>(null);
  const [pgNilai, setPgNilai] = useState('');

  useEffect(() => {
    if (!orderLay && layanan[0]) setOrderLay(layanan[0].id_layanan);
  }, [layanan, orderLay]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    if (tab === 'laporan') {
      void onApi<Laporan>('super_laporan').then(setLaporan).catch(() => {});
    } else if (tab === 'atur') {
      void Promise.all([
        onApi<Layanan[]>('super_daftar', { tab: 'Layanan' }),
        onApi<PengaturanItem[]>('super_daftar', { tab: 'Pengaturan' }),
      ])
        .then(([l, p]) => {
          setLayananAll(l);
          setPengaturan(p);
        })
        .catch(() => {});
    }
  }, [tab, isSuperAdmin, onApi]);

  const namaLayanan = (id: string) =>
    layanan.find((x) => String(x.id_layanan) === String(id))?.nama || id;

  const openDetail = async (id: string) => {
    try {
      const d = await onApi<PesananDetail>('pesanan_detail', { id_pesanan: id });
      setDetail(d);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memuat detail pesanan', true);
    }
  };

  const viewBuktiPhoto = async (idPesanan: string, idBukti: string, jenis: 'bukti' | 'timbangan') => {
    try {
      const res = await onApi<{ data_url: string }>('foto_ambil', {
        id_pesanan: idPesanan,
        id_bukti: idBukti,
        jenis,
      });
      setPhotoPreview(res.data_url);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Foto tidak ditemukan', true);
    }
  };

  const handleVerifDriver = async (idDriver: string, terverifikasi: boolean) => {
    try {
      await onApi('admin_driver_verifikasi', { id_driver: idDriver, terverifikasi });
      onToast('Status verifikasi driver diperbarui');
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memverifikasi', true);
    }
  };

  const submitAssignDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignDriverId || !selectedDriver) return;
    try {
      await onApi('admin_tugaskan_driver', {
        id_pesanan: assignDriverId,
        id_driver: selectedDriver,
      });
      onToast('Driver berhasil ditugaskan');
      setAssignDriverId(null);
      await openDetail(assignDriverId);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menugaskan driver', true);
    }
  };

  const submitAssignMitra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignMitraId || !selectedMitra) return;
    try {
      await onApi('admin_tugaskan_mitra', {
        id_pesanan: assignMitraId,
        id_mitra: selectedMitra,
      });
      onToast('Laundry mitra berhasil dipilih');
      setAssignMitraId(null);
      await openDetail(assignMitraId);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menugaskan mitra', true);
    }
  };

  const handleCancelOrder = async (id: string) => {
    try {
      await onApi('admin_batal', { id_pesanan: id });
      onToast('Pesanan dibatalkan');
      setDetail(null);
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal membatalkan', true);
    }
  };

  const submitTiket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tiketModal) return;
    try {
      await onApi('admin_tiket_ubah', {
        id_tiket: tiketModal.id_tiket,
        status: tiketStatus,
        penanggung_jawab: tiketPic,
        kompensasi: tiketKomp,
      });
      onToast('Tiket masalah diperbarui');
      setTiketModal(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui tiket', true);
    }
  };

  const submitOrderForCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const parts = orderKoord.split(/[,;\s]+/).filter(Boolean);
    if (parts.length < 2 || Number.isNaN(Number(parts[0])) || Number.isNaN(Number(parts[1]))) {
      onToast('Koordinat tidak valid. Contoh: -6.1952, 106.8204', true);
      return;
    }
    const lay = layanan.find((l) => l.id_layanan === orderLay);
    try {
      const res = await onApi<{ id_pesanan: string; kode_serah: string }>('admin_pesan_untuk', {
        telepon: orderTel,
        nama: orderNama,
        alamat_teks: orderAlamat,
        patokan: orderPatokan,
        lat: parts[0],
        lng: parts[1],
        id_layanan: orderLay,
        berat_perkiraan_kg: lay?.satuan === 'potong' ? '' : orderBerat,
        jumlah_potong: lay?.satuan === 'potong' ? orderBerat : '',
      });
      onToast(`Pesanan ${res.id_pesanan} dibuat. Kode serah pelanggan: ${res.kode_serah}`);
      setOrderTel('');
      setOrderNama('');
      setOrderAlamat('');
      setOrderPatokan('');
      setOrderBerat('');
      setTab('pesanan');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membuat pesanan', true);
    }
  };

  const submitLayanan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!layModal) return;
    try {
      await onApi('super_simpan', {
        tab: 'Layanan',
        data: {
          id_layanan: layModal.id_layanan || '',
          nama: layModal.nama || '',
          satuan: layModal.satuan || 'kg',
          harga: layModal.harga || 0,
          minimum_order: layModal.minimum_order || 0,
          aktif: layModal.aktif || 'ya',
        },
      });
      onToast('Layanan tersimpan');
      setLayModal(null);
      const updated = await onApi<Layanan[]>('super_daftar', { tab: 'Layanan' });
      setLayananAll(updated);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan layanan', true);
    }
  };

  const submitPengaturan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgModal) return;
    try {
      await onApi('super_simpan', {
        tab: 'Pengaturan',
        data: { kunci: pgModal.kunci, nilai: pgNilai },
      });
      onToast('Pengaturan tersimpan');
      setPgModal(null);
      const updated = await onApi<PengaturanItem[]>('super_daftar', { tab: 'Pengaturan' });
      setPengaturan(updated);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan', true);
    }
  };

  const tabs: Array<[AdmTab, string]> = [
    ['perhatian', `Butuh Perhatian (${papan.peringatan.length})`],
    ['pesanan', `Pesanan (${papan.pesanan.length})`],
    ['tiket', `Masalah (${tiket.filter((x) => x.status !== 'selesai').length})`],
    ['mitra', 'Mitra & Driver'],
    ['baru', 'Pesan untuk Pelanggan'],
  ];
  if (isSuperAdmin) {
    tabs.push(['laporan', 'Laporan'], ['atur', 'Pengaturan']);
  }

  const activeCount = papan.pesanan.filter((p) => !['Selesai', 'Dibatalkan'].includes(p.status)).length;
  const openTickets = tiket.filter((t) => t.status !== 'selesai').length;
  const filteredPesanan = papan.pesanan.filter((p) => !statusFilter || p.status === statusFilter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-5">
      <div className="flex gap-1 overflow-x-auto border-b border-[#d5e2e6]">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === key
                ? 'border-[#0b6e8a] text-[#0b6e8a]'
                : 'border-transparent text-[#5c6f76] hover:text-[#17252a]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'perhatian' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6f76]">Pesanan Aktif</div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#17252a]">{activeCount}</div>
            </div>
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6f76]">Total Pesanan</div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#17252a]">
                {papan.pesanan.length}
              </div>
            </div>
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6f76]">Tiket Terbuka</div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#b27700]">{openTickets}</div>
            </div>
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
              <div className="text-xs font-semibold text-[#5c6f76]">Driver Online</div>
              <div className="font-mono-num mt-1 text-2xl font-bold text-[#1a8f4a]">
                {drivers.filter((d) => d.status_online === 'online').length} / {drivers.length}
              </div>
            </div>
          </div>

          <HintBox show>
            Di tab ini hanya tampil hal yang membutuhkan tindakan segera. Merah = perlu penanganan langsung, kuning = perlu dipantau.
          </HintBox>

          {papan.peringatan.length === 0 ? (
            <div className="flex items-center gap-2.5 rounded-2xl bg-[#e4f5ea] p-5 text-sm font-semibold text-[#1a8f4a]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>Semua operasional berjalan normal.</span>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {papan.peringatan.map((w, idx) => (
                <div
                  key={`${w.id_pesanan || w.id_mitra || idx}`}
                  className={`flex items-center justify-between gap-4 rounded-2xl p-4 ${
                    w.tingkat === 'merah' ? 'bg-[#fde8e6]' : 'bg-[#fff3d6]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        w.tingkat === 'merah' ? 'text-[#c0392b]' : 'text-[#b27700]'
                      }`}
                    />
                    <div>
                      <div
                        className={`text-xs font-bold ${
                          w.tingkat === 'merah' ? 'text-[#c0392b]' : 'text-[#b27700]'
                        }`}
                      >
                        {w.tingkat === 'merah' ? 'Segera Tangani' : 'Pantau'}
                        {w.id_pesanan ? ` · ${w.id_pesanan}` : ''}
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-[#17252a]">{w.pesan}</p>
                    </div>
                  </div>
                  {w.id_pesanan && (
                    <button
                      type="button"
                      onClick={() => openDetail(w.id_pesanan!)}
                      className="min-h-[40px] shrink-0 rounded-xl bg-[#0b6e8a] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
                    >
                      Tangani
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'pesanan' && (
        <div className="space-y-4">
          <div className="max-w-xs">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2 text-sm font-semibold"
            >
              <option value="">Semua Status</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {filteredPesanan.map((p) => (
              <div
                key={p.id_pesanan}
                className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-[#17252a]">
                      <span className="font-mono-num">{p.id_pesanan}</span>
                      <span className="mx-1.5 text-[#5c6f76]" aria-hidden="true">·</span>
                      <span>{p.nama_pelanggan}</span>
                    </div>
                    <StatusLabel status={p.status} />
                  </div>
                  <p className="text-sm text-[#5c6f76]">{p.alamat_teks}</p>
                  <p className="font-mono-num text-xs text-[#5c6f76]">
                    Mitra: {p.id_mitra || '-'} · Driver: {p.id_driver || '-'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#d5e2e6] pt-3">
                  <span className="font-mono-num text-sm font-bold text-[#17252a]">
                    {formatRp(p.total_final || p.harga_perkiraan)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openDetail(p.id_pesanan)}
                    className="min-h-[40px] rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                  >
                    Buka
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'tiket' && (
        <div className="grid gap-3 md:grid-cols-2">
          {tiket.length === 0 ? (
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center text-sm text-[#5c6f76] md:col-span-2">
              Belum ada tiket masalah.
            </div>
          ) : (
            tiket.map((t) => (
              <div
                key={t.id_tiket}
                className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#17252a]">
                      <span className="font-mono-num">{t.id_tiket}</span> · {t.kategori}
                    </span>
                    <span
                      className={`text-xs font-bold uppercase ${
                        t.status === 'selesai' ? 'text-[#1a8f4a]' : 'text-[#b27700]'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-sm text-[#17252a]">{t.deskripsi}</p>
                  <p className="font-mono-num text-xs text-[#5c6f76]">
                    Pesanan {t.id_pesanan || '-'} · Batas {String(t.batas_waktu).slice(0, 16)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTiketModal(t);
                    setTiketStatus(t.status || 'diproses');
                    setTiketPic(t.penanggung_jawab || '');
                    setTiketKomp(String(t.kompensasi || ''));
                  }}
                  className="min-h-[40px] self-start rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                >
                  Ubah Tiket
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'mitra' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#17252a]">Laundry Mitra</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {kap.mitra.map((m) => {
                const mesinMitra = kap.mesin.filter((x) => x.id_mitra === m.id_mitra);
                return (
                  <div key={m.id_mitra} className="rounded-2xl border border-[#d5e2e6] bg-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#17252a]">{m.nama_usaha}</div>
                        <div className="font-mono-num text-xs text-[#5c6f76]">
                          Kapasitas {m.kapasitas_terpakai_kg} / {m.kapasitas_harian_kg} kg · MOU {m.mou_status}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold uppercase ${
                          m.status_buka === 'buka' ? 'text-[#1a8f4a]' : 'text-[#b27700]'
                        }`}
                      >
                        {m.status_buka}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {mesinMitra.map((x) => (
                        <div
                          key={x.id_mesin}
                          className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold ${
                            x.status === 'kosong'
                              ? 'bg-[#e4f5ea] text-[#1a8f4a]'
                              : x.status === 'rusak'
                                ? 'bg-[#fde8e6] text-[#c0392b]'
                                : 'bg-[#fff3d6] text-[#b27700]'
                          }`}
                        >
                          Mesin {x.nomor}: {x.status}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#17252a]">Kurir Driver</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {drivers.map((d) => (
                <div
                  key={d.id_driver}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#d5e2e6] bg-white p-4"
                >
                  <div>
                    <div className="font-bold text-[#17252a]">
                      {d.nama}{' '}
                      <span
                        className={`ml-1.5 text-xs font-semibold ${
                          d.status_online === 'online' ? 'text-[#1a8f4a]' : 'text-[#5c6f76]'
                        }`}
                      >
                        ({d.status_online})
                      </span>
                    </div>
                    <div className="text-xs text-[#5c6f76]">
                      {d.kendaraan} <span className="font-mono-num">{d.plat}</span> ·{' '}
                      <span className="font-semibold">{d.status_verifikasi}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVerifDriver(d.id_driver, d.status_verifikasi !== 'terverifikasi')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {d.status_verifikasi === 'terverifikasi' ? 'Cabut' : 'Verifikasi'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'baru' && (
        <div className="max-w-xl rounded-2xl border border-[#d5e2e6] bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-[#17252a]">Buat Pesanan Atas Nama Pelanggan</h2>
          <HintBox show>
            Untuk pelanggan yang memesan melalui telepon atau WhatsApp. Kode serah-terima akan muncul setelah pesanan tersimpan.
          </HintBox>
          <form onSubmit={submitOrderForCustomer} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">
                Nomor HP Pelanggan <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="tel"
                value={orderTel}
                onChange={(e) => setOrderTel(e.target.value)}
                placeholder="0812..."
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">
                Nama Pelanggan <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="text"
                value={orderNama}
                onChange={(e) => setOrderNama(e.target.value)}
                placeholder="Nama lengkap"
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">
                Alamat Jemput <span className="text-[#c0392b]">*</span>
              </label>
              <textarea
                value={orderAlamat}
                onChange={(e) => setOrderAlamat(e.target.value)}
                rows={2}
                className="w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">Patokan</label>
              <input
                type="text"
                value={orderPatokan}
                onChange={(e) => setOrderPatokan(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">
                Koordinat Lokasi (lat, lng) <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="text"
                value={orderKoord}
                onChange={(e) => setOrderKoord(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">Layanan</label>
              <select
                value={orderLay}
                onChange={(e) => setOrderLay(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              >
                {layanan.map((l) => (
                  <option key={l.id_layanan} value={l.id_layanan}>
                    {l.nama} ({formatRp(l.harga)}/{l.satuan})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#17252a]">
                Perkiraan berat (kg) atau jumlah potong <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="number"
                step="any"
                value={orderBerat}
                onChange={(e) => setOrderBerat(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              Buat Pesanan
            </button>
          </form>
        </div>
      )}

      {tab === 'laporan' && isSuperAdmin && (
        <div className="space-y-4">
          {!laporan ? (
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-sm text-[#5c6f76]">
              Memuat laporan...
            </div>
          ) : (
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-5">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[#5c6f76]">Total Pesanan</div>
                  <div className="font-mono-num text-2xl font-bold text-[#17252a]">
                    {laporan.total_pesanan}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5c6f76]">Pendapatan Selesai</div>
                  <div className="font-mono-num text-2xl font-bold text-[#1a8f4a]">
                    {formatRp(laporan.pendapatan_selesai)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5c6f76]">Rata-rata Rating</div>
                  <div className="font-mono-num text-2xl font-bold text-[#17252a]">
                    {laporan.rata_rating ?? '-'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5c6f76]">Masalah Terbuka</div>
                  <div className="font-mono-num text-2xl font-bold text-[#b27700]">
                    {laporan.tiket_terbuka}
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#d5e2e6] text-left text-xs text-[#5c6f76]">
                    <th className="py-2">Status Pesanan</th>
                    <th className="py-2 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#d5e2e6]">
                  {Object.entries(laporan.per_status).map(([st, count]) => (
                    <tr key={st}>
                      <td className="py-2 font-medium text-[#17252a]">{st}</td>
                      <td className="font-mono-num py-2 text-right font-bold text-[#17252a]">{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'atur' && isSuperAdmin && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#17252a]">Layanan & Harga</h2>
              <button
                type="button"
                onClick={() =>
                  setLayModal({ nama: '', satuan: 'kg', harga: 0, minimum_order: 0, aktif: 'ya' })
                }
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#0b6e8a] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Tambah Layanan
              </button>
            </div>
            <div className="space-y-2.5">
              {layananAll.map((l) => (
                <div
                  key={l.id_layanan}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#d5e2e6] bg-white p-4"
                >
                  <div>
                    <div className="font-bold text-[#17252a]">
                      {l.nama}{' '}
                      <span
                        className={`ml-1.5 text-xs ${
                          l.aktif === 'ya' ? 'text-[#1a8f4a]' : 'text-[#5c6f76]'
                        }`}
                      >
                        ({l.aktif === 'ya' ? 'Aktif' : 'Nonaktif'})
                      </span>
                    </div>
                    <div className="font-mono-num text-xs text-[#5c6f76]">
                      {formatRp(l.harga)}/{l.satuan} · Min. {formatRp(l.minimum_order)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLayModal(l)}
                    className="min-h-[40px] rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                  >
                    Ubah
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#17252a]">Aturan Sistem</h2>
            <div className="space-y-2.5">
              {pengaturan.map((x) => (
                <div
                  key={x.kunci}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-[#d5e2e6] bg-white p-4"
                >
                  <div>
                    <div className="font-mono-num text-sm font-bold text-[#17252a]">{x.kunci}</div>
                    <div className="text-xs text-[#5c6f76]">{x.keterangan}</div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-[#0b6e8a]">
                      {x.nilai === '' ? '(kosong)' : String(x.nilai)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPgModal(x);
                      setPgNilai(String(x.nilai ?? ''));
                    }}
                    className="min-h-[40px] shrink-0 rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                  >
                    Ubah
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Detail Pesanan Modal */}
      <BottomSheetModal
        open={!!detail}
        title={detail ? `Pesanan ${detail.pesanan.id_pesanan}` : ''}
        onClose={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#5c6f76]">Status Saat Ini</span>
              <StatusLabel status={detail.pesanan.status} />
            </div>

            <dl className="divide-y divide-[#d5e2e6] rounded-xl border border-[#d5e2e6] px-3.5 text-sm">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Pelanggan</dt>
                <dd className="text-right font-semibold">
                  {detail.pesanan.nama_pelanggan} ·{' '}
                  <span className="font-mono-num">{detail.pesanan.telepon}</span>
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Alamat</dt>
                <dd className="text-right">
                  {detail.pesanan.alamat_teks}{' '}
                  <a
                    href={petaLihatUrl(detail.pesanan.lat, detail.pesanan.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#0b6e8a] underline"
                  >
                    Peta
                  </a>
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Layanan</dt>
                <dd className="text-right font-semibold">{namaLayanan(detail.pesanan.layanan)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Berat (Est / Kurir / Mitra)</dt>
                <dd className="font-mono-num text-right">
                  {detail.pesanan.berat_perkiraan_kg || '-'} / {detail.pesanan.berat_jemput_kg || '-'} /{' '}
                  {detail.pesanan.berat_mitra_kg || '-'} kg
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Mitra / Driver</dt>
                <dd className="font-mono-num text-right">
                  {detail.pesanan.id_mitra || '-'} / {detail.pesanan.id_driver || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-[#5c6f76]">Kode Serah</dt>
                <dd className="font-mono-num font-bold">{detail.pesanan.kode_serah}</dd>
              </div>
            </dl>

            {detail.bukti.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-bold text-[#17252a]">Bukti Foto</h4>
                <div className="space-y-2">
                  {detail.bukti.map((b) => (
                    <div
                      key={b.id_bukti}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d5e2e6] p-2.5 text-xs"
                    >
                      <div>
                        <strong className="text-[#17252a]">{b.tahap}</strong>{' '}
                        {b.berat_kg !== '' && (
                          <span className="font-mono-num">({b.berat_kg} kg)</span>
                        )}
                        <div className="font-mono-num text-[#5c6f76]">{String(b.waktu).slice(0, 16)}</div>
                      </div>
                      <div className="flex gap-1.5">
                        {b.ada_foto && (
                          <button
                            type="button"
                            onClick={() => viewBuktiPhoto(detail.pesanan.id_pesanan, b.id_bukti, 'bukti')}
                            className="min-h-[36px] rounded-lg border border-[#0b6e8a] px-2.5 py-1 font-semibold text-[#0b6e8a] cursor-pointer"
                          >
                            Foto
                          </button>
                        )}
                        {b.ada_timbangan && (
                          <button
                            type="button"
                            onClick={() =>
                              viewBuktiPhoto(detail.pesanan.id_pesanan, b.id_bukti, 'timbangan')
                            }
                            className="min-h-[36px] rounded-lg border border-[#0b6e8a] px-2.5 py-1 font-semibold text-[#0b6e8a] cursor-pointer"
                          >
                            Timbangan
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const verified = drivers.filter((d) => d.status_verifikasi === 'terverifikasi');
                  if (verified.length === 0) {
                    onToast('Belum ada driver terverifikasi', true);
                    return;
                  }
                  setSelectedDriver(verified[0].id_driver);
                  setAssignDriverId(detail.pesanan.id_pesanan);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-[#0b6e8a] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#095a71] whitespace-nowrap cursor-pointer"
              >
                Pilih Driver
              </button>
              <button
                type="button"
                onClick={() => {
                  if (kap.mitra.length === 0) return;
                  setSelectedMitra(kap.mitra[0].id_mitra);
                  setAssignMitraId(detail.pesanan.id_pesanan);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-[#0b6e8a] px-3.5 py-2 text-sm font-bold text-white hover:bg-[#095a71] whitespace-nowrap cursor-pointer"
              >
                Pilih Laundry
              </button>
              {!['Selesai', 'Dibatalkan'].includes(detail.pesanan.status) && (
                <button
                  type="button"
                  onClick={() => handleCancelOrder(detail.pesanan.id_pesanan)}
                  className="min-h-[44px] rounded-xl bg-[#c0392b] px-4 py-2 text-sm font-bold text-white hover:bg-[#a32f23] whitespace-nowrap cursor-pointer"
                >
                  Batalkan
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheetModal>

      <BottomSheetModal open={!!photoPreview} title="Bukti Foto" onClose={() => setPhotoPreview(null)}>
        {photoPreview && <img src={photoPreview} alt="Bukti" className="w-full rounded-xl" />}
      </BottomSheetModal>

      <BottomSheetModal
        open={!!assignDriverId}
        title="Tugaskan Driver"
        onClose={() => setAssignDriverId(null)}
      >
        <form onSubmit={submitAssignDriver} className="space-y-4">
          <select
            value={selectedDriver}
            onChange={(e) => setSelectedDriver(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2 text-base"
          >
            {drivers
              .filter((d) => d.status_verifikasi === 'terverifikasi')
              .map((d) => (
                <option key={d.id_driver} value={d.id_driver}>
                  {d.nama} ({d.status_online})
                </option>
              ))}
          </select>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white cursor-pointer"
          >
            Simpan Penugasan
          </button>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={!!assignMitraId}
        title="Pilih Laundry Mitra"
        onClose={() => setAssignMitraId(null)}
      >
        <form onSubmit={submitAssignMitra} className="space-y-4">
          <select
            value={selectedMitra}
            onChange={(e) => setSelectedMitra(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2 text-base"
          >
            {kap.mitra.map((m) => (
              <option key={m.id_mitra} value={m.id_mitra}>
                {m.nama_usaha} ({m.status_buka})
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white cursor-pointer"
          >
            Simpan Pilihan
          </button>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={!!tiketModal}
        title={tiketModal ? `Ubah Masalah ${tiketModal.id_tiket}` : ''}
        onClose={() => setTiketModal(null)}
      >
        <form onSubmit={submitTiket} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#17252a]">Status</label>
            <select
              value={tiketStatus}
              onChange={(e) => setTiketStatus(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
            >
              <option value="baru">Baru</option>
              <option value="diproses">Sedang diproses</option>
              <option value="selesai">Selesai</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#17252a]">
              Penanggung Jawab
            </label>
            <input
              type="text"
              value={tiketPic}
              onChange={(e) => setTiketPic(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#17252a]">
              Kompensasi (Rp, opsional)
            </label>
            <input
              type="number"
              value={tiketKomp}
              onChange={(e) => setTiketKomp(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white cursor-pointer"
          >
            Simpan Tiket
          </button>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={!!layModal}
        title={layModal?.id_layanan ? 'Ubah Layanan' : 'Tambah Layanan'}
        onClose={() => setLayModal(null)}
      >
        {layModal && (
          <form onSubmit={submitLayanan} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-sm font-semibold">Nama Layanan</label>
              <input
                type="text"
                value={layModal.nama || ''}
                onChange={(e) => setLayModal({ ...layModal, nama: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Satuan</label>
              <select
                value={layModal.satuan || 'kg'}
                onChange={(e) =>
                  setLayModal({ ...layModal, satuan: e.target.value as 'kg' | 'potong' })
                }
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              >
                <option value="kg">per kg</option>
                <option value="potong">per potong</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Harga (Rp)</label>
              <input
                type="number"
                value={layModal.harga ?? ''}
                onChange={(e) => setLayModal({ ...layModal, harga: Number(e.target.value) })}
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Minimum Order (Rp)</label>
              <input
                type="number"
                value={layModal.minimum_order ?? ''}
                onChange={(e) =>
                  setLayModal({ ...layModal, minimum_order: Number(e.target.value) })
                }
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold">Aktif</label>
              <select
                value={layModal.aktif || 'ya'}
                onChange={(e) => setLayModal({ ...layModal, aktif: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              >
                <option value="ya">Ya</option>
                <option value="tidak">Tidak</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white cursor-pointer"
            >
              Simpan Layanan
            </button>
          </form>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        open={!!pgModal}
        title={pgModal ? `Ubah ${pgModal.kunci}` : ''}
        onClose={() => setPgModal(null)}
      >
        {pgModal && (
          <form onSubmit={submitPengaturan} className="space-y-4">
            <p className="text-sm text-[#5c6f76]">{pgModal.keterangan}</p>
            {pgModal.kunci === 'kebijakan_ganti_rugi' ? (
              <textarea
                value={pgNilai}
                onChange={(e) => setPgNilai(e.target.value)}
                rows={4}
                className="w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              />
            ) : (
              <input
                type="text"
                value={pgNilai}
                onChange={(e) => setPgNilai(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-[#d5e2e6] px-3 py-2 text-sm"
              />
            )}
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white cursor-pointer"
            >
              Simpan Pengaturan
            </button>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
