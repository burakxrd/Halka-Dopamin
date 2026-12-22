import { ApiError, habitApi, prefsApi, tokenStore } from './api.js';
import { HABITS_EVENT, OFFLINE_EVENT, SYNCED_EVENT } from './events.js';
import { localDay } from './localTime.js';

// Baglanti yokken calisma: son Bugun listesi, tercihler ve kullanici telefonda durur; isaretler siraya girer,
// baglanti gelince gonderilir. Kopyalar oturum anahtariyla ayni yerde tutulur ve cikista silinir.
// Sira hesaba baglidir ve cikista silinmez: baska hesap acilirsa gonderilmez, sahibi girince gonderilir.

const COPY = 'halka.copy.';
const QUEUE = 'halka.pending.';

const read = (store, key) => {
  try {
    return JSON.parse(store.getItem(key));
  } catch {
    return null; // bozuk kopya yok sayilir; baglanti gelince yenisi yazilir
  }
};

export const readCopy = (name) => read(tokenStore.place(), COPY + name);
export const saveCopy = (name, value) => {
  try {
    if (tokenStore.get()) tokenStore.place().setItem(COPY + name, JSON.stringify(value));
  } catch {
    // depolama dolu ya da kapali: yalnizca baglantisiz acilis calismaz
  }
};
export const clearCopies = () => {
  for (const store of [localStorage, sessionStorage])
    for (const key of Object.keys(store)) if (key.startsWith(COPY)) store.removeItem(key);
};

// ---- Bekleyen isaretler: { '<aliskanlik>|<gun>': { habitId, name, day, value, status, at } } ----
const queueKey = () => QUEUE + (readCopy('me')?.id ?? '');
const readQueue = () => read(localStorage, queueKey()) ?? {};
const writeQueue = (queue) => {
  try {
    if (Object.keys(queue).length) localStorage.setItem(queueKey(), JSON.stringify(queue));
    else localStorage.removeItem(queueKey());
  } catch {
    // depolama kapali: isaret yalnizca baglanti varken kaydedilir
  }
  window.dispatchEvent(new Event(OFFLINE_EVENT));
};
export const pendingLogs = () => Object.values(readQueue());

const keyOf = (e) => `${e.habitId}|${e.day}`;
// Bu arada ayni gune yeni isaret geldiyse o kalir
const drop = (entry) => {
  const queue = readQueue();
  if (queue[keyOf(entry)]?.at !== entry.at) return;
  delete queue[keyOf(entry)];
  writeQueue(queue);
};

// Bekleyen isaretler sunucudan (ya da kopyadan) gelen listenin ustune yazilir
const withPending = (data) => {
  const queue = readQueue();
  return {
    ...data,
    habits: data.habits.map((h) => {
      const e = queue[`${h.id}|${data.day}`];
      return e ? { ...h, log: { value: e.value, status: e.status, updatedAt: new Date(e.at).toISOString(), queued: true } } : h;
    }),
  };
};

// Telefondaki kopyadan bir gun. Uygulama baglantisizken gece yarisi gecildiyse yeni gunun listesi, sunucunun onceden
// verdigi plandan kurulur. Gun burada cihazin takviminden alinir: sunucuya sorulamiyor.
const offlineDay = (day) => {
  const copy = readCopy('today');
  if (!copy) return null;
  const wanted = day ?? localDay();
  if (wanted === copy.day) return copy;
  const ids = !day && copy.later?.days[wanted];
  if (!ids) return null;
  const all = new Map([...copy.habits, ...copy.later.habits].map((h) => [h.id, h]));
  return {
    ...copy,
    day: wanted,
    today: wanted,
    habits: ids.map((id) => all.get(id)).filter(Boolean).map((h) => ({ ...h, log: null })),
    dayNote: null,
    promise: null,
    off: { day: (copy.off?.until ?? '') >= wanted, until: (copy.off?.until ?? '') >= wanted ? copy.off.until : null },
  };
};

export async function loadToday(day) {
  try {
    const data = await habitApi.today(day);
    if (data.day === data.today) saveCopy('today', data);
    return withPending(data);
  } catch (e) {
    const copy = e.status === 0 && offlineDay(day);
    if (!copy) throw e;
    return withPending(copy);
  }
}

export async function loadPrefs() {
  try {
    const prefs = await prefsApi.get();
    saveCopy('prefs', prefs);
    return prefs;
  } catch (e) {
    const copy = readCopy('prefs');
    if (copy) return copy;
    throw e;
  }
}

const sending = new Set(); // dogrudan gonderilmekte olanlar; sync ayni kaydi ikinci kez gondermesin

// Isaret once telefona yazilir, sonra gonderilir: uygulama tam o anda kapansa da kaybolmaz.
// Baglanti yoksa hata vermez; sirada bekledigini { queued: true } ile soyler.
export async function saveLog(habit, { day, value, status }) {
  const entry = { habitId: habit.id, name: habit.name, day, value, status, at: Date.now() };
  writeQueue({ ...readQueue(), [keyOf(entry)]: entry });
  const key = `${keyOf(entry)}|${entry.at}`;
  sending.add(key);
  try {
    const saved = await habitApi.setLog(habit.id, { day, value, status });
    drop(entry);
    const copy = readCopy('today');
    if (copy?.day === day) saveCopy('today', { ...copy, habits: copy.habits.map((h) => (h.id === habit.id ? { ...h, log: saved } : h)) });
    return saved;
  } catch (e) {
    if (e.status === 0) {
      window.dispatchEvent(new Event(HABITS_EVENT));
      return { value, status, updatedAt: new Date(entry.at).toISOString(), queued: true };
    }
    if (e.status !== 401) drop(entry); // oturum bittiyse yeniden girince gonderilir
    throw e;
  } finally {
    sending.delete(key);
  }
}

// Sunucunun kabul etmedigi isaretler (or. 7 gunden eski ya da silinmis aliskanlik): sessizce kaybolmaz, bantta soylenir
let problem = '';
export const syncProblem = () => problem;
export const setSyncProblem = (text) => {
  problem = text;
  window.dispatchEvent(new Event(OFFLINE_EVENT));
};

let running = null;
const run = async () => {
  let sent = 0;
  const lost = [];
  for (const e of pendingLogs().sort((a, b) => a.at - b.at)) {
    if (sending.has(`${keyOf(e)}|${e.at}`)) continue;
    try {
      await habitApi.setLog(e.habitId, { day: e.day, value: e.value, status: e.status, ageMs: Math.max(0, Date.now() - e.at) });
      sent++;
    } catch (err) {
      // Yalnizca kaydin kendisi gecersizse vazgecilir; baglanti, oturum, hiz siniri ve sunucu hatasinda sonra denenir
      if (!(err instanceof ApiError) || ![400, 404].includes(err.status)) break;
      lost.push(e.name);
    }
    drop(e);
  }
  if (lost.length) setSyncProblem(`Bağlantı yokken yaptığın bazı işaretleri kaydedemedik: ${[...new Set(lost)].join(', ')}. 7 günden eski ya da silinmiş olabilirler.`);
  if (sent || lost.length) window.dispatchEvent(new Event(SYNCED_EVENT));
};
export const syncPending = () => (running ??= run().finally(() => (running = null)));
