import React, { useEffect, useRef, useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
import { formatRp } from '../lib/api';
import type { AnalisaPendapatan } from '../types';

interface RevenueAnalyticsPanelProps {
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onToast: (msg: string, bad?: boolean) => void;
}

export const RevenueAnalyticsPanel: React.FC<RevenueAnalyticsPanelProps> = ({
  onApi,
  onToast,
}) => {
  const [periode, setPeriode] = useState<'semua' | '7hari' | 'hari_ini'>('semua');
  const [data, setData] = useState<AnalisaPendapatan | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  const onApiRef = useRef(onApi);
  onApiRef.current = onApi;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void onApiRef
      .current<AnalisaPendapatan>('super_analisa_pendapatan', { periode })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          onToast(err instanceof Error ? err.message : 'Gagal memuat analisa pendapatan', true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [periode, onToast]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Kategori', 'Item', 'Jumlah', 'Nominal (Rp)'],
      ['Ringkasan', 'Total Pendapatan Kotor', String(data.ringkasan.jumlah_pesanan_pendapatan), String(data.ringkasan.total_pendapatan_kotor)],
      ['Ringkasan', 'Pendapatan Cuci', '', String(data.ringkasan.pendapatan_cuci)],
      ['Ringkasan', 'Ongkos Jemput-Antar', '', String(data.ringkasan.pendapatan_antar)],
      ['Ringkasan', 'Estimasi Komisi Platform', '', String(data.ringkasan.estimasi_komisi_platform)],
      ['Ringkasan', 'Hak Mitra Bersih', '', String(data.ringkasan.hak_mitra_bersih)],
      ['Ringkasan', 'Upah Driver Terealisasi', '', String(data.ringkasan.total_upah_driver)],
      ...data.per_layanan.map((l) => ['Layanan', l.nama, String(l.jumlah_pesanan), String(l.pendapatan)]),
      ...data.per_mitra.map((m) => ['Mitra', m.nama_usaha, String(m.jumlah_pesanan), String(m.hak_mitra)]),
      ...data.tren_harian.map((t) => ['Harian', t.tanggal, String(t.jumlah_pesanan), String(t.pendapatan)]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nyuciin-analisa-pendapatan-${periode}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-[#d5e2e6] bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-[#d5e2e6] bg-white" />
      </div>
    );
  }

  if (!data) return null;

  const { ringkasan, per_metode, per_layanan, per_mitra, tren_harian } = data;
  const maxTrend = Math.max(1, ...tren_harian.map((t) => t.pendapatan));
  const selectedDay = hoverDay !== null ? tren_harian[hoverDay] : tren_harian[tren_harian.length - 1];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-[#d5e2e6] bg-white p-1">
          {(
            [
              ['semua', 'Semua Waktu'],
              ['7hari', '7 Hari Terakhir'],
              ['hari_ini', 'Hari Ini'],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPeriode(val)}
              className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                periode === val
                  ? 'bg-[#0b6e8a] text-white'
                  : 'text-[#5c6f76] hover:text-[#17252a]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0b6e8a] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0b6e8a] hover:bg-[#e3f3f7] whitespace-nowrap cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Unduh CSV</span>
        </button>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
          <div className="text-xs font-semibold text-[#5c6f76]">Total Pendapatan Kotor</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#17252a]">
            {formatRp(ringkasan.total_pendapatan_kotor)}
          </div>
          <div className="mt-1.5 text-xs text-[#5c6f76]">
            <span className="font-mono-num font-semibold text-[#17252a]">
              {ringkasan.jumlah_pesanan_pendapatan}
            </span>{' '}
            pesanan · rata-rata{' '}
            <span className="font-mono-num font-semibold text-[#17252a]">
              {formatRp(ringkasan.rata_rata_nilai_pesanan)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
          <div className="text-xs font-semibold text-[#5c6f76]">Komisi Platform + Antar</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#0b6e8a]">
            {formatRp(ringkasan.estimasi_komisi_platform + ringkasan.pendapatan_antar)}
          </div>
          <div className="mt-1.5 text-xs text-[#5c6f76]">
            Komisi{' '}
            <span className="font-mono-num font-semibold text-[#17252a]">
              {formatRp(ringkasan.estimasi_komisi_platform)}
            </span>{' '}
            · Antar{' '}
            <span className="font-mono-num font-semibold text-[#17252a]">
              {formatRp(ringkasan.pendapatan_antar)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
          <div className="text-xs font-semibold text-[#5c6f76]">Hak Mitra & Upah Driver</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#1a8f4a]">
            {formatRp(ringkasan.hak_mitra_bersih)}
          </div>
          <div className="mt-1.5 text-xs text-[#5c6f76]">
            Hak mitra · Upah driver{' '}
            <span className="font-mono-num font-semibold text-[#17252a]">
              {formatRp(ringkasan.total_upah_driver)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4">
          <div className="text-xs font-semibold text-[#5c6f76]">Digital Lunas vs Pipeline</div>
          <div className="font-mono-num mt-1 text-2xl font-bold text-[#17252a]">
            {formatRp(ringkasan.total_lunas_digital)}
          </div>
          <div className="mt-1.5 text-xs text-[#5c6f76]">
            Tunai{' '}
            <span className="font-mono-num font-semibold text-[#17252a]">
              {formatRp(ringkasan.total_tunai)}
            </span>{' '}
            · Proses{' '}
            <span className="font-mono-num font-semibold text-[#b27700]">
              {formatRp(ringkasan.pipeline_berjalan)}
            </span>
          </div>
        </div>
      </div>

      {/* 7-Day Revenue Trend SVG Chart */}
      <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#0b6e8a]" />
            <h3 className="text-base font-bold text-[#17252a]">Tren Pendapatan 7 Hari Terakhir</h3>
          </div>
          {selectedDay && (
            <div className="text-xs text-[#5c6f76]">
              <strong className="font-mono-num text-[#17252a]">{selectedDay.tanggal}</strong>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold text-[#0b6e8a]">
                {formatRp(selectedDay.pendapatan)}
              </span>{' '}
              ({selectedDay.jumlah_pesanan} pesanan: Digital{' '}
              <span className="font-mono-num">{formatRp(selectedDay.digital)}</span> / Tunai{' '}
              <span className="font-mono-num">{formatRp(selectedDay.tunai)}</span>)
            </div>
          )}
        </div>

        <div className="grid grid-cols-7 gap-2 pt-2 items-end h-44">
          {tren_harian.map((day, idx) => {
            const totalPct = Math.round((day.pendapatan / maxTrend) * 100);
            const digitalPct =
              day.pendapatan > 0 ? Math.round((day.digital / day.pendapatan) * 100) : 0;
            const active = hoverDay === idx;
            return (
              <button
                key={day.tanggal}
                type="button"
                onMouseEnter={() => setHoverDay(idx)}
                onClick={() => setHoverDay(idx)}
                className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none cursor-pointer"
              >
                <div className="font-mono-num text-[11px] font-semibold text-[#5c6f76] group-hover:text-[#0b6e8a]">
                  {day.pendapatan > 0 ? `${Math.round(day.pendapatan / 1000)}k` : '0'}
                </div>
                <div className="flex w-full max-w-[44px] flex-1 items-end rounded-lg bg-[#f3f7f8] p-0.5">
                  <div
                    style={{ height: `${Math.max(day.pendapatan > 0 ? 8 : 2, totalPct)}%` }}
                    className={`flex w-full flex-col justify-end overflow-hidden rounded-md transition-all ${
                      active ? 'ring-2 ring-[#0b6e8a]' : ''
                    }`}
                  >
                    <div
                      style={{ height: `${100 - digitalPct}%` }}
                      className="w-full bg-[#b27700]/75"
                      title={`Tunai: ${formatRp(day.tunai)}`}
                    />
                    <div
                      style={{ height: `${digitalPct}%` }}
                      className="w-full bg-[#0b6e8a]"
                      title={`Digital: ${formatRp(day.digital)}`}
                    />
                  </div>
                </div>
                <div className="font-mono-num text-xs font-semibold text-[#17252a]">
                  {day.label}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-[#d5e2e6] pt-3 text-xs text-[#5c6f76]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#0b6e8a]" />
            Pembayaran Digital (QRIS / E-Wallet / VA)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#b27700]/75" />
            Tunai di Kurir
          </span>
        </div>
      </div>

      {/* 2-Column Breakdown: Payment Methods & Services */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-3">
          <h3 className="text-base font-bold text-[#17252a]">Pendapatan per Metode Pembayaran</h3>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#d5e2e6] text-left text-xs text-[#5c6f76]">
                <th className="py-2">Metode</th>
                <th className="py-2 text-right">Transaksi</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5e2e6]">
              {per_metode.map((m) => (
                <tr key={m.metode}>
                  <td className="py-2.5 font-semibold text-[#17252a]">{m.label}</td>
                  <td className="font-mono-num py-2.5 text-right text-[#5c6f76]">
                    {m.jumlah_transaksi}
                  </td>
                  <td className="font-mono-num py-2.5 text-right font-bold text-[#17252a]">
                    {formatRp(m.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-3">
          <h3 className="text-base font-bold text-[#17252a]">Pendapatan per Layanan</h3>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#d5e2e6] text-left text-xs text-[#5c6f76]">
                <th className="py-2">Layanan</th>
                <th className="py-2 text-right">Volume</th>
                <th className="py-2 text-right">Porsi</th>
                <th className="py-2 text-right">Pendapatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#d5e2e6]">
              {per_layanan.map((l) => (
                <tr key={l.id_layanan}>
                  <td className="py-2.5 font-semibold text-[#17252a]">{l.nama}</td>
                  <td className="font-mono-num py-2.5 text-right text-[#5c6f76]">
                    {l.total_unit} {l.satuan}
                  </td>
                  <td className="font-mono-num py-2.5 text-right text-[#5c6f76]">{l.persen}%</td>
                  <td className="font-mono-num py-2.5 text-right font-bold text-[#17252a]">
                    {formatRp(l.pendapatan)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mitra Revenue Share Table */}
      <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 space-y-3 overflow-x-auto">
        <h3 className="text-base font-bold text-[#17252a]">Analisa Bagi Hasil per Mitra Laundry</h3>
        <table className="w-full min-w-[540px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#d5e2e6] text-left text-xs text-[#5c6f76]">
              <th className="py-2">Nama Mitra</th>
              <th className="py-2 text-right">Pesanan</th>
              <th className="py-2 text-right">Omzet Cuci</th>
              <th className="py-2 text-right">Bagi Hasil</th>
              <th className="py-2 text-right">Komisi Platform</th>
              <th className="py-2 text-right">Hak Mitra</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#d5e2e6]">
            {per_mitra.map((m) => (
              <tr key={m.id_mitra}>
                <td className="py-2.5 font-semibold text-[#17252a]">{m.nama_usaha}</td>
                <td className="font-mono-num py-2.5 text-right text-[#5c6f76]">
                  {m.jumlah_pesanan}
                </td>
                <td className="font-mono-num py-2.5 text-right text-[#17252a]">
                  {formatRp(m.pendapatan_cuci)}
                </td>
                <td className="font-mono-num py-2.5 text-right text-[#5c6f76]">
                  {m.bagi_hasil_persen}%
                </td>
                <td className="font-mono-num py-2.5 text-right font-semibold text-[#0b6e8a]">
                  {formatRp(m.komisi_platform)}
                </td>
                <td className="font-mono-num py-2.5 text-right font-bold text-[#1a8f4a]">
                  {formatRp(m.hak_mitra)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
