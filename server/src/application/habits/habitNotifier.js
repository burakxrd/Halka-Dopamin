import { Prefs } from '../../domain/Prefs.js';

export const HABIT_NOTICE_DELAY_MS = 10_000; // yanlis dokunus geri alinabilsin: bildirim bu kadar bekler

const firstName = (name) => String(name).trim().split(/\s+/)[0];

// Bugunun bir aliskanligi tamamlaninca arkadas gruplarindaki uyelere haber verir.
// Kimin neyi gordugu Arkadaslar ekraniyla ayni kurala baglidir (circles.habitAudience): grupta gizlenen, birakilmaya
// calisilan ve sinirlanan aliskanliklar hicbir zaman bildirilmez. Ayni aliskanlik gunde bir kez bildirilir (claimNotice).
// Donen fonksiyon beklemez; gonderim hatasi isaretlemeyi bozmaz.
export const makeHabitNotifier = ({ habits, circles, push }, delayMs = HABIT_NOTICE_DELAY_MS) => {
  const waiting = new Set(); // sayacli aliskanlikta art arda dokunus tek bekleme acar

  const send = async (userId, habitId, day) => {
    // Bekleme sirasinda geri alindiysa ya da bugun zaten bildirildiyse false
    const log = await habits.claimNotice(userId, habitId, day);
    if (!log) return;
    const { name, habit, people } = await circles.habitAudience(userId, habitId);
    // En fazla 5 grup x 5 uye; sirayla gonderilir ki arka plan isi veritabani havuzunu doldurmasin
    for (const p of people) {
      if (!Prefs.withDefaults(p.prefs).notifHabit) continue;
      try {
        await push.send(p.userId, {
          title: `${firstName(name)} bir alışkanlığını tamamladı`,
          body: log.status === 'mini' ? `${habit} · kolay hali` : habit,
          url: `/arkadaslar/grup/${p.circleId}`,
          tag: `habit-${userId}`, // ayni kisinin yeni bildirimi eskisinin yerine gecer, ekran dolmaz
        });
      } catch (err) {
        console.error('Alışkanlık bildirimi:', err.message); // biri gitmezse digerlerine devam
      }
    }
  };

  return (userId, habitId, day) => {
    const key = `${habitId}|${day}`;
    if (!push || waiting.has(key)) return;
    waiting.add(key);
    setTimeout(() => {
      waiting.delete(key);
      send(userId, habitId, day).catch((err) => console.error('Alışkanlık bildirimi:', err.message));
    }, delayMs).unref?.();
  };
};
