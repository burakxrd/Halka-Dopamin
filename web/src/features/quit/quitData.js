// Biraktiktan sonra vucutta olanlar. days: birakmadan gecen gun. Kaynak: CDC, American Lung Association.
export const MILESTONES = [
  { days: 20 / 1440, label: '20 dakika', text: 'Kalp atışı ve kan basıncı düşmeye başlar.' },
  { days: 0.5, label: '12 saat', text: 'Kandaki karbonmonoksit normale döner, oksijen artar.' },
  { days: 1, label: '24 saat', text: 'Kalp krizi riski düşmeye başlar.' },
  { days: 2, label: '48 saat', text: 'Tat ve koku duyusu canlanır.' },
  { days: 14, label: '2 hafta', text: 'Dolaşım ve akciğer fonksiyonu iyileşmeye başlar.' },
  { days: 30, label: '1 ay', text: 'Öksürük ve nefes darlığı azalır.' },
  { days: 270, label: '9 ay', text: 'Akciğerlerdeki silyalar toparlanır, enfeksiyon riski azalır.' },
  { days: 365, label: '1 yıl', text: 'Koroner kalp hastalığı riski yarıya iner.' },
  { days: 1825, label: '5 yıl', text: 'İnme riski hiç içmeyenin seviyesine yaklaşır.' },
  { days: 3650, label: '10 yıl', text: 'Akciğer kanseri riski yarıya iner.' },
  { days: 5475, label: '15 yıl', text: 'Kalp hastalığı riski hiç içmeyen biriyle aynı olur.' },
];

export const nextMilestone = (days) => MILESTONES.find((m) => m.days > days) ?? null;

// Akciger dolulugu 0..1: her kilometre tasi dolgunun 1/N'ini verir, taslar arasinda sure dogrusal ilerler.
// (1 yila gore dogrusal doldurmak ilk gunlerde cubugu bos gosteriyordu.)
export const quitLevel = (days) => {
  const i = MILESTONES.filter((m) => m.days <= days).length;
  if (i >= MILESTONES.length) return 1;
  const from = i ? MILESTONES[i - 1].days : 0;
  return (i + (days - from) / (MILESTONES[i].days - from)) / MILESTONES.length;
};
