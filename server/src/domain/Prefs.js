import { ValidationError } from './errors.js';

// Kullanicinin degistirebildigi tercihler ve varsayilanlari. Listede olmayan alan kaydedilmez.
export const PREF_DEFAULTS = {
  // Bugun'u duzenle
  showCraving: true,
  showEvening: true,
  showCompleted: true,
  // Bugun ekraninin kullanici duzeni: blok kimlikleri sirasiyla. null = hic duzenlenmemis (klasik gorunum)
  todayLayout: null,
  // Kutu boyutlari: { kimlik: 'small' | 'wide' }. null = her kutu varsayilan boyutunda. Aliskanliklar listesi hep uzun.
  todaySizes: null,
  // Gorulen kisa ipuclari (TIP_IDS): her ipucu hesap basina bir kez gosterilir
  tipsSeen: [],
  // Cam efekti: kapaliyken duz beyaz / duz siyah tema; acikken arka plan isiklari ve palet secimi
  glass: false,
  // Arka plan isiklarinin paleti: hazir palet adi ya da 'custom' (glowCustom kullanilir)
  glowPalette: 'aurora',
  // Ozel palet: dort isigin tonu (0-359), canlilik (15-100), parlaklik (0-100: temanin izin verdigi araliktaki konum)
  glowCustom: null,
  // Hatirlat: tek not; bir sonraki acilista ekranin ortasinda bir kez cikar
  reminder: '', // not (bos: hatirlatma yok)
  reminderAt: '', // yazildigi an (ISO); ayni acilista gosterilmez
  reminderAfter: '', // 'Yarin da hatirlat' denince bu gunden once gosterilmez (YYYY-AA-GG)
  // Bildirimler (Profil > Bildirimler)
  // Henuz gonderilmeyen turler (Profil > Bildirimler > Yakinda) varsayilan kapali (UI-18)
  notifMorning: false,
  notifWarning: true,
  notifStreak: false,
  notifEvening: false,
  notifPoke: true, // biri dürttü
  notifHabit: true, // arkadas bugunun bir aliskanligini tamamladi
  notifProject: true, // arkadas grubunda ortak projeye ekleme
  notifDeadline: true, // projenin son gunu yaklasti (3 gun, 1 gun, son gun)
  notifAssigned: true, // projede is ya da rol verildi
  notifSubmission: true, // yonettigin grupta teslim yapildi
  notifHomework: true, // teslim etmedigin odev icin hatirlatma
  notifReminder: true, // kendi kurdugun hatirlaticilar
  notifPayment: true, // duzenli odemenin gunu yaklasti
  notifCircle: true, // eski ortak ayar: yalnizca asagidaki CIRCLE_NOTIFS icin okunur
  // Moduller. Acip kapatan ekran kaldirildi: modGames disindakiler hep acik (bkz. withDefaults).
  // Anahtarlar durur, yoksa eski surumu acik kalan uygulamanin kaydi hata verir.
  modCraving: true,
  modPause: true,
  modFocus: true,
  modFriends: true,
  modGames: true, // arkadaslarla oyunlar; kapaliyken kimse bu kisiye yeni oyun acamaz
  modCategories: true,
  modEvening: true,
  modPrograms: true,
  modDetailed: true,
  // Uygulama sesleri
  sounds: true,
  // Ilk acilis: tamamlandi mi, en zor saat
  onboarded: false,
  hardHour: '',
  // 21 gunluk program: tamamlanan gun sayisi, son tamamlanan gun, ara verildi mi
  programDone: 0,
  programLastDay: '',
  programPaused: false,
  // Ekran Suresi / Duraklama (iPhone uygulamasi bu ayarlari kullanir)
  pauseInstagram: true,
  pauseTiktok: true,
  pauseYoutube: false,
  pauseX: false,
  pauseWait: 5,
  nightLock: true,
  focusMute: false,
};

// Eskiden hepsi tek ayara (notifCircle) bagliydi. Onu kapatmis kisiye, yeni ayarlari kendisi acana kadar bildirim gitmez.
const CIRCLE_NOTIFS = ['notifPoke', 'notifHabit', 'notifProject', 'notifDeadline', 'notifAssigned', 'notifSubmission', 'notifHomework'];

// Ilk karsilasmada gosterilen ipuclari. web/src/ui/Tip.jsx'teki TIPS ile ayni olmali.
// Kaldirilan ipucunun kimligi burada kalir: kayitli listelerde durur.
export const TIP_IDS = Object.freeze([
  'today-check', 'today-swipe', 'today-boxes', 'today-past', 'today-order',
  'habit-hold',
  'friend-poke', 'friend-privacy',
  'project-todo', 'group-submissions', 'group-managers',
]);

// Bugun ekranina eklenebilen bloklar
// Kimlikler web/src/features/tabs/todayLayout.jsx'teki WIDGETS ile ayni olmali (kaldirilanlar haric)
export const TODAY_WIDGETS = [
  'ring', 'habits', 'craving', 'evening', 'focus', 'program', 'reminder',
  'streak', 'next', 'heatmap', 'quit', 'payments',
  'todos', // projelerde bana verilen isler
  'friends', // kutu degil: arkadas gruplarinin duzendeki yeri, ekranda her grubun kendi kutusu olur
  'breath', 'quote', 'projects', // kaldirildi; kayitli duzenlerde ve eski surumlerde durdugu icin kabul edilir
];
// Ortak projeler ve gruplar tek tek eklenir: project:<proje kimligi>, group:<grup kimligi>.
// Gorunurlugu proje ve grup listeleri belirler, burada yalnizca bicim denetlenir.
const ITEM_WIDGET = /^(project|group):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isWidget = (id) => TODAY_WIDGETS.includes(id) || ITEM_WIDGET.test(id);
const TODAY_MAX = 60; // duzende ve boyutlarda en fazla kayit
export const GLOW_PALETTES = ['aurora', 'sunset', 'forest', 'ocean', 'lavender', 'firefly', 'custom'];
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export const REMINDER_MAX = 140;

// Sayi ve metin alanlari icin ek kurallar
const RULES = {
  programDone: (v) => Number.isInteger(v) && v >= 0 && v <= 21,
  programLastDay: (v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v),
  pauseWait: (v) => [3, 5, 10].includes(v),
  todayLayout: (v) =>
    v === null || (Array.isArray(v) && v.length <= TODAY_MAX && v.every(isWidget) && new Set(v).size === v.length),
  todaySizes: (v) =>
    v === null ||
    (!Array.isArray(v) &&
      Object.keys(v).length <= TODAY_MAX &&
      Object.entries(v).every(([id, size]) => id !== 'habits' && isWidget(id) && (size === 'small' || size === 'wide'))),
  tipsSeen: (v) => Array.isArray(v) && v.every((id) => TIP_IDS.includes(id)) && new Set(v).size === v.length,
  glowPalette: (v) => GLOW_PALETTES.includes(v),
  glowCustom: (v) =>
    v === null ||
    (!Array.isArray(v) &&
      Object.keys(v).length === 3 &&
      Array.isArray(v.hues) &&
      v.hues.length === 4 &&
      v.hues.every((h) => isInt(h, 0, 359)) &&
      isInt(v.sat, 15, 100) &&
      isInt(v.light, 0, 100)),
  reminder: (v) => v.length <= REMINDER_MAX,
  reminderAt: (v) => v === '' || (/^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v))),
  reminderAfter: (v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v),
  hardHour: (v) => ['', 'morning', 'afternoon', 'evening', 'night'].includes(v),
};

const ALWAYS_ON = ['modCraving', 'modPause', 'modFocus', 'modFriends', 'modCategories', 'modEvening', 'modPrograms', 'modDetailed'];

export const Prefs = {
  withDefaults: (data) => {
    const out = { ...PREF_DEFAULTS };
    for (const k of Object.keys(PREF_DEFAULTS)) if (k in (data ?? {})) out[k] = data[k];
    // Ekrani kaldirilan moduller: onceden kapatmis kisi geri acamazdi, kayitli deger yok sayilir
    for (const k of ALWAYS_ON) out[k] = true;
    // Cam anahtari gelmeden once palet secmis kisi cami kullaniyordu: kendisi kapatana kadar acik kalir
    if (!('glass' in (data ?? {})) && 'glowPalette' in (data ?? {})) out.glass = true;
    if (out.notifCircle === false) for (const k of CIRCLE_NOTIFS) if (!(k in data)) out[k] = false;
    return out;
  },

  validatePatch(patch) {
    const out = {};
    for (const [k, v] of Object.entries(patch ?? {})) {
      if (!(k in PREF_DEFAULTS)) throw ValidationError(`Bilinmeyen tercih: ${k}`);
      if (typeof v !== typeof PREF_DEFAULTS[k] || (RULES[k] && !RULES[k](v))) throw ValidationError(`Geçersiz değer: ${k}`);
      out[k] = v;
    }
    return out;
  },
};
