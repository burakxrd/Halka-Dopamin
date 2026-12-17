// Gunler 'YYYY-MM-DD' metni olarak tutulur; hesaplar UTC uzerinden yapilir, saat dilimi kaymasi olmaz.

const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isDay = (v) => typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

const toMs = (day) => Date.parse(day + 'T00:00:00Z');
const fromMs = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day, n) => fromMs(toMs(day) + n * DAY_MS);
export const diffDays = (a, b) => Math.round((toMs(a) - toMs(b)) / DAY_MS); // a - b

// 0 = Pazartesi ... 6 = Pazar
export const weekday = (day) => (new Date(toMs(day)).getUTCDay() + 6) % 7;
export const weekStart = (day) => addDays(day, -weekday(day));
export const monthStart = (day) => day.slice(0, 8) + '01';
// Icinde bulunulan haftanin, ayin ya da yilin ilk gunu
export const periodStart = (period, day) => (period === 'week' ? weekStart(day) : period === 'month' ? monthStart(day) : `${day.slice(0, 4)}-01-01`);
export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

// Verilen saat dilimindeki saat (0-23)
export const hourIn = (timezone, now = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(now));

// Gunun o saat dilimindeki bitis ani (ertesi gunun 00.00'i)
export const endOfDay = (day, timezone) => {
  const midnight = toMs(addDays(day, 1));
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const offset = (ms) => {
    const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - ms;
  };
  const guess = midnight - offset(midnight);
  return new Date(midnight - offset(guess)); // ikinci adim: yaz saati gecisinde fark degismis olabilir
};

// Verilen saat dilimindeki bugunun tarihi
export const todayIn = (timezone, now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
