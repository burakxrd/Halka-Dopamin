const REASONS = { abuse: 'hakaret ya da taciz', sexual: 'cinsel içerik', violence: 'şiddet ya da tehdit', spam: 'istenmeyen içerik', other: 'diğer' };

// Ekibe haber: ad ve sikayet edilen icerik yazilmaz (kisisel veri e-postada dolasmasin), komutla bakilir
export const complaintEmail = ({ id, kind, reason }) => ({
  subject: 'Halka — Yeni şikâyet',
  text: [
    `Yeni bir ${kind === 'post' ? 'paylaşım' : 'kişi'} şikâyeti var. Neden: ${REASONS[reason] ?? reason}.`,
    `Numara: ${id}`,
    '',
    '24 saat içinde incele: npm run complaints -- list',
  ].join('\n'),
});
