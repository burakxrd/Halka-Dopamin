import { Habit } from '../../domain/Habit.js';
import { addDays } from '../../domain/dates.js';

// Bir kullanicinin son n gunundeki ilerleme: [{day, done, total}], bugunden geriye.
// Cember gun durumu gibi baska modullerin ortak ihtiyaci.
export async function dayScores(habits, userId, today, n) {
  const [list, logs] = await Promise.all([habits.list(userId), habits.logs(userId, addDays(today, -400), today)]);
  const success = new Map();
  for (const l of logs) if (Habit.isSuccess(l)) (success.get(l.habitId) ?? success.set(l.habitId, new Set()).get(l.habitId)).add(l.day);

  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, -i);
    const due = list.filter((h) => Habit.isDue(h, day, success.get(h.id) ?? new Set()));
    return { day, done: due.filter((h) => success.get(h.id)?.has(day)).length, total: due.length };
  });
}
