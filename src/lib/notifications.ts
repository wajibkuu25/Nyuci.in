export type NotificationStatus = 'unsupported' | 'default' | 'granted' | 'denied';

export function getNotificationPermission(): NotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationStatus;
}

export async function requestLaundryNotificationPermission(): Promise<NotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  const result = await Notification.requestPermission();
  return result as NotificationStatus;
}

export async function sendServiceWorkerNotification(opts: {
  title: string;
  body: string;
  tag: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        if (reg.active) {
          reg.active.postMessage({
            type: 'SHOW_LAUNDRY_NOTIFICATION',
            title: opts.title,
            body: opts.body,
            tag: opts.tag,
            url: opts.url || '/',
          });
          return true;
        }
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: opts.tag,
          data: { url: opts.url || '/' },
        });
        return true;
      }
    }
    new Notification(opts.title, {
      body: opts.body,
      icon: '/pwa-192x192.png',
      tag: opts.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export function buildStatusNotificationPayload(
  idPesanan: string,
  status: string,
): { title: string; body: string; tag: string } | null {
  if (status === 'Siap diambil') {
    return {
      title: `Cucian ${idPesanan} Sudah Siap!`,
      body: 'Cucian Anda sudah selesai dicuci (Siap diambil) dan menunggu kurir untuk diantar.',
      tag: `nyuciin-ready-${idPesanan}`,
    };
  }
  if (status === 'Diantar') {
    return {
      title: `Kurir Sedang Mengantar ${idPesanan}`,
      body: 'Cucian bersih Anda sedang dalam pengantaran menuju lokasi Anda. Siapkan kode serah-terima.',
      tag: `nyuciin-delivery-${idPesanan}`,
    };
  }
  return null;
}
