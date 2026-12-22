import { ForbiddenError } from '../../domain/errors.js';

// safety verilmezse kimse engelli degildir
const NONE = { mine: new Set(), theirs: new Set() };

// Engelleme sorulari. mine: benim engellediklerim, theirs: beni engelleyenler.
export const makeBlocks = (safety) => {
  const of = (userId) => (safety ? safety.involving(userId) : NONE);
  const between = async (a, b) => {
    const { mine, theirs } = await of(a);
    return mine.has(b) || theirs.has(b);
  };
  return {
    of,
    between,
    // Kim kimi engelledi soylenmez
    async requireContact(a, b) {
      if (await between(a, b)) throw ForbiddenError('Bu kişiyle etkileşim kapalı.');
    },
  };
};
