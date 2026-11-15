import React, { useState } from 'react';
import { CheckCircle2, Store, Wrench } from 'lucide-react';
import type { Layanan, Mesin, MitraFull, Pesanan } from '../types';
import { BottomSheetModal, HintBox, PhotoCaptureField, StatusLabel } from './UiPrimitives';

interface MitraViewProps {
  mitra: MitraFull;
  mesin: Mesin[];
  sisaKapasitasKg: number;
  masuk: Pesanan[];
  layanan: Layanan[];
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, bad?: boolean) => void;
}

type MitraModalType =
  | { type: 'mesin'; mesin: Mesin }
  | { type: 'kapasitas' }
  | { type: 'terima'; id: string }
  | { type: 'tolak'; id: string }
  | { type: 'selesai'; id: string }
  | null;

export const MitraView: React.FC<MitraViewProps> = ({
  mitra,
  mesin,
  sisaKapasitasKg,
  masuk,
  layanan,
  onApi,
  onRefresh,
  onToast,
}) => {
  const [modal, setModal] = useState<MitraModalType>(null);
  const [kapInput, setKapInput] = useState(String(mitra.kapasitas_harian_kg));
  const [beratKg, setBeratKg] = useState('');
  const [alasan, setAlasan] = useState('');
  const [foto, setFoto] = useState('');

  const isBuka = mitra.status_buka === 'buka';

  const namaLayanan = (id: string) =>
    layanan.find((x) => String(x.id_layanan) === String(id))?.nama || id;

  const toggleBuka = async () => {
    try {
      await onApi('mitra_buka', { buka: !isBuka });
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memperbarui status', true);
    }
  };

  const konfirmasiStatus = async () => {
    try {
      await onApi('mitra_konfirmasi', {});
      onToast('Terima kasih, status diperbarui');
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memperbarui', true);
    }
  };

  const setMesinStatus = async (
    idMesin: string,
    status: 'kosong' | 'jalan' | 'rusak',
    menit?: number,
    estimasiBaik?: string,
  ) => {
    try {
      await onApi('mesin_set', {
        id_mesin: idMesin,
        status,
        menit,
        estimasi_baik: estimasiBaik,
      });
      setModal(null);
      onToast('Status mesin tersimpan');
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memperbarui mesin', true);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    try {
      if (modal.type === 'kapasitas') {
        await onApi('mitra_buka', {
          buka: isBuka,
          kapasitas_harian_kg: kapInput,
        });
        onToast('Kapasitas harian diperbarui');
      } else if (modal.type === 'terima') {
        await onApi('mitra_terima', {
          id_pesanan: modal.id,
          berat_kg: beratKg,
          foto_base64: foto,
        });
        onToast('Cucian diterima dan mulai dicuci');
      } else if (modal.type === 'tolak') {
        await onApi('mitra_tolak', {
          id_pesanan: modal.id,
          alasan,
        });
        onToast('Pesanan dialihkan ke mitra lain');
      } else if (modal.type === 'selesai') {
        await onApi('mitra_selesai', {
          id_pesanan: modal.id,
          foto_base64: foto,
        });
        onToast('Cucian selesai, kurir akan mengambil');
      }
      setModal(null);
      setBeratKg('');
      setAlasan('');
      setFoto('');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses', true);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-6">
      <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Store className="h-5 w-5 text-[#0b6e8a]" />
              <h1 className="text-xl font-bold text-[#17252a]">{mitra.nama_usaha}</h1>
            </div>
            <p className="mt-1 text-sm text-[#5c6f76]">{mitra.alamat}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`font-bold ${
                  isBuka
                    ? 'text-[#1a8f4a]'
                    : mitra.status_buka === 'tutup'
                      ? 'text-[#5c6f76]'
                      : 'text-[#b27700]'
                }`}
              >
                {isBuka
                  ? 'Status: Buka'
                  : mitra.status_buka === 'tutup'
                    ? 'Status: Tutup Sementara'
                    : 'Status Belum Diperbarui'}
              </span>
              <span className="text-[#5c6f76]" aria-hidden="true">·</span>
              <span className="text-[#5c6f76]">
                Sisa kapasitas hari ini:{' '}
                <strong className="font-mono-num text-[#17252a]">{sisaKapasitasKg} kg</strong> dari{' '}
                <span className="font-mono-num">{mitra.kapasitas_harian_kg} kg</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setKapInput(String(mitra.kapasitas_harian_kg));
                  setModal({ type: 'kapasitas' });
                }}
                className="text-sm font-semibold text-[#0b6e8a] underline cursor-pointer"
              >
                Ubah
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={konfirmasiStatus}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[#0b6e8a] bg-white px-4 py-2 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7]/50 whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Status Mesin Masih Benar
            </button>
            <button
              type="button"
              onClick={toggleBuka}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold text-white whitespace-nowrap cursor-pointer ${
                isBuka ? 'bg-[#c0392b] hover:bg-[#a32f23]' : 'bg-[#1a8f4a] hover:bg-[#15753c]'
              }`}
            >
              {isBuka ? 'Tutup Sementara' : 'Buka Outlet'}
            </button>
          </div>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#17252a]">Status Mesin Cuci</h2>
        <HintBox show>
          Sentuh kotak mesin untuk memperbarui statusnya: hijau kosong, kuning sedang berjalan, merah rusak.
        </HintBox>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {mesin.map((x) => {
            const colorCls =
              x.status === 'kosong'
                ? 'bg-[#1a8f4a] hover:bg-[#15753c]'
                : x.status === 'jalan'
                  ? 'bg-[#b27700] hover:bg-[#966400]'
                  : 'bg-[#c0392b] hover:bg-[#a32f23]';
            const sub =
              x.status === 'kosong'
                ? 'Kosong · Siap'
                : x.status === 'jalan'
                  ? `Jalan${x.selesai_pada ? ` s.d. ${String(x.selesai_pada).slice(11, 16)}` : ''}`
                  : `Rusak (${x.estimasi_baik || 'belum tahu'})`;

            return (
              <button
                key={x.id_mesin}
                type="button"
                onClick={() => setModal({ type: 'mesin', mesin: x })}
                className={`flex min-h-[84px] flex-col items-center justify-center rounded-2xl p-4 text-center text-white transition-colors cursor-pointer ${colorCls}`}
              >
                <span className="text-lg font-bold">Mesin {x.nomor}</span>
                <span className="font-mono-num mt-1 text-xs font-medium text-white/90">{sub}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#17252a]">Cucian untuk Anda</h2>
        {masuk.length === 0 ? (
          <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center text-sm text-[#5c6f76]">
            Belum ada cucian yang masuk atau sedang diproses.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {masuk.map((p) => (
              <div
                key={p.id_pesanan}
                className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-base font-bold text-[#17252a]">
                      <span className="font-mono-num">{p.id_pesanan}</span>
                      <span className="mx-1.5 text-[#5c6f76]" aria-hidden="true">·</span>
                      <span>{namaLayanan(p.layanan)}</span>
                    </div>
                    <StatusLabel status={p.status} />
                  </div>
                  <p className="text-sm text-[#5c6f76]">
                    Berat dari kurir:{' '}
                    <strong className="font-mono-num text-[#17252a]">
                      {p.berat_jemput_kg || p.berat_perkiraan_kg || '-'} kg
                    </strong>
                  </p>
                  {p.catatan && <p className="text-sm text-[#17252a]">Catatan: {p.catatan}</p>}
                </div>

                <div className="flex flex-wrap gap-2 border-t border-[#d5e2e6] pt-3">
                  {p.status === 'Menuju mitra' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setBeratKg(String(p.berat_jemput_kg || p.berat_perkiraan_kg || ''));
                          setFoto('');
                          setModal({ type: 'terima', id: p.id_pesanan });
                        }}
                        className="min-h-[44px] flex-1 rounded-xl bg-[#0b6e8a] px-4 py-2 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
                      >
                        Terima Cucian
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAlasan('');
                          setModal({ type: 'tolak', id: p.id_pesanan });
                        }}
                        className="min-h-[44px] rounded-xl border-2 border-[#d5e2e6] bg-white px-4 py-2 text-sm font-semibold text-[#c0392b] hover:border-[#c0392b] cursor-pointer"
                      >
                        Tidak Bisa Terima
                      </button>
                    </>
                  )}
                  {p.status === 'Sedang dicuci' && (
                    <button
                      type="button"
                      onClick={() => {
                        setFoto('');
                        setModal({ type: 'selesai', id: p.id_pesanan });
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-[#1a8f4a] px-4 py-2 text-sm font-bold text-white hover:bg-[#15753c] cursor-pointer"
                    >
                      Cucian Selesai
                    </button>
                  )}
                  {p.status === 'Siap diambil' && (
                    <div className="w-full rounded-xl bg-[#e4f5ea] p-3 text-center text-sm font-semibold text-[#1a8f4a]">
                      Menunggu kurir mengambil cucian bersih.
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <BottomSheetModal
        open={!!modal}
        title={
          modal?.type === 'mesin'
            ? `Mesin ${modal.mesin.nomor}`
            : modal?.type === 'kapasitas'
              ? 'Kapasitas Harian'
              : modal?.type === 'terima'
                ? 'Terima Cucian'
                : modal?.type === 'tolak'
                  ? 'Tidak Bisa Terima Cucian'
                  : 'Cucian Selesai'
        }
        onClose={() => setModal(null)}
      >
        {modal?.type === 'mesin' ? (
          <div className="space-y-4">
            <p className="text-sm text-[#5c6f76]">Pilih kondisi mesin saat ini:</p>
            <button
              type="button"
              onClick={() => setMesinStatus(modal.mesin.id_mesin, 'kosong')}
              className="min-h-[48px] w-full rounded-xl bg-[#1a8f4a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#15753c] cursor-pointer"
            >
              Kosong, Siap Dipakai
            </button>

            <div>
              <div className="mb-2 text-sm font-bold text-[#17252a]">
                Sedang jalan, estimasi selesai dalam:
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[10, 20, 30, 45].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMesinStatus(modal.mesin.id_mesin, 'jalan', m)}
                    className="min-h-[44px] rounded-xl border-2 border-[#b27700] bg-[#fff3d6] px-3 py-2 text-sm font-bold text-[#b27700] hover:bg-[#ffe8b3] cursor-pointer"
                  >
                    {m} menit
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-[#17252a]">
                <Wrench className="h-4 w-4 text-[#c0392b]" />
                <span>Rusak, perkiraan selesai diperbaiki:</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['hari ini', 'besok', 'belum tahu'].map((est) => (
                  <button
                    key={est}
                    type="button"
                    onClick={() => setMesinStatus(modal.mesin.id_mesin, 'rusak', undefined, est)}
                    className="min-h-[44px] rounded-xl bg-[#c0392b] px-3 py-2 text-xs font-bold capitalize text-white hover:bg-[#a32f23] cursor-pointer"
                  >
                    {est}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleModalSubmit} className="space-y-4">
            {modal?.type === 'kapasitas' && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Kapasitas harian sanggup dicuci (kg)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={kapInput}
                  onChange={(e) => setKapInput(e.target.value)}
                  className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                  required
                />
              </div>
            )}

            {modal?.type === 'terima' && (
              <>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                    Berat hasil timbang laundry (kg) <span className="text-[#c0392b]">*</span>
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={beratKg}
                    onChange={(e) => setBeratKg(e.target.value)}
                    placeholder="Contoh: 5.2"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                    required
                  />
                </div>
                <PhotoCaptureField
                  label="Foto cucian diterima (opsional)"
                  value={foto}
                  onChange={setFoto}
                  onError={(m) => onToast(m, true)}
                />
              </>
            )}

            {modal?.type === 'tolak' && (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Alasan menolak <span className="text-[#c0392b]">*</span>
                </label>
                <textarea
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  rows={3}
                  placeholder="Contoh: mesin sedang penuh atau listrik padam"
                  className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                  required
                />
              </div>
            )}

            {modal?.type === 'selesai' && (
              <PhotoCaptureField
                label="Foto cucian bersih siap diambil"
                required
                value={foto}
                onChange={setFoto}
                onError={(m) => onToast(m, true)}
              />
            )}

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              Simpan
            </button>
          </form>
        )}
      </BottomSheetModal>
    </div>
  );
};
