import { Capacitor } from '@capacitor/core';

// Dosyayi kullaniciya verir (UI-14). iPhone uygulamasinda <a download> calismaz: dosya Filesystem ile
// gecici klasore yazilir, paylasim sayfasi acilir ("Dosyalar'a kaydet", AirDrop, Mail...).
// Doner: 'shared' (paylasim sayfasinda bir yer secildi), 'cancelled' (kullanici vazgecti),
// 'started' (tarayicida indirme baslatildi; tarayici bitip bitmedigini soylemez).
export async function saveFile(name, blob) {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: await toBase64(blob), directory: Directory.Cache });
    try {
      await Share.share({ title: name, files: [uri] });
      return 'shared';
    } catch (e) {
      if (/cancel/i.test(e?.message ?? '')) return 'cancelled';
      throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // hemen birakilirsa bazi tarayicilar indirmeyi baslatmaz
  return 'started';
}

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error ?? new Error('Dosya hazırlanamadı.'));
    r.readAsDataURL(blob);
  });

// Sonuca gore kullaniciya gosterilecek metin; vazgecildiyse bos
export const saveMessage = (result, what) =>
  result === 'shared' ? `${what} kaydedildi` : result === 'started' ? `${what} indiriliyor` : '';
