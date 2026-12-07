import { FOCUS_MAX_PER_DAY, FocusSession } from '../../domain/FocusSession.js';
import { TooManyRequestsError, ValidationError } from '../../domain/errors.js';

// Biten seansi kaydet; "gorev bitti mi?" cevabi icin id doner
export const makeLogFocusSession = ({ focus }) => async (userId, input) => {
  const id = await focus.create({ userId, ...FocusSession.validate(input ?? {}) }, FOCUS_MAX_PER_DAY);
  if (!id) throw TooManyRequestsError(`Bugün en fazla ${FOCUS_MAX_PER_DAY} seans kaydedebilirsin.`);
  return { id };
};

// "Bitti" / "Yarin devam" cevabi
export const makeSetFocusTaskDone = ({ focus }) => async (userId, id, { taskDone } = {}) => {
  if (typeof taskDone !== 'boolean') throw ValidationError('Geçersiz cevap.');
  const found = await focus.setTaskDone(userId, id, taskDone);
  if (!found) throw ValidationError('Seans bulunamadı.');
};

// Odak ekranindaki sayilar ve son seanslar
export const makeGetFocusSummary = ({ focus }) => (userId) => focus.summary(userId);
