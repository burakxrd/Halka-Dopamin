import { User } from '../../domain/User.js';
import { UnauthorizedError, ValidationError } from '../../domain/errors.js';

// Apple ile giris: once Apple kimligiyle, yoksa ayni e-postayla eslesen hesabi bul; ikisi de yoksa yeni hesap ac.
export const makeAppleSignIn = ({ users, apple, tokens }) => async ({ idToken, nonce, name }) => {
  // Apple ayarlari (.env: APPLE_CLIENT_ID) yoksa
  if (!apple.enabled) throw ValidationError('Apple ile giriş şu an kullanılamıyor. E-posta ile devam edebilirsin.');

  let identity;
  try {
    identity = await apple.verify(String(idToken ?? ''), String(nonce ?? ''));
  } catch {
    throw UnauthorizedError('Apple ile giriş doğrulanamadı. Tekrar dene.');
  }

  let user = await users.findByAppleSub(identity.sub);

  if (!user && identity.email) {
    user = await users.findByEmail(identity.email);
    if (user) await users.linkApple(user.id, identity.sub);
  }

  if (!user) {
    // Apple e-postayi yalnizca ilk yetkilendirmede verir; adi da yalnizca o an istemci iletir.
    if (!identity.email) throw ValidationError('Apple hesabından e-posta alınamadı.');
    const cleanName = String(name ?? '').trim();
    user = await users.create({
      name: cleanName ? User.validateName(cleanName) : identity.email.split('@')[0],
      email: identity.email,
      appleSub: identity.sub,
    });
  }

  return { token: tokens.sign(user.id, user.tokenVersion), user: user.toPublic() };
};
