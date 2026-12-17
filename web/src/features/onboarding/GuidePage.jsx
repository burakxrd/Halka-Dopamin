import { Link } from 'react-router-dom';
import { BackLink, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Profil > Uygulama tanitimi: ozellik rehberi. Her madde acilip kapanir, "Git" ilgili ekrana goturur.
const TOPICS = [
  { icon: 'target', color: '#5e5ce6', title: 'Bugün', text: 'Alışkanlıkların burada listelenir. Yaptıkça yuvarlağa dokunup işaretlersin, günlük halkan dolar. Yeni alışkanlığı da buradan eklersin.', to: '/' },
  { icon: 'water.waves', color: '#ff375f', title: 'Canım Çekiyor', text: 'Telefona bakmak, atıştırmak ya da sigara içmek istediğinde dokun. 90 saniyelik nefes egzersizi isteğin geçmesine yardım eder.', to: '/sakinles' },
  { icon: 'moon', color: '#8b5cf6', title: 'Sakinleş', text: 'Nefes, odaklanma ve rahatlama egzersizleri bu sekmede.', to: '/sakinles' },
  { icon: 'list.bullet', color: '#30c48d', title: 'Gelişim', text: 'Serini, haftalık ilerlemeni ve vazgeçtiğin anları görürsün. Verini Excel olarak da indirebilirsin.', to: '/gelisim' },
  { icon: 'hand.point', color: '#20b8a0', title: 'Gruplar', text: 'Arkadaşlarını davet et. Birbirinizin yaptıklarını görün, dürtün ve satranç gibi oyunlar oynayın.', to: '/arkadaslar' },
  { icon: 'clock', color: '#ff9500', title: 'Odak testi', text: '1 dakikalık test dikkat süreni ölçer. İstediğin zaman tekrarlayıp değişimi izleyebilirsin.', to: '/odak-testi' },
  { icon: 'iphone', color: '#0a84ff', title: 'Ekran süresi ve duraklama', text: 'Seçtiğin uygulama açılmadan önce Halka araya girer, bir nefes alıp vazgeçebilir ya da yerine başka bir şey seçebilirsin.', to: '/ekran-suresi' },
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
              <span className="badge" style={{ background: t.color, width: 32, height: 32, borderRadius: 9 }}>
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
