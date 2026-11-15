export const DEFAULT_LOCAL_API = '/api/gas';
export const USER_APPS_SCRIPT_DEPLOYMENT_ID =
  'AKfycby2d91kMjuQfvK_c2Yfh4-604w-D518jaJgEeKFdvzLYBEXRxGD594UwqLf7YRcrmU9gg';

export function deploymentIdToExecUrl(idOrUrl: string): string {
  const trimmed = String(idOrUrl || '').trim();
  if (!trimmed || trimmed === DEFAULT_LOCAL_API || trimmed.startsWith('/')) {
    return DEFAULT_LOCAL_API;
  }
  if (/^AKfy[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return `https://script.google.com/macros/s/${trimmed}/exec`;
  }
  if (/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/?$/.test(trimmed)) {
    return `${trimmed.replace(/\/$/, '')}/exec`;
  }
  return trimmed;
}

export const STATUS_LABEL: Record<string, string> = {
  Dipesan: 'Pesanan diterima',
  'Kurir ditugaskan': 'Kurir ditugaskan',
  Dijemput: 'Cucian dijemput',
  'Menunggu persetujuan': 'Menunggu persetujuan',
  'Menuju mitra': 'Menuju laundry',
  'Sedang dicuci': 'Sedang dicuci',
  'Siap diambil': 'Siap diambil',
  Diantar: 'Diantar ke pelanggan',
  Selesai: 'Selesai',
  Bermasalah: 'Ada masalah',
  Dibatalkan: 'Dibatalkan',
};

export const LANGKAH_PESANAN = [
  'Dipesan',
  'Kurir ditugaskan',
  'Dijemput',
  'Menuju mitra',
  'Sedang dicuci',
  'Siap diambil',
  'Diantar',
  'Selesai',
];

export const CATATAN_CHIPS = [
  'Pisahkan baju putih',
  'Ada noda',
  'Jangan disetrika',
  'Jangan pakai pewangi',
];

export const UKURAN_TAS = [
  { key: 'kecil', label: 'Tas kecil', kg: 3, desc: 'sekitar 3 kg, baju beberapa hari' },
  { key: 'sedang', label: 'Tas sedang', kg: 5, desc: 'sekitar 5 kg, baju seminggu untuk 1 orang' },
  { key: 'besar', label: 'Tas besar', kg: 8, desc: 'sekitar 8 kg, baju seminggu untuk keluarga kecil' },
] as const;

export function formatRp(n: unknown): string {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
}

export function toNum(v: unknown): number {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isNaN(n) ? 0 : n;
}

export const DEFAULT_WILAYAH_LAT = -7.2325;
export const DEFAULT_WILAYAH_LNG = 112.7485;

export const SURABAYA_UTARA_KECAMATAN = [
  'Semampir',
  'Pabean Cantikan',
  'Krembangan',
  'Kenjeran',
  'Bulak',
] as const;

export const LUAR_WILAYAH_KECAMATAN = [
  'Bubutan / Genteng / Surabaya Pusat',
  'Wonokromo / Surabaya Selatan',
  'Rungkut / Sukolilo / Surabaya Timur',
  'Benowo / Tandes / Surabaya Barat',
  'Sidoarjo / Gresik / Luar Kota',
  'Lainnya di luar jangkauan',
] as const;

export function jarakKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const x =
    Math.pow(Math.sin(dLat / 2), 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.pow(Math.sin(dLng / 2), 2);
  return 2 * 6371 * Math.asin(Math.sqrt(x));
}

export function isKecamatanAllowed(kecamatan: string, allowedList: string[]): boolean {
  const target = String(kecamatan || '').trim().toLowerCase();
  if (!target) return false;
  return allowedList.some((k) => {
    const clean = String(k || '').trim().toLowerCase();
    return clean !== '' && (clean === target || target.includes(clean));
  });
}

export function petaRouteUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function petaLihatUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function statusTone(status: string): 'ok' | 'warn' | 'bad' | 'mut' | 'info' {
  if (status === 'Selesai') return 'ok';
  if (status === 'Dibatalkan') return 'mut';
  if (status === 'Bermasalah') return 'bad';
  if (status === 'Menunggu persetujuan') return 'warn';
  return 'info';
}

export function kompresFoto(file: File, maxDim = 1100, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Gambar gagal dimuat'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('File gagal dibaca'));
    reader.readAsDataURL(file);
  });
}

export async function callApi<T = unknown>(
  apiUrl: string,
  token: string,
  aksi: string,
  data: Record<string, unknown> = {},
  onSessionExpired?: () => void,
): Promise<T> {
  const endpoint = deploymentIdToExecUrl(apiUrl || DEFAULT_LOCAL_API);
  const isLocal = endpoint.startsWith('/');
  let rawText = '';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      redirect: 'follow',
      headers: isLocal ? { 'Content-Type': 'application/json' } : undefined,
      body: JSON.stringify({ aksi, data, token }),
    });
    rawText = await res.text();
  } catch {
    throw new Error('Tidak bisa terhubung ke server. Periksa koneksi atau alamat server.');
  }

  let json: { ok: boolean; data?: T; error?: string; kode?: string };
  try {
    json = JSON.parse(rawText);
  } catch {
    if (rawText.includes('Script function not found')) {
      throw new Error(
        'Deployment Apps Script aktif, tetapi fungsi doPost/Code.gs belum dipasang atau versi deployment belum diperbarui.',
      );
    }
    if (rawText.includes('accounts.google.com') || rawText.includes('ServiceLogin')) {
      throw new Error('Akses Web App Apps Script belum disetel ke "Siapa saja" (Anyone).');
    }
    throw new Error('Respons server bukan JSON yang valid.');
  }

  if (!json.ok) {
    if (json.kode === 'SESI' && onSessionExpired) {
      onSessionExpired();
    }
    throw new Error(json.error || 'Permintaan gagal');
  }
  return json.data as T;
}

export function buildPickupSlots(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const now = new Date();
  const pad = (x: number) => String(x).padStart(2, '0');
  const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  for (let day = 0; day < 2; day++) {
    const d = new Date(now.getTime() + day * 86400000);
    for (let h = 8; h <= 18; h++) {
      if (day === 0 && h <= now.getHours()) continue;
      out.push([
        `${ymd(d)} ${pad(h)}:00-${pad(h + 1)}:00`,
        `${day === 0 ? 'Hari ini' : 'Besok'}, jam ${pad(h)}.00 - ${pad(h + 1)}.00`,
      ]);
    }
  }
  if (out.length === 0) {
    const tomorrow = new Date(now.getTime() + 86400000);
    out.push([`${ymd(tomorrow)} 08:00-09:00`, 'Besok, jam 08.00 - 09.00']);
  }
  return out;
}
