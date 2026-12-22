import { assertClean } from './contentFilter.js';
import { isDay } from './dates.js';
import { ValidationError } from './errors.js';
import { validateImage } from './image.js';

// Grubun ortak projeleri: grup bir konu uzerinde birlikte calisir. Proje acilirken konu ve
// birkac cumlelik tanim yazilir; herkesin bir rolu olur, yapilacaklar ustlenilir ya da atanir, yapilan is kisa notla paylasilir.
// (Veritabaninda "circle_activities"; eski hedefli/gunluk aktiviteler de artik proje olarak gorunur.)
export const ACTIVITY_MAX_ACTIVE = 3; // grupta ayni anda en fazla acik proje
export const TITLE_MAX = 80;
export const DESCRIPTION_MIN = 20; // "birkac cumle": tek kelimelik tanim olmasin
export const DESCRIPTION_MAX = 600;
export const NOTE_MAX = 300;
export const ROLE_MAX = 80;
export const TODO_MAX = 300; // yapilacaklar listesindeki bir madde (odev metni de)
export const MY_TODOS_MAX = 50; // Bugun ekranindaki "Bana verilen isler" kutusunda okunan en fazla is
export const TOPIC_MAX = 30; // yapilacagin istege bagli basligi (schema.sql'deki CHECK ile ayni)
export const TODO_MAX_OPEN = 30; // bir projede ayni anda en fazla acik madde
export const DEADLINE_LEADS = Object.freeze([3, 1, 0]); // son gun bildirimi: kac gun kala (schema.sql'deki CHECK ile ayni)
export const DEADLINE_HOURS = Object.freeze({ from: 9, to: 21 }); // bu saatler arasinda gonderilir
export const REPORT_SEARCH_MAX = 60; // yapilanlarda metin aramasi
export const REPORT_PAGE_MAX = 50; // yapilanlar suzgecinde bir sayfa
export const PHOTO_MAX = 500_000; // paylasim fotografi (~370 KB resim; istemci 1080 px'e kucultur)

const clean = (v) => (typeof v === 'string' ? v.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : '');

export const Activity = {
  // Yeni proje ya da duzenleme. Eski projelerde tanim bos olabilir; duzenlerken bos birakilirsa oyle kalir.
  validate(input = {}, today, { requireDescription = true } = {}) {
    const title = clean(input.title).replace(/\s+/g, ' ');
    if (title.length < 3) throw ValidationError('Projenin konusu en az 3 karakter olmalı.');
    if (title.length > TITLE_MAX) throw ValidationError(`Projenin konusu en fazla ${TITLE_MAX} karakter olabilir.`);

    const description = clean(input.description);
    if (description || requireDescription) {
      if (description.length < DESCRIPTION_MIN) throw ValidationError('Projeyi birkaç cümleyle anlat: ne yapacaksınız, amacınız ne?');
      if (description.length > DESCRIPTION_MAX) throw ValidationError(`Proje tanımı en fazla ${DESCRIPTION_MAX} karakter olabilir.`);
    }

    assertClean(title);
    assertClean(description);

    let endsOn = null;
    if (input.endsOn) {
      if (!isDay(input.endsOn)) throw ValidationError('Geçersiz bitiş tarihi.');
      if (input.endsOn < today) throw ValidationError('Bitiş tarihi geçmişte olamaz.');
      endsOn = input.endsOn;
    }
    return { title, description: description || null, endsOn };
  },

  // Paylasim: ne yaptigini kisaca yazar
  // Not zorunlu; o anin fotografi istege bagli. quoted: yapilan is alinti olarak gorunur, not bos (null) olabilir.
  validateReport({ note, photo } = {}, { quoted = false } = {}) {
    const n = clean(note);
    if (n.length < 2 && !(quoted && !n)) throw ValidationError('Ne yaptığını kısaca yaz.');
    if (n.length > NOTE_MAX) throw ValidationError(`Not en fazla ${NOTE_MAX} karakter olabilir.`);
    assertClean(n);
    return { note: n || null, photo: validateImage(photo, PHOTO_MAX) };
  },

  // Yapilanlar suzgeci: kisi (uye kimligi), metin, gun araligi (YYYY-MM-DD) ve sayfa (before: son gorulen kaydin zamani).
  // Bos alanlar suzmez.
  validateReportFilter({ user, q, topic, from, to, before, limit } = {}) {
    const text = clean(q).replace(/\s+/g, ' ');
    if ([...text].length > REPORT_SEARCH_MAX) throw ValidationError(`Arama en fazla ${REPORT_SEARCH_MAX} karakter olabilir.`);
    for (const d of [from, to]) if (d && !isDay(d)) throw ValidationError('Geçersiz tarih.');
    if (from && to && from > to) throw ValidationError('Başlangıç tarihi bitişten sonra olamaz.');
    if (before && Number.isNaN(Date.parse(before))) throw ValidationError('Geçersiz sayfa.');
    if (user != null && (typeof user !== 'string' || !user)) throw ValidationError('Geçersiz kişi.');
    const n = Math.trunc(Number(limit)) || REPORT_PAGE_MAX;
    return {
      user: user || null,
      q: text || null,
      topic: Activity.validateTopic({ topic }),
      from: from || null,
      to: to || null,
      before: before ? new Date(before).toISOString() : null,
      limit: Math.min(Math.max(n, 1), REPORT_PAGE_MAX),
    };
  },

  // Yapilacaklar listesine yazilan fikir. Ayni metin birden cok kez eklenebilir (bilerek serbest).
  validateTodo({ text } = {}) {
    const t = clean(text).replace(/\s+/g, ' ');
    const n = [...t].length; // emoji tek karakter: veritabanindaki char_length ile ayni sayim
    if (n < 2) throw ValidationError('Yapılacak işi kısaca yaz.');
    if (n > TODO_MAX) throw ValidationError(`Yapılacak iş en fazla ${TODO_MAX} karakter olabilir.`);
    return assertClean(t);
  },

  // Yapilacagin basligi (konu). Bos = basliksiz (null).
  validateTopic({ topic } = {}) {
    if (topic != null && typeof topic !== 'string') throw ValidationError('Geçersiz başlık.');
    const t = clean(topic).replace(/\s+/g, ' ');
    if ([...t].length > TOPIC_MAX) throw ValidationError(`Başlık en fazla ${TOPIC_MAX} karakter olabilir.`);
    return assertClean(t) || null;
  },

  // Uyenin bu projedeki rolu. Bos rol = rolu kaldir (null).
  validateRole({ role } = {}) {
    const t = clean(role).replace(/\s+/g, ' ');
    if ([...t].length > ROLE_MAX) throw ValidationError(`Rol en fazla ${ROLE_MAX} karakter olabilir.`);
    return assertClean(t) || null;
  },

  // Son gun bildiriminin yazisi. lead: kac gun kaldi; group: grubun adi (yoksa bos)
  deadlineNotice({ title, endsOn, lead, group }) {
    const head = lead === 0 ? 'Bugün son gün' : lead === 1 ? 'Yarın son gün' : `Son güne ${lead} gün kaldı`;
    return { title: `${head}: ${title}`, body: `${group ? `${group} · ` : ''}bitiş ${endsOn.split('-').reverse().join('.')}` };
  },

  // Ozet: toplam paylasim ve en son paylasim gunu (hic yoksa null). stats: uye basina { count, lastDay }.
  // today, ekranin "Bugün / Dün" yazisini cihaz saatine bakmadan secmesi icindir.
  progress(stats, today) {
    return {
      updates: stats.reduce((n, s) => n + s.count, 0),
      lastDay: stats.reduce((last, s) => (!last || s.lastDay > last ? s.lastDay : last), null),
      today,
    };
  },
};
