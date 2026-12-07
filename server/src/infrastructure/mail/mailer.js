import nodemailer from 'nodemailer';
import { passwordResetEmail } from './passwordResetEmail.js';
import { emailCodeEmail } from './emailCodeEmail.js';

/** @returns {import('../../application/ports.js').Mailer} */
export const makeMailer = (smtp) => {
  // SMTP ayarlanmamissa gelistirme kolayligi: baglantiyi konsola yaz.
  if (!smtp.host) {
    return {
      async sendPasswordReset(to, link) {
        console.log(`[mail] ${to} icin sifre sifirlama baglantisi: ${link}`);
      },
      async sendCode(to, code, purpose) {
        console.log(`[mail] ${to} icin onay kodu (${purpose}): ${code}`);
      },
    };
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
  };
};
