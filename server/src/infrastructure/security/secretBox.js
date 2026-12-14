import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// Veritabaninda sakli kalmasi gereken kucuk sirlar (dogrulama uygulamasi anahtari) icin AES-256-GCM.
// Veritabani kopyasi ele gecse de anahtar sunucudaki gizli degerle cozulmeden kullanilamaz.
export const makeSecretBox = (keyMaterial) => {
  const key = createHash('sha256').update(String(keyMaterial)).digest();
  return {
    seal(plain) {
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
      return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join('.');
    },
    // Cozulemezse (anahtar degismis, veri bozuk) null: cagiran "anahtar yok" sayar
    open(sealed) {
      try {
        const [v, iv, tag, data] = String(sealed).split('.');
        if (v !== 'v1') return null;
        const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
        d.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
};
