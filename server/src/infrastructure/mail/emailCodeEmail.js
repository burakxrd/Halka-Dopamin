// Onay kodu e-postasi (duz metin + HTML)
const ACTIONS = {
  delete: 'hesabını silmek',
  'set-password': 'hesabına şifre belirlemek',
  login: 'giriş yapmak',
  'totp-off': 'doğrulama uygulamasını kaldırmak',
  'email-change': 'hesabının e-posta adresini değiştirmek',
  'email-new': 'bu adresi Halka hesabına bağlamak',
  reset: 'verilerini sıfırlamak (alışkanlıkların ve geçmişin silinir)',
};
// Giris kodunu sen istemediysen biri sifreni biliyor demektir
const WARNINGS = {
  login: 'Giriş yapmaya çalışan sen değilsen biri şifreni biliyor: hemen şifreni değiştir.',
  'email-new': 'Bu isteği sen yapmadıysan bu e-postayı yok say: kod girilmedikçe adresin hiçbir hesaba bağlanmaz.',
};

export const emailCodeEmail = (code, purpose) => {
  const action = ACTIONS[purpose] ?? 'işlemini onaylamak';
  const subject = `Halka — Onay kodun: ${code}`;
  const text = [
    'Merhaba,',
    '',
    `Halka'da ${action} için onay kodun:`,
    '',
    code,
    '',
    'Kod 10 dakika geçerlidir.',
    WARNINGS[purpose] ?? 'Bu isteği sen yapmadıysan bu e-postayı yok say ve şifreni ya da Apple hesabını kontrol et.',
    '',
    'Halka',
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#18181b">
  <div style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
    <p style="margin:0 0 12px">Merhaba,</p>
    <p style="margin:0 0 16px">Halka'da ${action} için onay kodun:</p>
    <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px">${code}</p>
    <p style="margin:0 0 8px;color:#52525b">Kod 10 dakika geçerlidir.</p>
    <p style="margin:0;color:#52525b">${WARNINGS[purpose] ?? 'Bu isteği sen yapmadıysan bu e-postayı yok say ve şifreni ya da Apple hesabını kontrol et.'}</p>
  </div>
</body></html>`;
  return { subject, text, html };
};
