import * as webpush from 'web-push';

// Kullanicinin tum cihazlarina bildirim gonderir. VAPID anahtarlari yoksa sessizce hicbir sey yapmaz.
export const makePushSender = ({ vapid, subscriptions }) => {
  const enabled = Boolean(vapid.publicKey && vapid.privateKey);
  if (enabled) webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  else console.warn('VAPID anahtarlari yok: telefona bildirim gonderilmeyecek (.env > VAPID_*).');

  return {
    publicKey: enabled ? vapid.publicKey : '',
    // ttl: telefon kapaliysa bildirim servisinin bekletecegi sure (saniye)
    async send(userId, payload, { ttl = 60 * 60 } = {}) {
      if (!enabled) return;
      const subs = await subscriptions.listFor(userId);
      await Promise.all(
        subs.map((s) =>
          webpush.sendNotification(s, JSON.stringify(payload), { TTL: ttl, urgency: 'high' }).catch((err) => {
            // Abonelik iptal edilmis ya da suresi dolmus: kaydi sil
            if (err.statusCode === 404 || err.statusCode === 410) return subscriptions.removeEndpoint(s.endpoint);
            console.error('Bildirim gonderilemedi:', err.statusCode ?? err.message);
          }),
        ),
      );
    },
  };
};
