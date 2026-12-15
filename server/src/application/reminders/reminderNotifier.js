import { PREF_DEFAULTS, Prefs } from '../../domain/Prefs.js';
import { Reminder, REMINDER_LEADS } from '../../domain/Reminder.js';

const BATCH = 50;

// Zamani gelen hatirlaticilarin bildirimini gonderir; main.js belirli araliklarla cagirir.
// Kayit gonderimden once bir sonraki asamaya alinir: ayni bildirim iki kez gitmez.
export const makeReminderNotifier = ({ reminders, push, prefs, timezone }) =>
  async (now = new Date()) => {
    let due;
    do {
      due = await reminders.claimDue(now, REMINDER_LEADS, BATCH);
      for (const r of due) {
        try {
          // Bildirimi kapatan kiside not yalnizca uygulama acikken cikar
          const p = prefs ? Prefs.withDefaults(await prefs.get(r.userId)) : PREF_DEFAULTS;
          if (!p.notifReminder) continue;
          await push.send(r.userId, { title: Reminder.title(r.remindAt, now, timezone), body: r.text, url: '/', tag: `reminder-${r.id}` });
        } catch (err) {
          console.error('Hatirlatici bildirimi:', err.message); // biri gitmezse digerlerine devam
        }
      }
    } while (due.length === BATCH);
  };
