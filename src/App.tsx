import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminView } from './components/AdminView';
import { CustomerView } from './components/CustomerView';
import { DriverView } from './components/DriverView';
import { LoginView } from './components/LoginView';
import { MitraView } from './components/MitraView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ServerModal } from './components/ServerModal';
import { TopBar } from './components/TopBar';
import {
  callApi,
  DEFAULT_LOCAL_API,
  DEFAULT_WILAYAH_LAT,
  DEFAULT_WILAYAH_LNG,
  deploymentIdToExecUrl,
} from './lib/api';
import {
  buildStatusNotificationPayload,
  sendServiceWorkerNotification,
} from './lib/notifications';
import type {
  Driver,
  InfoPublik,
  Layanan,
  Mesin,
  MitraFull,
  Peringatan,
  Pesanan,
  Tiket,
  TugasTersedia,
  User,
} from './types';

function readStorage(key: string, fallback = ''): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, val: string): void {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export default function App() {
  const [apiUrl, setApiUrl] = useState<string>(() =>
    deploymentIdToExecUrl(readStorage('lt_api') || DEFAULT_LOCAL_API),
  );
  const [mapsKey, setMapsKey] = useState<string>(() => readStorage('lt_mapskey'));
  const [token, setToken] = useState<string>(() => readStorage('lt_token'));
  const [user, setUser] = useState<User | null>(() => {
    try {
      const raw = readStorage('lt_user');
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  });
  const [mudah, setMudah] = useState<boolean>(() => readStorage('lt_mudah', '1') !== '0');
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const [toastMsg, setToastMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [wizardActive, setWizardActive] = useState(false);

  // Role data states
  const [layanan, setLayanan] = useState<Layanan[]>([]);
  const [infoPublik, setInfoPublik] = useState<InfoPublik>({
    kebijakan_ganti_rugi: '',
    nomor_admin_wa: '',
    biaya_jemput_antar_dasar: 5000,
    minimum_order: 15000,
    wilayah_terbatas_aktif: true,
    wilayah_nama: 'Surabaya Utara (Fokus Kec. Semampir)',
    wilayah_pusat_lat: DEFAULT_WILAYAH_LAT,
    wilayah_pusat_lng: DEFAULT_WILAYAH_LNG,
    wilayah_radius_km: 3.5,
    wilayah_kecamatan_diizinkan: ['Semampir'],
  });
  const [pelPesanan, setPelPesanan] = useState<Pesanan[]>([]);
  const [drvData, setDrvData] = useState<{
    drv: Driver | null;
    tersedia: TugasTersedia[];
    saya: Pesanan[];
  }>({ drv: null, tersedia: [], saya: [] });
  const [mitraData, setMitraData] = useState<{
    mit: { mitra: MitraFull; mesin: Mesin[]; sisa_kapasitas_kg: number } | null;
    masuk: Pesanan[];
  }>({ mit: null, masuk: [] });
  const [adminData, setAdminData] = useState<{
    papan: { pesanan: Pesanan[]; peringatan: Peringatan[] };
    tiket: Tiket[];
    kap: { mitra: MitraFull[]; mesin: Mesin[] };
    drivers: Driver[];
  }>({
    papan: { pesanan: [], peringatan: [] },
    tiket: [],
    kap: { mitra: [], mesin: [] },
    drivers: [],
  });

  const toastTimerRef = useRef<number | undefined>(undefined);
  const prevPelStatusRef = useRef<Record<string, string>>({});

  const showToast = useCallback((text: string, bad = false) => {
    setToastMsg({ text, bad });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3800);
  }, []);

  const syncCustomerStatuses = useCallback(
    (list: Pesanan[], notifyOnChange: boolean) => {
      const nextMap: Record<string, string> = {};
      for (const order of list) {
        const prevStatus = prevPelStatusRef.current[order.id_pesanan];
        nextMap[order.id_pesanan] = order.status;
        if (notifyOnChange && prevStatus && prevStatus !== order.status) {
          const payload = buildStatusNotificationPayload(order.id_pesanan, order.status);
          if (payload) {
            void sendServiceWorkerNotification({ ...payload, url: '/' });
            showToast(payload.title);
          }
        }
      }
      prevPelStatusRef.current = nextMap;
    },
    [showToast],
  );

  const clearSession = useCallback(() => {
    setToken('');
    setUser(null);
    prevPelStatusRef.current = {};
    removeStorage('lt_token');
    removeStorage('lt_user');
  }, []);

  const runApi = useCallback(
    async <T,>(aksi: string, data: Record<string, unknown> = {}, silent = false): Promise<T> => {
      if (!silent) setBusyCount((c) => c + 1);
      try {
        return await callApi<T>(apiUrl, token, aksi, data, clearSession);
      } finally {
        if (!silent) setBusyCount((c) => Math.max(0, c - 1));
      }
    },
    [apiUrl, token, clearSession],
  );

  const refreshRoleData = useCallback(
    async (silent = false) => {
      if (!user || !token) return;
      const p = user.peran;
      if (p === 'pelanggan') {
        const list = await runApi<Pesanan[]>('pesanan_saya', {}, silent);
        syncCustomerStatuses(list, true);
        setPelPesanan(list);
      } else if (p === 'driver') {
        const d = await runApi<{ drv: Driver; tersedia: TugasTersedia[]; saya: Pesanan[] }>(
          'driver_semua',
          {},
          silent,
        );
        setDrvData(d);
      } else if (p === 'mitra') {
        const m = await runApi<{
          mit: { mitra: MitraFull; mesin: Mesin[]; sisa_kapasitas_kg: number };
          masuk: Pesanan[];
        }>('mitra_semua', {}, silent);
        setMitraData(m);
      } else {
        const a = await runApi<{
          papan: { pesanan: Pesanan[]; peringatan: Peringatan[] };
          tiket: Tiket[];
          kap: { mitra: MitraFull[]; mesin: Mesin[] };
          drivers: Driver[];
        }>('admin_semua', {}, silent);
        setAdminData(a);
      }
    },
    [user, token, runApi, syncCustomerStatuses],
  );

  const bootstrapSession = useCallback(
    async (u: User, tok: string) => {
      const callWithTok = <T,>(aksi: string) =>
        callApi<T>(apiUrl, tok, aksi, {}, clearSession);

      if (u.peran === 'pelanggan' || u.peran === 'admin' || u.peran === 'superadmin' || u.peran === 'mitra') {
        const lay = await callWithTok<Layanan[]>('layanan_daftar');
        setLayanan(lay);
      }
      if (u.peran === 'pelanggan') {
        const inf = await callWithTok<InfoPublik>('info_publik');
        setInfoPublik(inf);
        const list = await callWithTok<Pesanan[]>('pesanan_saya');
        syncCustomerStatuses(list, false);
        setPelPesanan(list);
      } else if (u.peran === 'driver') {
        const d = await callWithTok<{ drv: Driver; tersedia: TugasTersedia[]; saya: Pesanan[] }>(
          'driver_semua',
        );
        setDrvData(d);
      } else if (u.peran === 'mitra') {
        const m = await callWithTok<{
          mit: { mitra: MitraFull; mesin: Mesin[]; sisa_kapasitas_kg: number };
          masuk: Pesanan[];
        }>('mitra_semua');
        setMitraData(m);
      } else {
        const a = await callWithTok<{
          papan: { pesanan: Pesanan[]; peringatan: Peringatan[] };
          tiket: Tiket[];
          kap: { mitra: MitraFull[]; mesin: Mesin[] };
          drivers: Driver[];
        }>('admin_semua');
        setAdminData(a);
      }
    },
    [apiUrl, clearSession, syncCustomerStatuses],
  );

  // Load public coverage rules even before login & whenever apiUrl changes
  useEffect(() => {
    let cancelled = false;
    void callApi<InfoPublik>(apiUrl, '', 'info_publik', {})
      .then((inf) => {
        if (!cancelled && inf) setInfoPublik(inf);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [apiUrl]);

  // Initial session hydration if token is already in localStorage
  useEffect(() => {
    if (token && user) {
      void bootstrapSession(user, token).catch(() => {
        // Handled by session expiry callback if invalid
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic background polling (15s) when active and not in wizard
  useEffect(() => {
    if (!token || !user) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !wizardActive) {
        void refreshRoleData(true).catch(() => {});
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [token, user, wizardActive, refreshRoleData]);

  // Driver periodic location update (60s)
  useEffect(() => {
    if (!token || !user || user.peran !== 'driver' || drvData.drv?.status_online !== 'online') {
      return;
    }
    const timer = window.setInterval(() => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void runApi(
            'lokasi_set',
            { lat: pos.coords.latitude, lng: pos.coords.longitude },
            true,
          ).catch(() => {});
        },
        () => {},
        { timeout: 10000 },
      );
    }, 60000);
    return () => window.clearInterval(timer);
  }, [token, user, drvData.drv?.status_online, runApi]);

  const handleLogin = async (telepon: string, kodeAkses: string) => {
    try {
      const res = await runApi<{ token: string; pengguna: User }>('login', {
        telepon,
        kode_akses: kodeAkses,
      });
      writeStorage('lt_token', res.token);
      writeStorage('lt_user', JSON.stringify(res.pengguna));
      setToken(res.token);
      setUser(res.pengguna);
      await bootstrapSession(res.pengguna, res.token);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal masuk', true);
    }
  };

  const handleRegister = async (
    nama: string,
    telepon: string,
    kodeAkses: string,
    kecamatan?: string,
  ) => {
    try {
      const res = await runApi<{ token: string; pengguna: User }>('daftar', {
        nama,
        telepon,
        kode_akses: kodeAkses,
        kecamatan,
      });
      writeStorage('lt_token', res.token);
      writeStorage('lt_user', JSON.stringify(res.pengguna));
      setToken(res.token);
      setUser(res.pengguna);
      await bootstrapSession(res.pengguna, res.token);
      showToast('Pendaftaran berhasil');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mendaftar', true);
    }
  };

  const handleLogout = async () => {
    try {
      await runApi('keluar', {}, true);
    } catch {
      // ignore
    }
    clearSession();
  };

  const handleSaveServer = (nextUrl: string, nextMapsKey: string) => {
    setApiUrl(nextUrl);
    setMapsKey(nextMapsKey);
    writeStorage('lt_api', nextUrl);
    writeStorage('lt_mapskey', nextMapsKey);
    setServerModalOpen(false);
    showToast('Pengaturan server tersimpan');
  };

  const handleToggleMudah = useCallback((val: boolean) => {
    setMudah(val);
    writeStorage('lt_mudah', val ? '1' : '0');
  }, []);

  const handleRefresh = useCallback(() => refreshRoleData(false), [refreshRoleData]);
  const handleOpenServer = useCallback(() => setServerModalOpen(true), []);
  const handleCloseServer = useCallback(() => setServerModalOpen(false), []);

  const isLocalApi = apiUrl === DEFAULT_LOCAL_API || apiUrl.startsWith('/');

  return (
    <div className="min-h-screen bg-[#f3f7f8] pb-12 text-[#17252a]">
      <TopBar
        user={user}
        apiModeLabel={isLocalApi ? 'Server Lokal' : 'Server Apps Script'}
        onOpenServer={handleOpenServer}
        onLogout={handleLogout}
      />

      <main>
        {!token || !user ? (
          <LoginView
            info={infoPublik}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onOpenServer={handleOpenServer}
            busy={busyCount > 0}
            isLocalApi={isLocalApi}
          />
        ) : user.peran === 'pelanggan' ? (
          <CustomerView
            layanan={layanan}
            info={infoPublik}
            pesanan={pelPesanan}
            mapsKey={mapsKey}
            mudah={mudah}
            onToggleMudah={handleToggleMudah}
            onApi={runApi}
            onRefresh={handleRefresh}
            onToast={showToast}
            onWizardActiveChange={setWizardActive}
          />
        ) : user.peran === 'driver' ? (
          <DriverView
            drv={drvData.drv}
            tersedia={drvData.tersedia}
            saya={drvData.saya}
            onApi={runApi}
            onRefresh={handleRefresh}
            onToast={showToast}
          />
        ) : user.peran === 'mitra' && mitraData.mit ? (
          <MitraView
            mitra={mitraData.mit.mitra}
            mesin={mitraData.mit.mesin}
            sisaKapasitasKg={mitraData.mit.sisa_kapasitas_kg}
            masuk={mitraData.masuk}
            layanan={layanan}
            onApi={runApi}
            onRefresh={handleRefresh}
            onToast={showToast}
          />
        ) : user.peran === 'admin' || user.peran === 'superadmin' ? (
          <AdminView
            isSuperAdmin={user.peran === 'superadmin'}
            info={infoPublik}
            onInfoUpdated={setInfoPublik}
            papan={adminData.papan}
            tiket={adminData.tiket}
            kap={adminData.kap}
            drivers={adminData.drivers}
            layanan={layanan}
            onApi={runApi}
            onRefresh={handleRefresh}
            onToast={showToast}
          />
        ) : (
          <div className="mx-auto max-w-md px-4 py-12 text-center text-sm text-[#5c6f76]">
            Memuat data akun Anda...
          </div>
        )}
      </main>

      <ServerModal
        open={serverModalOpen}
        apiUrl={apiUrl}
        mapsKey={mapsKey}
        onClose={handleCloseServer}
        onSave={handleSaveServer}
      />

      <OfflineIndicator />

      {busyCount > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
          <div className="rounded-xl border border-[#d5e2e6] bg-white px-5 py-3 text-sm font-bold text-[#0b6e8a] shadow-md">
            Sebentar ya...
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          className={`fixed bottom-5 left-1/2 z-50 w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-xl px-4 py-3 text-center text-sm font-semibold text-white shadow-lg ${
            toastMsg.bad ? 'bg-[#c0392b]' : 'bg-[#17252a]'
          }`}
        >
          {toastMsg.text}
        </div>
      )}
    </div>
  );
}
