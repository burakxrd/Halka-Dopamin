import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../core/AuthContext.jsx';
import { usePrefs } from '../core/PrefsContext.jsx';
import { Sf } from './sf.jsx';

// Kendiliginden fark edilmeyen ozellikler icin kisa bilgiler. Anahtarlar sunucudaki TIP_IDS ile ayni.
// Yalnizca gizli kalan hareketler ve dugmeler icin yazilir; ekranda zaten yazan sey ipucu olmaz.
const TIPS = {
  'today-check': ['Yapınca yuvarlağa dokun', 'Az vaktin varsa alışkanlığın adına dokun: “Kolay Halini Yaptım” da serini korur.'],
  'today-boxes': ['Bu ekran sana göre değişir', 'Bir kutuya basılı tutup sürükle. Düzenlerken kutuya dokunursan onu küçültebilir ya da kaldırabilirsin.'],
  'today-swipe': ['Kaydırarak sil', 'Bir alışkanlığı sağa ya da sola kaydırınca silebilirsin. Önce sana sorulur.'],
  'today-order': ['Sırayı sürükleyerek değiştir', 'Alışkanlığın solundaki simgeye basılı tut, yukarı ya da aşağı sürükle.'],
  'today-past': ['Dünü işaretlemeyi mi unuttun?', 'Yukarıdaki günlere dokun: son iki günü sonradan düzeltebilirsin.'],
  'habit-hold': ['Sayıyı hızlı değiştir', '+ ya da − tuşuna basılı tut, sayı hızla ilerler. Sayıya dokunup kendin de yazabilirsin.'],
  'friend-poke': ['Mesajlı dürtme', '“Dürt” tuşuna basılı tutarsan dürtmenin yanına kendi mesajını yazabilirsin.'],
  'friend-privacy': ['Neyin görüneceğini sen seç', 'Sağ üstteki kilide dokun: arkadaşların bu grupta yalnızca açtığın alışkanlıkları görür.'],
  'project-todo': ['İş bitince daireye dokun', 'İş, yapılanlara geçer. Altındaki kişi simgesine dokunarak kimin yapacağını seçersin.'],
  'group-submissions': ['Kim teslim etti?', '“Teslim” sayısına dokun: edenleri ve etmeyenleri gör, etmeyenlere hatırlatma gönder.'],
  'group-managers': ['Yalnız yönetmek zorunda değilsin', 'Üyenin yanındaki ⋯ tuşuna dokunup ona yönetme yetkisi verebilirsin.'],
};
const SEEN_MS = 4000; // ekranda bu kadar kalan ipucu gorulmus sayilir

// Uygulama her acildiginda bir ekranda en fazla bir ipucu cikar; sirasi gelen digeri sonraki aciliste.
const openedScreens = new Set(); // `${kullanici}|${ekran}`

// Ozelligi kendisi bulan kisiye ipucu hic gosterilmesin diye, kullanildigi yerde markTip(kimlik) cagrilir
export function useTips() {
  const { prefs, update } = usePrefs();
  const latest = useRef(null);
  latest.current = { seen: prefs.tipsSeen, update };
  const [markTip] = useState(() => (id) => {
    const { seen, update: save } = latest.current;
    if (seen && !seen.includes(id)) save({ tipsSeen: [...seen, id] });
  });
  return { seen: prefs.tipsSeen, markTip }; // seen yoksa tercihler yuklenmemis: ipucu gosterilmez
}

// show: bu ekranda su an gosterilebilecek ipuclari, onem sirasiyla. Gorulmemis ilki cikar.
export default function Tip({ screen, show }) {
  const { user } = useAuth();
  const { seen, markTip } = useTips();
  const [id, setId] = useState(null);
  const el = useRef(null);
  const key = `${user?.id}|${screen}`;
  const next = seen ? show.find((x) => !seen.includes(x)) : undefined;

  useEffect(() => {
    if (id || !next || openedScreens.has(key)) return;
    openedScreens.add(key);
    setId(next);
  }, [id, next, key]);

  // Asagida kalip hic gorunmeyen ipucu harcanmasin: sure yalnizca ekrandayken isler
  useEffect(() => {
    if (!id || !el.current) return undefined;
    let timer;
    const io = new IntersectionObserver(
      ([e]) => {
        clearTimeout(timer);
        if (e.isIntersecting) timer = setTimeout(() => markTip(id), SEEN_MS);
      },
      { threshold: 0.6 },
    );
    io.observe(el.current);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [id, markTip]);

  if (!id || id === 'closed') return null;
  const [title, text] = TIPS[id];
  return (
    <div ref={el} className="tip" role="note">
      <Sf name="lightbulb" size={20} stroke={2} />
      <span>
        <b>{title}</b>
        {text}
      </span>
      <button
        className="nav-btn"
        onClick={() => {
          markTip(id);
          setId('closed');
        }}
      >
        Anladım
      </button>
    </div>
  );
}
