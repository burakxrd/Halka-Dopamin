import { randomUUID } from 'node:crypto';
import { EMAIL_CODE_COOLDOWN_MS } from '../../domain/EmailCode.js';
import { TOTP_MAX_FAILURES, Totp } from '../../domain/Totp.js';
import { ConflictError, TooManyRequestsError, UnauthorizedError, ValidationError } from '../../domain/errors.js';

const TICKET_EXPIRED = 'Giriş adımının süresi doldu. E-posta ve şifrenle yeniden giriş yap.';
const WRONG_EMAIL_CODE = 'Kod hatalı ya da süresi dolmuş. Tekrar dene ya da yeni kod iste.';
const TOTP_UNUSABLE = 'Doğrulama uygulaması kodu şu an kullanılamıyor. Kodu e-postana gönder.';
const RESEND_LATER = 'Şu an yeni kod gönderemiyoruz. Bir dakika sonra tekrar dene; bugün çok kod istediysen yarın dene.';
const TICKET_TTL_MS = 10 * 60 * 1000; // main.js'teki bilet suresiyle ayni

// e-posta adresinin kullaniciya gosterilen hali: b***@g***.com
export const maskEmail = (email) => {
  const [local, domain = ''] = String(email).split('@');
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${local.slice(0, 1)}***@${host.slice(0, 1)}***${tld}`;
};

/**
 * Iki adimli giris. Sifreyle giriste e-posta kodu her zaman calisir; dogrulama uygulamasi (TOTP) isteyene ek yoldur.
 * tickets: sifre dogrulandiktan sonra verilen kisa omurlu bilet. Oturum anahtarindan ayri bir anahtarla imzalanir,
 * bu yuzden oturum yerine gecmez.
 */
export const makeTwoFactor = ({ users, totpState, emailCodeService, tickets, tokens, hasher, secretBox, now = Date.now }) => {
  // Cozulemeyen anahtar (JWT_SECRET degismis) "uygulama yok" sayilir: e-posta kodu calismaya devam eder
  const activeSecret = (state) => (state?.secret ? secretBox.open(state.secret) : null);
  const totpUsable = (state) => Boolean(activeSecret(state)) && state.failures < TOTP_MAX_FAILURES;

  // Kayitli e-postaya baska sifreyle kayit denemesinin sahte biletleri: biletteki kimlik -> son "gonderim" zamani.
  // Tek konteyner, bilet 10 dakika yasar; kayit istegi sinirli oldugu icin harita kucuk kalir.
  const decoys = new Map();
  const pruneDecoys = () => {
    for (const [id, at] of decoys) if (now() - at > TICKET_TTL_MS) decoys.delete(id);
  };

  // Bilet gecerli ve hesabin oturum surumu ayniysa (bu arada sifre degismediyse, cikis yapilmadiysa) kullanici.
  // Sahte bilette { decoy } doner: cevaplar gercek biletle ayni gorunsun.
  const userOfTicket = async (ticket) => {
    const claims = typeof ticket === 'string' ? tickets.verify(ticket) : null;
    if (claims && decoys.has(claims.userId)) return { decoy: claims.userId };
    const user = claims && (await users.findById(claims.userId));
    if (!user || user.tokenVersion !== claims.version) throw UnauthorizedError(TICKET_EXPIRED);
    return { user };
  };

  return {
    // Sifre dogrulandi: oturum degil bilet doner. Uygulamasi yoksa e-posta kodu hemen gider.
    async begin(user) {
      const state = await totpState.get(user.id);
      const totp = totpUsable(state);
      if (!totp) {
        // Gonderilemezse (1 dakika icinde istendi ya da gunluk sinir) onceki kod gecerli; ekranda "yeniden gonder" var
        await emailCodeService.send(user, 'login').catch((err) => console.error('Giris kodu e-postasi:', err.message));
      }
      return {
        twoFactor: {
          ticket: tickets.sign(user.id, user.tokenVersion),
          methods: totp ? ['totp', 'email'] : ['email'],
          email: maskEmail(user.email),
        },
      };
    },

    // Kayit: oturum degil bilet. Yalnizca e-posta yolu; kod arka planda gider ki cevap suresi
    // e-posta servisine bagli olmasin (register.js cevabi sabit surede dondurur).
    beginSignup(user) {
      emailCodeService.send(user, 'login').catch((err) => console.error('Kayit kodu e-postasi:', err.message));
      return { twoFactor: { ticket: tickets.sign(user.id, user.tokenVersion), methods: ['email'], email: maskEmail(user.email) } };
    },

    // Kayitli e-postaya baska sifreyle kayit: gercegiyle ayni gorunen bilet, e-posta gitmez
    decoy(email) {
      pruneDecoys();
      const id = randomUUID();
      decoys.set(id, now());
      return { twoFactor: { ticket: tickets.sign(id, 0), methods: ['email'], email: maskEmail(email) } };
    },

    async sendEmail({ ticket } = {}) {
      const { user, decoy } = await userOfTicket(ticket);
      if (decoy) {
        // Gercek kodun bekleme suresini taklit eder
        if (now() - decoys.get(decoy) < EMAIL_CODE_COOLDOWN_MS) throw TooManyRequestsError(RESEND_LATER);
        decoys.set(decoy, now());
        return;
      }
      await emailCodeService.sendOrThrow(user, 'login');
    },

    async verify({ ticket, method, code } = {}) {
      const { user, decoy } = await userOfTicket(ticket);
      if (decoy) {
        if (method === 'totp') throw ValidationError(TOTP_UNUSABLE);
        if (method === 'email') throw ValidationError(WRONG_EMAIL_CODE);
        throw ValidationError('Geçersiz istek.');
      }
      if (method === 'totp') {
        const state = await totpState.get(user.id);
        if (!totpUsable(state)) throw ValidationError(TOTP_UNUSABLE);
        // Hak kod kontrolunden once, tek sorguda dusulur: ayni anda gelen istekler siniri asamaz. Dogru kod sayaci sifirlar.
        const attempts = await totpState.takeAttempt(user.id, TOTP_MAX_FAILURES);
        if (attempts === null) throw ValidationError(TOTP_UNUSABLE);
        const step = Totp.match(activeSecret(state), code, now(), state.lastStep ?? -1);
        // Adim tek sorguda ve yalnizca ileri yazilir: ayni kod ayni anda iki kez kullanilamaz
        if (step === null || !(await totpState.useStep(user.id, step))) {
          if (attempts >= TOTP_MAX_FAILURES) throw ValidationError('Çok fazla yanlış kod. Bu girişte kodu e-postana gönder.');
          throw ValidationError('Kod hatalı. Uygulamadaki güncel kodu yaz.');
        }
      } else if (method === 'email') {
        if (!(await emailCodeService.consume(user.id, 'login', code))) throw ValidationError(WRONG_EMAIL_CODE);
        await totpState.resetFailures(user.id); // sahibi girdi: uygulama yolu yeniden acilir
      } else {
        throw ValidationError('Geçersiz istek.');
      }
      return { token: tokens.sign(user.id, user.tokenVersion), user: user.toPublic() };
    },

    // --- Profil: dogrulama uygulamasi ---

    async status(userId) {
      return { totp: Boolean(activeSecret(await totpState.get(userId))) };
    },

    // Yeni anahtar bekleyen olarak saklanir; uygulamadan gelen kodla onaylanmadikca girise etki etmez.
    // Mevcut sifre istenir: calinan bir oturum tek basina kendi uygulamasini baglayamasin.
    async startTotp(userId, { password } = {}) {
      const user = await users.findById(userId);
      if (!user) throw UnauthorizedError('Oturum geçersiz.');
      if (!user.passwordHash) throw ValidationError('Önce Profil’den bir şifre belirle.');
      if (!(await hasher.compare(String(password ?? ''), user.passwordHash))) throw ValidationError('Şifre hatalı.');
      // Bagli uygulamanin ustune kurulmaz: degistirmek once kaldirmayi (e-posta kodu) ister.
      // Yoksa ele gecirilmis bir oturum ikinci adimi kendi uygulamasina tasirdi.
      const state = await totpState.get(userId);
      if (activeSecret(state)) {
        throw ConflictError('Doğrulama uygulaman zaten bağlı. Yenisini bağlamak için önce mevcut olanı kaldır.');
      }
      // Cozulemeyen eski anahtar (JWT_SECRET degismis) hicbir ise yaramaz; silinir ki yenisi etkinlesebilsin
      if (state?.secret) await totpState.remove(userId);
      const secret = Totp.newSecret();
      await totpState.setPending(userId, secretBox.seal(secret));
      return { secret, uri: Totp.uri(secret, user.email) };
    },

    async confirmTotp(userId, { code } = {}) {
      const state = await totpState.get(userId);
      const secret = state?.pending ? secretBox.open(state.pending) : null;
      if (!secret) throw ValidationError('Önce doğrulama uygulamasını bağlamaya başla.');
      const step = Totp.match(secret, code, now());
      if (step === null) throw ValidationError('Kod tutmadı. Uygulamadaki güncel kodu yaz.');
      // bekleyen anahtar etkin olur, sayac sifirlanir; bagli olan varsa veritabani yazmaz
      if (!(await totpState.activate(userId, step))) {
        throw ConflictError('Doğrulama uygulaman zaten bağlı. Yenisini bağlamak için önce mevcut olanı kaldır.');
      }
      return { totp: true };
    },

    // Kaldirmak e-postaya gelen kodla onaylanir: calinan oturum tek basina yetmez
    async removeTotp(userId, { code } = {}) {
      await emailCodeService.require(userId, 'totp-off', code);
      await totpState.remove(userId);
      return { totp: false };
    },
  };
};
