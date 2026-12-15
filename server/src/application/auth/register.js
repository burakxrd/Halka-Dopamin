import { User } from '../../domain/User.js';

// Kayit cevabi en erken bu kadar surede doner: hesap acmak (yazma) ile mevcut hesaba bakmak arasindaki
// sure farki e-postanin kayitli olup olmadigini ele vermesin. Kod e-postasi arka planda gider.
export const REGISTER_MIN_MS = 1500; // Tokyo veritabaniyla yeni hesap yolu (~3 sorgu + ozet) bunun altinda kalir

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const UNIQUE_VIOLATION = '23505'; // Postgres: ayni e-postayla ayni anda gelen ikinci kayit

/**
 * Kayit oturum vermez; giristeki gibi ikinci adim bileti doner, oturum e-postaya gelen kodla acilir.
 * - Yeni e-posta: hesap acilir, kod gider.
 * - Kayitli e-posta + ayni sifre: yarida kalan kayit ya da unutulan hesap; giris gibi kod gider.
 * - Kayitli e-posta + baska sifre: sahte bilet, e-posta gitmez. Cevap digerleriyle ayni.
 */
export const makeRegister = ({ users, hasher, twoFactor, registerMinMs = REGISTER_MIN_MS, sleep = wait, now = Date.now }) => {
  const dummy = hasher.hash('halka-sahte-sifre-ozeti'); // login.js ile ayni: hesap yokken de ayni pahali karsilastirma

  return async ({ name, email, password }) => {
    // Gecersiz girdi hemen doner: yalnizca girdiye bakar, hesap hakkinda bir sey soylemez
    const data = { name: User.validateName(name), email: User.normalizeEmail(email) };
    const plain = User.validatePassword(password);
    const started = now();

    try {
      const existing = await users.findByEmail(data.email);
      if (!existing) {
        let user;
        try {
          user = await users.create({ ...data, passwordHash: await hasher.hash(plain) });
        } catch (err) {
          // Yarista ikinci istek 409 alirsa "bu adres kayitli" anlasilir: kayitli adresle ayni cevabi ver
          if (err?.code === UNIQUE_VIOLATION) return twoFactor.decoy(data.email);
          throw err;
        }
        return twoFactor.beginSignup(user);
      }
      const match = await hasher.compare(plain, existing.passwordHash ?? (await dummy));
      if (match && existing.passwordHash) return twoFactor.beginSignup(existing);
      return twoFactor.decoy(data.email);
    } finally {
      const left = registerMinMs - (now() - started);
      if (left > 0) await sleep(left);
    }
  };
};
