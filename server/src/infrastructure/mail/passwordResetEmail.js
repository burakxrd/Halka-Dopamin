// Sifre sifirlama e-postasi (duz metin + HTML). Tasarim eski Halka surumunden alindi.
const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const passwordResetEmail = (link) => {
  const subject = 'Halka — Şifre Sıfırlama';
  const url = escapeHtml(link);

  const text = [
    'Merhaba,',
    '',
    'Halka hesabınız için bir şifre sıfırlama talebinde bulundunuz.',
    'Yeni şifrenizi belirlemek için aşağıdaki bağlantıya tıklayın:',
    link,
    '',
    'Bu bağlantı 1 saat boyunca geçerlidir.',
    'Eğer bu talebi siz yapmadıysanız, bu e-postayı güvenle göz ardı edebilirsiniz.',
    '',
    'Halka',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { margin: 0; padding: 0; background-color: #0B0B0D; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #EDE8DF; -webkit-font-smoothing: antialiased; }
    .container { max-width: 520px; margin: 40px auto; padding: 32px 24px; background-color: #141416; border: 1px solid #2A2824; border-radius: 20px; }
    .brand { text-align: center; font-size: 20px; font-weight: 700; letter-spacing: 4px; color: #EDE8DF; margin-bottom: 24px; }
    .title { font-size: 22px; font-weight: 600; margin-bottom: 12px; color: #EDE8DF; }
    .text { font-size: 15px; line-height: 1.6; color: #8A857C; margin-bottom: 24px; }
    .button-container { text-align: center; margin: 32px 0; }
    .button { display: inline-block; background-color: #C9A96E; color: #0B0B0D !important; text-decoration: none; font-weight: 600; font-size: 15px; padding: 14px 32px; border-radius: 9999px; }
    .footer { font-size: 13px; color: #8A857C; line-height: 1.5; border-top: 1px solid #2A2824; padding-top: 20px; margin-top: 28px; }
    .link-fallback { word-break: break-all; color: #C9A96E; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="brand">HALKA</div>
    <div class="title">Şifre Sıfırlama Talebi</div>
    <div class="text">
      Hesabınız için şifre sıfırlama talebinde bulundunuz. Aşağıdaki butona tıklayarak yeni şifrenizi belirleyebilirsiniz:
    </div>
    <div class="button-container">
      <a href="${url}" class="button" target="_blank" rel="noopener noreferrer">Yeni Şifre Belirle</a>
    </div>
    <div class="text" style="font-size: 13px;">
      Bu bağlantı <strong>1 saat</strong> boyunca geçerlidir. Eğer bu talebi siz göndermediyseniz, herhangi bir işlem yapmanıza gerek yoktur; hesabınız güvendedir.
    </div>
    <div class="footer">
      Buton çalışmıyorsa aşağıdaki bağlantıyı tarayıcınıza yapıştırabilirsiniz:<br>
      <a href="${url}" class="link-fallback">${url}</a>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
};
