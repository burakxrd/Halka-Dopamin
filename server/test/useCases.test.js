import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLogin } from '../src/application/auth/login.js';
import { makeRequestPasswordReset, makeResetPassword } from '../src/application/auth/passwordReset.js';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { DomainError } from '../src/domain/errors.js';
import { HABIT_TOTAL_LIMIT } from '../src/domain/Habit.js';
import { addDays, todayIn } from '../src/domain/dates.js';
import { TZ, fakeHasher, fakeTokens, makeEmailCodes, makeHabits, makeMailer, makePrefs, makeResets, makeUsers, signIn, withTwoFactor, signUp } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;

function authDeps() {
  return withTwoFactor({ users: makeUsers(), resets: makeResets(), emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' });
}

test('kayit + giris', async () => {
  const d = authDeps();
  const login = makeLogin(d);

  // Kaydin kendi kurallari register.test.js'te
  const r = await signUp(d, { name: 'Ayşe', email: 'Ayse@Ornek.com', password: 'gizli-sifre' });
  assert.equal(r.user.email, 'ayse@ornek.com');
  assert.equal(r.token, `token:${r.user.id}:0`);
  assert.ok(!('passwordHash' in r.user));

  assert.equal((await signIn(d, 'AYSE@ornek.com', 'gizli-sifre')).user.id, r.user.id);
  await assert.rejects(login({ email: 'ayse@ornek.com', password: 'yanlis-sifre' }), code('UNAUTHORIZED'));
  await assert.rejects(login({ email: 'yok@ornek.com', password: 'gizli-sifre' }), code('UNAUTHORIZED'));
});

test('sifre sifirlama: tek kullanimlik baglanti, hesap varligini sizdirmaz', async () => {
  const d = authDeps();
  await signUp(d, { name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
  const request = makeRequestPasswordReset(d);
  const reset = makeResetPassword(d);

  await request({ email: 'yok@ornek.com' }); // hata vermez, mail gitmez
  assert.equal(d.mailer.sent.length, 0);

  await request({ email: 'ali@ornek.com' });
  assert.equal(d.mailer.sent.length, 1);
  const token = new URL(d.mailer.sent[0].link).searchParams.get('token');
  assert.ok(d.mailer.sent[0].link.startsWith('http://app/sifre-yenile?token='));

  await reset({ token, password: 'yeni-sifre1' });
  await assert.rejects(reset({ token, password: 'yeni-sifre2' }), code('VALIDATION')); // ikinci kez olmaz
  await signIn(d, 'ali@ornek.com', 'yeni-sifre1');
});

function habitSetup() {
  const habits = makeHabits();
  const prefs = makePrefs();
  return { habits, prefs, uc: makeHabitUseCases({ habits, prefs, timezone: TZ }), user: 'u1', today: todayIn(TZ) };
}

test('aliskanliklar: varsayilan kategoriler bir kez eklenir', async () => {
  const { uc, user } = habitSetup();
  const first = await uc.categories(user);
  assert.equal(first.length, 5);
  assert.equal((await uc.categories(user)).length, 5);
});

test('kategori silme: aliskanliklar kalir, baskasininki silinmez, ikinci istek 404', async () => {
  const { uc, user } = habitSetup();
  const c = await uc.createCategory(user, { name: 'Spor' });
  const { id } = await uc.create(user, { name: 'Koşu', categoryId: c.id });
  await assert.rejects(uc.removeCategory('u2', c.id), code('NOT_FOUND'));
  await uc.removeCategory(user, c.id);
  const { habits, categories } = await uc.list(user);
  assert.ok(!categories.some((x) => x.id === c.id));
  assert.equal(habits.find((h) => h.id === id).categoryId, null);
  await assert.rejects(uc.removeCategory(user, c.id), code('NOT_FOUND'));
});

test('kategori silme: hepsi silinince varsayilanlar geri gelmez', async () => {
  const { uc, habits, user } = habitSetup();
  const c = await habits.createCategory(user, 'Eski'); // varsayilanlar eklenmeden once acilmis hesap
  await uc.removeCategory(user, c.id);
  assert.deepEqual(await uc.categories(user), []);
});

test('aliskanliklar: olustur, isaretle, bugun ekrani ve seri', async () => {
  const { uc, habits, user, today } = habitSetup();
  const { id } = await uc.create(user, { name: 'Kitap', measure: 'count', target: 10, unit: 'sayfa' });
  // Seri hesabi icin aliskanligi 3 gun once eklenmis say
  habits.habits[0].createdDay = addDays(today, -3);

  let t = await uc.today(user);
  assert.equal(t.habits.length, 1);
  assert.equal(t.habits[0].log, null);
  assert.ok(!('createdDay' in t.habits[0]));

  await uc.setLog(user, id, { day: addDays(today, -1), value: 10, status: 'done' });
  await uc.setLog(user, id, { day: addDays(today, -2), value: 3, status: 'mini' });
  await uc.setLog(user, id, { value: 4 });

  t = await uc.today(user);
  assert.equal(t.habits[0].log.value, 4);
  assert.equal(t.habits[0].streak, 2); // bugun bitmedi, dun + onceki gun
  assert.equal(t.streak, 2);

  // 2 gunden eski ve gelecek gun duzenlenemez
  await assert.rejects(uc.setLog(user, id, { day: addDays(today, -3), value: 1 }), code('VALIDATION'));
  await assert.rejects(uc.setLog(user, id, { day: addDays(today, 1), value: 1 }), code('VALIDATION'));
  await assert.rejects(uc.setLog(user, 'baska-id', { value: 1 }), code('VALIDATION'));

  const week = await uc.week(user);
  assert.equal(week.length, 7);
  assert.deepEqual(week.map((w) => w.editable), [false, true, true, false, false, false, false]);

  const detail = await uc.detail(user, id);
  assert.equal(detail.current, 2);
  assert.equal(detail.miniCount >= 0, true);
});

test('hedefi asma kapaliysa kayit hedefte durur (sunucu uygular)', async () => {
  const { uc, user } = habitSetup();
  const { id } = await uc.create(user, { name: 'Su', measure: 'count', target: 8, unit: 'bardak', allowOver: false });
  const log = await uc.setLog(user, id, { value: 12, status: 'done' });
  assert.equal(log.value, 8);
  const open = await uc.create(user, { name: 'Sinav', measure: 'count', target: 8, unit: 'kez' });
  assert.equal((await uc.setLog(user, open.id, { value: 12, status: 'done' })).value, 12); // acikken sayim surer
  assert.equal((await uc.setLog(user, open.id, { value: 12, status: 'done' })).value, 12); // tekrar eden istek ayni sonuc
});

test('aliskanliklar: baskasinin kategorisine eklenemez, arsiv ve silme', async () => {
  const { uc, user } = habitSetup();
  const other = await uc.createCategory('u2', { name: 'Gizli' });
  await assert.rejects(uc.create(user, { name: 'X', categoryId: other.id }), code('VALIDATION'));

  const { id } = await uc.create(user, { name: 'Yürüyüş' });
  await uc.archive(user, id);
  assert.equal((await uc.list(user)).habits.length, 0);
  assert.equal((await uc.archived(user)).length, 1);
  await assert.rejects(uc.setLog(user, id, { value: 1, status: 'done' }), code('VALIDATION')); // arsivde isaretlenmez
  await uc.restore(user, id);
  await uc.remove(user, id);
  await assert.rejects(uc.remove(user, id), code('VALIDATION'));
  await assert.rejects(uc.remove('u2', id), code('VALIDATION'));
});

test('aliskanliklar: toplu silme yalnizca kullanicinin kendi aliskanliklarini siler', async () => {
  const { uc, user } = habitSetup();
  const a = await uc.create(user, { name: 'Su' });
  const b = await uc.create(user, { name: 'Esneme' });
  await uc.archive(user, b.id);
  const theirs = await uc.create('u2', { name: 'Kitap' });

  // Baskasinin kimligi listede olsa da ona dokunulmaz; tekrarlanan kimlik bir kez sayilir
  const r = await uc.removeMany(user, { ids: [a.id, b.id, b.id, theirs.id] });
  assert.equal(r.removed, 2);
  assert.equal((await uc.list(user)).habits.length, 0);
  assert.equal((await uc.archived(user)).length, 0);
  assert.equal((await uc.list('u2')).habits.length, 1);

  // Ayni istek tekrar gelirse hata vermez, hicbir sey silinmez
  assert.equal((await uc.removeMany(user, { ids: [a.id, b.id] })).removed, 0);
});

test('aliskanliklar: toplu silme listesi bos ya da sinirin ustundeyse reddedilir', async () => {
  const { uc, user } = habitSetup();
  await assert.rejects(uc.removeMany(user, {}), code('VALIDATION'));
  await assert.rejects(uc.removeMany(user, { ids: [] }), code('VALIDATION'));
  await assert.rejects(uc.removeMany(user, { ids: [1, 2] }), code('VALIDATION'));
  const ids = (n) => Array.from({ length: n }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`);
  assert.equal((await uc.removeMany(user, { ids: ids(HABIT_TOTAL_LIMIT) })).removed, 0); // N: kabul
  await assert.rejects(uc.removeMany(user, { ids: ids(HABIT_TOTAL_LIMIT + 1) }), code('VALIDATION')); // N+1: red
});

test('aliskanliklar: toplu ekleme kategoriyi adla olusturur', async () => {
  const { uc, user } = habitSetup();
  const { ids } = await uc.createMany(user, { items: [{ name: 'Su', categoryName: 'Yeni Grup' }, { name: 'Esneme', categoryName: 'Yeni Grup' }] });
  assert.equal(ids.length, 2);
  const { habits, categories } = await uc.list(user);
  const g = categories.find((c) => c.name === 'Yeni Grup');
  assert.ok(g);
  assert.ok(habits.every((h) => h.categoryId === g.id));
  await assert.rejects(uc.createMany(user, { items: [] }), code('VALIDATION'));
});

test('detay takvimi: planda olmayan, eklenmeden onceki ve bitmemis gun "yapilmadi" sayilmaz', async () => {
  const { uc, habits, user, today } = habitSetup();
  const day = addDays(today, -40);
  const { id } = await uc.create(user, { name: 'Su', frequency: 'days', freqDays: [0] }); // yalnizca pazartesi
  habits.habits[0].createdDay = day;
  const { days } = await uc.detail(user, id, day.slice(0, 7));
  for (const d of days) {
    const planned = d.day >= day && new Date(`${d.day}T00:00:00Z`).getUTCDay() === 1;
    assert.equal(d.status, d.day > today ? 'future' : planned ? 'none' : 'off', d.day);
  }
  habits.habits[0].frequency = 'daily';
  const now = await uc.detail(user, id);
  assert.equal(now.days.find((d) => d.day === today).status, 'off');
});

test('seri kirildi: ayda bir kez kurtarma', async () => {
  const { uc, habits, user, today } = habitSetup();
  const { id } = await uc.create(user, { name: 'Su' });
  habits.habits[0].createdDay = addDays(today, -5);
  await uc.setLog(user, id, { day: addDays(today, -2), status: 'done', value: 1 });

  const s = await uc.streakStatus(user);
  assert.equal(s.broken, true);
  assert.equal(s.previous, 1);
  assert.equal(s.yesterday, addDays(today, -1));
  // Kurtarma hakki, bu ay daha once kullanilmadiysa vardir
  if (s.canRepair) {
    assert.deepEqual(await uc.repairYesterday(user), { streak: 2 });
    assert.equal((await uc.streakStatus(user)).broken, false);
  }
  await assert.rejects(uc.repairYesterday(user), code('VALIDATION'));
  await assert.rejects(uc.setMissReason(user, { reason: 'bilmem' }), code('VALIDATION'));
  await uc.setMissReason(user, { reason: 'tired' });
});

test('gunu degerlendir: gun icinde degisir, son kayit kalir', async () => {
  const { uc, user } = habitSetup();
  assert.equal((await uc.today(user)).dayNote, null);
  await uc.closeDay(user, { mood: 'flat', intention: ' Kitap ' });
  assert.deepEqual((await uc.today(user)).dayNote, { mood: 'flat', intention: 'Kitap' });
  await uc.closeDay(user, { mood: 'great' }); // gun icinde iyi bir haber
  assert.deepEqual((await uc.today(user)).dayNote, { mood: 'great', intention: null });
  await assert.rejects(uc.closeDay(user, { mood: 'cok-iyi' }), code('VALIDATION'));
});

test('dunku soz: ertesi gun gosterilir ve isaretlenir', async () => {
  const { uc, user, today } = habitSetup();
  assert.equal((await uc.today(user)).promise, null);
  await assert.rejects(uc.setPromiseDone(user, { done: true }), code('VALIDATION')); // dun hedef yazilmadi
  await uc.closeDay(user, { day: addDays(today, -1), intention: '10 sayfa kitap' });
  assert.deepEqual((await uc.today(user)).promise, { text: '10 sayfa kitap', done: false });
  await uc.setPromiseDone(user, { done: true });
  assert.deepEqual((await uc.today(user)).promise, { text: '10 sayfa kitap', done: true });
  await assert.rejects(uc.setPromiseDone(user, { done: 'evet' }), code('VALIDATION'));
});

test('tercihler: dogrulanir ve varsayilanlarla doner', async () => {
  const { uc, user } = habitSetup();
  const p = await uc.updatePrefs(user, { showCraving: false });
  assert.equal(p.showCraving, false);
  assert.equal(p.notifPoke, true); // varsayilan acik bir tur
  assert.equal(p.notifMorning, false); // henuz gonderilmeyen tur varsayilan kapali (UX-702)
  await assert.rejects(uc.updatePrefs(user, { showCraving: 1 }), code('VALIDATION'));
});

test('profil: sifre degistirme ve silinmis hesap', async () => {
  const users = makeUsers();
  const d = withTwoFactor({ users, hasher: fakeHasher, tokens: fakeTokens, emailCodes: makeEmailCodes(), mailer: makeMailer() });
  const { user } = await signUp(d, { name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
  const circles = { membershipOf: async () => null, removeMember: async () => {} };
  const profile = makeProfileUseCases({ users, resets: makeResets(), habits: makeHabits(), circles, hasher: fakeHasher, tokens: fakeTokens, timezone: TZ });

  await assert.rejects(profile.changePassword(user.id, { current: 'yanlis', next: 'yeni-sifre1' }), code('VALIDATION'));
  await profile.changePassword(user.id, { current: 'gizli-sifre', next: 'yeni-sifre1' });
  assert.equal(users.rows.get(user.id).passwordHash, 'hashed:yeni-sifre1');
  assert.equal((await profile.rename(user.id, { name: ' Ece Y ' })).name, 'Ece Y');
  const img = 'data:image/jpeg;base64,' + 'B'.repeat(500);
  assert.equal((await profile.setAvatar(user.id, { image: img })).avatar, img);
  assert.equal((await profile.setAvatar(user.id, { image: null })).avatar, null);

  await assert.rejects(profile.deleteAccount(user.id, {}), code('VALIDATION'));
  await profile.deleteAccount(user.id, { password: 'yeni-sifre1' });
  await assert.rejects(profile.rename(user.id, { name: 'X' }), code('UNAUTHORIZED'));
});

test('aliskanliklar: ayni isimde aktif aliskanlik ikinci kez eklenmez', async () => {
  const { uc, user } = habitSetup();
  const { id } = await uc.create(user, { name: 'Akşam yürüyüşü' });
  await assert.rejects(uc.create(user, { name: '  akşam  YÜRÜYÜŞÜ ' }), code('CONFLICT'));
  await assert.rejects(uc.createMany(user, { items: [{ name: 'Su' }, { name: 'Akşam yürüyüşü' }] }), code('CONFLICT'));
  await assert.rejects(uc.createMany(user, { items: [{ name: 'Su' }, { name: 'su' }] }), code('CONFLICT'));
  assert.equal((await uc.list(user)).habits.length, 1); // hicbiri eklenmedi

  // Arsivdeki ayni isim engel olmaz; ama geri alinirken aktif kopya varsa olmaz
  await uc.archive(user, id);
  const again = await uc.create(user, { name: 'Akşam yürüyüşü' });
  assert.ok(again.id);
  await assert.rejects(uc.restore(user, id), code('CONFLICT'));
});

test('aliskanliklar: duzenlerken baska bir aliskanligin adi verilemez', async () => {
  const { uc, user } = habitSetup();
  const { id } = await uc.create(user, { name: 'Kitap' });
  await uc.create(user, { name: 'Su' });
  await uc.update(user, id, { name: 'Kitap okuma' }); // kendi adini degistirmek serbest
  await assert.rejects(uc.update(user, id, { name: 'su' }), code('CONFLICT'));
});

test('aliskanlik sirasi: ekrandakiler tasinir, digerleri yerinde kalir; yeni eklenen sona gelir', async () => {
  const { uc, user } = habitSetup();
  const ids = [];
  for (const name of ['A', 'B', 'C', 'D']) ids.push((await uc.create(user, { name, icon: 'book' })).id);
  const names = async () => (await uc.list(user)).habits.map((h) => h.name).join('');
  const [a, b, c, d] = ids;
  await uc.reorder(user, { ids: [d, a] }); // ekranda yalnizca A ve D var: B ile C yerinde
  assert.equal(await names(), 'DBCA');
  await uc.reorder(user, { ids: [d, a] }); // tekrarlanan istek sirayi bozmaz
  assert.equal(await names(), 'DBCA');
  await uc.reorder(user, { ids: [a, b, c, d] });
  assert.equal(await names(), 'ABCD');
  await uc.create(user, { name: 'E', icon: 'book' });
  assert.equal(await names(), 'ABCDE');
  await uc.reorder('baskasi', { ids: [d, a] }); // baskasinin aliskanligina dokunamaz
  assert.equal(await names(), 'ABCDE');
  for (const bad of [undefined, [], ['x'], [a, a], 'abc']) await assert.rejects(uc.reorder(user, { ids: bad }), (e) => e.code === 'VALIDATION');
});

// Bugun: seri gecmisi aliskanlik listesini beklemeden istenir (tek tur veritabani beklemesi)
test('bugun: basari gecmisi aliskanlik listesiyle ayni anda istenir', async () => {
  const { habits, uc, user } = habitSetup();
  const list = habits.list;
  let release;
  const gate = new Promise((r) => (release = r));
  habits.list = async (...a) => {
    await gate;
    return list.apply(habits, a);
  };
  let historyAsked = false;
  const successLogs = habits.successLogs;
  habits.successLogs = (...a) => {
    historyAsked = true;
    return successLogs.apply(habits, a);
  };
  const pending = uc.today(user);
  await new Promise((r) => setImmediate(r));
  assert.equal(historyAsked, true);
  release();
  assert.equal((await pending).habits.length, 0);
});

test('veri indirme: odemeler, odak testleri, tercihler (sigarasiz sayac), paketler, gruplar ve paylasimlar da gelir', async () => {
  const users = makeUsers();
  const u = await users.create({ name: 'Ece', email: 'ece@ornek.com', passwordHash: 'gizli-ozet' });
  const none = async () => [];
  const quit = { at: '2026-01-01T10:00:00Z', price: 100, perDay: 10 };
  const profile = makeProfileUseCases({
    users,
    habits: makeHabits(),
    cravings: { listAll: none },
    focus: { listAll: none },
    reminders: { list: none },
    payments: { list: async () => [{ id: 'p1', userId: u.id, name: 'Kira', amount: 5000, day: 1 }] },
    focusTests: { listAll: async () => [{ day: '2026-01-04', score: 80 }], getBaseline: async () => null },
    prefs: { get: async () => ({ quit }) },
    packages: { get: async () => [{ pkg: 'classroom', expiresAt: null }] },
    circles: { groupsOf: async () => [{ id: 'c1', name: 'Ev', members: [{ userId: 'x', name: 'Baska Kisi' }] }] },
    classes: { listFor: async () => [{ id: 'k1', name: '9-A', type: 'class', role: 'student', code: 'GRP-GIZLI1' }] },
    activities: { reportsOf: async () => [{ project: 'Harita', note: 'Taslak' }] },
    safety: { listBlocked: async () => [{ userId: 'y', name: 'Engelli Kisi' }] },
    timezone: TZ,
  });
  const d = await profile.exportData(u.id);
  assert.deepEqual(d.payments, [{ name: 'Kira', amount: 5000, day: 1 }]);
  assert.equal(d.focusTests.length, 1);
  assert.deepEqual(d.preferences.quit, quit);
  assert.equal(d.packages[0].pkg, 'classroom');
  assert.deepEqual(d.groups, [{ name: 'Ev', type: 'friends' }, { name: '9-A', type: 'class', role: 'student' }]);
  assert.equal(d.posts[0].note, 'Taslak');
  assert.equal(d.blockedPeople, 1);
  assert.doesNotMatch(JSON.stringify(d), /Baska Kisi|Engelli Kisi|GRP-|gizli-ozet/); // baskasinin adi, kod ve sifre ozeti yok
});
