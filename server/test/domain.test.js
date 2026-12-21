import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { addDays, daysInMonth, diffDays, isDay, monthStart, todayIn, weekday, weekStart } from '../src/domain/dates.js';
import { Habit, longestRun, overallStreak } from '../src/domain/Habit.js';
import { Prefs, PREF_DEFAULTS, TIP_IDS } from '../src/domain/Prefs.js';
import { Circle } from '../src/domain/Circle.js';
import { Craving } from '../src/domain/Craving.js';
import { FocusSession } from '../src/domain/FocusSession.js';
import { User } from '../src/domain/User.js';
import { EMAIL_CODE_PURPOSES } from '../src/domain/EmailCode.js';
import { DomainError } from '../src/domain/errors.js';

const rejects = (fn) => assert.throws(fn, DomainError);

test('dates: gun aritmetigi ve hafta/ay baslangici', () => {
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29'); // artik yil
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(diffDays('2026-03-01', '2026-02-27'), 2);
  assert.equal(weekday('2026-11-30'), 0); // pazartesi
  assert.equal(weekday('2026-12-06'), 6); // pazar
  assert.equal(weekStart('2026-12-03'), '2026-11-30');
  assert.equal(monthStart('2026-11-30'), '2026-11-01');
  assert.equal(daysInMonth('2026-02'), 28);
  assert.equal(daysInMonth('2024-02'), 29);
  assert.ok(isDay('2026-11-30'));
  assert.ok(!isDay('2026-13-01'));
  assert.ok(!isDay('30.11.2026'));
  assert.ok(!isDay(undefined));
  // UTC 22:30 Istanbul'da ertesi gun
  assert.equal(todayIn('Europe/Istanbul', new Date('2026-11-30T22:30:00Z')), '2026-12-01');
});

test('Habit.validate: varsayilanlar ve kurallar', () => {
  const h = Habit.validate({ name: '  Kitap oku ' });
  assert.equal(h.name, 'Kitap oku');
  assert.equal(h.measure, 'check');
  assert.equal(h.target, null);
  assert.equal(h.frequency, 'daily');
  assert.equal(h.color, '#8b5cf6');

  const c = Habit.validate({ name: 'Su', measure: 'count', target: 8, unit: 'bardak', frequency: 'days', freqDays: [4, 0, 0, 9] });
  assert.equal(c.target, 8);
  assert.deepEqual(c.freqDays, [0, 4]);

  rejects(() => Habit.validate({ name: '' }));
  rejects(() => Habit.validate({ name: 'x', measure: 'count', target: 0 }));
  rejects(() => Habit.validate({ name: 'x', frequency: 'days', freqDays: [] }));
  rejects(() => Habit.validate({ name: 'x', frequency: 'weekly', freqCount: 8 }));
  rejects(() => Habit.validate({ name: 'x', reminderTime: '25:00' }));
  rejects(() => Habit.validate({ name: 'x', icon: 'yok' }));
  rejects(() => Habit.validateLog({ value: -1 }));
  rejects(() => Habit.validateLog({ status: 'bitti' }));
});

test('Habit.isDue: siklik turleri', () => {
  const base = { createdDay: '2026-11-01' };
  const none = new Set();
  assert.equal(Habit.isDue({ ...base, frequency: 'daily' }, '2026-10-31', none), false); // eklenmeden once
  assert.equal(Habit.isDue({ ...base, frequency: 'daily' }, '2026-11-02', none), true);
  assert.equal(Habit.isDue({ ...base, frequency: 'days', freqDays: [0] }, '2026-11-30', none), true);
  assert.equal(Habit.isDue({ ...base, frequency: 'days', freqDays: [0] }, '2026-12-01', none), false);

  // Haftada 2: iki basari sonrasi gizlenir, basarili gun ise gorunur kalir
  const weekly = { ...base, frequency: 'weekly', freqCount: 2 };
  const s = new Set(['2026-11-30', '2026-12-01']);
  assert.equal(Habit.isDue(weekly, '2026-12-01', s), true);
  assert.equal(Habit.isDue(weekly, '2026-12-02', s), false);
  assert.equal(Habit.isDue(weekly, '2026-12-07', s), true); // yeni hafta

  // 3 gunde bir
  const interval = { ...base, frequency: 'interval', freqCount: 3 };
  const i = new Set(['2026-11-10']);
  assert.equal(Habit.isDue(interval, '2026-11-11', i), false);
  assert.equal(Habit.isDue(interval, '2026-11-12', i), false);
  assert.equal(Habit.isDue(interval, '2026-11-13', i), true);
});

test('Habit.streaks: bugun bos olsa da seri bozulmaz', () => {
  const h = { createdDay: '2026-11-01', frequency: 'daily' };
  const s = new Set(['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23']);
  assert.deepEqual(Habit.streaks(h, s, '2026-11-30'), { current: 3, longest: 4 });
  assert.deepEqual(Habit.streaks({ ...h, frequency: 'weekly' }, s, '2026-11-30'), { current: null, longest: null });

  // Yalnizca pazartesi: aradaki gunler seriyi bozmaz
  const mondays = { createdDay: '2026-11-01', frequency: 'days', freqDays: [0] };
  assert.equal(Habit.streaks(mondays, new Set(['2026-11-16', '2026-11-23', '2026-11-30']), '2026-11-30').current, 3);
});

test('overallStreak ve longestRun', () => {
  const days = new Set(['2026-11-28', '2026-11-29']);
  assert.equal(overallStreak(days, '2026-11-30'), 2); // bugun henuz yok, dunden say
  days.add('2026-11-30');
  assert.equal(overallStreak(days, '2026-11-30'), 3);
  assert.equal(overallStreak(new Set(['2026-11-27']), '2026-11-30'), 0);
  assert.equal(longestRun(new Set(['2026-01-01', '2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07'])), 3);
  assert.equal(longestRun(new Set()), 0);
});

// Henuz gonderilmeyen bildirim turleri varsayilan kapali: yayina ciktiklari gun ekrani hic gormemis
// herkese birden bildirim gelmesin (UI-18, UX-702). Bilerek acmis olanin secimi korunur.
test('Prefs: yakinda gelecek bildirimler varsayilan kapali', () => {
  const p = Prefs.withDefaults({});
  assert.equal(p.notifMorning, false);
  assert.equal(p.notifStreak, false);
  assert.equal(p.notifEvening, false);
  assert.equal(Prefs.withDefaults({ notifStreak: true }).notifStreak, true);
});

test('Prefs: varsayilanlar ve yama dogrulama', () => {
  const p = Prefs.withDefaults({ showCraving: false, gizli: 1 });
  assert.equal(p.showCraving, false);
  assert.equal(p.notifMorning, PREF_DEFAULTS.notifMorning);
  assert.ok(!('gizli' in p));
  assert.deepEqual(Prefs.validatePatch({ pauseWait: 10, hardHour: 'night' }), { pauseWait: 10, hardHour: 'night' });
  // Her bildirimin kendi izni var; eski ortak ayari kapatan kisi yenileri tek tek acana kadar bildirim almaz
  assert.equal(Prefs.withDefaults({}).notifPoke, true);
  const eski = Prefs.withDefaults({ notifCircle: false, notifPoke: true });
  assert.deepEqual([eski.notifPoke, eski.notifProject, eski.notifAssigned, eski.notifSubmission, eski.notifHomework, eski.notifReminder], [true, false, false, false, false, true]);
  rejects(() => Prefs.validatePatch({ bilinmeyen: true }));
  rejects(() => Prefs.validatePatch({ showCraving: 'evet' }));
  rejects(() => Prefs.validatePatch({ pauseWait: 7 }));
  rejects(() => Prefs.validatePatch({ programDone: 22 }));
});

test('Circle: davet kodu ve durum etiketi', () => {
  // 6 karakter (~887 milyon olasilik): tahminle yabanci gruba girilemesin
  assert.match(Circle.newInviteCode(), /^HLK-[A-HJ-KMNP-Z2-9]{6}$/);
  assert.equal(Circle.normalizeCode('hlk-ab2cd3'), 'HLK-AB2CD3');
  assert.equal(Circle.normalizeCode('ab2cd3'), 'HLK-AB2CD3');
  assert.equal(Circle.normalizeCode('HLK-AB2C'), null); // eski 4 karakterli kodlar gecersiz
  assert.equal(Circle.normalizeCode('HLK-ABC'), null);
  assert.equal(Circle.normalizeCode(null), null);

  const d = (done, total) => ({ done, total });
  assert.equal(Circle.status({ paused: true, days: [] }).kind, 'paused');
  assert.equal(Circle.status({ hardMoment: true, days: [] }).kind, 'hard');
  assert.equal(Circle.status({ days: [d(1, 3), d(0, 3), d(0, 3)] }).label, '2 gündür zorlanıyor');
  assert.equal(Circle.status({ days: [d(0, 3), d(3, 3)] }).kind, 'quiet');
  assert.equal(Circle.status({ days: [d(2, 3), d(3, 3)] }).kind, 'good');
});

test('Craving ve FocusSession dogrulama', () => {
  assert.deepEqual(Craving.validate({ type: 'social', outcome: 'passed' }), { type: 'social', outcome: 'passed', alternative: null, notifyCircle: false });
  rejects(() => Craving.validate({ type: 'x', outcome: 'passed' }));
  rejects(() => Craving.validateNote('a'.repeat(201)));
  assert.equal(Craving.passRate({ total: 4, passed: 3 }), 75);
  assert.equal(Craving.passRate({ total: 0, passed: 0 }), null);

  const ok = FocusSession.validate({ task: ' Rapor ', plannedMinutes: 25, actualMinutes: 20, startedAt: new Date(Date.now() - 20 * 60_000).toISOString() });
  assert.equal(ok.task, 'Rapor');
  rejects(() => FocusSession.validate({ plannedMinutes: 30, actualMinutes: 20, startedAt: new Date() }));
  rejects(() => FocusSession.validate({ plannedMinutes: 25, actualMinutes: 0, startedAt: new Date() }));
  rejects(() => FocusSession.validate({ plannedMinutes: 25, actualMinutes: 5, startedAt: new Date(Date.now() + 3_600_000) }));
  rejects(() => FocusSession.validate({ plannedMinutes: 25, actualMinutes: 5, startedAt: 'dun' }));
});

test('User dogrulama', () => {
  assert.equal(User.normalizeEmail('  Ali@Ornek.COM '), 'ali@ornek.com');
  rejects(() => User.normalizeEmail('ali@'));
  rejects(() => User.validateName('   '));
  rejects(() => User.validatePassword('1234567'));
  const u = new User({ id: '1', name: 'A', email: 'a@b.co', passwordHash: 'gizli' });
  assert.ok(!('passwordHash' in u.toPublic()));
});

test('Prefs: gorulen ipuclari (tipsSeen)', () => {
  assert.deepEqual(Prefs.withDefaults({}).tipsSeen, []);
  assert.deepEqual(Prefs.validatePatch({ tipsSeen: [...TIP_IDS] }).tipsSeen, [...TIP_IDS]); // hepsi gorulmus olabilir
  rejects(() => Prefs.validatePatch({ tipsSeen: ['bilinmeyen'] }));
  rejects(() => Prefs.validatePatch({ tipsSeen: [TIP_IDS[0], TIP_IDS[0]] })); // tekrar yok: liste sinirsiz buyumez
  rejects(() => Prefs.validatePatch({ tipsSeen: null }));
  rejects(() => Prefs.validatePatch({ tipsSeen: { 0: TIP_IDS[0] } }));
});

test('Prefs: Bugun duzeni (todayLayout)', () => {
  assert.equal(PREF_DEFAULTS.todayLayout, null); // null: duzenlenmemis, klasik gorunum
  assert.deepEqual(Prefs.validatePatch({ todayLayout: [] }), { todayLayout: [] });
  assert.deepEqual(Prefs.validatePatch({ todayLayout: ['habits', 'ring'] }), { todayLayout: ['habits', 'ring'] });
  assert.deepEqual(Prefs.validatePatch({ todayLayout: null }), { todayLayout: null });
  rejects(() => Prefs.validatePatch({ todayLayout: ['bilinmeyen'] }));
  rejects(() => Prefs.validatePatch({ todayLayout: ['ring', 'ring'] }));
  rejects(() => Prefs.validatePatch({ todayLayout: { ring: 1 } }));
  rejects(() => Prefs.validatePatch({ todayLayout: 'ring' }));
  // Cam Bugun panosunun yeni kutulari
  const yeni = ['streak', 'next', 'breath', 'heatmap', 'quote'];
  assert.deepEqual(Prefs.validatePatch({ todayLayout: yeni }), { todayLayout: yeni });
  // Ortak projeler tek tek eklenir: project:<proje kimligi>
  const proje = 'project:1e7c27da-3756-437e-ad23-f255904b6272';
  const duzen = { todayLayout: ['ring', proje], todaySizes: { [proje]: 'wide' } };
  assert.deepEqual(Prefs.validatePatch(duzen), duzen);
  rejects(() => Prefs.validatePatch({ todayLayout: [proje, proje] }));
  rejects(() => Prefs.validatePatch({ todayLayout: ['project:1'] }));
  // Gruplar da tek tek eklenir: group:<grup kimligi>
  const grup = proje.replace('project:', 'group:');
  assert.deepEqual(Prefs.validatePatch({ todayLayout: ['ring', grup] }).todayLayout, ['ring', grup]);
  rejects(() => Prefs.validatePatch({ todayLayout: ['group:1'] }));
  rejects(() => Prefs.validatePatch({ todayLayout: [`${proje}x`] }));
  rejects(() => Prefs.validatePatch({ todaySizes: { [proje]: 'tall' } }));
  const cok = Array.from({ length: 61 }, (_, i) => `project:1e7c27da-3756-437e-ad23-${String(i).padStart(12, '0')}`);
  rejects(() => Prefs.validatePatch({ todayLayout: cok })); // kayit sinirsiz buyumesin
  rejects(() => Prefs.validatePatch({ todaySizes: Object.fromEntries(cok.map((id) => [id, 'small'])) }));
});

test('Prefs: cam efekti varsayilan kapali, eskiden palet secmis kiside acik', () => {
  assert.equal(Prefs.withDefaults({}).glass, false);
  assert.equal(Prefs.withDefaults(null).glass, false);
  assert.equal(Prefs.withDefaults({ glowPalette: 'ocean' }).glass, true);
  assert.equal(Prefs.withDefaults({ glowPalette: 'ocean', glass: false }).glass, false);
  assert.deepEqual(Prefs.validatePatch({ glass: true }), { glass: true });
  rejects(() => Prefs.validatePatch({ glass: 'on' }));
});

test('kaldirilan modul anahtarlari donmez; oyunlar kapatilabilir', () => {
  const p = Prefs.withDefaults({ modFriends: false, modFocus: false, modGames: false });
  assert.equal('modFriends' in p, false);
  assert.equal('modFocus' in p, false);
  assert.equal(p.modGames, false);
});

test('eski surumun gonderdigi kaldirilan anahtarlar hata vermez, yok sayilir', () => {
  assert.deepEqual(Prefs.validatePatch({ modFriends: false, modDetailed: true, sounds: false }), { sounds: false });
  rejects(() => Prefs.validatePatch({ modBilinmeyen: true }));
});

test('Prefs: arka plan paleti (glowPalette, glowCustom)', () => {
  assert.equal(PREF_DEFAULTS.glowPalette, 'aurora');
  assert.equal(PREF_DEFAULTS.glowCustom, null);
  for (const id of ['aurora', 'sunset', 'forest', 'ocean', 'lavender', 'firefly', 'custom']) {
    assert.deepEqual(Prefs.validatePatch({ glowPalette: id }), { glowPalette: id });
  }
  rejects(() => Prefs.validatePatch({ glowPalette: 'neon' }));
  const ok = { hues: [0, 90, 180, 359], sat: 15, light: 0 };
  assert.deepEqual(Prefs.validatePatch({ glowCustom: ok }), { glowCustom: ok });
  assert.deepEqual(Prefs.validatePatch({ glowCustom: { hues: [1, 2, 3, 4], sat: 100, light: 100 } }).glowCustom.sat, 100);
  assert.deepEqual(Prefs.validatePatch({ glowCustom: null }), { glowCustom: null });
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, hues: [0, 1, 2] } })); // 4 isik
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, hues: [0, 1, 2, 360] } })); // ton 0-359
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, hues: [0, 1, 2, 1.5] } }));
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, sat: 14 } })); // canlilik 15-100
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, sat: 101 } }));
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, light: -1 } })); // parlaklik 0-100 (tema araligi icinde konum)
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, light: 101 } }));
  rejects(() => Prefs.validatePatch({ glowCustom: { ...ok, extra: 1 } }));
  rejects(() => Prefs.validatePatch({ glowCustom: [1, 2, 3, 4] }));
});

test('Prefs: Bugun kutu boyutlari (todaySizes)', () => {
  assert.equal(PREF_DEFAULTS.todaySizes, null); // null: her kutu kendi varsayilan boyutunda
  assert.deepEqual(Prefs.validatePatch({ todaySizes: { ring: 'wide', next: 'small' } }), { todaySizes: { ring: 'wide', next: 'small' } });
  assert.deepEqual(Prefs.validatePatch({ todaySizes: {} }), { todaySizes: {} });
  assert.deepEqual(Prefs.validatePatch({ todaySizes: null }), { todaySizes: null });
  rejects(() => Prefs.validatePatch({ todaySizes: { bilinmeyen: 'wide' } }));
  rejects(() => Prefs.validatePatch({ todaySizes: { ring: 'huge' } }));
  rejects(() => Prefs.validatePatch({ todaySizes: { habits: 'small' } })); // liste her zaman uzun
  rejects(() => Prefs.validatePatch({ todaySizes: ['ring'] }));
  rejects(() => Prefs.validatePatch({ todaySizes: 'wide' }));
});

test('Habit.validate: dokunus basina artis (step)', () => {
  assert.equal(Habit.validate({ name: 'Sinav', measure: 'count', target: 100, step: 10 }).step, 10);
  assert.equal(Habit.validate({ name: 'Sinav', measure: 'count', target: 100 }).step, null); // varsayilan: olcume gore
  assert.equal(Habit.validate({ name: 'Kitap', step: 5 }).step, null); // tek dokunuslu aliskanlikta step yok
  rejects(() => Habit.validate({ name: 'x', measure: 'count', target: 100, step: 0 }));
  rejects(() => Habit.validate({ name: 'x', measure: 'count', target: 100, step: 101 }));
});

test('Habit.validate: hedefi asma (allowOver)', () => {
  assert.equal(Habit.validate({ name: 'Su', measure: 'count', target: 8 }).allowOver, true); // varsayilan: saymaya devam
  assert.equal(Habit.validate({ name: 'Su', measure: 'count', target: 8, allowOver: false }).allowOver, false);
  assert.equal(Habit.validate({ name: 'Kitap', allowOver: false }).allowOver, true); // sayili olmayanda anlamsiz, hep true
  assert.equal(Habit.validate({ name: 'Su', measure: 'count', target: 8, allowOver: 'yok' }).allowOver, true); // yalnizca false kapatir
});

test('Habit.capValue: kapaliysa miktar hedefte durur', () => {
  const h = { kind: 'build', measure: 'count', target: 10, allowOver: false };
  assert.equal(Habit.capValue(h, 9), 9);
  assert.equal(Habit.capValue(h, 10), 10);
  assert.equal(Habit.capValue(h, 11), 10);
  assert.equal(Habit.capValue({ ...h, allowOver: true }, 11), 11);
  assert.equal(Habit.capValue({ ...h, measure: 'max' }, 11), 11); // yalnizca sayili (count / duration) aliskanliklar
});

test('User.validateAvatar: kucuk resim veri adresi', () => {
  const ok = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
  assert.equal(User.validateAvatar(ok), ok);
  assert.equal(User.validateAvatar(null), null);
  rejects(() => User.validateAvatar('data:text/html;base64,AAAA'));
  rejects(() => User.validateAvatar('data:image/png;base64,' + 'A'.repeat(300_000)));
  rejects(() => User.validateAvatar('https://ornek.com/a.jpg'));
});

test('Prefs: hatirlatma notu', () => {
  assert.equal(PREF_DEFAULTS.reminder, '');
  const at = '2026-12-07T08:00:00.000Z';
  assert.deepEqual(Prefs.validatePatch({ reminder: 'Faturayı öde', reminderAt: at, reminderAfter: '' }), { reminder: 'Faturayı öde', reminderAt: at, reminderAfter: '' });
  assert.deepEqual(Prefs.validatePatch({ reminderAfter: '2026-12-08' }), { reminderAfter: '2026-12-08' });
  assert.deepEqual(Prefs.validatePatch({ reminder: '', reminderAt: '' }), { reminder: '', reminderAt: '' }); // kapatildi
  rejects(() => Prefs.validatePatch({ reminder: 'x'.repeat(141) }));
  rejects(() => Prefs.validatePatch({ reminderAt: 'dun' }));
  rejects(() => Prefs.validatePatch({ reminderAfter: 'yarin' }));
  rejects(() => Prefs.validatePatch({ todayLayout: ['reminder', 'reminder'] }));
  assert.deepEqual(Prefs.validatePatch({ todayLayout: ['reminder'] }), { todayLayout: ['reminder'] });
});

// schema.sql her acilista bastan calisir. Ayni kisit once dar, sonra genis kurulursa araya giren bir satir
// (or. 'reset' kodu) ilk kurulumu patlatir, migrate durur ve site acilmaz.
test('schema.sql: her kisit tek kez kurulur, e-posta kodu amaclari domain ile ayni', async () => {
  const sql = await readFile(new URL('../src/infrastructure/db/schema.sql', import.meta.url), 'utf8');
  const names = [...sql.matchAll(/add constraint (\w+)/g)].map((m) => m[1]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  const [, list] = sql.match(/add constraint email_codes_purpose_check\s+check \(purpose in \(([^)]*)\)\)/);
  assert.deepEqual(list.match(/[\w-]+/g), EMAIL_CODE_PURPOSES);
});

test('Prefs: sigarasiz sayac hesapta (quit)', () => {
  assert.equal(Prefs.withDefaults({}).quit, null);
  const ok = { at: '2026-12-01T08:00:00.000Z', price: 100, perDay: 15 };
  assert.deepEqual(Prefs.validatePatch({ quit: ok }), { quit: ok });
  assert.deepEqual(Prefs.validatePatch({ quit: null }), { quit: null });
  // Sinirlar formla ayni: fiyat 0-10.000, gunluk 1-100 tam sayi, tarih gecerli ve gelecekte degil
  assert.deepEqual(Prefs.validatePatch({ quit: { ...ok, price: 10_000, perDay: 100 } }).quit.perDay, 100);
  rejects(() => Prefs.validatePatch({ quit: { ...ok, price: 10_001 } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, perDay: 0 } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, perDay: 101 } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, perDay: 1.5 } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, at: 'dun' } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, at: new Date(Date.now() + 2 * 86_400_000).toISOString() } }));
  rejects(() => Prefs.validatePatch({ quit: { ...ok, extra: 1 } }));
  rejects(() => Prefs.validatePatch({ quit: [] }));
});
