import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRegister } from '../src/application/auth/register.js';
import { makeLogin } from '../src/application/auth/login.js';
import { makeRequestPasswordReset, makeResetPassword } from '../src/application/auth/passwordReset.js';
import { makeAppleSignIn } from '../src/application/auth/appleSignIn.js';
import { makeHabitUseCases } from '../src/application/habits/habitUseCases.js';
import { makeProfileUseCases } from '../src/application/profile/profileUseCases.js';
import { DomainError } from '../src/domain/errors.js';
import { addDays, todayIn } from '../src/domain/dates.js';
import { TZ, fakeHasher, fakeTokens, makeEmailCodes, makeHabits, makeMailer, makePrefs, makeResets, makeUsers, signIn, withTwoFactor } from './fakes.js';

const code = (c) => (err) => err instanceof DomainError && err.code === c;

function authDeps() {
  return withTwoFactor({ users: makeUsers(), resets: makeResets(), emailCodes: makeEmailCodes(), mailer: makeMailer(), hasher: fakeHasher, tokens: fakeTokens, appUrl: 'http://app' });
}

test('kayit + giris', async () => {
  const d = authDeps();
  const register = makeRegister(d);
  const login = makeLogin(d);

  const r = await register({ name: 'Ayşe', email: 'Ayse@Ornek.com', password: 'gizli-sifre' });
  assert.equal(r.user.email, 'ayse@ornek.com');
  assert.equal(r.token, `token:${r.user.id}:0`);
  assert.ok(!('passwordHash' in r.user));

  await assert.rejects(register({ name: 'B', email: 'ayse@ornek.com', password: 'gizli-sifre' }), code('CONFLICT'));
  await assert.rejects(register({ name: 'B', email: 'b@ornek.com', password: 'kisa' }), code('VALIDATION'));

  assert.equal((await signIn(d, 'AYSE@ornek.com', 'gizli-sifre')).user.id, r.user.id);
  await assert.rejects(login({ email: 'ayse@ornek.com', password: 'yanlis-sifre' }), code('UNAUTHORIZED'));
  await assert.rejects(login({ email: 'yok@ornek.com', password: 'gizli-sifre' }), code('UNAUTHORIZED'));
});

test('sifre sifirlama: tek kullanimlik baglanti, hesap varligini sizdirmaz', async () => {
  const d = authDeps();
  await makeRegister(d)({ name: 'Ali', email: 'ali@ornek.com', password: 'eski-sifre1' });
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

test('Apple ile giris: yapilandirma yoksa, dogrulama basarisizsa, e-postayla esleme', async () => {
  const d = authDeps();
  await assert.rejects(makeAppleSignIn({ ...d, apple: { enabled: false } })({}), code('VALIDATION'));

  const failing = { enabled: true, verify: async () => Promise.reject(new Error('x')) };
  await assert.rejects(makeAppleSignIn({ ...d, apple: failing })({ idToken: 'a', nonce: 'b' }), code('UNAUTHORIZED'));

  const existing = (await makeRegister(d)({ name: 'Can', email: 'can@ornek.com', password: 'gizli-sifre' })).user;
  const apple = { enabled: true, verify: async () => ({ sub: 'apple-1', email: 'can@ornek.com' }) };
  const r = await makeAppleSignIn({ ...d, apple })({ idToken: 'a', nonce: 'b' });
  assert.equal(r.user.id, existing.id); // ayni hesaba baglandi
  assert.equal(d.users.rows.get(existing.id).appleSub, 'apple-1');

  const fresh = { enabled: true, verify: async () => ({ sub: 'apple-2', email: 'yeni@ornek.com' }) };
  const n = await makeAppleSignIn({ ...d, apple: fresh })({ idToken: 'a', nonce: 'b', name: 'Yeni Kişi' });
  assert.equal(n.user.name, 'Yeni Kişi');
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
  assert.equal(week.length, 5);
  assert.deepEqual(week.map((w) => w.editable), [false, true, true, false, false]);

  const detail = await uc.detail(user, id);
  assert.equal(detail.current, 2);
  assert.equal(detail.miniCount >= 0, true);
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

test('seri kirildi: ayda bir kez kurtarma', async () => {
  const { uc, habits, user, today } = habitSetup();
  const { id } = await uc.create(user, { name: 'Su' });
  habits.habits[0].createdDay = addDays(today, -5);
  await uc.setLog(user, id, { day: addDays(today, -2), status: 'done', value: 1 });

  const s = await uc.streakStatus(user);
  assert.equal(s.broken, true);
  assert.equal(s.previous, 1);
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
  assert.equal(p.notifMorning, true);
  await assert.rejects(uc.updatePrefs(user, { showCraving: 1 }), code('VALIDATION'));
});

test('profil: sifre degistirme ve silinmis hesap', async () => {
  const users = makeUsers();
  const d = { users, hasher: fakeHasher, tokens: fakeTokens };
  const { user } = await makeRegister(d)({ name: 'Ece', email: 'ece@ornek.com', password: 'gizli-sifre' });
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
