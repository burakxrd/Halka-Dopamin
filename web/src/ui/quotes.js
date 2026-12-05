// Acilista gosterilen sozler. Yalnizca kaynagi bilinen sozler; yazari emin olunmayan "internet sozleri" eklenmesin.
export const QUOTES = [
  { text: 'Fırtınalar güçlü ağaçlar yetiştirir.', author: 'Seneca' },
  { text: 'Bin kilometrelik yolculuk tek bir adımla başlar.', author: 'Lao Tzu' },
  { text: 'Damlaya damlaya su taşı deler.', author: 'Ovidius' },
  { text: 'Hiçbir büyük şey bir anda ortaya çıkmaz.', author: 'Epiktetos' },
  { text: 'Önce ne olmak istediğini kendine söyle, sonra yapman gerekeni yap.', author: 'Epiktetos' },
  { text: 'Adil davranarak adil, ölçülü davranarak ölçülü oluruz.', author: 'Aristoteles' },
  { text: 'Zor olduğu için cesaret edemiyor değiliz; cesaret edemediğimiz için zor.', author: 'Seneca' },
  { text: 'Yaptığın her şey, olmak istediğin kişi için verdiğin bir oydur.', author: 'James Clear' },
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
