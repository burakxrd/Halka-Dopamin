import { Craving } from '../../domain/Craving.js';

// Bir dalga bittiginde sonucu kaydet
export const makeLogCraving = ({ cravings }) => async (userId, input) => {
  await cravings.create({ userId, ...Craving.validate(input ?? {}) });
};

// Ekranin ust kismi: kendine not + haftalik ozet
export const makeGetCravingSummary = ({ cravings }) => async (userId) => {
  const [stats, note] = await Promise.all([cravings.stats(userId), cravings.getNote(userId)]);
  return { weekPassed: stats.weekPassed, passRate: Craving.passRate(stats), note };
};

// "Kendine notun": bos kaydedilirse silinir
export const makeSaveCravingNote = ({ cravings }) => async (userId, { note } = {}) => {
  const value = Craving.validateNote(note);
  await cravings.setNote(userId, value || null);
  return { note: value || null };
};
