// Bildirim turleri; anahtarlar sunucudaki domain/Prefs.js ile ayni. Her birinin izni ayridir.
export const NOTIF_GROUPS = [
  {
    title: 'ARKADAŞLAR VE PROJELER',
    items: [
      ['notifPoke', 'Dürtmeler', 'Bir arkadaşın seni dürttüğünde'],
      ['notifHabit', 'Tamamlanan alışkanlıklar', 'Bir arkadaşın bugünkü bir alışkanlığını tamamladığında'],
      ['notifProject', 'Projeye ekleme', 'Arkadaş grubunda biri ortak projeye ekleme yaptığında'],
      ['notifDeadline', 'Proje son günü', 'Son güne 3 gün ve 1 gün kala, bir de son gün'],
      ['notifAssigned', 'Sana verilen işler', 'Bir projede sana iş ya da rol verildiğinde'],
    ],
  },
  {
    title: 'SINIF VE EKİPLER',
    items: [
      ['notifHomework', 'Ödev hatırlatması', 'Yönetici, teslim etmediğin ödevi hatırlattığında'],
      ['notifSubmission', 'Gelen teslimler', 'Yönettiğin grupta biri teslim yaptığında'],
    ],
  },
  {
    title: 'KENDİ HATIRLATICILARIN',
    items: [
      ['notifReminder', 'Hatırlatıcılar', 'Kurduğun hatırlatıcının zamanı yaklaştığında ve geldiğinde'],
      ['notifPayment', 'Düzenli ödemeler', 'Kira, fatura, abonelik gibi ödemelerin günü yaklaştığında'],
    ],
  },
];

// Henuz gonderilmiyor; secim kaydedilir
export const NOTIF_SOON = [
  ['notifMorning', 'Sabah hatırlatması', 'Her gün 08:00'],
  ['notifStreak', 'Seri hatırlatması', '20:00 · o gün hiçbir alışkanlık yapmadıysan'],
  ['notifEvening', 'Günü değerlendir', 'Her gün 21:30'],
];

export const NOTIF_KEYS = NOTIF_GROUPS.flatMap((g) => g.items.map(([key]) => key));
