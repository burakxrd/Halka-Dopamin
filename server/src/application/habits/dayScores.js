import { Habit } from '../../domain/Habit.js';
import { addDays } from '../../domain/dates.js';
import { SHORT_DAYS } from './habitUseCases.js';

// Bir kullanicinin son n gunundeki ilerleme: [{day, done, total}], bugunden geriye.
// Cember gun durumu gibi baska modullerin ortak ihtiyaci. Seri gerekmez; vade icin kisa pencere yeter.
export async function dayScores(habits, userId, today, n) {
  const [list, logs] = await Promise.all([habits.list(userId), habits.successLogs(userId, addDays(today, -SHORT_DAYS), today)]);
  const success = new Map();
  for (const l of logs) (success.get(l.habitId) ?? success.set(l.habitId, new Set()).get(l.habitId)).add(l.day);

  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, -i);
    const due = list.filter((h) => Habit.isDue(h, day, success.get(h.id) ?? new Set()));
    return { day, done: due.filter((h) => success.get(h.id)?.has(day)).length, total: due.length };
  });
}
