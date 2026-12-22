import { Link } from 'react-router-dom';
import { isIosApp } from '../../core/screenTime.js';
import { BackLink, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Profil > Uygulama tanitimi: ozellik rehberi. Her madde acilip kapanir, "Git" ilgili ekrana goturur.
const TOPICS = [
  { icon: 'target', color: '#5e5ce6', title: 'Bugün', text: 'Alışkanlıkların burada listelenir. Yaptıkça yuvarlağa dokunup işaretlersin, günlük halkan dolar. Yeni alışkanlığı da buradan eklersin.', to: '/' },
  { icon: 'square.grid.2x2', color: '#7c6cff', title: 'Bugün’ü düzenle', text: 'Kutuları ekler, kaldırır ve yerini değiştirirsin. Kaldırdığın kutunun kayıtları silinmez.', to: '/?duzenle=ekle' },
  { icon: 'list.bullet', color: '#30c48d', title: 'Gelişim', text: 'Serini, haftalık ilerlemeni ve grubunda kimin neye katkı sağladığını görürsün. Verini Excel olarak da indirebilirsin.', to: '/gelisim' },
  { icon: 'hand.point', color: '#20b8a0', title: 'Gruplar', text: 'Arkadaşlarını davet et. Birbirinizin yaptıklarını görün, dürtün ve satranç gibi oyunlar oynayın.', to: '/arkadaslar' },
  { icon: 'clock', color: '#ff9500', title: 'Odak testi', text: 'Her pazar 3 dakikalık testle dikkatini ölçersin. Puanının haftadan haftaya değişimini Gelişim’de görürsün.', to: '/odak-testi' },
  { icon: 'iphone', color: '#0a84ff', title: 'Ekran süresi', text: isIosApp ? 'Bugünkü ekran süreni görürsün. Bu bilgi telefonunda kalır.' : 'Telefon uygulamasında bugünkü ekran süreni görürsün. Uygulama açılmadan önce bekleme özelliği yakında; örneğini şimdiden deneyebilirsin.', to: '/ekran-suresi' },
];

export default function GuidePage() {
  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <h1 className="h1">Uygulama tanıtımı</h1>
      <div className="sub">Halka’nın bölümleri ne işe yarar? Merak ettiğine dokun.</div>
      <div className="list-card">
        {TOPICS.map((t) => (
          <details key={t.title} className="guide-item">
            <summary className="list-row">
              <span className="badge badge-mono" style={{ width: 32, height: 32, borderRadius: 9 }}>
                <Sf name={t.icon} size={17} />
              </span>
              <span style={{ flex: 1 }}>{t.title}</span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </summary>
            <div className="guide-body">
              <div className="sub">{t.text}</div>
              <Link to={t.to} className="nav-btn">
                Git
              </Link>
            </div>
          </details>
        ))}
      </div>
    </Screen>
  );
}
