import React, { useState } from 'react';
import { ArrowRight, KeyRound, Phone, UserCheck, UserPlus } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { HintBox } from './UiPrimitives';

interface LoginViewProps {
  onLogin: (telepon: string, kodeAkses: string) => Promise<void>;
  onRegister: (nama: string, telepon: string, kodeAkses: string) => Promise<void>;
  onOpenServer: () => void;
  busy: boolean;
  isLocalApi: boolean;
}

const DEMO_ACCOUNTS = [
  { role: 'Pelanggan', nama: 'Bu Sari', telepon: '081200000005', kode: '555555' },
  { role: 'Driver', nama: 'Budi Kurir', telepon: '081200000003', kode: '333333' },
  { role: 'Mitra', nama: 'Bersih Kilat', telepon: '081200000004', kode: '444444' },
  { role: 'Admin', nama: 'Admin Ops', telepon: '081200000002', kode: '222222' },
  { role: 'Super Admin', nama: 'Pengelola', telepon: '081200000001', kode: '111111' },
];

export const LoginView: React.FC<LoginViewProps> = ({
  onLogin,
  onRegister,
  onOpenServer,
  busy,
  isLocalApi,
}) => {
  const [isRegister, setIsRegister] = useState(false);
  const [nama, setNama] = useState('');
  const [telepon, setTelepon] = useState('');
  const [kodeAkses, setKodeAkses] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRegister) {
      await onRegister(nama, telepon, kodeAkses);
    } else {
      await onLogin(telepon, kodeAkses);
    }
  };

  const handleQuickFill = (tel: string, kode: string) => {
    setIsRegister(false);
    setTelepon(tel);
    setKodeAkses(kode);
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:items-start lg:py-12">
      <div className="space-y-4 lg:col-span-6 lg:pt-4">
        <div className="flex items-center gap-3.5">
          <BrandLogo size="lg" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#17252a] sm:text-3xl">
              Nyuci.in
            </h1>
            <p className="text-sm text-[#5c6f76]">
              Layanan antar-jemput cucian terkoordinasi
            </p>
          </div>
        </div>

        <p className="max-w-lg text-base leading-relaxed text-[#5c6f76]">
          Satu aplikasi untuk pelanggan memesan jemput cucian, kurir memantau tugas antar-jemput, mitra mengelola status mesin cuci, dan admin mengawasi operasional harian.
        </p>

        {isLocalApi && (
          <div className="rounded-2xl border border-[#d5e2e6] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#17252a]">
                Akun Uji Coba Lokal
              </h2>
              <span className="text-xs text-[#5c6f76]">Pilih peran untuk mengisi otomatis</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.telepon}
                  type="button"
                  onClick={() => handleQuickFill(acc.telepon, acc.kode)}
                  className="flex min-h-[48px] items-center justify-between rounded-xl border border-[#d5e2e6] bg-[#f3f7f8]/70 px-3.5 py-2 text-left transition-colors hover:border-[#0b6e8a] hover:bg-[#e3f3f7]/60 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#17252a]">{acc.role}</div>
                    <div className="font-mono-num text-xs text-[#5c6f76]">{acc.telepon}</div>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-[#0b6e8a]">
                    PIN {acc.kode}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 shadow-xs sm:p-6 lg:col-span-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#17252a]">
            {isRegister ? 'Daftar sebagai Pelanggan' : 'Masuk ke Akun'}
          </h2>
          {isRegister ? (
            <UserPlus className="h-5 w-5 text-[#0b6e8a]" />
          ) : (
            <UserCheck className="h-5 w-5 text-[#0b6e8a]" />
          )}
        </div>

        <HintBox show>
          Masukkan nomor HP Anda dan kode angka rahasia (4–6 digit). Tidak perlu alamat email.
        </HintBox>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {isRegister && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                Nama Anda
              </label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Bu Sari"
                className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
              Nomor HP
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c6f76]" />
              <input
                type="tel"
                inputMode="tel"
                value={telepon}
                onChange={(e) => setTelepon(e.target.value)}
                placeholder="0812..."
                className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white pl-10 pr-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
              {isRegister ? 'Buat kode rahasia (4 sampai 6 angka)' : 'Kode rahasia (PIN)'}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c6f76]" />
              <input
                type="password"
                inputMode="numeric"
                value={kodeAkses}
                onChange={(e) => setKodeAkses(e.target.value)}
                placeholder="••••••"
                className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white pl-10 pr-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0b6e8a] px-5 py-3 text-base font-bold text-white transition-colors hover:bg-[#095a71] disabled:opacity-50 cursor-pointer"
          >
            <span>{isRegister ? 'Daftar & Masuk' : 'Masuk'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-4 space-y-2 border-t border-[#d5e2e6] pt-4">
          <button
            type="button"
            onClick={() => setIsRegister((prev) => !prev)}
            className="min-h-[44px] w-full rounded-xl border-2 border-[#0b6e8a] bg-white px-4 py-2 text-sm font-semibold text-[#0b6e8a] transition-colors hover:bg-[#e3f3f7]/50 cursor-pointer"
          >
            {isRegister ? 'Sudah punya akun? Masuk di sini' : 'Pelanggan baru? Daftar akun'}
          </button>

          <button
            type="button"
            onClick={onOpenServer}
            className="min-h-[40px] w-full text-center text-sm font-medium text-[#5c6f76] hover:text-[#0b6e8a] hover:underline cursor-pointer"
          >
            Ubah alamat server atau Google Maps API Key
          </button>
        </div>
      </div>
    </div>
  );
};
