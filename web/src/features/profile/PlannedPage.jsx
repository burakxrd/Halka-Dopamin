import { BackLink, Screen } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Profil > Gelecekte planlananlar: henuz yapilmayan ozellikler. Her madde acilip okunur.
const PLANNED = [
  {
    icon: 'water.waves',
    color: '#ff375f',
    title: 'Canım Çekiyor widget’ı',
    short: 'Ana ekrandan tek dokunuşla nefes egzersizi',
    text: [
      'Canın telefona ya da kötü bir alışkanlığa gittiğinde uygulamayı açmana gerek kalmayacak. Ana ekrana koyduğun widget’a dokunduğunda 90 saniyelik nefes egzersizi başlayacak.',
      'Egzersiz sonunda isteğin geçip geçmediğini işaretleyebileceksin. Bu kayıtlar Gelişim’de ilerlemene eklenecek.',
    ],
  },
  {
    icon: 'clock',
    color: '#5e5ce6',
    title: 'Akıllı saat entegrasyonu',
    short: 'Alışkanlıklarını bileğinden işaretle',
    text: [
      'Günün alışkanlıklarını saatinde görecek ve yaptıkça oradan işaretleyebileceksin. Telefonu çıkarmadan halkanı doldurabilirsin.',
      'Hatırlatmalar da bileğine gelecek.',
    ],
  },
  {
    icon: 'heart',
    color: '#30c48d',
    title: 'Sağlık entegrasyonu',
    short: 'Adım, uyku ve hareket otomatik işlensin',
    text: [
      'Sağlık uygulamandaki adım, uyku ve hareket verileri izin verirsen alışkanlıklarına otomatik yansıyacak. “10 dk yürüyüş” gibi alışkanlıkları elle işaretlemen gerekmeyecek.',
      'Hangi verinin okunacağını sen seçeceksin ve istediğin an kapatabileceksin.',
    ],
  },
  {
    icon: 'iphone.slash',
    color: '#ff9500',
    title: 'Ekran süresi bağlama',
    short: 'Uygulama açılmadan önce 5 saniye düşün',
    text: [
      'Seçtiğin uygulamaları Halka’ya bağlayacaksın. Bir uygulamayı açmak istediğinde önce 5 saniyelik bir duraklama göreceksin: nefes al, vazgeç ya da yine de aç.',
      'Her uygulamanın kaç kez açılıp kapandığı da istatistik olarak tutulacak. Böylece telefonu ne kadar refleksle açtığını görebileceksin.',
    ],
  },
];

export default function PlannedPage() {
  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <h1 className="h1">Gelecekte planlananlar</h1>
      <div className="sub">Üzerinde çalıştığımız özellikler. Merak ettiğine dokun.</div>
      <div className="list-card">
        {PLANNED.map((x) => (
          <details key={x.title} className="guide-item">
            <summary className="list-row" style={{ minHeight: 64 }}>
              <span className="badge" style={{ background: x.color, width: 32, height: 32, borderRadius: 9 }}>
                <Sf name={x.icon} size={17} />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>{x.title}</span>
                <span className="small">{x.short}</span>
              </span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </summary>
            <div className="guide-body">
              {x.text.map((t) => (
                <div key={t} className="sub">
                  {t}
                </div>
              ))}
              <span className="small">Yakında</span>
            </div>
          </details>
        ))}
      </div>
    </Screen>
  );
}
