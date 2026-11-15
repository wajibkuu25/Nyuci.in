import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, QrCode, Smartphone, Building2 } from 'lucide-react';
import { formatRp, toNum } from '../lib/api';
import type { MetodeBayar, Pesanan, TagihanDigital } from '../types';
import { BottomSheetModal } from './UiPrimitives';

interface DigitalPaymentModalProps {
  open: boolean;
  pesanan: Pesanan | null;
  onClose: () => void;
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onPaid: () => Promise<void>;
  onToast: (msg: string, bad?: boolean) => void;
}

const EWALLET_CHANNELS = ['GoPay', 'OVO', 'DANA', 'ShopeePay'];
const VA_CHANNELS = [
  'BCA Virtual Account',
  'BRI Virtual Account',
  'BNI Virtual Account',
  'Mandiri Virtual Account',
];

function buildDeterministicQrGrid(seedStr: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 2 === 0;
    }
  }
  return grid;
}

export const DigitalPaymentModal: React.FC<DigitalPaymentModalProps> = ({
  open,
  pesanan,
  onClose,
  onApi,
  onPaid,
  onToast,
}) => {
  const [metode, setMetode] = useState<Exclude<MetodeBayar, 'tunai'>>('qris');
  const [kanal, setKanal] = useState('QRIS');
  const [tagihan, setTagihan] = useState<TagihanDigital | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !pesanan) return;
    const initMetode: Exclude<MetodeBayar, 'tunai'> =
      pesanan.metode_bayar === 'ewallet' || pesanan.metode_bayar === 'va'
        ? pesanan.metode_bayar
        : 'qris';
    const initKanal =
      initMetode === 'qris'
        ? 'QRIS'
        : initMetode === 'ewallet'
          ? EWALLET_CHANNELS[0]
          : VA_CHANNELS[0];
    setMetode(initMetode);
    setKanal(initKanal);
    setTagihan(null);
    setCopied(false);
  }, [open, pesanan]);

  useEffect(() => {
    if (!open || !pesanan) return;
    let cancelled = false;
    setLoadingInvoice(true);
    void onApi<TagihanDigital>('pembayaran_buat_tagihan', {
      id_pesanan: pesanan.id_pesanan,
      metode,
      kanal,
    })
      .then((res) => {
        if (!cancelled) setTagihan(res);
      })
      .catch((err) => {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : 'Gagal membuat tagihan', true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvoice(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pesanan?.id_pesanan, metode, kanal]);

  const qrGrid = useMemo(
    () => buildDeterministicQrGrid(tagihan?.qr_payload || tagihan?.kode_bayar || 'NYUCI'),
    [tagihan?.qr_payload, tagihan?.kode_bayar],
  );

  if (!pesanan) return null;

  const amount =
    tagihan?.jumlah ??
    (toNum(pesanan.total_final) ||
      toNum(pesanan.harga_perkiraan) + toNum(pesanan.biaya_antar) - toNum(pesanan.diskon));

  const handleMethodChange = (next: Exclude<MetodeBayar, 'tunai'>) => {
    setMetode(next);
    if (next === 'qris') setKanal('QRIS');
    else if (next === 'ewallet') setKanal(EWALLET_CHANNELS[0]);
    else setKanal(VA_CHANNELS[0]);
  };

  const handleCopyCode = async () => {
    if (!tagihan?.kode_bayar) return;
    try {
      await navigator.clipboard.writeText(tagihan.kode_bayar);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Salin manual kode pembayaran di atas');
    }
  };

  const handleConfirmPayment = async () => {
    if (!tagihan) return;
    setConfirming(true);
    try {
      const paid = await onApi<TagihanDigital>('pembayaran_konfirmasi', {
        id_pesanan: pesanan.id_pesanan,
        id_bayar: tagihan.id_bayar,
        metode,
        kanal,
      });
      setTagihan(paid);
      onToast('Pembayaran digital berhasil dikonfirmasi!');
      await onPaid();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengonfirmasi pembayaran', true);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <BottomSheetModal
      open={open}
      title={`Pembayaran Digital · ${pesanan.id_pesanan}`}
      onClose={onClose}
    >
      {tagihan?.status === 'lunas' || pesanan.status_bayar === 'lunas' ? (
        <div className="space-y-4 text-center py-2">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#1a8f4a]" />
          <div>
            <h4 className="text-lg font-bold text-[#17252a]">Pembayaran Lunas</h4>
            <p className="mt-1 text-sm text-[#5c6f76]">
              Tagihan <span className="font-mono-num font-bold text-[#17252a]">{formatRp(amount)}</span>{' '}
              telah terverifikasi melalui <strong>{tagihan?.kanal || kanal}</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-[#d5e2e6] bg-[#f3f7f8] p-3.5 text-left text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#5c6f76]">No. Referensi</span>
              <span className="font-mono-num font-bold text-[#17252a]">
                {tagihan?.referensi || pesanan.referensi_bayar || '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#5c6f76]">Waktu Lunas</span>
              <span className="font-mono-num text-[#17252a]">
                {tagihan?.waktu_lunas || pesanan.waktu_lunas || 'Baru saja'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#095a71] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-[#e3f3f7] px-4 py-3">
            <span className="text-sm font-medium text-[#0a5568]">Total Tagihan</span>
            <span className="font-mono-num text-xl font-bold text-[#0b6e8a]">
              {formatRp(amount)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleMethodChange('qris')}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-xs font-bold transition-colors cursor-pointer ${
                metode === 'qris'
                  ? 'border-[#0b6e8a] bg-[#e3f3f7] text-[#0b6e8a]'
                  : 'border-[#d5e2e6] bg-white text-[#5c6f76]'
              }`}
            >
              <QrCode className="h-4 w-4" />
              <span>QRIS</span>
            </button>
            <button
              type="button"
              onClick={() => handleMethodChange('ewallet')}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-xs font-bold transition-colors cursor-pointer ${
                metode === 'ewallet'
                  ? 'border-[#0b6e8a] bg-[#e3f3f7] text-[#0b6e8a]'
                  : 'border-[#d5e2e6] bg-white text-[#5c6f76]'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              <span>E-Wallet</span>
            </button>
            <button
              type="button"
              onClick={() => handleMethodChange('va')}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-xs font-bold transition-colors cursor-pointer ${
                metode === 'va'
                  ? 'border-[#0b6e8a] bg-[#e3f3f7] text-[#0b6e8a]'
                  : 'border-[#d5e2e6] bg-white text-[#5c6f76]'
              }`}
            >
              <Building2 className="h-4 w-4" />
              <span>Virtual Account</span>
            </button>
          </div>

          {metode === 'ewallet' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {EWALLET_CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setKanal(ch)}
                  className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    kanal === ch
                      ? 'border-[#0b6e8a] bg-[#0b6e8a] text-white'
                      : 'border-[#d5e2e6] bg-white text-[#17252a]'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}

          {metode === 'va' && (
            <div className="grid grid-cols-2 gap-2">
              {VA_CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setKanal(ch)}
                  className={`min-h-[40px] rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    kanal === ch
                      ? 'border-[#0b6e8a] bg-[#0b6e8a] text-white'
                      : 'border-[#d5e2e6] bg-white text-[#17252a]'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}

          {loadingInvoice ? (
            <div className="rounded-xl border border-[#d5e2e6] p-6 text-center text-sm text-[#5c6f76]">
              Menyiapkan tagihan pembayaran...
            </div>
          ) : tagihan ? (
            <div className="rounded-2xl border border-[#d5e2e6] bg-[#f3f7f8]/70 p-4 space-y-3">
              {metode === 'qris' && (
                <div className="flex flex-col items-center gap-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#5c6f76]">
                    Scan QRIS · Nyuci.in
                  </div>
                  <div className="rounded-xl border border-[#d5e2e6] bg-white p-3">
                    <svg
                      viewBox={`0 0 ${qrGrid.length} ${qrGrid.length}`}
                      className="h-44 w-44"
                      aria-label="Kode QRIS Nyuci.in"
                    >
                      <rect width={qrGrid.length} height={qrGrid.length} fill="#ffffff" />
                      {qrGrid.map((row, rIdx) =>
                        row.map((on, cIdx) =>
                          on ? (
                            <rect
                              key={`${rIdx}-${cIdx}`}
                              x={cIdx}
                              y={rIdx}
                              width={1}
                              height={1}
                              fill="#17252a"
                            />
                          ) : null,
                        ),
                      )}
                    </svg>
                  </div>
                  <div className="font-mono-num text-xs text-[#5c6f76]">
                    {tagihan.kode_bayar}
                  </div>
                </div>
              )}

              {metode === 'ewallet' && (
                <div className="space-y-2 text-center">
                  <div className="text-sm font-bold text-[#17252a]">Pembayaran via {kanal}</div>
                  <div className="font-mono-num rounded-xl border border-[#d5e2e6] bg-white px-3 py-2.5 text-base font-bold text-[#0b6e8a]">
                    {tagihan.kode_bayar}
                  </div>
                  <p className="text-xs text-[#5c6f76]">
                    Buka aplikasi {kanal} atau tekan tombol konfirmasi di bawah setelah menyetujui tagihan.
                  </p>
                </div>
              )}

              {metode === 'va' && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#5c6f76]">
                    Nomor {kanal}
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d5e2e6] bg-white px-3.5 py-2.5">
                    <span className="font-mono-num text-lg font-bold tracking-wider text-[#17252a]">
                      {tagihan.kode_bayar}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#0b6e8a] px-2.5 py-1 text-xs font-bold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Disalin' : 'Salin'}</span>
                    </button>
                  </div>
                  <p className="text-xs text-[#5c6f76]">
                    Transfer sesuai nominal tepat hingga digit terakhir melalui m-Banking atau ATM.
                  </p>
                </div>
              )}

              <div className="border-t border-[#d5e2e6] pt-2 text-center font-mono-num text-xs text-[#5c6f76]">
                Berlaku hingga {String(tagihan.batas_waktu).slice(0, 16)}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            disabled={confirming || loadingInvoice || !tagihan}
            onClick={handleConfirmPayment}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1a8f4a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#15753c] disabled:opacity-50 cursor-pointer"
          >
            <CreditCard className="h-4 w-4" />
            <span>{confirming ? 'Memverifikasi...' : 'Konfirmasi & Tandai Sudah Bayar'}</span>
          </button>
        </div>
      )}
    </BottomSheetModal>
  );
};
