import { FocusTest } from '../../domain/FocusTest.js';
import { ValidationError } from '../../domain/errors.js';
import { todayIn, weekday } from '../../domain/dates.js';

const SUNDAY = 6;
const pub = (t) => t && { day: t.day, score: t.score, medianRt: t.medianRt, lapses: t.lapses, falseStarts: t.falseStarts, stimuli: t.stimuli };

// Haftalik odak testi: yalnizca pazar gunu, gunde bir kez. Ayrica hesap acilisinda bir kez baslangic testi.
export const makeFocusTestUseCases = ({ focusTests, timezone }) => ({
  async status(userId) {
    const t = todayIn(timezone);
    const [recent, baseline] = await Promise.all([focusTests.recent(userId, 2), focusTests.getBaseline(userId)]);
    const todays = recent[0]?.day === t ? recent[0] : null;
    const previous = todays ? recent[1] : recent[0];
    return {
      today: t,
      available: weekday(t) === SUNDAY,
      done: pub(todays),
      previous: pub(previous) ?? null,
      baseline: pub(baseline) ?? null,
    };
  },

  // Hesap acilisindaki 1 dakikalik baslangic testi: herhangi bir gun, yalnizca bir kez
  async submitBaseline(userId, input) {
    const result = FocusTest.score(input, { kind: 'baseline' });
    const saved = await focusTests.createBaseline(userId, result);
    if (!saved) throw ValidationError('Başlangıç testini zaten yaptın.');
    return this.status(userId);
  },

  async submit(userId, input) {
    const t = todayIn(timezone);
    if (weekday(t) !== SUNDAY) throw ValidationError('Odak testi yalnızca pazar günleri yapılır.');
    const result = FocusTest.score(input);
    const saved = await focusTests.create(userId, t, result);
    if (!saved) throw ValidationError('Bu haftanın odak testini zaten yaptın.');
    return this.status(userId);
  },
});
