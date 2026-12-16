// Sunucudaki HABIT_LIMIT ile ayni: ayni anda en fazla aktif aliskanlik (arsivdekiler sayilmaz)
export const HABIT_LIMIT = 10;

// Aliskanliklarla ilgili gorunum yardimcilari: ikonlar, etiketler, ozet metinleri, hazir kutuphane.

// Veritabanindaki ikon adi -> SF Symbol
export const ICONS = {
  book: 'book',
  drop: 'drop',
  walk: 'figure.walk',
  moon: 'moon',
  sun: 'sun.max',
  phone: 'iphone',
  mind: 'figure.mind.and.body',
  clock: 'clock',
  list: 'list.bullet',
  pencil: 'pencil',
  leaf: 'leaf',
  dumbbell: 'dumbbell',
  run: 'figure.run',
  bike: 'bicycle',
  heart: 'heart',
  music: 'music.note',
  code: 'chevron.left.forwardslash.chevron.right',
  coffee: 'cup.and.saucer',
  food: 'fork.knife',
  pill: 'pills',
  bed: 'bed.double',
  study: 'graduationcap',
  money: 'banknote',
  home: 'house',
  globe: 'globe',
  paint: 'paintbrush',
  star: 'star',
  nosign: 'nosign',
  game: 'gamecontroller',
  tv: 'tv',
  people: 'person.2',
  cart: 'cart',
  calendar: 'calendar',
  smile: 'face.smiling',
  sparkles: 'sparkles',
  flame: 'flame',
  target: 'target',
  camera: 'camera',
};

// Yeni aliskanlik ekranindaki ikon secici (ikon + rengi)
export const PICKER = [
  { icon: 'book', color: '#8b5cf6' },
  { icon: 'drop', color: '#0a84ff' },
  { icon: 'walk', color: '#30c48d' },
  { icon: 'moon', color: '#5e5ce6' },
  { icon: 'sun', color: '#ff9500' },
  { icon: 'phone', color: '#ff375f' },
  { icon: 'dumbbell', color: '#ff453a' },
  { icon: 'run', color: '#ff9f0a' },
  { icon: 'bike', color: '#30c48d' },
  { icon: 'mind', color: '#20b8a0' },
  { icon: 'heart', color: '#ff2d55' },
  { icon: 'food', color: '#ff9500' },
  { icon: 'coffee', color: '#a2845e' },
  { icon: 'pill', color: '#64d2ff' },
  { icon: 'bed', color: '#5e5ce6' },
  { icon: 'study', color: '#0a84ff' },
  { icon: 'pencil', color: '#bf5af2' },
  { icon: 'code', color: '#32ade6' },
  { icon: 'globe', color: '#30b0c7' },
  { icon: 'music', color: '#ff375f' },
  { icon: 'paint', color: '#ff9f0a' },
  { icon: 'camera', color: '#8e8e93' },
  { icon: 'money', color: '#34c759' },
  { icon: 'cart', color: '#ff6482' },
  { icon: 'home', color: '#ac8e68' },
  { icon: 'people', color: '#0a84ff' },
  { icon: 'smile', color: '#ffcc00' },
  { icon: 'sparkles', color: '#bf5af2' },
  { icon: 'leaf', color: '#30d158' },
  { icon: 'clock', color: '#636366' },
  { icon: 'calendar', color: '#ff453a' },
  { icon: 'list', color: '#5ac8fa' },
  { icon: 'star', color: '#ffcc00' },
  { icon: 'flame', color: '#ff6b00' },
  { icon: 'target', color: '#5ac8fa' },
  { icon: 'game', color: '#5856d6' },
  { icon: 'tv', color: '#8e8e93' },
  { icon: 'nosign', color: '#ff3b30' },
];

export const MEASURES = [
  { id: 'check', label: 'Yaptım / yapmadım' },
  { id: 'count', label: 'Miktar' },
  { id: 'duration', label: 'Süre' },
  { id: 'max', label: 'En fazla' },
  { id: 'average', label: 'Ortalama' },
];

export const FREQUENCIES = [
  { id: 'daily', label: 'Her gün' },
  { id: 'days', label: 'Belirli günler' },
  { id: 'weekly', label: 'Haftada birkaç kez' },
  { id: 'monthly', label: 'Ayda birkaç kez' },
  { id: 'interval', label: 'Birkaç günde bir' },
];

export const ANCHORS = ['Uyanınca', 'Kahveden sonra', 'Sabah planından sonra', 'Meditasyondan sonra', 'Öğle yemeğinden sonra', 'Günlükten sonra', 'Yatmadan önce'];

export const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
export const WEEKDAYS_LONG = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

// "Her gün", "Pzt, Çar", "Haftada 3 kez" ...
export function frequencyText(h) {
  switch (h.frequency) {
    case 'days':
      return h.freqDays?.length === 5 && h.freqDays.every((d) => d < 5) ? 'Hafta içi' : (h.freqDays ?? []).map((d) => WEEKDAYS_SHORT[d]).join(', ');
    case 'weekly':
      return `Haftada ${h.freqCount} kez`;
    case 'monthly':
      return `Ayda ${h.freqCount} kez`;
    case 'interval':
      return `${h.freqCount} günde bir`;
    default:
      return 'Her gün';
  }
}

export const unitOf = (h) => h.unit || (h.measure === 'duration' ? 'dk' : '');
const amount = (h, v) => `${fmt(v)}${unitOf(h) ? ' ' + unitOf(h) : ''}`;
const fmt = (v) => String(+(+v).toFixed(1)).replace('.', ',');

// Alisanliklar listesindeki alt satir
export function listSubtitle(h) {
  const parts = [frequencyText(h)];
  if (h.anchor) parts.push(h.anchor.toLocaleLowerCase('tr-TR'));
  if (h.target && h.measure !== 'check') parts.push(amount(h, h.target));
  if (h.mini) parts.push(`kolay hali: ${h.mini}`);
  return parts.join(' · ');
}

// Sayacla ilerleyen aliskanlik mi (her dokunus +1 / +5 dk)
export const isCounter = (h) => h.kind === 'build' && (h.measure === 'count' || h.measure === 'duration');
// "Basardim" dugmesi
export const isShield = (h) => h.kind === 'quit' || h.measure === 'max';
// Hedefi asma kapaliysa miktar hedefte durur (sunucu da ayni kurali uygular)
export const capOf = (h, n) => (isCounter(h) && h.allowOver === false ? Math.min(n, h.target) : n);
export const stepOf = (h) => h.step || (h.measure === 'duration' ? 5 : 1);
// Hedefe gore onerilen dokunus basina artis: hedefin yaklasik onda biri, yuvarlak bir sayi (100 -> 10, 1000 -> 100, 8 -> 1)
export function suggestStep(target, measure) {
  const base = measure === 'duration' ? 5 : 1;
  const t = Number(target);
  if (!(t > 0) || t < base * 20) return base;
  const raw = t / 10;
  const p = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 5, 10].map((m) => m * p).reduce((a, b) => (Math.abs(b - raw) < Math.abs(a - raw) ? b : a));
  return Math.max(base, nice);
}
export const isSuccess = (log) => log?.status === 'done' || log?.status === 'mini';

const clock = (iso) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

// Bugun ekranindaki alt satir
export function todaySubtitle(h, log) {
  if (log?.status === 'mini') return isCounter(h) && log.value > 0 ? `${fmt(log.value)} / ${amount(h, h.target)} · kolay hali yapıldı` : 'Kolay hali yapıldı';
  if (log?.status === 'done') {
    if (isShield(h)) return h.kind === 'quit' ? `${h.streak} gündür yapmıyorsun` : 'Sınırı aşmadın';
    // Sayili aliskanlikta hedef dolduktan sonra da sayim surer
    if (isCounter(h)) return `${fmt(log.value ?? 0)} / ${amount(h, h.target)} · tamamlandı`;
    return `${clock(log.updatedAt)} · tamamlandı`;
  }
  if (isCounter(h)) return `${fmt(log?.value ?? 0)} / ${amount(h, h.target)}`;
  if (isShield(h)) {
    if (h.measure === 'max') return `En fazla ${amount(h, h.target)}`;
    return h.streak ? `Bırakıyorum · ${h.streak} gündür yapmadım` : 'Bırakıyorum';
  }
  const when = h.anchor ?? h.reminderTime;
  return `${when ? when + ' · ' : ''}bekliyor`;
}

// Gun basligi: "Perşembe, 12 Kasım"
export function dayTitle(day) {
  const d = new Date(day + 'T12:00:00');
  return `${d.toLocaleDateString('tr-TR', { weekday: 'long' })}, ${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`;
}

// ---- Hazir aliskanliklar (Kutuphane) ----
const c = (name, sub, color, icon, extra = {}) => ({ name, sub, color, icon, measure: 'check', ...extra });
const count = (target, unit) => ({ measure: 'count', target, unit });
const dur = (target) => ({ measure: 'duration', target, unit: 'dk' });
const max = (target, unit) => ({ measure: 'max', target, unit });

export const LIBRARY = {
  'Sabah rutini': [
    c('Yatağını topla', '1 dakika sürer', '#ff9f43', 'sun'),
    c('Uyanınca bir bardak su', 'Su şişesini başucuna koy', '#0a84ff', 'drop', { anchor: 'Uyanınca' }),
    c('10 dk gün ışığı', 'Daha iyi uyumana yardım eder', '#ffb340', 'sun', dur(10)),
    c('5 dk esneme', 'Kolay hali: 1 hareket', '#30c48d', 'mind', { ...dur(5), mini: '1 hareket' }),
    c('Günün en önemli işini seç', 'Bugün mutlaka bitirmek istediğin iş', '#0A84FF', 'list'),
    c('Telefonsuz kahvaltı', 'Kahvaltıda telefona bakma', '#bf5af2', 'phone'),
  ],
  Sağlık: [
    c('2 litre su', '8 bardak', '#0a84ff', 'drop', count(8, 'bardak')),
    c('10 bin adım', 'Yürüyüş, merdiven, her adım sayılır', '#34c759', 'walk', count(10, 'bin adım')),
    c('Sebze ağırlıklı öğün', 'Tabağının yarısı sebze olsun', '#5fbf5f', 'leaf'),
    c('Şeker en fazla 1 kez', 'Günde en fazla bir tatlı', '#ff6482', 'leaf', max(1, 'kez')),
    c('Haftalık ortalama 7 sa uyku', 'Haftanın ortalaması hesaplanır', '#5856d6', 'moon', { measure: 'average', target: 7, unit: 'sa' }),
    c('Haftada 3 antrenman', 'Günleri sen seçersin', '#ff375f', 'walk', { frequency: 'weekly', freqCount: 3 }),
  ],
  'Zihin ve odak': [
    c('20 sayfa kitap', 'Kolay hali: 1 sayfa', '#8b5cf6', 'book', { ...count(20, 'sayfa'), mini: '1 sayfa' }),
    c('25 dk odaklanarak çalış', 'Bildirimler kapalı', '#5e5ce6', 'clock', dur(25)),
    c('10 dk meditasyon', 'Nefesine odaklan', '#30c48d', 'mind', dur(10)),
    c('Yeni bir dil 15 dk', 'Her gün kısa çalışma', '#64d2ff', 'pencil', dur(15)),
    c('Günlüğe 3 satır yaz', 'Bugün ne yaptın, ne hissettin, ne öğrendin?', '#ac8e68', 'pencil'),
    c('Kulaklıksız yürüyüş', 'Müzik ya da podcast dinlemeden yürü', '#8e8e93', 'walk'),
  ],
  'Telefon kullanımı': [
    c('Sosyal medya en fazla 30 dk', 'Günlük süre sınırı', '#ff6482', 'phone', max(30, 'dk')),
    c('Uyanınca 1 saat telefona bakma', 'Sabaha telefonsuz başla', '#bf5af2', 'phone'),
    c('Yatakta telefon yok', 'Şarjı başka odaya koy', '#ff375f', 'phone', { kind: 'quit' }),
    c('Yemekte telefon yok', 'Yemek yerken telefonu uzağa koy', '#ff9f43', 'phone', { kind: 'quit' }),
    c('Akşam siyah beyaz ekran', '21:00’den sonra ekranın renklerini kapat', '#8e8e93', 'moon'),
    c('Haber en fazla 2 kez', 'Sabah ve akşam', '#64d2ff', 'list', max(2, 'kez')),
  ],
  Akşam: [
    c('23:30’da yatakta', 'Her gece aynı saatte yat', '#5856d6', 'moon'),
    c('Ertesi günü planla', '3 maddelik liste', '#0A84FF', 'list'),
    c('Yatmadan önce 1 saat ekransız', 'Kitap oku, sohbet et ya da duş al', '#bf5af2', 'moon', dur(60)),
    c('Seni mutlu eden 3 şeyi yaz', 'Küçük şeyler de olabilir', '#ffb340', 'pencil'),
    c('Akşam yürüyüşü', '15 dk, telefonsuz', '#34c759', 'walk', dur(15)),
    c('Öğleden sonra kahve yok', '14:00’ten sonra kahve içme', '#ac8e68', 'leaf', { kind: 'quit' }),
  ],
  Sosyal: [
    c('Birine teşekkür et', 'Mesaj, sesli not ya da yüz yüze', '#ff6482', 'pencil'),
    c('Ailenle 10 dk sohbet', 'Telefona bakmadan', '#ff9f43', 'clock', dur(10)),
    c('Haftada 1 arkadaş buluşması', 'Gününü önceden belirle', '#30c48d', 'walk', { frequency: 'weekly', freqCount: 1 }),
    c('Bir arkadaşına destek ol', 'Günde bir kez', '#5e5ce6', 'pencil'),
  ],
};

// Kutuphane satirindaki tur etiketi
export function libraryTag(item) {
  if (item.kind === 'quit') return 'Bırakmak';
  if (item.frequency === 'weekly') return 'Haftalık';
  return { check: 'Yaptım', count: 'Miktar', duration: 'Süre', max: 'En fazla', average: 'Ortalama' }[item.measure];
}
