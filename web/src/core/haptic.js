import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

// Tek dokunsal geri bildirim yardimcisi (UI-14). iPhone'daki WKWebView'da navigator.vibrate yok:
// telefon uygulamasinda Capacitor Haptics, tarayicida (Android Chrome) navigator.vibrate kullanilir.
//   tap     : kucuk onay (uzun basis tuttu, kaydirma esigi)
//   select  : surukleme sirasinda yer degisti
//   success : aliskanlik tamamlandi, halka doldu, kutlama
//   alert   : dikkat isteyen an (odak suresi bitti, durtuldun)
const WEB = { tap: 12, select: 8, success: 25, alert: [10, 40, 10] };
const native = Capacitor.isNativePlatform();

export function haptic(kind = 'tap') {
  // Dokunsal geri bildirim eksik kalsa da is devam eder; hata bilerek yutulur
  if (native) {
    const run =
      kind === 'success'
        ? Haptics.notification({ type: NotificationType.Success })
        : kind === 'alert'
          ? Haptics.notification({ type: NotificationType.Warning })
          : kind === 'select'
            ? Haptics.selectionChanged()
            : Haptics.impact({ style: ImpactStyle.Light });
    run.catch(() => {});
    return;
  }
  navigator.vibrate?.(WEB[kind] ?? WEB.tap);
}
