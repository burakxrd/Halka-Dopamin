import { ValidationError } from './errors.js';

export const PASSWORD_MIN = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class User {
  constructor({ id, name, email, passwordHash, appleSub, createdAt }) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.passwordHash = passwordHash; // Yalnizca Apple ile acilan hesaplarda null
    this.appleSub = appleSub; // Apple kimligi (Apple ile giris yapildiysa)
    this.createdAt = createdAt;
  }

  // Disariya acilan, sifre icermeyen gorunum
  toPublic() {
    return { id: this.id, name: this.name, email: this.email, createdAt: this.createdAt };
  }

  static normalizeEmail(email) {
    const value = String(email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(value)) throw ValidationError('Geçerli bir e-posta adresi gir.');
    return value;
  }

  static validateName(name) {
    const value = String(name ?? '').trim();
    if (!value) throw ValidationError('Adını yazmalısın.');
    if (value.length > 60) throw ValidationError('Ad en fazla 60 karakter olabilir.');
    return value;
  }

  static validatePassword(password) {
    const value = String(password ?? '');
    if (value.length < PASSWORD_MIN) throw ValidationError(`Şifre en az ${PASSWORD_MIN} karakter olmalı.`);
    return value;
  }
}
