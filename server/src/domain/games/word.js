import { randomInt } from 'node:crypto';
import { ValidationError } from '../errors.js';

// Gizli kelime listesi: 4-7 harfli, herkesin bildigi gunluk kelimeler (ozel isim, argo yok).
// Her uzunluk ayri satirda; testler her kelimenin uzunlugunu ve harflerini denetler.
const LIST = {
  4: `ELMA KAPI MASA OKUL KEDİ KUZU AYVA ÜZÜM İNCİ PARA DERE YAZI KAYA KUYU SOBA DOLU MAVİ SARI GECE HAVA ORDU ÖDEV ÇİFT SAAT
      TAVA KASE ŞAKA OYUN PİDE BOYA KÖŞE KİLO LİRA YUVA KOVA KÜPE TOKA FARE ÖRGÜ YAKA TEPE ADAM ANNE BABA ABLA DEDE NİNE AMCA
      DAYI EŞYA ŞİŞE BORU ÇİVİ UMUT ŞANS ÇABA AZİM EMEK ADIM HALI ATKI AŞÇI MÜZE PARK İNEK KEÇİ ERİK GEMİ TREN UÇAK UZAY ÇATI
      ZARF AİLE ŞAİR AYNA VADİ FLÜT`,
  5: `KALEM KİTAP MASAL DENİZ GÜNEŞ BULUT ÇİÇEK ORMAN NEHİR SAHİL BAHAR ARABA TABAK KAŞIK ÇATAL BIÇAK EKMEK ÇORBA PİLAV LİMON
      ARMUT KAVUN KİRAZ BİBER SOĞAN HAVUÇ MARUL REÇEL ŞEKER KAHVE SABUN HAVLU YATAK DOLAP PERDE SEHPA LAMBA DUVAR TAVAN BAHÇE
      SOKAK CADDE KÖPRÜ PAZAR SINIF SİLGİ ÇANTA RADYO EKRAN MÜZİK ŞARKI DAVUL GİTAR KEMAN RESİM FIRÇA SAHNE PERON VAGON
      PİLOT ROKET BİLET VALİZ ÇADIR KÖPEK ASLAN TAVUK HOROZ ÖRDEK KARGA SERÇE BALIK YUNUS TERZİ HAKEM KOMŞU BEBEK ÇOCUK İNSAN
      BEYİN BOYUN BURUN KULAK DUDAK SABAH AKŞAM HAFTA YARIN BUGÜN ÇAMUR ALTIN GÜMÜŞ DEMİR BAKIR KÖMÜR CEVİZ BADEM BEYAZ SİYAH
      YEŞİL PEMBE FIRIN BALON TAVLA ZAFER HAYAL SEVGİ SAYGI CESUR GÜZEL TEMİZ KOLAY HIZLI YAVAŞ SAKİN MUTLU DOĞRU YALAN CEVAP
      CÜMLE SAYFA ROMAN HABER DERGİ KARGO PAKET`,
  6: `KAPLAN TAVŞAN KAMYON BARDAK KOLTUK YASTIK YORGAN DOKTOR GÖMLEK BERBER BAKKAL MARKET ECZANE SİNEMA ÇİFTÇİ ZÜRAFA TİMSAH
      SİNCAP KARTAL BAYKUŞ LEYLEK KARPUZ BULGUR YOĞURT PEYNİR ZEYTİN SALATA MUTFAK BALKON KLAVYE TABLET KAMERA DEFTER CETVEL
      PERGEL SÖZLÜK GAZETE MEKTUP BAYRAK OTOBÜS YILDIZ YAĞMUR RÜZGAR ŞİMŞEK MEVSİM TAKVİM GÜNDÜZ DAKİKA SANİYE BAŞARI UMUTLU
      NEŞELİ DÜRÜST SAMİMİ YARDIM DESTEK BİRLİK KARDEŞ HEDİYE BAYRAM PİYANO RESSAM HEYKEL SÖZCÜK TERAZİ TERLİK SEVİNÇ SANDIK
      KAYISI MANTAR ŞELALE KUMSAL`,
  7: `PAPAĞAN KELEBEK UÇURTMA BİSKÜVİ DOMATES PATATES ISPANAK KAVANOZ TENCERE KİTAPÇI ELDİVEN FIRINCI HASTANE TİYATRO STADYUM
      PENGUEN KARINCA ÖRÜMCEK ŞEFTALİ FASULYE BEZELYE MAKARNA PENCERE ASANSÖR TELEFON BULMACA SATRANÇ OYUNCAK DENİZCİ TRAMVAY
      GEZEGEN FIRTINA CESARET DOSTLUK HUZURLU ARKADAŞ BAĞLAMA DÜŞÜNCE ÖĞRENCİ MANZARA BALIKÇI ŞEMSİYE HEYECAN MERAKLI KOLONYA
      ÇAMAŞIR SÜPÜRGE ÇEKMECE KARYOLA OKYANUS GÖKYÜZÜ`,
};
export const WORDS_BY_LENGTH = Object.fromEntries(Object.entries(LIST).map(([n, s]) => [n, s.trim().split(/\s+/)]));
export const WORDS = Object.values(WORDS_BY_LENGTH).flat();
export const LENGTHS = [4, 5, 6, 7];

export const MAX_GUESSES = 8; // iki kisilik oyunda iki kisi toplam
export const SOLO_GUESSES = 6; // tek basina
const LETTERS = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ]+$/;

// here: harf dogru yerde · other: kelimede var, yeri baska · none: kelimede yok
export function compare(guess, answer) {
  const marks = Array(answer.length).fill('none');
  const left = [];
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) marks[i] = 'here';
    else left.push(answer[i]);
  }
  for (let i = 0; i < answer.length; i++) {
    const at = left.indexOf(guess[i]);
    if (marks[i] === 'none' && at >= 0) {
      marks[i] = 'other';
      left.splice(at, 1);
    }
  }
  return marks;
}

// Eski oyunlarda (5 harf, iki kisi) max state'te yoktur
const maxOf = (state) => state.max ?? MAX_GUESSES;

// Gizli kelime: iki arkadas ayni kelimeyi sirayla tahmin eder, ilk bulan kazanir.
// Tek basina oynanirsa oyuncu kelimeyi SOLO_GUESSES tahminde bulmaya calisir.
export const word = {
  create({ length = 5, solo = false } = {}) {
    const n = Number(length);
    if (!LENGTHS.includes(n)) throw ValidationError('Kelime 4 ile 7 harf arasında olmalı.');
    const list = WORDS_BY_LENGTH[n];
    return { answer: list[randomInt(list.length)], guesses: [], max: solo ? SOLO_GUESSES : MAX_GUESSES };
  },

  move(state, seat, { guess } = {}) {
    const n = state.answer.length;
    const value = String(guess ?? '').trim().toLocaleUpperCase('tr-TR');
    if (value.length !== n || !LETTERS.test(value)) throw ValidationError(`${n} harfli bir kelime yaz.`);
    if (state.guesses.some((g) => g.word === value)) throw ValidationError('Bu kelime daha önce denendi.');
    const next = { ...state, guesses: [...state.guesses, { seat, word: value, marks: compare(value, state.answer) }] };
    if (value === state.answer) return { state: next, done: true, winner: seat, reason: 'Kelime bulundu' };
    if (next.guesses.length >= maxOf(state)) return { state: next, done: true, winner: null, reason: 'Tahmin hakkı bitti' };
    return { state: next, next: 1 - seat };
  },

  view: (state, seat, { active }) => ({
    length: state.answer.length,
    guesses: state.guesses.map((g) => ({ word: g.word, marks: g.marks, mine: g.seat === seat })),
    left: maxOf(state) - state.guesses.length,
    answer: active ? null : state.answer,
  }),
};
