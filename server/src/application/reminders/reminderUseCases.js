import { Reminder, REMINDER_LIMIT } from '../../domain/Reminder.js';
import { NotFoundError, TooManyRequestsError } from '../../domain/errors.js';

export const makeReminderUseCases = ({ reminders }) => {
  const plan = (input) => {
    const now = new Date();
    const data = Reminder.validate(input, now);
    return { ...data, nextNotifyAt: Reminder.nextNotifyAt(data.remindAt, now, data.daily) };
  };
  const notFound = () => NotFoundError('Hatırlatıcı bulunamadı.');

  return {
    async list(userId) {
      const list = await reminders.list(userId);
      const now = new Date();
      return {
        reminders: list
          .map((r) => ({ id: r.id, text: r.text, daily: r.daily, remindAt: Reminder.occurrence(r, now).toISOString() }))
          .sort((a, b) => a.remindAt.localeCompare(b.remindAt)),
      };
    },
    async create(userId, input) {
      const id = await reminders.create(userId, plan(input), REMINDER_LIMIT); // sayim kilit altinda
      if (!id) throw TooManyRequestsError(`En fazla ${REMINDER_LIMIT} hatırlatıcın olabilir. Yenisi için birini sil.`);
      return { id };
    },
    async update(userId, id, input) {
      if (!(await reminders.update(userId, id, plan(input)))) throw notFound();
    },
    // Her gun tekrarlanan hatirlatma goruldu: silinmez, siradaki gune gecer
    async markSeen(userId, id, input) {
      if (!(await reminders.markSeen(userId, id, Reminder.validateSeen(input)))) throw notFound();
    },
    async remove(userId, id) {
      if (!(await reminders.remove(userId, id))) throw notFound();
    },
  };
};
