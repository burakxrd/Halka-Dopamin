import { habitApi } from '../../core/api.js';
import { SYNCED_EVENT } from '../../core/events.js';
import { pendingLogs, saveLog, setSyncProblem } from '../../core/offline.js';
import { notifyNative, notifyPermission } from '../focus/focusNotify.js';

// Aliskanligin secilen saatinde telefonun kendi bildirimi (UI-14). Tarayicida yok.
// Bildirimler onceden kurulur; yapilan ya da atlanan gunun bildirimi iptal olur. Uygulama her acildiginda
// sonraki gunler yeniden kurulur (sunucu en fazla 14 gun / 60 bildirim verir: iPhone siniri 64).
const TYPE = 'HABIT';
const BASE = 8000; // 8000-8099: kurulan bildirimler
const SNOOZE = 8100; // 8100-8999: ertelenenler
const HOUR = 3_600_000;
const plugin = () => import('@capacitor/local-notifications').then((m) => m.LocalNotifications);

const ours = (n) => n.id >= BASE && n.id < 9000;
const same = (a, b) => a.habitId === b.habitId && a.day === b.day;
const snoozeId = (habitId) => SNOOZE + ([...habitId].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 900, 7) % 900);
const build = (id, item, at) => ({
  id,
  title: item.name,
  body: item.mini ? `Şimdi yapabilirsin. Kolay hali: ${item.mini}` : 'Şimdi yapabilirsin.',
  actionTypeId: TYPE,
  extra: item,
  schedule: { at, allowWhileIdle: true },
});

const cancel = async (ln, list) => list.length && ln.cancel({ notifications: list.map(({ id }) => ({ id })) });

export async function clearHabitReminders() {
  if (!notifyNative) return;
  const ln = await plugin();
  await cancel(ln, (await ln.getPending()).notifications.filter(ours));
}

export async function syncHabitReminders(enabled) {
  if (!notifyNative) return;
  if (!enabled || (await notifyPermission()) !== 'granted') return clearHabitReminders();
  const ln = await plugin();
  const pending = (await ln.getPending()).notifications.filter(ours);
  // Baglantisizken yapilanlar da biliniyor: onlarin bildirimi gelmesin
  const marked = pendingLogs().filter((e) => e.status);
  const open = (item) => !marked.some((e) => same(e, item));
  let items;
  try {
    ({ items } = await habitApi.reminders());
  } catch {
    // Liste alinamadi: kurulu olanlar durur, yalnizca yapilanlar iptal edilir. Sonraki acilista yenilenir.
    await cancel(ln, pending.filter((n) => n.extra && !open(n.extra)));
    return;
  }
  items = items.filter(open);
  // Ertelenen, aliskanlik o gun hala bekleniyorsa durur
  await cancel(ln, pending.filter((n) => n.id < SNOOZE || !items.some((x) => n.extra && same(x, n.extra))));
  const now = Date.now();
  const next = items.map((x) => [x, new Date(`${x.day}T${x.time}:00`)]).filter(([, at]) => at > now);
  if (next.length) await ln.schedule({ notifications: next.map(([x, at], i) => build(BASE + i, x, at)) });
}

// Bildirimin dugmeleri. Isaret once telefona yazildigi icin baglanti yoksa da kaybolmaz.
export async function onHabitAction({ actionId, notification }) {
  const item = notification.extra;
  if (notification.actionTypeId !== TYPE && !ours(notification)) return;
  if (!item?.habitId) return;
  if (actionId === 'snooze') {
    await (await plugin()).schedule({ notifications: [build(snoozeId(item.habitId), item, new Date(Date.now() + HOUR))] });
  } else if (actionId === 'done') {
    try {
      await saveLog({ id: item.habitId, name: item.name }, { day: item.day, value: item.doneValue, status: 'done' });
    } catch (e) {
      setSyncProblem(`“${item.name}” işaretlenemedi: ${e.message}`);
    }
    window.dispatchEvent(new Event(SYNCED_EVENT)); // Bugun acik ise yenilensin
  }
}

export async function listenHabitActions() {
  if (!notifyNative) return () => {};
  const ln = await plugin();
  await ln.registerActionTypes({
    types: [{ id: TYPE, actions: [{ id: 'done', title: 'Tamamlandı' }, { id: 'snooze', title: '1 saat ertele' }] }],
  });
  const handle = await ln.addListener('localNotificationActionPerformed', onHabitAction);
  return () => handle.remove();
}
