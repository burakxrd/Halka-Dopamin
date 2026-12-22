import { ValidationError } from './errors.js';

// Baskalarinin gorecegi metinlerde agir hakaret ve kufur suzgeci (App Store 1.2: uygunsuz icerik yayimlanmadan elenir).
// Bilerek kisa ve yalnizca acik sozler: gunluk Turkcede baska anlama gelen kelimeler (or. "sık" yerine "sik") listeye girmez.
// Suzgecten kaceni uyeler sikayet eder.
const STEMS = ['orospu', 'siktir', 'sikerim', 'sikeyim', 'yarrak', 'yarrağ', 'pezevenk', 'pezeveng', 'kahpe', 'amcık', 'amcığ', 'fuck', 'bitch', 'nigger', 'faggot', 'whore']; // ek alabilir
const WORDS = ['amk', 'amına', 'amınakoyim', 'ibne', 'ibneler', 'gavat', 'piç', 'piçi', 'piçsin', 'piçler', 'piçlik', 'cunt', 'cunts']; // yalnizca bu haliyle

const RE = new RegExp(`(?<![\\p{L}])(?:(?:${STEMS.join('|')})\\p{L}*|(?:${WORDS.join('|')}))(?![\\p{L}])`, 'u');

export const isClean = (text) => {
  const t = String(text ?? '').normalize('NFC');
  // I harfi iki dilde farkli kuculur: "SİKTİR" Turkce, "BITCH" Ingilizce kurala gore yakalanir
  return !RE.test(t.toLocaleLowerCase('tr')) && !RE.test(t.toLowerCase());
};

export const assertClean = (text) => {
  if (!isClean(text)) throw ValidationError('Bu metinde uygunsuz bir söz var. Değiştirip tekrar dene.');
  return text;
};
