import { Capacitor, registerPlugin } from '@capacitor/core';

// Ekran Suresi koprusu. Ayni JS, telefonun kendi koduna gider:
// Android -> ScreenTimePlugin.java (UsageStatsManager), iPhone -> ScreenTimePlugin.swift (Screen Time API).
// Veri telefonda kalir; sunucuya gonderilmez.
const ScreenTime = registerPlugin('ScreenTime');

export const screenTimePlatform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';

// App Store kurali: iPhone uygulamasinda lisans koduyla ozellik acilmaz (3.1.1), henuz calismayan ozellik gosterilmez (2.1).
// Baska yerde acilmis paket iPhone'da da calisir.
export const isIosApp = screenTimePlatform === 'ios';

export const screenTime = {
  status: () => ScreenTime.status(), // { granted, supported? }
  connect: () => ScreenTime.connect(), // Android: Kullanim erisimi ayarini acar. iPhone: Apple'in izin penceresi
  today: () => ScreenTime.today(), // yalnizca Android: { totalMinutes, apps: [{ id, name, minutes }] }
  showReport: () => ScreenTime.showReport(), // yalnizca iPhone: Apple'in cizdigi rapor sayfasi
};

export const formatMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${m} dk`);
