import { Habit } from '../../domain/Habit.js';
import { addDays } from '../../domain/dates.js';
import { SHORT_DAYS } from './habitUseCases.js';

// Aktif aliskanliklar ve basarili kayitlardan son n gunun ilerlemesi: [{day, done, total}], bugunden geriye.
const scoresFrom = (list, logs, today, n) => {
  const success = new Map();
  for (const l of logs) (success.get(l.habitId) ?? success.set(l.habitId, new Set()).get(l.habitId)).add(l.day);
  return Array.from({ length: n }, (_, i) => {
    const day = addDays(today, -i);
    const due = list.filter((h) => Habit.isDue(h, day, success.get(h.id) ?? new Set()));
    return { day, done: due.filter((h) => success.get(h.id)?.has(day)).length, total: due.length };
  });
};

// Bir kullanicinin son n gunundeki ilerleme.
// Cember gun durumu gibi baska modullerin ortak ihtiyaci. Seri gerekmez; vade icin kisa pencere yeter.
export async function dayScores(habits, userId, today, n) {
  const [list, logs] = await Promise.all([habits.list(userId), habits.successLogs(userId, addDays(today, -SHORT_DAYS), today)]);
  return scoresFrom(list, logs, today, n);
}

// Birden cok kullanici icin ayni hesap, uye sayisindan bagimsiz iki sorguyla: Map(userId -> gunler)
export async function dayScoresMany(habits, userIds, today, n) {
  const [list, logs] = await Promise.all([
    habits.listMany(userIds),
    habits.successLogsMany(userIds, addDays(today, -SHORT_DAYS), today),
  ]);
  const group = (rows) => {
    const m = new Map(userIds.map((id) => [id, []]));
    for (const { userId, ...r } of rows) m.get(userId)?.push(r);
    return m;
  };
  const habitsBy = group(list);
  const logsBy = group(logs);
  return new Map(userIds.map((id) => [id, scoresFrom(habitsBy.get(id), logsBy.get(id), today, n)]));
}
