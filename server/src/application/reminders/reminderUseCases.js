import { Reminder, REMINDER_LIMIT } from '../../domain/Reminder.js';
import { NotFoundError, TooManyRequestsError } from '../../domain/errors.js';

export const makeReminderUseCases = ({ reminders }) => {
  const plan = (input) => {
    const now = new Date();
    const data = Reminder.validate(input, now);
    return { ...data, nextNotifyAt: Reminder.nextNotifyAt(data.remindAt, now) };
  };
  const notFound = () => NotFoundError('Hatırlatıcı bulunamadı.');

  return {
    async list(userId) {
      const list = await reminders.list(userId);
      return { reminders: list.map(({ id, text, remindAt }) => ({ id, text, remindAt: new Date(remindAt).toISOString() })) };
    },
    async create(userId, input) {
      const id = await reminders.create(userId, plan(input), REMINDER_LIMIT); // sayim kilit altinda
      if (!id) throw TooManyRequestsError(`En fazla ${REMINDER_LIMIT} hatırlatıcın olabilir. Yenisi için birini sil.`);
      return { id };
    },
    async update(userId, id, input) {
      if (!(await reminders.update(userId, id, plan(input)))) throw notFound();
    },
    async remove(userId, id) {
      if (!(await reminders.remove(userId, id))) throw notFound();
    },
  };
};
