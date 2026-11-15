import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, CreditCard, MapPin, Navigation, Phone, Power, Truck } from 'lucide-react';
import { formatRp, petaRouteUrl } from '../lib/api';
import type { Driver, Pesanan, TugasTersedia } from '../types';
import { BottomSheetModal, HintBox, PhotoCaptureField, StatusLabel } from './UiPrimitives';

interface DriverViewProps {
  drv: Driver | null;
  tersedia: TugasTersedia[];
  saya: Pesanan[];
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, bad?: boolean) => void;
}

type DriverModalType =
  | { type: 'jemput'; id: string }
  | { type: 'serah'; id: string }
  | { type: 'ambil'; id: string }
  | { type: 'antar'; id: string }
  | { type: 'kendala'; id: string }
  | null;

export const DriverView: React.FC<DriverViewProps> = ({
  drv,
  tersedia,
  saya,
  onApi,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<'saya' | 'baru'>('saya');
  const [modal, setModal] = useState<DriverModalType>(null);

  // Modal fields
  const [kodeSerah, setKodeSerah] = useState('');
  const [beratKg, setBeratKg] = useState('');
  const [foto1, setFoto1] = useState('');
  const [foto2, setFoto2] = useState('');
  const [kendalaKat, setKendalaKat] = useState('pelanggan_tidak_ada');
  const [kendalaDesc, setKendalaDesc] = useState('');

  const isOnline = drv?.status_online === 'online';

  const resetForm = () => {
    setKodeSerah('');
    setBeratKg('');
    setFoto1('');
    setFoto2('');
    setKendalaKat('pelanggan_tidak_ada');
    setKendalaDesc('');
  };

  const toggleOnline = async () => {
    try {
      await onApi('online_set', { online: !isOnline });
      if (!isOnline && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void onApi('lokasi_set', {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }).catch(() => {});
          },
          () => {},
          { timeout: 8000 },
        );
      }
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal mengubah status', true);
    }
  };

  const acceptTask = async (idTugas: string) => {
    try {
      await onApi('tugas_terima', { id_tugas: idTugas });
      onToast('Tugas berhasil diambil');
      setTab('saya');
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal mengambil tugas', true);
    }
  };

  const berangkatMitra = async (idPesanan: string) => {
    try {
      await onApi('berangkat_ke_mitra', { id_pesanan: idPesanan });
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memperbarui status', true);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    try {
      if (modal.type === 'jemput') {
        const res = await onApi<{ status: string }>('jemput_selesai', {
          id_pesanan: modal.id,
          kode_serah: kodeSerah,
          berat_kg: beratKg,
          foto_base64: foto1,
          foto_timbangan_base64: foto2,
        });
        onToast(
          res.status === 'Menunggu persetujuan'
            ? 'Selisih berat cukup besar — menunggu persetujuan pelanggan'
            : 'Cucian berhasil dijemput',
        );
      } else if (modal.type === 'serah') {
        await onApi('serah_mitra', { id_pesanan: modal.id, foto_base64: foto1 });
        onToast('Bukti serah ke laundry tersimpan');
      } else if (modal.type === 'ambil') {
        await onApi('ambil_selesai', { id_pesanan: modal.id, foto_base64: foto1 });
        onToast('Cucian bersih diambil, silakan antar ke pelanggan');
      } else if (modal.type === 'antar') {
        const res = await onApi<{ total_final: number; status_bayar?: string }>('antar_selesai', {
          id_pesanan: modal.id,
          kode_serah: kodeSerah,
          foto_base64: foto1,
        });
        onToast(
          res.status_bayar === 'lunas'
            ? `Pengantaran selesai. Tagihan ${formatRp(res.total_final)} sudah lunas digital.`
            : `Pengantaran selesai. Total tagihan tunai ${formatRp(res.total_final)}`,
        );
      } else if (modal.type === 'kendala') {
        await onApi('lapor_kendala', {
          id_pesanan: modal.id,
          kategori: kendalaKat,
          deskripsi: kendalaDesc,
          foto_base64: foto1,
        });
        onToast('Kendala dilaporkan ke admin');
      }
      setModal(null);
      resetForm();
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim data', true);
    }
  };

  const getStepInfo = (p: Pesanan) => {
    const toMitra = p.mitra ? (
      <a
        href={petaRouteUrl(p.mitra.lat, p.mitra.lng)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d5e2e6] bg-white px-3 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] whitespace-nowrap"
      >
        <Navigation className="h-4 w-4" />
        Rute ke {p.mitra.nama_usaha}
      </a>
    ) : (
      <span className="text-xs text-[#c0392b]">Laundry tujuan belum ditentukan admin</span>
    );

    const toPel = (
      <a
        href={petaRouteUrl(p.lat, p.lng)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d5e2e6] bg-white px-3 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] whitespace-nowrap"
      >
        <Navigation className="h-4 w-4" />
        Rute ke Pelanggan
      </a>
    );

    switch (p.status) {
      case 'Kurir ditugaskan':
        return {
          btnLabel: '1. Sudah sampai: Jemput Cucian',
          onAction: () => {
            resetForm();
            setModal({ type: 'jemput', id: p.id_pesanan });
          },
          hint: 'Minta kode 4 digit dari pelanggan, foto cucian, dan foto angka timbangan.',
          mapLink: toPel,
        };
      case 'Menunggu persetujuan':
        return {
          info: 'Menunggu pelanggan menyetujui perubahan berat dan harga.',
          mapLink: toPel,
        };
      case 'Dijemput':
        return {
          btnLabel: '2. Berangkat ke Laundry Mitra',
          onAction: () => berangkatMitra(p.id_pesanan),
          hint: 'Antarkan cucian ke laundry tujuan.',
          mapLink: toMitra,
        };
      case 'Menuju mitra':
        return {
          btnLabel: '3. Serahkan ke Laundry (Foto)',
          onAction: () => {
            resetForm();
            setModal({ type: 'serah', id: p.id_pesanan });
          },
          hint: 'Ambil foto saat menyerahkan cucian ke petugas laundry.',
          mapLink: toMitra,
        };
      case 'Sedang dicuci':
        return {
          info: 'Cucian sedang dikerjakan mitra laundry. Tunggu hingga status Siap Diambil.',
          mapLink: toMitra,
        };
      case 'Siap diambil':
        return {
          btnLabel: '4. Ambil Cucian Bersih (Foto)',
          onAction: () => {
            resetForm();
            setModal({ type: 'ambil', id: p.id_pesanan });
          },
          hint: 'Foto cucian bersih sebelum berangkat mengantar ke pelanggan.',
          mapLink: toMitra,
        };
      case 'Diantar': {
        const isPaid = p.status_bayar === 'lunas';
        const isDigital = p.metode_bayar && p.metode_bayar !== 'tunai';
        return {
          btnLabel: '5. Selesaikan Pengantaran ke Pelanggan',
          onAction: () => {
            resetForm();
            setModal({ type: 'antar', id: p.id_pesanan });
          },
          hint: isPaid
            ? 'Pesanan sudah dibayar lunas secara digital. Minta kode 4 digit dan foto serah-terima saja.'
            : isDigital
              ? 'Pelanggan memilih pembayaran digital (menunggu pelunasan). Minta kode 4 digit dan foto serah-terima.'
              : 'Minta kode 4 digit dari pelanggan, foto serah-terima, dan terima pembayaran tunai.',
          mapLink: toPel,
        };
      }
      default:
        return { info: 'Ada kendala. Tunggu arahan dari admin.' };
    }
  };

  const antarOrder = modal?.type === 'antar' ? saya.find((x) => x.id_pesanan === modal.id) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-5">
      <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-[#5c6f76]">
              <Truck className="h-4 w-4 text-[#0b6e8a]" />
              <span>{drv?.kendaraan}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{drv?.plat}</span>
            </div>
            <div className="mt-1 flex items-center gap-3">
              <span className={`text-base font-bold ${isOnline ? 'text-[#1a8f4a]' : 'text-[#5c6f76]'}`}>
                {isOnline ? 'Online — Siap Menerima Tugas' : 'Offline — Tidak Menerima Tugas'}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#5c6f76]">
              Saldo upah: <strong className="font-mono-num text-[#17252a]">{formatRp(drv?.saldo)}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={toggleOnline}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnline ? 'bg-[#c0392b] hover:bg-[#a32f23]' : 'bg-[#1a8f4a] hover:bg-[#15753c]'
            }`}
          >
            <Power className="h-4 w-4" />
            <span>{isOnline ? 'Matikan Online' : 'Mulai Kerja'}</span>
          </button>
        </div>

        {drv && drv.status_verifikasi !== 'terverifikasi' && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#fff3d6] p-3 text-sm font-medium text-[#b27700]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Akun Anda belum diverifikasi oleh admin.</span>
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-[#d5e2e6]">
        <button
          type="button"
          onClick={() => setTab('saya')}
          className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'saya'
              ? 'border-[#0b6e8a] text-[#0b6e8a]'
              : 'border-transparent text-[#5c6f76] hover:text-[#17252a]'
          }`}
        >
          Tugas Saya ({saya.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('baru')}
          className={`min-h-[44px] border-b-2 px-4 py-2 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'baru'
              ? 'border-[#0b6e8a] text-[#0b6e8a]'
              : 'border-transparent text-[#5c6f76] hover:text-[#17252a]'
          }`}
        >
          Tugas Baru ({tersedia.length})
        </button>
      </div>

      {tab === 'saya' ? (
        saya.length === 0 ? (
          <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center text-sm text-[#5c6f76]">
            Belum ada tugas aktif. Buka tab <strong>Tugas Baru</strong> untuk menerima penjemputan.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {saya.map((p) => {
              const stepInfo = getStepInfo(p);
              return (
                <div
                  key={p.id_pesanan}
                  className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-base font-bold text-[#17252a]">
                        <span className="font-mono-num">{p.id_pesanan}</span>
                        <span className="mx-1.5 text-[#5c6f76]" aria-hidden="true">·</span>
                        <span>{p.nama_pelanggan}</span>
                      </div>
                      <StatusLabel status={p.status} />
                    </div>

                    <div>
                      <p className="text-sm text-[#17252a]">{p.alamat_teks}</p>
                      {p.patokan && <p className="text-xs text-[#5c6f76]">Patokan: {p.patokan}</p>}
                      <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold">
                        {p.status_bayar === 'lunas' ? (
                          <span className="inline-flex items-center gap-1 text-[#1a8f4a]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              Lunas ({String(p.metode_bayar || 'digital').toUpperCase()}) — Jangan tagih tunai
                            </span>
                          </span>
                        ) : p.metode_bayar && p.metode_bayar !== 'tunai' ? (
                          <span className="inline-flex items-center gap-1 text-[#b27700]">
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>
                              Digital ({p.metode_bayar.toUpperCase()}) · Menunggu pembayaran pelanggan
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#0b6e8a]">
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>
                              Tagih Tunai saat antar:{' '}
                              <span className="font-mono-num">
                                {formatRp(
                                  Number(p.total_final || 0) ||
                                    Number(p.harga_perkiraan || 0) + Number(p.biaya_antar || 0),
                                )}
                              </span>
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`tel:${p.telepon}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d5e2e6] bg-white px-3 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] whitespace-nowrap"
                      >
                        <Phone className="h-4 w-4" />
                        Telepon
                      </a>
                      {stepInfo.mapLink}
                    </div>

                    {stepInfo.hint && <HintBox show>{stepInfo.hint}</HintBox>}
                    {stepInfo.info && (
                      <div className="rounded-xl bg-[#fff3d6] p-3 text-sm font-medium text-[#b27700]">
                        {stepInfo.info}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 border-t border-[#d5e2e6] pt-3">
                    {stepInfo.btnLabel && stepInfo.onAction && (
                      <button
                        type="button"
                        onClick={stepInfo.onAction}
                        className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
                      >
                        {stepInfo.btnLabel}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        resetForm();
                        setModal({ type: 'kendala', id: p.id_pesanan });
                      }}
                      className="min-h-[40px] w-full rounded-xl border border-[#d5e2e6] bg-white px-3 py-1.5 text-sm font-semibold text-[#5c6f76] hover:border-[#c0392b] hover:text-[#c0392b] cursor-pointer"
                    >
                      Lapor Kendala
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : !isOnline ? (
        <div className="rounded-2xl bg-[#fff3d6] p-5 text-sm font-semibold text-[#b27700]">
          Tekan tombol <strong>Mulai Kerja</strong> di atas terlebih dahulu untuk melihat daftar tugas penjemputan yang tersedia.
        </div>
      ) : tersedia.length === 0 ? (
        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center text-sm text-[#5c6f76]">
          Belum ada tugas penjemputan baru saat ini.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tersedia.map((t) => (
            <div
              key={t.id_tugas}
              className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-base font-bold text-[#17252a]">
                    {t.id_pesanan}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-[#1a8f4a]">
                    Upah {formatRp(t.upah)}
                  </span>
                </div>
                <p className="text-sm text-[#17252a]">{t.alamat_teks}</p>
                {t.patokan && <p className="text-xs text-[#5c6f76]">Patokan: {t.patokan}</p>}
                <p className="text-xs text-[#5c6f76]">
                  Perkiraan <span className="font-mono-num font-semibold">{t.berat_perkiraan_kg || '-'} kg</span>
                  {t.jarak_km !== null && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono-num">{t.jarak_km} km dari Anda</span>
                    </>
                  )}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>Jemput: {t.jendela_jemput || 'Segera'}</span>
                </p>
              </div>

              <div className="flex gap-2.5 pt-2">
                <a
                  href={petaRouteUrl(t.lat, t.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] whitespace-nowrap"
                >
                  <MapPin className="h-4 w-4" />
                  Lokasi
                </a>
                <button
                  type="button"
                  onClick={() => acceptTask(t.id_tugas)}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0b6e8a] px-4 py-2 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
                >
                  Terima Tugas Ini
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheetModal
        open={!!modal}
        title={
          modal?.type === 'jemput'
            ? 'Jemput Cucian'
            : modal?.type === 'serah'
              ? 'Serahkan ke Laundry'
              : modal?.type === 'ambil'
                ? 'Ambil Cucian Bersih'
                : modal?.type === 'antar'
                  ? 'Antar ke Pelanggan'
                  : 'Lapor Kendala'
        }
        onClose={() => setModal(null)}
      >
        <form onSubmit={handleModalSubmit} className="space-y-4">
          {modal?.type === 'antar' && antarOrder && (
            <div
              className={`rounded-xl p-3 text-sm font-semibold ${
                antarOrder.status_bayar === 'lunas'
                  ? 'bg-[#e4f5ea] text-[#1a8f4a]'
                  : antarOrder.metode_bayar !== 'tunai'
                    ? 'bg-[#fff3d6] text-[#b27700]'
                    : 'bg-[#e3f3f7] text-[#0a5568]'
              }`}
            >
              {antarOrder.status_bayar === 'lunas' ? (
                <>Pembayaran sudah LUNAS secara digital. Jangan menagih uang tunai ke pelanggan.</>
              ) : antarOrder.metode_bayar !== 'tunai' ? (
                <>Pelanggan memilih bayar digital ({antarOrder.metode_bayar.toUpperCase()}) dan belum lunas.</>
              ) : (
                <>
                  Tagih tunai ke pelanggan:{' '}
                  <span className="font-mono-num font-bold">
                    {formatRp(
                      Number(antarOrder.total_final || 0) ||
                        Number(antarOrder.harga_perkiraan || 0) + Number(antarOrder.biaya_antar || 0),
                    )}
                  </span>
                </>
              )}
            </div>
          )}

          {(modal?.type === 'jemput' || modal?.type === 'antar') && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                Kode 4 digit dari pelanggan <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={kodeSerah}
                onChange={(e) => setKodeSerah(e.target.value)}
                placeholder="Contoh: 4821"
                className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-lg tracking-widest focus:border-[#0b6e8a] focus:outline-none"
                required
              />
            </div>
          )}

          {modal?.type === 'jemput' && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                Berat hasil timbang (kg) <span className="text-[#c0392b]">*</span>
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={beratKg}
                onChange={(e) => setBeratKg(e.target.value)}
                placeholder="Contoh: 4.5"
                className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base focus:border-[#0b6e8a] focus:outline-none"
                required
              />
            </div>
          )}

          {modal?.type === 'kendala' && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Jenis Kendala
                </label>
                <select
                  value={kendalaKat}
                  onChange={(e) => setKendalaKat(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                >
                  <option value="pelanggan_tidak_ada">Pelanggan tidak ada</option>
                  <option value="alamat_salah">Alamat salah</option>
                  <option value="mitra_tutup">Laundry tutup</option>
                  <option value="kendaraan">Kendaraan bermasalah</option>
                  <option value="lain">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Keterangan
                </label>
                <textarea
                  value={kendalaDesc}
                  onChange={(e) => setKendalaDesc(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                />
              </div>
            </>
          )}

          <PhotoCaptureField
            label={
              modal?.type === 'jemput'
                ? 'Foto cucian'
                : modal?.type === 'serah'
                  ? 'Foto serah-terima di laundry'
                  : modal?.type === 'ambil'
                    ? 'Foto cucian bersih'
                    : modal?.type === 'antar'
                      ? 'Foto cucian diterima pelanggan'
                      : 'Foto pendukung (opsional)'
            }
            required={modal?.type !== 'kendala'}
            value={foto1}
            onChange={setFoto1}
            onError={(m) => onToast(m, true)}
          />

          {modal?.type === 'jemput' && (
            <PhotoCaptureField
              label="Foto angka timbangan"
              required
              value={foto2}
              onChange={setFoto2}
              onError={(m) => onToast(m, true)}
            />
          )}

          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
          >
            Kirim Data
          </button>
        </form>
      </BottomSheetModal>
    </div>
  );
};
