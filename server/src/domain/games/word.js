import { randomInt } from 'node:crypto';
import { ValidationError } from '../errors.js';

export const WORDS = `KALEM KİTAP MASAL DENİZ GÜNEŞ BULUT ÇİÇEK ORMAN NEHİR SAHİL BAHAR ARABA TABAK KAŞIK ÇATAL BIÇAK EKMEK ÇORBA PİLAV LİMON
ARMUT KAVUN KİRAZ BİBER SOĞAN HAVUÇ MARUL REÇEL ŞEKER KAHVE SABUN HAVLU YATAK DOLAP PERDE SEHPA LAMBA DUVAR TAVAN BAHÇE
SOKAK CADDE KÖPRÜ PAZAR SINIF SİLGİ ÇANTA RADYO EKRAN MÜZİK ŞARKI DAVUL GİTAR KEMAN RESİM FIRÇA SAHNE PERON VAGON
PİLOT ROKET BİLET VALİZ ÇADIR KÖPEK ASLAN TAVUK HOROZ ÖRDEK KARGA SERÇE BALIK YUNUS TERZİ HAKEM KOMŞU BEBEK ÇOCUK İNSAN BEYİN BOYUN BURUN KULAK DUDAK
SABAH AKŞAM HAFTA YARIN BUGÜN ÇAMUR ALTIN GÜMÜŞ DEMİR BAKIR KÖMÜR CEVİZ BADEM BEYAZ SİYAH YEŞİL PEMBE FIRIN BALON TAVLA ZAFER
HAYAL SEVGİ SAYGI CESUR GÜZEL TEMİZ KOLAY HIZLI YAVAŞ SAKİN MUTLU DOĞRU YALAN CEVAP CÜMLE SAYFA ROMAN HABER DERGİ KARGO PAKET`
  .split(/\s+/)
  .filter((w) => w.length === 5);

export const MAX_GUESSES = 8; // iki kisi toplam
const VALID = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]{5}$/;

// here: harf dogru yerde · other: kelimede var, yeri baska · none: kelimede yok
export function compare(guess, answer) {
  const marks = Array(5).fill('none');
  const left = [];
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) marks[i] = 'here';
    else left.push(answer[i]);
  }
  for (let i = 0; i < 5; i++) {
    const at = left.indexOf(guess[i]);
    if (marks[i] === 'none' && at >= 0) {
      marks[i] = 'other';
      left.splice(at, 1);
    }
  }
  return marks;
}

// Gizli kelime: iki arkadas ayni kelimeyi sirayla tahmin eder, ilk bulan kazanir
export const word = {
  create: () => ({ answer: WORDS[randomInt(WORDS.length)], guesses: [] }),

  move(state, seat, { guess } = {}) {
    const value = String(guess ?? '').trim().toLocaleUpperCase('tr-TR');
    if (!VALID.test(value)) throw ValidationError('5 harfli bir kelime yaz.');
    if (state.guesses.some((g) => g.word === value)) throw ValidationError('Bu kelime daha önce denendi.');
    const next = { ...state, guesses: [...state.guesses, { seat, word: value, marks: compare(value, state.answer) }] };
    if (value === state.answer) return { state: next, done: true, winner: seat, reason: 'Kelime bulundu' };
    if (next.guesses.length >= MAX_GUESSES) return { state: next, done: true, winner: null, reason: 'Kimse bulamadı' };
    return { state: next, next: 1 - seat };
  },

  view: (state, seat, { active }) => ({
    guesses: state.guesses.map((g) => ({ word: g.word, marks: g.marks, mine: g.seat === seat })),
    left: MAX_GUESSES - state.guesses.length,
    answer: active ? null : state.answer,
  }),
};
