import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Bell,
  BellRing,
  Building2,
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  MessageCircle,
  PackageCheck,
  Plus,
  QrCode,
  Smartphone,
  Star,
} from 'lucide-react';
import {
  buildPickupSlots,
  CATATAN_CHIPS,
  DEFAULT_WILAYAH_LAT,
  DEFAULT_WILAYAH_LNG,
  formatRp,
  isKecamatanAllowed,
  jarakKm,
  LANGKAH_PESANAN,
  LUAR_WILAYAH_KECAMATAN,
  petaLihatUrl,
  STATUS_LABEL,
  SURABAYA_UTARA_KECAMATAN,
  toNum,
  UKURAN_TAS,
} from '../lib/api';
import {
  getNotificationPermission,
  type NotificationStatus,
  requestLaundryNotificationPermission,
  sendServiceWorkerNotification,
} from '../lib/notifications';
import type { InfoPublik, Layanan, MetodeBayar, Pesanan, PesananDetail } from '../types';
import { DigitalPaymentModal } from './DigitalPaymentModal';
import { BottomSheetModal, HintBox, PhotoCaptureField, StatusLabel } from './UiPrimitives';

interface CustomerViewProps {
  layanan: Layanan[];
  info: InfoPublik;
  pesanan: Pesanan[];
  mapsKey: string;
  mudah: boolean;
  onToggleMudah: (val: boolean) => void;
  onApi: <T>(aksi: string, data?: Record<string, unknown>) => Promise<T>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, bad?: boolean) => void;
  onWizardActiveChange: (active: boolean) => void;
}

declare global {
  interface Window {
    google?: {
      maps: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
          addListener: (ev: string, cb: (e: { latLng: unknown }) => void) => void;
        };
        Marker: new (opts: Record<string, unknown>) => {
          addListener: (ev: string, cb: (e: { latLng: unknown }) => void) => void;
          setPosition: (pos: unknown) => void;
        };
        Geocoder: new () => {
          geocode: (
            req: { location: unknown },
            cb: (results: Array<{ formatted_address: string }>, status: string) => void,
          ) => void;
        };
        LatLng: new (lat: number, lng: number) => unknown;
      };
    };
    __mapsReady?: () => void;
    __mp?: Promise<void>;
  }
}

function loadGoogleMaps(key: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();
  if (!window.__mp) {
    window.__mp = new Promise((resolve, reject) => {
      window.__mapsReady = resolve;
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=__mapsReady`;
      script.onerror = () => reject(new Error('Gagal memuat Google Maps'));
      document.head.appendChild(script);
    });
  }
  return window.__mp;
}

export const CustomerView: React.FC<CustomerViewProps> = ({
  layanan,
  info,
  pesanan,
  mapsKey,
  mudah,
  onToggleMudah,
  onApi,
  onRefresh,
  onToast,
  onWizardActiveChange,
}) => {
  const [screen, setScreen] = useState<'home' | 'wiz' | 'detail' | 'sukses'>('home');
  const [step, setStep] = useState(1);
  const [detail, setDetail] = useState<PesananDetail | null>(null);
  const [suksesData, setSuksesData] = useState<{
    id_pesanan: string;
    kode_serah: string;
    peringatan?: string;
    metode_bayar: MetodeBayar;
    pesanan?: Pesanan | null;
  } | null>(null);

  // Wizard state
  const [lat, setLat] = useState<number | ''>('');
  const [lng, setLng] = useState<number | ''>('');
  const [kecamatan, setKecamatan] = useState<string>(
    info.wilayah_kecamatan_diizinkan?.[0] || 'Semampir',
  );
  const [alamatTeks, setAlamatTeks] = useState('');
  const [patokan, setPatokan] = useState('');
  const [idLayanan, setIdLayanan] = useState('');
  const [ukuranPerkiraan, setUkuranPerkiraan] = useState('');
  const [beratKg, setBeratKg] = useState('');
  const [jumlahPotong, setJumlahPotong] = useState('');
  const [fotoBase64, setFotoBase64] = useState('');
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  const [catatanTeks, setCatatanTeks] = useState('');
  const [jendelaJemput, setJendelaJemput] = useState('');
  const [metodeBayar, setMetodeBayar] = useState<MetodeBayar>('qris');
  const [setujuKebijakan, setSetujuKebijakan] = useState(false);

  // Modals & Notifications
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [ratingModal, setRatingModal] = useState<string | null>(null);
  const [ratingVal, setRatingVal] = useState('5');
  const [ratingComment, setRatingComment] = useState('');
  const [complainModal, setComplainModal] = useState<string | null>(null);
  const [complainCat, setComplainCat] = useState('komplain');
  const [complainDesc, setComplainDesc] = useState('');
  const [complainFoto, setComplainFoto] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [payOrder, setPayOrder] = useState<Pesanan | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() => getNotificationPermission());

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const latRef = useRef(lat);
  const lngRef = useRef(lng);
  latRef.current = lat;
  lngRef.current = lng;

  useEffect(() => {
    onWizardActiveChange(screen === 'wiz');
    return () => onWizardActiveChange(false);
  }, [screen, onWizardActiveChange]);

  useEffect(() => {
    if (screen !== 'wiz' || step !== 1 || !mapsKey || !mapContainerRef.current) return;
    let cancelled = false;
    loadGoogleMaps(mapsKey)
      .then(() => {
        if (cancelled || !mapContainerRef.current || !window.google?.maps) return;
        const pos = {
          lat: toNum(latRef.current) || info.wilayah_pusat_lat || DEFAULT_WILAYAH_LAT,
          lng: toNum(lngRef.current) || info.wilayah_pusat_lng || DEFAULT_WILAYAH_LNG,
        };
        const map = new window.google.maps.Map(mapContainerRef.current, {
          center: pos,
          zoom: 16,
          disableDefaultUI: true,
          gestureHandling: 'greedy',
        });
        const marker = new window.google.maps.Marker({ position: pos, map, draggable: true });
        const geocoder = new window.google.maps.Geocoder();
        const updatePos = (p: { lat: () => number; lng: () => number }) => {
          setLat(p.lat());
          setLng(p.lng());
          geocoder.geocode({ location: p }, (results, status) => {
            if (status === 'OK' && results[0]) {
              setAlamatTeks(results[0].formatted_address);
            }
          });
        };
        marker.addListener('dragend', (e) => updatePos(e.latLng as { lat: () => number; lng: () => number }));
        map.addListener('click', (e) => {
          marker.setPosition(e.latLng);
          updatePos(e.latLng as { lat: () => number; lng: () => number });
        });
      })
      .catch(() => {
        // Map unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [screen, step, mapsKey, info.wilayah_pusat_lat, info.wilayah_pusat_lng]);

  const namaLayanan = (id: string) =>
    layanan.find((x) => String(x.id_layanan) === String(id))?.nama || id;

  const selectedLay = layanan.find((x) => String(x.id_layanan) === String(idLayanan));

  const startWizard = () => {
    setLat('');
    setLng('');
    setKecamatan(info.wilayah_kecamatan_diizinkan?.[0] || 'Semampir');
    setAlamatTeks('');
    setPatokan('');
    setIdLayanan('');
    setUkuranPerkiraan('');
    setBeratKg('');
    setJumlahPotong('');
    setFotoBase64('');
    setSelectedChips([]);
    setCatatanTeks('');
    const slots = buildPickupSlots();
    setJendelaJemput(slots[0]?.[0] || '');
    setMetodeBayar('qris');
    setSetujuKebijakan(false);
    setStep(1);
    setScreen('wiz');
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      onToast('Perangkat Anda tidak mendukung lokasi GPS', true);
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        if (!alamatTeks && !mapsKey) {
          onToast('Lokasi GPS tersimpan. Silakan lengkapi alamat rumah Anda.');
        }
      },
      () => {
        setGpsLoading(false);
        onToast('Izin lokasi belum aktif. Anda dapat memakai tombol titik Kec. Semampir atau aktifkan GPS browser.', true);
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };

  const handleUseDefaultPin = () => {
    const defLat = info.wilayah_pusat_lat || DEFAULT_WILAYAH_LAT;
    const defLng = info.wilayah_pusat_lng || DEFAULT_WILAYAH_LNG;
    const defKec = info.wilayah_kecamatan_diizinkan?.[0] || 'Semampir';
    setLat(defLat);
    setLng(defLng);
    setKecamatan(defKec);
    if (!alamatTeks) setAlamatTeks(`Jl. Nyamplungan No. 18, Kec. ${defKec}, Surabaya Utara`);
    onToast(`Titik lokasi Kec. ${defKec}, Surabaya Utara dipasang.`);
  };

  const allowedKecList =
    info.wilayah_kecamatan_diizinkan && info.wilayah_kecamatan_diizinkan.length > 0
      ? info.wilayah_kecamatan_diizinkan
      : ['Semampir'];
  const kecAllowed =
    !info.wilayah_terbatas_aktif || isKecamatanAllowed(kecamatan, allowedKecList);
  const distToCenterKm =
    lat !== '' && lng !== ''
      ? jarakKm(
          Number(lat),
          Number(lng),
          info.wilayah_pusat_lat || DEFAULT_WILAYAH_LAT,
          info.wilayah_pusat_lng || DEFAULT_WILAYAH_LNG,
        )
      : null;
  const radiusLimitKm = info.wilayah_radius_km || 3.5;
  const coordInRange =
    !info.wilayah_terbatas_aktif || (distToCenterKm !== null && distToCenterKm <= radiusLimitKm);

  const handleWizardNext = async () => {
    if (step === 1) {
      if (lat === '' || lng === '') {
        onToast('Ambil lokasi Anda terlebih dahulu', true);
        return;
      }
      if (!kecAllowed) {
        onToast(
          `Wilayah Kec. ${kecamatan} belum dibuka. Sementara hanya melayani ${allowedKecList.join(', ')}.`,
          true,
        );
        return;
      }
      if (!coordInRange && distToCenterKm !== null) {
        onToast(
          `Titik lokasi berjarak ${distToCenterKm.toFixed(1)} km (maksimal ${radiusLimitKm} km dari pusat ${info.wilayah_nama}).`,
          true,
        );
        return;
      }
      if (!alamatTeks.trim()) {
        onToast('Alamat penjemputan belum diisi', true);
        return;
      }
    }
    if (step === 2 && !selectedLay) {
      onToast('Pilih salah satu jenis layanan', true);
      return;
    }
    if (step === 3 && selectedLay) {
      const valid =
        selectedLay.satuan === 'potong' ? toNum(jumlahPotong) > 0 : toNum(beratKg) > 0;
      if (!valid) {
        onToast('Pilih ukuran tas atau isi jumlah cucian', true);
        return;
      }
    }
    if (step < 5) {
      setStep((s) => s + 1);
      return;
    }
    if (!setujuKebijakan) {
      onToast('Centang persetujuan kebijakan ganti rugi terlebih dahulu', true);
      return;
    }
    const cat = [...selectedChips, catatanTeks.trim()].filter(Boolean).join('; ');
    try {
      const res = await onApi<{
        id_pesanan: string;
        kode_serah: string;
        peringatan?: string;
      }>('pesanan_buat', {
        alamat_teks: alamatTeks,
        kecamatan,
        patokan,
        lat,
        lng,
        id_layanan: idLayanan,
        ukuran_perkiraan: ukuranPerkiraan,
        berat_perkiraan_kg: selectedLay?.satuan === 'potong' ? '' : beratKg,
        jumlah_potong: selectedLay?.satuan === 'potong' ? jumlahPotong : '',
        catatan: cat,
        foto_base64: fotoBase64,
        jendela_jemput: jendelaJemput,
        metode_bayar: metodeBayar,
      });
      let createdOrder: Pesanan | null = null;
      try {
        const d = await onApi<PesananDetail>('pesanan_detail', { id_pesanan: res.id_pesanan });
        createdOrder = d.pesanan;
      } catch {
        // ignore fallback
      }
      setSuksesData({ ...res, metode_bayar: metodeBayar, pesanan: createdOrder });
      setScreen('sukses');
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal membuat pesanan', true);
    }
  };

  const openDetail = async (id: string) => {
    try {
      const d = await onApi<PesananDetail>('pesanan_detail', { id_pesanan: id });
      setDetail(d);
      setScreen('detail');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memuat detail', true);
    }
  };

  const handleSetujuHarga = async (id: string, setuju: boolean) => {
    try {
      await onApi('setuju_harga', { id_pesanan: id, setuju });
      onToast(setuju ? 'Terima kasih, cucian dilanjutkan' : 'Admin akan segera menghubungi Anda');
      await openDetail(id);
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal memproses', true);
    }
  };

  const handleCancelOrder = async (id: string) => {
    try {
      await onApi('pesanan_batal', { id_pesanan: id });
      onToast('Pesanan dibatalkan');
      setScreen('home');
      setDetail(null);
      await onRefresh();
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal membatalkan', true);
    }
  };

  const handleViewPhoto = async (idPesanan: string, idBukti: string) => {
    try {
      const res = await onApi<{ data_url: string }>('foto_ambil', {
        id_pesanan: idPesanan,
        id_bukti: idBukti,
        jenis: 'bukti',
      });
      setPhotoPreview(res.data_url);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Foto tidak ditemukan', true);
    }
  };

  const submitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingModal) return;
    try {
      await onApi('rating_beri', {
        id_pesanan: ratingModal,
        rating: Number(ratingVal),
        komentar: ratingComment,
      });
      onToast('Terima kasih atas penilaian Anda');
      setRatingModal(null);
      setRatingComment('');
      await openDetail(ratingModal);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan rating', true);
    }
  };

  const submitComplain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complainModal) return;
    if (!complainDesc.trim()) {
      onToast('Mohon tuliskan keluhan Anda', true);
      return;
    }
    try {
      await onApi('komplain', {
        id_pesanan: complainModal,
        kategori: complainCat,
        deskripsi: complainDesc,
        foto_base64: complainFoto,
      });
      onToast('Laporan masalah diterima. Admin akan menindaklanjuti.');
      setComplainModal(null);
      setComplainDesc('');
      setComplainFoto('');
      await openDetail(complainModal);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim laporan', true);
    }
  };

  const handleContactAdmin = () => {
    const wa = info.nomor_admin_wa;
    if (!wa) {
      onToast('Nomor WhatsApp admin belum diatur', true);
      return;
    }
    const clean = wa.replace(/^0/, '');
    window.open(
      `https://wa.me/62${clean}?text=${encodeURIComponent('Halo, saya mau dibantu memesan laundry.')}`,
      '_blank',
      'noopener',
    );
  };

  const handleEnableNotif = async () => {
    const next = await requestLaundryNotificationPermission();
    setNotifStatus(next);
    if (next === 'granted') {
      await sendServiceWorkerNotification({
        title: 'Notifikasi Nyuci.in Aktif',
        body: 'Anda akan langsung menerima pemberitahuan saat status cucian berubah menjadi Siap diambil atau Diantar.',
        tag: 'nyuciin-welcome',
        url: '/',
      });
      onToast('Notifikasi status cucian aktif');
    } else if (next === 'denied') {
      onToast('Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs.', true);
    }
  };

  const handleTestNotif = async () => {
    const sent = await sendServiceWorkerNotification({
      title: 'Tes Notifikasi Nyuci.in',
      body: 'Notifikasi status "Siap diambil" & "Diantar" siap dikirim ke perangkat ini.',
      tag: 'nyuciin-test',
      url: '/',
    });
    if (sent) {
      onToast('Notifikasi tes dikirim melalui Service Worker');
    } else {
      onToast('Izinkan notifikasi browser terlebih dahulu', true);
    }
  };

  const handlePaidSuccess = async () => {
    await onRefresh();
    if (detail) {
      try {
        const fresh = await onApi<PesananDetail>('pesanan_detail', {
          id_pesanan: detail.pesanan.id_pesanan,
        });
        setDetail(fresh);
        setPayOrder(fresh.pesanan);
      } catch {
        // ignore
      }
    } else if (suksesData) {
      try {
        const fresh = await onApi<PesananDetail>('pesanan_detail', {
          id_pesanan: suksesData.id_pesanan,
        });
        setSuksesData({ ...suksesData, pesanan: fresh.pesanan });
        setPayOrder(fresh.pesanan);
      } catch {
        // ignore
      }
    }
  };

  const labelMetodeBayar = (m: string) => {
    switch (m) {
      case 'qris':
        return 'QRIS';
      case 'ewallet':
        return 'E-Wallet';
      case 'va':
        return 'Virtual Account';
      default:
        return 'Tunai di Kurir';
    }
  };

  let body: React.ReactNode;

  if (screen === 'sukses' && suksesData) {
    const canPayDigitalNow =
      suksesData.metode_bayar !== 'tunai' &&
      suksesData.pesanan &&
      suksesData.pesanan.status_bayar !== 'lunas';

    body = (
      <div className="mx-auto max-w-xl px-4 py-6 sm:px-6">
        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#1a8f4a]" />
          <h2 className="mt-3 text-2xl font-bold text-[#17252a]">Pesanan Berhasil</h2>
          <p className="mt-1 text-sm text-[#5c6f76]">
            Nomor pesanan <strong className="font-mono-num text-[#17252a]">{suksesData.id_pesanan}</strong>. Kurir akan segera ditugaskan.
          </p>

          <div className="my-5 rounded-2xl border-2 border-dashed border-[#b27700] bg-[#fff3d6] p-5">
            <div className="text-xs font-semibold text-[#b27700]">Kode Serah-Terima Anda</div>
            <div className="font-mono-num mt-1 text-4xl font-bold tracking-[0.25em] text-[#17252a]">
              {suksesData.kode_serah}
            </div>
            <p className="mt-2 text-xs text-[#5c6f76]">
              Sebutkan kode ini ke kurir saat penjemputan dan pengantaran. Jangan dibagikan ke orang lain.
            </p>
          </div>

          {suksesData.peringatan && (
            <div className="mb-4 rounded-xl bg-[#fff3d6] p-3 text-sm font-medium text-[#b27700]">
              {suksesData.peringatan}
            </div>
          )}

          {suksesData.pesanan?.status_bayar === 'lunas' ? (
            <div className="mb-4 rounded-xl bg-[#e4f5ea] p-3 text-sm font-semibold text-[#1a8f4a]">
              Pembayaran digital lunas ({labelMetodeBayar(suksesData.metode_bayar)})
            </div>
          ) : canPayDigitalNow ? (
            <button
              type="button"
              onClick={() => setPayOrder(suksesData.pesanan!)}
              className="mb-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1a8f4a] px-5 py-3 text-base font-bold text-white hover:bg-[#15753c] cursor-pointer"
            >
              <CreditCard className="h-5 w-5" />
              <span>Bayar Sekarang ({labelMetodeBayar(suksesData.metode_bayar)})</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setScreen('home');
              setSuksesData(null);
            }}
            className="min-h-[52px] w-full rounded-xl bg-[#0b6e8a] px-5 py-3 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </div>
    );
  } else if (screen === 'wiz') {
    const slots = buildPickupSlots();
    const qty = selectedLay?.satuan === 'potong' ? toNum(jumlahPotong) : toNum(beratKg);
    const estPrice = selectedLay
      ? Math.max(
          Math.round(qty * toNum(selectedLay.harga)),
          toNum(selectedLay.minimum_order),
          toNum(info.minimum_order),
        )
      : 0;

    body = (
      <div className="mx-auto max-w-xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex gap-1.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i <= step ? 'bg-[#0b6e8a]' : 'bg-[#d5e2e6]'
              }`}
            />
          ))}
        </div>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 sm:p-6">
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#17252a]">Cucian mau dijemput di mana?</h2>
              {info.wilayah_terbatas_aktif && (
                <div className="rounded-xl border border-[#b8dce6] bg-[#e3f3f7]/70 p-3.5 text-xs text-[#0a5568]">
                  <strong>Zona Layanan Aktif:</strong> {info.wilayah_nama} · Kecamatan{' '}
                  <strong>{allowedKecList.join(', ')}</strong> (radius{' '}
                  <span className="font-mono-num font-semibold">{radiusLimitKm} km</span>).
                </div>
              )}
              <HintBox show={mudah}>
                Tekan tombol hijau agar titik lokasi Anda terisi otomatis. Jika sedang mencoba di laptop, gunakan titik contoh Kec. {allowedKecList[0]}.
              </HintBox>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleGetGps}
                  disabled={gpsLoading}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1a8f4a] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#15753c] disabled:opacity-50 cursor-pointer"
                >
                  <MapPin className="h-4 w-4" />
                  {gpsLoading ? 'Mencari GPS...' : 'Saya ada di sini sekarang'}
                </button>
                <button
                  type="button"
                  onClick={handleUseDefaultPin}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-[#d5e2e6] bg-white px-4 py-2.5 text-sm font-semibold text-[#17252a] hover:border-[#0b6e8a] cursor-pointer"
                >
                  Pakai Titik Kec. {allowedKecList[0]}
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Kecamatan Penjemputan
                </label>
                <select
                  value={kecamatan}
                  onChange={(e) => setKecamatan(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                >
                  <optgroup label="Surabaya Utara">
                    {SURABAYA_UTARA_KECAMATAN.map((k) => {
                      const ok = !info.wilayah_terbatas_aktif || isKecamatanAllowed(k, allowedKecList);
                      return (
                        <option key={k} value={k}>
                          Kec. {k} {ok ? '(Dibuka)' : '(Belum dibuka)'}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Wilayah Lainnya">
                    {LUAR_WILAYAH_KECAMATAN.map((k) => (
                      <option key={k} value={k}>
                        {k} {info.wilayah_terbatas_aktif ? '(Belum dibuka)' : ''}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {!kecAllowed && (
                  <div className="mt-2 flex items-start gap-2 rounded-xl bg-[#fde8e6] p-3 text-xs font-semibold text-[#c0392b]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Kecamatan <strong>{kecamatan}</strong> belum dibuka. Sementara layanan hanya tersedia untuk Kec. {allowedKecList.join(', ')}.
                    </span>
                  </div>
                )}
              </div>

              {lat !== '' && lng !== '' && (
                <div className="space-y-1.5">
                  <p className="font-mono-num text-xs text-[#5c6f76]">
                    Koordinat tersimpan: {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)} ·{' '}
                    <a
                      href={petaLihatUrl(Number(lat), Number(lng))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-sans font-semibold text-[#0b6e8a] underline"
                    >
                      Lihat di Google Maps
                    </a>
                  </p>
                  {info.wilayah_terbatas_aktif && distToCenterKm !== null && (
                    <div
                      className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                        coordInRange
                          ? 'bg-[#e4f5ea] text-[#1a8f4a]'
                          : 'bg-[#fde8e6] text-[#c0392b]'
                      }`}
                    >
                      {coordInRange
                        ? `Lokasi dalam jangkauan layanan (${distToCenterKm.toFixed(1)} km dari pusat ${info.wilayah_nama}, batas ${radiusLimitKm} km).`
                        : `Lokasi di luar jangkauan sementara (${distToCenterKm.toFixed(1)} km dari pusat, maksimal ${radiusLimitKm} km).`}
                    </div>
                  )}
                </div>
              )}

              {mapsKey && (
                <div>
                  <div
                    ref={mapContainerRef}
                    className="flex h-56 items-center justify-center rounded-xl bg-[#dfeaed] text-sm text-[#5c6f76]"
                  >
                    Memuat peta...
                  </div>
                  <p className="mt-1 text-xs text-[#5c6f76]">
                    Geser pin jika titik lokasi kurang pas.
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Alamat Lengkap
                </label>
                <textarea
                  value={alamatTeks}
                  onChange={(e) => setAlamatTeks(e.target.value)}
                  placeholder="Nama jalan, nomor rumah, RT/RW, Kelurahan"
                  rows={3}
                  className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Patokan (supaya kurir mudah menemukan)
                </label>
                <input
                  type="text"
                  value={patokan}
                  onChange={(e) => setPatokan(e.target.value)}
                  placeholder="Contoh: pagar hijau, sebelah warung"
                  className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base text-[#17252a] focus:border-[#0b6e8a] focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-[#17252a]">Mau dicuci seperti apa?</h2>
              <HintBox show={mudah}>
                Pilih salah satu layanan di bawah. Kalau ragu, pilih "Cuci Kering Lipat".
              </HintBox>
              <div className="space-y-2.5">
                {layanan.map((l) => {
                  const active = String(idLayanan) === String(l.id_layanan);
                  return (
                    <button
                      key={l.id_layanan}
                      type="button"
                      onClick={() => {
                        setIdLayanan(l.id_layanan);
                        setUkuranPerkiraan('');
                        setBeratKg('');
                        setJumlahPotong('');
                      }}
                      className={`flex min-h-[64px] w-full items-center justify-between gap-4 rounded-xl border-2 p-4 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#0b6e8a] bg-[#e3f3f7]'
                          : 'border-[#d5e2e6] bg-white hover:border-[#0b6e8a]/60'
                      }`}
                    >
                      <div>
                        <div className="text-base font-bold text-[#17252a]">{l.nama}</div>
                        <div className="font-mono-num text-sm text-[#5c6f76]">
                          {formatRp(l.harga)} per {l.satuan} · min. {formatRp(l.minimum_order)}
                        </div>
                      </div>
                      {active && <Check className="h-5 w-5 shrink-0 text-[#0b6e8a]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {selectedLay?.satuan === 'potong' ? (
                <>
                  <h2 className="text-xl font-bold text-[#17252a]">Berapa potong cucian?</h2>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                      Jumlah potong
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={jumlahPotong}
                      onChange={(e) => setJumlahPotong(e.target.value)}
                      placeholder="Contoh: 2"
                      className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base focus:border-[#0b6e8a] focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-bold text-[#17252a]">
                    Kira-kira sebanyak apa cucian Anda?
                  </h2>
                  <HintBox show={mudah}>
                    Tidak perlu menimbang sendiri. Pilih ukuran tas yang paling mendekati. Kurir akan menimbang ulang di lokasi.
                  </HintBox>
                  <div className="space-y-2.5">
                    {UKURAN_TAS.map((u) => {
                      const active = ukuranPerkiraan === u.key;
                      return (
                        <button
                          key={u.key}
                          type="button"
                          onClick={() => {
                            setUkuranPerkiraan(u.key);
                            setBeratKg(String(u.kg));
                          }}
                          className={`block w-full rounded-xl border-2 p-3.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0b6e8a] bg-[#e3f3f7]'
                              : 'border-[#d5e2e6] bg-white hover:border-[#0b6e8a]/60'
                          }`}
                        >
                          <div className="text-base font-bold text-[#17252a]">{u.label}</div>
                          <div className="text-sm text-[#5c6f76]">{u.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                      Atau ketik perkiraan berat (kg)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={beratKg}
                      onChange={(e) => setBeratKg(e.target.value)}
                      placeholder="Contoh: 4"
                      className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base focus:border-[#0b6e8a] focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#17252a]">Ada foto atau catatan khusus?</h2>
              <HintBox show={mudah}>
                Boleh dilewati. Foto membantu bila ada pakaian yang memerlukan perhatian khusus.
              </HintBox>
              <PhotoCaptureField
                label="Foto cucian (opsional)"
                value={fotoBase64}
                onChange={setFotoBase64}
                onError={(m) => onToast(m, true)}
              />
              <div>
                <div className="mb-2 text-sm font-semibold text-[#17252a]">Pesan cepat</div>
                <div className="flex flex-wrap gap-2">
                  {CATATAN_CHIPS.map((chip) => {
                    const active = selectedChips.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setSelectedChips((prev) =>
                            prev.includes(chip) ? prev.filter((x) => x !== chip) : [...prev, chip],
                          )
                        }
                        className={`min-h-[40px] rounded-xl border-2 px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0b6e8a] bg-[#e3f3f7] text-[#0a5568]'
                            : 'border-[#d5e2e6] bg-white text-[#17252a]'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Catatan tambahan (opsional)
                </label>
                <textarea
                  value={catatanTeks}
                  onChange={(e) => setCatatanTeks(e.target.value)}
                  placeholder="Tulis catatan lain jika ada"
                  rows={2}
                  className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base focus:border-[#0b6e8a] focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-[#17252a]">Kapan kurir boleh datang?</h2>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                  Pilih jadwal jemput
                </label>
                <select
                  value={jendelaJemput}
                  onChange={(e) => setJendelaJemput(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] bg-white px-3.5 py-2.5 text-base focus:border-[#0b6e8a] focus:outline-none"
                >
                  {slots.map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1.5 text-sm font-semibold text-[#17252a]">Metode Pembayaran</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'qris', label: 'QRIS Instan', sub: 'Scan semua e-wallet & bank', icon: QrCode },
                      { key: 'ewallet', label: 'E-Wallet', sub: 'GoPay, OVO, DANA, ShopeePay', icon: Smartphone },
                      { key: 'va', label: 'Virtual Account', sub: 'BCA, BRI, BNI, Mandiri', icon: Building2 },
                      { key: 'tunai', label: 'Tunai di Kurir', sub: 'Bayar saat cucian diantar', icon: Banknote },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = metodeBayar === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setMetodeBayar(m.key)}
                        className={`flex min-h-[60px] items-start gap-2.5 rounded-xl border-2 p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#0b6e8a] bg-[#e3f3f7]'
                            : 'border-[#d5e2e6] bg-white hover:border-[#0b6e8a]/60'
                        }`}
                      >
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#0b6e8a]' : 'text-[#5c6f76]'}`} />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#17252a]">{m.label}</div>
                          <div className="text-xs text-[#5c6f76]">{m.sub}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-[#d5e2e6] bg-[#f3f7f8]/70 p-4 text-sm space-y-1.5">
                <div className="font-bold text-[#17252a]">Ringkasan Pesanan</div>
                <p className="text-[#5c6f76]">{alamatTeks}</p>
                <p className="text-[#17252a]">
                  {selectedLay?.nama} · sekitar{' '}
                  <span className="font-mono-num font-semibold">
                    {qty} {selectedLay?.satuan === 'potong' ? 'potong' : 'kg'}
                  </span>
                </p>
                <p className="text-[#17252a]">
                  Perkiraan cuci <strong className="font-mono-num">{formatRp(estPrice)}</strong> + ongkos
                  jemput-antar{' '}
                  <strong className="font-mono-num">{formatRp(info.biaya_jemput_antar_dasar)}</strong>
                </p>
                <p className="text-xs text-[#5c6f76]">
                  {metodeBayar === 'tunai'
                    ? 'Harga pasti ditentukan setelah ditimbang kurir. Pembayaran tunai ke kurir saat cucian diantar.'
                    : `Tagihan digital (${labelMetodeBayar(metodeBayar)}) dapat langsung dibayar setelah pesanan dibuat.`}
                </p>
              </div>

              <div className="rounded-xl bg-[#fff3d6] p-4 text-sm">
                <div className="font-bold text-[#b27700]">Kebijakan Ganti Rugi</div>
                <p className="mt-1 text-[#17252a]">
                  {info.kebijakan_ganti_rugi || 'Hubungi admin untuk klaim.'}
                </p>
                <label className="mt-3 flex min-h-[44px] cursor-pointer items-center gap-2.5 font-semibold text-[#17252a]">
                  <input
                    type="checkbox"
                    checked={setujuKebijakan}
                    onChange={(e) => setSetujuKebijakan(e.target.checked)}
                    className="h-5 w-5 accent-[#0b6e8a]"
                  />
                  <span>Saya sudah membaca dan menyetujui</span>
                </label>
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
            <button
              type="button"
              onClick={handleWizardNext}
              className="min-h-[52px] flex-1 rounded-xl bg-[#0b6e8a] px-5 py-3 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              {step === 5 ? 'Pesan Sekarang' : 'Lanjut'}
            </button>
            <button
              type="button"
              onClick={() => (step === 1 ? setScreen('home') : setStep((s) => s - 1))}
              className="min-h-[48px] rounded-xl border-2 border-[#0b6e8a] bg-white px-5 py-2.5 text-base font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7]/50 cursor-pointer"
            >
              {step === 1 ? 'Batal' : 'Kembali'}
            </button>
          </div>
        </div>
      </div>
    );
  } else if (screen === 'detail' && detail) {
    const p = detail.pesanan;
    const isActive = !['Selesai', 'Dibatalkan', 'Bermasalah'].includes(p.status);
    const stepIdx = LANGKAH_PESANAN.indexOf(
      p.status === 'Menunggu persetujuan' ? 'Dijemput' : p.status,
    );
    const tahapNames: Record<string, string> = {
      jemput: 'Foto saat dijemput',
      serah_mitra: 'Foto serah ke laundry',
      terima_mitra: 'Dicatat laundry',
      selesai: 'Foto cucian bersih',
      ambil: 'Foto saat diambil',
      antar: 'Foto saat diterima',
    };

    body = (
      <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 space-y-4">
        <button
          type="button"
          onClick={() => {
            setScreen('home');
            setDetail(null);
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#d5e2e6] bg-white px-3.5 py-2 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7]/40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke daftar
        </button>

        <div className="rounded-2xl border border-[#d5e2e6] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono-num text-xl font-bold text-[#17252a]">{p.id_pesanan}</h2>
            <StatusLabel status={p.status} />
          </div>

          {p.status === 'Menunggu persetujuan' && (
            <div className="rounded-xl bg-[#fff3d6] p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#b27700]" />
                <div>
                  <p className="font-bold text-[#17252a]">
                    Berat cucian sudah ditimbang: <span className="font-mono-num">{p.berat_jemput_kg} kg</span>
                  </p>
                  <p className="text-sm text-[#5c6f76]">
                    Perkiraan awal Anda {p.berat_perkiraan_kg || '-'} kg. Harga cuci disesuaikan menjadi{' '}
                    <strong className="font-mono-num text-[#17252a]">
                      {formatRp(p.harga_perkiraan)}
                    </strong>
                    . Apakah Anda setuju?
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSetujuHarga(p.id_pesanan, true)}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#1a8f4a] px-4 py-2 text-sm font-bold text-white hover:bg-[#15753c] cursor-pointer"
                >
                  Ya, setuju
                </button>
                <button
                  type="button"
                  onClick={() => handleSetujuHarga(p.id_pesanan, false)}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#c0392b] px-4 py-2 text-sm font-bold text-white hover:bg-[#a32f23] cursor-pointer"
                >
                  Tidak setuju
                </button>
              </div>
            </div>
          )}

          {!['Bermasalah', 'Dibatalkan'].includes(p.status) && (
            <div className="space-y-2 border-y border-[#d5e2e6] py-4">
              {LANGKAH_PESANAN.map((s, idx) => {
                const done = idx < stepIdx;
                const current = idx === stepIdx;
                return (
                  <div key={s} className="flex items-center gap-3 text-sm">
                    <span
                      className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${
                        done
                          ? 'border-[#1a8f4a] bg-[#1a8f4a]'
                          : current
                            ? 'border-[#0b6e8a] bg-[#0b6e8a] ring-4 ring-[#e3f3f7]'
                            : 'border-[#d5e2e6] bg-white'
                      }`}
                    />
                    <span
                      className={
                        current
                          ? 'font-bold text-[#0b6e8a]'
                          : done
                            ? 'font-medium text-[#17252a]'
                            : 'text-[#5c6f76]'
                      }
                    >
                      {STATUS_LABEL[s]}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {isActive && p.kode_serah && (
            <div className="rounded-xl border-2 border-dashed border-[#b27700] bg-[#fff3d6] p-4 text-center">
              <div className="text-xs font-semibold text-[#b27700]">Kode Serah-Terima</div>
              <div className="font-mono-num mt-1 text-3xl font-bold tracking-[0.25em] text-[#17252a]">
                {p.kode_serah}
              </div>
              <p className="mt-1 text-xs text-[#5c6f76]">
                Sebutkan ke kurir saat penjemputan dan saat cucian diantar kembali.
              </p>
            </div>
          )}

          <dl className="divide-y divide-[#d5e2e6] text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Layanan</dt>
              <dd className="font-semibold text-[#17252a] text-right">{namaLayanan(p.layanan)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Alamat</dt>
              <dd className="text-right text-[#17252a]">
                <div>{p.alamat_teks}</div>
                {p.patokan && <div className="text-xs text-[#5c6f76]">{p.patokan}</div>}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Jadwal Jemput</dt>
              <dd className="text-[#17252a] text-right">{p.jendela_jemput || '-'}</dd>
            </div>
            {detail.mitra && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5c6f76]">Mitra Laundry</dt>
                <dd className="font-semibold text-[#17252a] text-right">{detail.mitra.nama_usaha}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Biaya Cuci</dt>
              <dd className="font-mono-num font-semibold text-[#17252a]">{formatRp(p.harga_perkiraan)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Ongkos Jemput-Antar</dt>
              <dd className="font-mono-num text-[#17252a]">{formatRp(p.biaya_antar)}</dd>
            </div>
            {p.total_final !== '' && p.total_final !== undefined && (
              <div className="flex justify-between gap-4 py-2.5 font-bold">
                <dt className="text-[#17252a]">Total Tagihan</dt>
                <dd className="font-mono-num text-[#0b6e8a]">{formatRp(p.total_final)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Metode Pembayaran</dt>
              <dd className="font-semibold text-[#17252a] text-right">
                {labelMetodeBayar(p.metode_bayar)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-[#5c6f76]">Status Pembayaran</dt>
              <dd className="text-right">
                {p.status_bayar === 'lunas' ? (
                  <span className="font-semibold text-[#1a8f4a]">
                    Lunas {p.referensi_bayar ? `· ${p.referensi_bayar}` : ''}
                  </span>
                ) : p.metode_bayar === 'tunai' ? (
                  <span className="text-[#5c6f76]">Tunai saat pengantaran</span>
                ) : (
                  <span className="font-semibold text-[#b27700]">Menunggu Pembayaran Digital</span>
                )}
              </dd>
            </div>
          </dl>

          {detail.bukti.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-bold text-[#17252a]">Foto Bukti Serah-Terima</h3>
              <div className="flex flex-wrap gap-2">
                {detail.bukti
                  .filter((b) => b.ada_foto)
                  .map((b) => (
                    <button
                      key={b.id_bukti}
                      type="button"
                      onClick={() => handleViewPhoto(p.id_pesanan, b.id_bukti)}
                      className="min-h-[40px] rounded-xl border border-[#d5e2e6] bg-[#f3f7f8] px-3 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] cursor-pointer"
                    >
                      {tahapNames[b.tahap] || b.tahap}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {p.rating && (
            <div className="flex items-center gap-2 rounded-xl bg-[#e4f5ea] p-3 text-sm font-semibold text-[#1a8f4a]">
              <Star className="h-4 w-4 fill-current" />
              <span>Nilai Anda: {p.rating}/5 {p.komentar ? `— "${p.komentar}"` : ''}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 pt-2">
            {p.status_bayar !== 'lunas' && !['Dibatalkan', 'Bermasalah'].includes(p.status) && (
              <button
                type="button"
                onClick={() => setPayOrder(p)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0b6e8a] px-4 py-2 text-sm font-bold text-white hover:bg-[#095a71] whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                Bayar Digital (QRIS / E-Wallet / VA)
              </button>
            )}
            {['Dipesan', 'Kurir ditugaskan'].includes(p.status) && (
              <button
                type="button"
                onClick={() => handleCancelOrder(p.id_pesanan)}
                className="min-h-[44px] flex-1 rounded-xl bg-[#c0392b] px-4 py-2 text-sm font-bold text-white hover:bg-[#a32f23] whitespace-nowrap cursor-pointer"
              >
                Batalkan Pesanan
              </button>
            )}
            {p.status === 'Selesai' && !p.rating && (
              <button
                type="button"
                onClick={() => setRatingModal(p.id_pesanan)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1a8f4a] px-4 py-2 text-sm font-bold text-white hover:bg-[#15753c] whitespace-nowrap cursor-pointer"
              >
                <Star className="h-4 w-4" />
                Beri Nilai
              </button>
            )}
            <button
              type="button"
              onClick={() => setComplainModal(p.id_pesanan)}
              className="min-h-[44px] flex-1 rounded-xl border-2 border-[#d5e2e6] bg-white px-4 py-2 text-sm font-semibold text-[#17252a] hover:border-[#0b6e8a] whitespace-nowrap cursor-pointer"
            >
              Ada masalah dengan cucian
            </button>
          </div>
        </div>

        <BottomSheetModal open={!!photoPreview} title="Foto Bukti" onClose={() => setPhotoPreview(null)}>
          {photoPreview && (
            <img src={photoPreview} alt="Bukti cucian" className="w-full rounded-xl object-contain" />
          )}
        </BottomSheetModal>

        <BottomSheetModal open={!!ratingModal} title="Beri Nilai Layanan" onClose={() => setRatingModal(null)}>
          <form onSubmit={submitRating} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">Kepuasan Anda</label>
              <select
                value={ratingVal}
                onChange={(e) => setRatingVal(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
              >
                <option value="5">5 / 5 — Sangat puas</option>
                <option value="4">4 / 5 — Puas</option>
                <option value="3">3 / 5 — Cukup</option>
                <option value="2">2 / 5 — Kurang</option>
                <option value="1">1 / 5 — Buruk</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                Komentar (opsional)
              </label>
              <textarea
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                rows={3}
                placeholder="Bagaimana hasil cucian dan pelayanan kurir?"
                className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
              />
            </div>
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              Kirim Penilaian
            </button>
          </form>
        </BottomSheetModal>

        <BottomSheetModal open={!!complainModal} title="Laporkan Masalah" onClose={() => setComplainModal(null)}>
          <form onSubmit={submitComplain} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">Jenis Masalah</label>
              <select
                value={complainCat}
                onChange={(e) => setComplainCat(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
              >
                <option value="komplain">Komplain umum</option>
                <option value="cucian_rusak">Cucian rusak</option>
                <option value="cucian_hilang">Cucian hilang</option>
                <option value="terlambat">Terlambat</option>
                <option value="harga">Soal harga</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#17252a]">
                Ceritakan singkat <span className="text-[#c0392b]">*</span>
              </label>
              <textarea
                value={complainDesc}
                onChange={(e) => setComplainDesc(e.target.value)}
                rows={3}
                placeholder="Jelaskan kendala yang Anda alami"
                className="w-full rounded-xl border-2 border-[#d5e2e6] px-3.5 py-2.5 text-base"
                required
              />
            </div>
            <PhotoCaptureField
              label="Foto pendukung (opsional)"
              value={complainFoto}
              onChange={setComplainFoto}
              onError={(m) => onToast(m, true)}
            />
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-xl bg-[#0b6e8a] px-4 py-2.5 text-base font-bold text-white hover:bg-[#095a71] cursor-pointer"
            >
              Kirim Laporan
            </button>
          </form>
        </BottomSheetModal>
      </div>
    );
  } else {
    const aktif = pesanan.filter((p) => !['Selesai', 'Dibatalkan'].includes(p.status));
    const lalu = pesanan.filter((p) => ['Selesai', 'Dibatalkan'].includes(p.status));

    body = (
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 space-y-6">
        <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <button
              type="button"
              onClick={startWizard}
              className="flex min-h-[72px] w-full items-center justify-center gap-3 rounded-2xl bg-[#0b6e8a] px-6 py-4 text-xl font-bold text-white shadow-sm transition-colors hover:bg-[#095a71] cursor-pointer"
            >
              <Plus className="h-6 w-6" />
              <span>Jemput Cucian Saya</span>
            </button>
          </div>
          <div className="lg:col-span-5">
            <button
              type="button"
              onClick={handleContactAdmin}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#0b6e8a] bg-white px-5 py-3 text-sm font-bold text-[#0b6e8a] hover:bg-[#e3f3f7]/50 cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Bantu Saya (Hubungi Admin via WhatsApp)</span>
            </button>
          </div>
        </div>

        {info.wilayah_terbatas_aktif && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#b8dce6] bg-[#e3f3f7]/70 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0a5568]" />
              <div className="text-xs text-[#17252a]">
                <span className="font-bold text-[#0a5568]">
                  Jangkauan Layanan Aktif: {info.wilayah_nama}
                </span>{' '}
                — Sementara melayani Kecamatan <strong>{allowedKecList.join(', ')}</strong> (radius{' '}
                <span className="font-mono-num font-semibold">{radiusLimitKm} km</span>).
              </div>
            </div>
          </div>
        )}

        {/* Service Worker Push Notification Card */}
        {notifStatus !== 'unsupported' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d5e2e6] bg-white px-4 py-3.5">
            <div className="flex items-start gap-3">
              {notifStatus === 'granted' ? (
                <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[#1a8f4a]" />
              ) : (
                <Bell className="mt-0.5 h-5 w-5 shrink-0 text-[#0b6e8a]" />
              )}
              <div>
                <div className="text-sm font-bold text-[#17252a]">
                  {notifStatus === 'granted'
                    ? 'Notifikasi Status Cucian Aktif'
                    : notifStatus === 'denied'
                      ? 'Notifikasi Browser Diblokir'
                      : 'Aktifkan Notifikasi Status Cucian'}
                </div>
                <p className="text-xs text-[#5c6f76]">
                  {notifStatus === 'granted'
                    ? 'Perangkat akan otomatis berbunyi saat status berubah ke Siap diambil atau Diantar.'
                    : notifStatus === 'denied'
                      ? 'Buka pengaturan izin situs di browser Anda untuk mengaktifkan notifikasi cucian.'
                      : 'Dapatkan pemberitahuan otomatis saat cucian Siap diambil atau sedang Diantar kurir.'}
                </p>
              </div>
            </div>
            {notifStatus === 'granted' ? (
              <button
                type="button"
                onClick={handleTestNotif}
                className="min-h-[40px] shrink-0 rounded-xl border border-[#0b6e8a] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
              >
                Tes Notifikasi
              </button>
            ) : notifStatus === 'default' ? (
              <button
                type="button"
                onClick={handleEnableNotif}
                className="min-h-[40px] shrink-0 rounded-xl bg-[#0b6e8a] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#095a71] cursor-pointer"
              >
                Aktifkan Notifikasi
              </button>
            ) : null}
          </div>
        )}

        <HintBox show={mudah}>
          Tekan tombol <strong>Jemput Cucian Saya</strong> di atas. Kami pandu langkah demi langkah dan kurir akan datang ke lokasi Anda.
        </HintBox>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[#17252a]">Cucian Sedang Berjalan</h2>
          {aktif.length === 0 ? (
            <div className="rounded-2xl border border-[#d5e2e6] bg-white p-6 text-center text-sm text-[#5c6f76]">
              Belum ada pesanan aktif saat ini.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {aktif.map((p) => (
                <div
                  key={p.id_pesanan}
                  className="flex flex-col justify-between rounded-2xl border border-[#d5e2e6] bg-white p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-base font-bold text-[#17252a]">
                        <span className="font-mono-num">{p.id_pesanan}</span>
                        <span className="mx-1.5 text-[#5c6f76]" aria-hidden="true">·</span>
                        <span>{namaLayanan(p.layanan)}</span>
                      </div>
                      <StatusLabel status={p.status} />
                    </div>
                    <p className="mt-1.5 text-sm text-[#5c6f76]">{p.alamat_teks}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5c6f76]">
                      {p.kode_serah && (
                        <span>
                          Kode serah:{' '}
                          <strong className="font-mono-num text-sm text-[#17252a]">{p.kode_serah}</strong>
                        </span>
                      )}
                      {p.status_bayar === 'lunas' ? (
                        <span className="font-semibold text-[#1a8f4a]">
                          · Lunas ({labelMetodeBayar(p.metode_bayar)})
                        </span>
                      ) : p.metode_bayar !== 'tunai' ? (
                        <span className="font-semibold text-[#b27700]">
                          · Menunggu bayar {labelMetodeBayar(p.metode_bayar)}
                        </span>
                      ) : (
                        <span>· Tunai di kurir</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#d5e2e6] pt-3">
                    <span className="font-mono-num text-sm font-semibold text-[#17252a]">
                      {formatRp(toNum(p.total_final) || toNum(p.harga_perkiraan) + toNum(p.biaya_antar))}
                    </span>
                    <div className="flex items-center gap-2">
                      {p.status_bayar !== 'lunas' && (
                        <button
                          type="button"
                          onClick={() => setPayOrder(p)}
                          className="min-h-[40px] rounded-xl bg-[#1a8f4a] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-[#15753c] cursor-pointer"
                        >
                          {p.metode_bayar !== 'tunai' ? 'Bayar' : 'Bayar Digital'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openDetail(p.id_pesanan)}
                        className="min-h-[40px] rounded-xl border border-[#0b6e8a] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:bg-[#e3f3f7] cursor-pointer"
                      >
                        Lihat Detail
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {lalu.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#17252a]">Riwayat Cucian</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {lalu.map((p) => (
                <div
                  key={p.id_pesanan}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#d5e2e6] bg-white p-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-[#17252a]">
                        {p.id_pesanan}
                      </span>
                      <span className="text-sm text-[#5c6f76]">{namaLayanan(p.layanan)}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5c6f76]">
                      <StatusLabel status={p.status} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num font-semibold text-[#17252a]">
                        {formatRp(p.total_final || p.harga_perkiraan)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{labelMetodeBayar(p.metode_bayar)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDetail(p.id_pesanan)}
                    className="min-h-[40px] shrink-0 rounded-xl border border-[#d5e2e6] px-3.5 py-1.5 text-sm font-semibold text-[#0b6e8a] hover:border-[#0b6e8a] cursor-pointer"
                  >
                    <PackageCheck className="inline h-4 w-4 mr-1" />
                    Detail
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="pt-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-[#5c6f76]">
            <input
              type="checkbox"
              checked={mudah}
              onChange={(e) => onToggleMudah(e.target.checked)}
              className="h-4 w-4 accent-[#0b6e8a]"
            />
            <span>Tampilkan petunjuk ramah pemula</span>
          </label>
        </div>
      </div>
    );
  }

  return (
    <>
      {body}
      <DigitalPaymentModal
        open={!!payOrder}
        pesanan={payOrder}
        onClose={() => setPayOrder(null)}
        onApi={onApi}
        onPaid={handlePaidSuccess}
        onToast={onToast}
      />
    </>
  );
};
