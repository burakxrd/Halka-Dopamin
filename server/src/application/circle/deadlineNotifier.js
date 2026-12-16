import { DEADLINE_LEADS, DEADLINE_HOURS, Activity } from '../../domain/Activity.js';
import { hourIn, todayIn } from '../../domain/dates.js';
import { Prefs } from '../../domain/Prefs.js';

const BATCH = 20;
const TTL_SECONDS = 12 * 60 * 60; // telefon kapaliysa gun icinde acilinca yine gelsin

// Son gunu yaklasan projeleri grubun uyelerine haber verir; main.js belirli araliklarla cagirir.
// Her asama (3 gun, 1 gun, son gun) proje ve tarih basina bir kez: kayit gonderimden once yazilir (claimDeadlines).
// Son gun degisirse yeni tarih icin asamalar yeniden islenir.
export const makeDeadlineNotifier = ({ activities, classes, push, timezone }) =>
  async (now = new Date()) => {
    const hour = hourIn(timezone, now);
    if (hour < DEADLINE_HOURS.from || hour >= DEADLINE_HOURS.to) return; // gece kimse uyandirilmaz
    const today = todayIn(timezone, now);
    let due;
    do {
      due = await activities.claimDeadlines(today, DEADLINE_LEADS, timezone, BATCH);
      for (const a of due) {
        try {
          if (a.isClass && !(await classes.isOpen(a.circleId))) continue; // salt okunur grupta yapilacak bir sey yok
          const notice = { ...Activity.deadlineNotice(a), url: `/arkadaslar/aktivite/${a.id}`, tag: `deadline-${a.id}` };
          for (const p of await activities.deadlinePeople(a.circleId)) {
            if (!Prefs.withDefaults(p.prefs).notifDeadline) continue;
            await push.send(p.userId, notice, { ttl: TTL_SECONDS }).catch((err) => console.error('Son tarih bildirimi:', err.message));
          }
        } catch (err) {
          console.error('Son tarih bildirimi:', err.message); // bir proje hata verirse digerlerine devam
        }
      }
    } while (due.length === BATCH);
  };
