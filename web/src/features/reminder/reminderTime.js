// Hatirlatici zamanlari cihazin yerel saatiyle secilir ve gosterilir, sunucuya UTC ani olarak gider.
const pad = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// datetime-local alaninin degeri: YYYY-MM-DDTHH:mm
export const toInput = (d) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const inputToIso = (v) => new Date(v).toISOString();

const at = (days, hour, now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);

export function quickTimes(now = new Date()) {
  return [
    ['1 saat sonra', new Date(+now + 3_600_000)],
    now.getHours() < 20 && ['Bu akşam 20:00', at(0, 20, now)],
    ['Yarın 09:00', at(1, 9, now)],
    ['Haftaya 09:00', at(7, 9, now)],
  ]
    .filter(Boolean)
    .map(([label, d]) => ({ label, value: toInput(d) }));
}

export const tomorrowSameTime = (now = new Date()) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, now.getHours(), now.getMinutes()).toISOString();

// Her gun tekrar: secilen saatin bugun ya da (gectiyse) yarin ilk gelisi. time: SS:dd
export function nextDaily(time, now = new Date()) {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

// Listede ve pencerede: "Her gün 09:00" ya da tek seferlik zamani
export const reminderText = (r) => (r.daily ? `Her gün ${toInput(new Date(r.remindAt)).slice(11)}` : whenText(r.remindAt));

// "Bugün 18:00", "Yarın 09:00", "19 Aralık Cumartesi 09:00"
export function whenText(iso, now = new Date()) {
  const d = new Date(iso);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day = localDay(d);
  if (day === localDay(now)) return `Bugün ${time}`;
  if (day === localDay(at(1, 12, now))) return `Yarın ${time}`;
  const year = d.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return `${d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', year })} ${time}`;
}
