// Acilista gosterilen sozler. Yazari bilinmeyen sozler yazarsiz (author: null) yazilir; tahminle yazar eklenmesin.
export const QUOTES = [
  { text: 'Fırtınalar güçlü ağaçlar yetiştirir.', author: 'Seneca' },
  { text: 'Bin kilometrelik yolculuk tek bir adımla başlar.', author: 'Lao Tzu' },
  { text: 'Damlaya damlaya su taşı deler.', author: 'Ovidius' },
  { text: 'Hiçbir büyük şey bir anda ortaya çıkmaz.', author: 'Epiktetos' },
  { text: 'Önce ne olmak istediğini kendine söyle, sonra yapman gerekeni yap.', author: 'Epiktetos' },
  { text: 'Adil davranarak adil, ölçülü davranarak ölçülü oluruz.', author: 'Aristoteles' },
  { text: 'Zor olduğu için cesaret edemiyor değiliz; cesaret edemediğimiz için zor.', author: 'Seneca' },
  { text: 'Yaptığın her şey, olmak istediğin kişi için verdiğin bir oydur.', author: 'James Clear' },
  { text: 'Bir şeye başlamak için mükemmel olmak zorunda değilsin; ama mükemmel olmak için başlamak zorundasın.', author: 'Zig Ziglar' },
  { text: 'Yarın yaparım diyenlerin yarınları hiç gelmez.', author: null },
  { text: 'Büyük işler, küçük adımların birikmesiyle doğar.', author: null },
  { text: 'Fırtınanın dinmesini beklemek yerine, yağmurda dans etmeyi öğren.', author: 'Vivian Greene' },
  { text: 'Düşmek başarısızlık değildir; düştüğün yerde kalmak başarısızlıktır.', author: null },
  { text: 'Motivasyon seni başlatır, alışkanlık seni devam ettirir.', author: 'Jim Ryun' },
  { text: 'Bugün yaptığın küçük fedakârlıklar, yarınki özgürlüğünün bedelidir.', author: null },
  { text: 'Dikkatini dağıtan şeylere “hayır” demediğin sürece, hedeflerine gerçek anlamda “evet” diyemezsin.', author: null },
  { text: 'Yapabileceğini düşünüyorsan da haklısın, yapamayacağını düşünüyorsan da.', author: 'Henry Ford' },
  { text: 'Kendine inanmak, yolun yarısını şimdiden yürümektir.', author: 'Theodore Roosevelt' },
  { text: 'Senin sınırın, zihninin çizdiği yer kadardır.', author: null },
];

// Her acilista farkli bir soz: bir oncekini tekrar gostermez
const LAST = 'halka.lastQuote';
export function nextQuote() {
  const last = Number(localStorage.getItem(LAST));
  let i = Math.floor(Math.random() * QUOTES.length);
  if (i === last) i = (i + 1) % QUOTES.length;
  localStorage.setItem(LAST, String(i));
  return QUOTES[i];
}
