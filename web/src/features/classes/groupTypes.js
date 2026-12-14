// Grup turleri ve her turun ekrandaki kelimeleri. Anahtarlar sunucudaki GROUP_TYPES ile ayni.
// Cumleler kelimeye ek getirmeyecek bicimde kurulur ("Yeni Ders Aç", "Proje konusu"); her turde dogru okunur.
// Yonetici cogullari (managers) -ler ile biter; bir yerde "-in" eki alir. Yeni tur eklerken buna dikkat.
export const GROUP_TYPES = {
  class: {
    label: 'Sınıf',
    hint: 'Okul, dershane ya da özel ders',
    icon: 'graduationcap',
    sample: 'Örneğin: 9-A Matematik',
    manager: 'Öğretmen',
    managers: 'Öğretmenler',
    member: 'Öğrenci',
    members: 'Öğrenciler',
    project: 'Ders',
    projects: 'Dersler',
    task: 'Ödev',
    tasks: 'Ödevler',
  },
  team: {
    label: 'İş ekibi',
    hint: 'Şirket, departman ya da proje ekibi',
    icon: 'target',
    sample: 'Örneğin: Satış Ekibi',
    manager: 'Yönetici',
    managers: 'Yöneticiler',
    member: 'Çalışan',
    members: 'Çalışanlar',
    project: 'Proje',
    projects: 'Projeler',
    task: 'Görev',
    tasks: 'Görevler',
  },
  course: {
    label: 'Kurs veya koçluk',
    hint: 'Kurs, atölye, koçluk ya da antrenman',
    icon: 'book',
    sample: 'Örneğin: Yoga Başlangıç',
    manager: 'Eğitmen',
    managers: 'Eğitmenler',
    member: 'Katılımcı',
    members: 'Katılımcılar',
    project: 'Modül',
    projects: 'Modüller',
    task: 'Görev',
    tasks: 'Görevler',
  },
  community: {
    label: 'Topluluk veya kulüp',
    hint: 'Kulüp, gönüllü grubu ya da hobi topluluğu',
    icon: 'person.2',
    sample: 'Örneğin: Koşu Kulübü',
    manager: 'Lider',
    managers: 'Liderler',
    member: 'Üye',
    members: 'Üyeler',
    project: 'Etkinlik',
    projects: 'Etkinlikler',
    task: 'Görev',
    tasks: 'Görevler',
  },
};
export const TYPE_KEYS = Object.keys(GROUP_TYPES);
// Bilinmeyen tur (eski istemci/sunucu) sinif sayilir
export const wordsFor = (type) => GROUP_TYPES[type] ?? GROUP_TYPES.class;
export const lower = (s) => s.toLocaleLowerCase('tr-TR');
export const upper = (s) => s.toLocaleUpperCase('tr-TR');
