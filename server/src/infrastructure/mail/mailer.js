import nodemailer from 'nodemailer';
import { passwordResetEmail } from './passwordResetEmail.js';

/** @returns {import('../../application/ports.js').Mailer} */
export const makeMailer = (smtp) => {
  // SMTP ayarlanmamissa gelistirme kolayligi: baglantiyi konsola yaz.
  if (!smtp.host) {
    return {
      async sendPasswordReset(to, link) {
        console.log(`[mail] ${to} icin sifre sifirlama baglantisi: ${link}`);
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
  };
};
