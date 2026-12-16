// Eski adrese bilgi e-postasi: hesabin e-postasi degisti. Yeni adres tam yazilmaz (eski adres ele gecmisse
// yeni adres de ogrenilmesin); kullanici kendi adresini tanir.
export const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email).split('@');
  return `${local.slice(0, 2)}***@${domain}`;
};

export const emailChangedEmail = (newEmail) => {
  const masked = maskEmail(newEmail);
  const subject = 'Halka — Hesabının e-postası değişti';
  const warning = 'Bu değişikliği sen yapmadıysan hemen şifreni sıfırla ve bize yaz: hesabına başkası girmiş olabilir.';
  const text = [
    'Merhaba,',
    '',
    `Halka hesabının e-posta adresi ${masked} olarak değiştirildi. Bundan sonra kodlar ve bildirimler yeni adrese gidecek.`,
    'Diğer cihazlarda oturumun kapandı.',
    '',
    warning,
    '',
    'Halka',
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#18181b">
  <div style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
    <p style="margin:0 0 12px">Merhaba,</p>
    <p style="margin:0 0 16px">Halka hesabının e-posta adresi <b>${masked}</b> olarak değiştirildi. Bundan sonra kodlar ve bildirimler yeni adrese gidecek.</p>
    <p style="margin:0 0 8px;color:#52525b">Diğer cihazlarda oturumun kapandı.</p>
    <p style="margin:0;color:#52525b">${warning}</p>
  </div>
</body></html>`;
  return { subject, text, html };
};
