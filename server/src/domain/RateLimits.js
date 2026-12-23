// Oturum acmis kullanici basina istek sinirlari. Sunucu bu degerleri uclarda uygular.
// perTarget: ayni hedefe (ornegin ayni arkadasa) ayrica uygulanan daha dar sinir.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const USER_RATE_LIMITS = Object.freeze({
  poke: { windowMs: HOUR, max: 20, perTarget: 3 },
  support: { windowMs: HOUR, max: 30, perTarget: 5 },
  export: { windowMs: HOUR, max: 5 },
  invite: { windowMs: HOUR, max: 10 },
  inviteTry: { windowMs: HOUR, max: 20 }, // davet kodu onizleme ve katilma: kod tahmini olmasin
  licenseTry: { windowMs: HOUR, max: 10 }, // lisans koduyla paket acma: kod tahmini olmasin
  gameCreate: { windowMs: HOUR, max: 20 },
  gameMove: { windowMs: MINUTE, max: 120 },
  pushSubscribe: { windowMs: HOUR, max: 10 },
  // Mevcut sifreyi isteyen islemler (sifre degistirme, hesap silme): calinmis oturumla sifre tahmini olmasin
  // Ortak proje: ac/duzenle/sil, paylasim silme; grup kurma ve grup ayarlari
  pokeHide: { windowMs: HOUR, max: 120 }, // zildeki bildirimi silme (listede en fazla 20 kayit)
  complaint: { windowMs: HOUR, max: 10, perTarget: 3 }, // sikayet: ekibe e-posta gider
  blockWrite: { windowMs: HOUR, max: 60, perTarget: 10 },
  circleWrite: { windowMs: HOUR, max: 60 },
  projectAssign: { windowMs: HOUR, max: 60, perTarget: 20 }, // rol verme ve is atama: ayni kisiye bildirim yagmasin
  remind: { windowMs: HOUR, max: 20 }, // gorev hatirlatmasi; ayni gorev icin gunde bir kez ayrica veritabaninda
  fileUpload: { windowMs: HOUR, max: 30 }, // paylasima dosya (10 MB'a kadar); kota ayrica kisi ve grup basina
  fileOpen: { windowMs: HOUR, max: 300 }, // indirme baglantisi (her biri depolamaya bir imza istegi)
  reportCreate: { windowMs: HOUR, max: 30 }, // paylasim (fotograf tasiyabilir); gunluk sinir yok, seri istegi bu durdurur
  reminderWrite: { windowMs: HOUR, max: 60 }, // hatirlatici ekle/duzenle/sil
  paymentWrite: { windowMs: HOUR, max: 60 }, // duzenli odeme ekle/duzenle/sil
  habitLog: { windowMs: MINUTE, max: 120 }, // isaretleme: sayacli aliskanlikta art arda dokunulur
  habitWrite: { windowMs: HOUR, max: 120 }, // aliskanlik/kategori/gun/seri/tercih yazma
  cravingWrite: { windowMs: HOUR, max: 60 },
  focusWrite: { windowMs: HOUR, max: 60 },
  focusTestWrite: { windowMs: HOUR, max: 10 },
  passwordConfirm: { windowMs: 15 * MINUTE, max: 10 }, // sifresini birkac kez yanlis yazan bir saat beklemesin
  logout: { windowMs: HOUR, max: 30 }, // cikis: oturum surumunu artirir
  profileEdit: { windowMs: HOUR, max: 30 }, // ad ve fotograf
  twoFactor: { windowMs: HOUR, max: 10 }, // dogrulama uygulamasi bagla/onayla/kaldir
});

// IP basina, her uc icin ayri. Okul Wi-Fi'inda ve mobil operatorde cok kisi ayni IP'den cikar: bir sinif ayni anda
// kayit olabilmeli. Tek hesaba tahmini bu sinir degil, hesap basina sayaclar durdurur (e-posta, kod, TOTP).
export const AUTH_IP_LIMIT = Object.freeze({ windowMs: 15 * MINUTE, max: 200 });

// Giris: ayni e-postaya, IP'den bagimsiz, 15 dakikada en fazla bu kadar deneme
export const LOGIN_EMAIL_LIMIT = Object.freeze({ windowMs: 15 * MINUTE, max: 10 });

// E-posta degisikligi: ayni yeni adrese, kimden gelirse gelsin, saatte en fazla bu kadar kod istegi
// (bir adrese farkli hesaplardan kod yagdirilmasin)
export const NEW_EMAIL_TARGET_LIMIT = Object.freeze({ windowMs: HOUR, max: 3 });
