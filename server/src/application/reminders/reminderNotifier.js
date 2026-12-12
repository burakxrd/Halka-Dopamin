import { Reminder, REMINDER_LEADS } from '../../domain/Reminder.js';

const BATCH = 50;

// Zamani gelen hatirlaticilarin bildirimini gonderir; main.js belirli araliklarla cagirir.
// Kayit gonderimden once bir sonraki asamaya alinir: ayni bildirim iki kez gitmez.
export const makeReminderNotifier = ({ reminders, push, timezone }) =>
  async (now = new Date()) => {
    let due;
    do {
      due = await reminders.claimDue(now, REMINDER_LEADS, BATCH);
      for (const r of due) {
        try {
          await push.send(r.userId, { title: Reminder.title(r.remindAt, now, timezone), body: r.text, url: '/', tag: `reminder-${r.id}` });
        } catch (err) {
          console.error('Hatirlatici bildirimi:', err.message); // biri gitmezse digerlerine devam
        }
      }
    } while (due.length === BATCH);
  };
