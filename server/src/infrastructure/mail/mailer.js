import nodemailer from 'nodemailer';
import { passwordResetEmail } from './passwordResetEmail.js';
import { emailCodeEmail } from './emailCodeEmail.js';
import { emailChangedEmail } from './emailChangedEmail.js';
import { complaintEmail } from './complaintEmail.js';

// SMTP ayarlanmamissa: gelistirmede baglanti ve kod konsola yazilir (kolaylik).
// Uretimde yazilmaz: loglari okuyabilen herkes (barindirma paneli, log toplayici) sifre sifirlayabilir ya da
// hesap silme kodunu gorebilirdi. Yalnizca e-postanin gonderilmedigi soylenir; alici ve icerik yazilmaz.
/** @returns {import('../../application/ports.js').Mailer} */
export const makeConsoleMailer = ({ production }) =>
  production
    ? {
        async sendPasswordReset() {
          // Cevap zaten her durumda "tamam" (hesap varligi sizmasin); kullanici e-posta gelmedigini gorur
          console.warn('[mail] SMTP ayarli degil: sifre sifirlama e-postasi gonderilmedi.');
        },
        async sendCode(_to, _code, purpose) {
          console.warn(`[mail] SMTP ayarli degil: onay kodu e-postasi (${purpose}) gonderilmedi.`);
          // Kullanici hic gelmeyecek bir kodu beklemesin: istek hata doner
          throw new Error('SMTP ayarli degil');
        },
        async sendEmailChanged() {
          console.warn('[mail] SMTP ayarli degil: e-posta degisikligi bilgisi gonderilmedi.');
        },
        async sendComplaint() {
          console.warn('[mail] SMTP ayarli degil: sikayet haberi gonderilmedi.');
        },
      }
    : {
        async sendPasswordReset(to, link) {
          console.log(`[mail] ${to} icin sifre sifirlama baglantisi: ${link}`);
        },
        async sendCode(to, code, purpose) {
          console.log(`[mail] ${to} icin onay kodu (${purpose}): ${code}`);
        },
        async sendEmailChanged(to, newEmail) {
          console.log(`[mail] ${to} adresine bilgi: hesabin e-postasi ${newEmail} oldu`);
        },
        async sendComplaint(to, { id }) {
          console.log(`[mail] ${to} adresine yeni sikayet haberi: ${id}`);
        },
      };

/** @returns {import('../../application/ports.js').Mailer} */
export const makeMailer = (smtp, { production = process.env.NODE_ENV === 'production' } = {}) => {
  if (!smtp.host) {
    if (production) console.warn('[mail] SMTP ayarli degil: sifre sifirlama ve onay kodu e-postalari gonderilemez.');
    return makeConsoleMailer({ production });
  }

  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });

  return {
    async sendPasswordReset(to, link) {
      const { subject, text, html } = passwordResetEmail(link);
      await transport.sendMail({ from: smtp.from, to, subject, text, html });
    },
    async sendCode(to, code, purpose) {
      const { subject, text, html } = emailCodeEmail(code, purpose);
      await transport.sendMail({ from: smtp.from, to, subject, text, html });
    },
    async sendEmailChanged(to, newEmail) {
      const { subject, text, html } = emailChangedEmail(newEmail);
      await transport.sendMail({ from: smtp.from, to, subject, text, html });
    },
    async sendComplaint(to, complaint) {
      await transport.sendMail({ from: smtp.from, to, ...complaintEmail(complaint) });
    },
  };
};
