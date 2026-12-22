import { useEffect, useState } from 'react';
import { progressApi } from '../../core/api.js';
import { Alert, BackLink, Screen, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

const MONTHS = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
// Her ayin kendi rengi
const MONTH_COLORS = ['#ff5f8f', '#e9579f', '#c95fd8', '#a066f0', '#7c6cf0', '#5e8bff', '#4fb0f5', '#34c3b5', '#3cc76a', '#9cc84a', '#f2b13c', '#ff8a5b'];

// Yilin gunleri: her gun bir halka
export default function ChainPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [toast, toastView] = useToast();

  useEffect(() => {
    progressApi
      .chain()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const share = async () => {
    const text = `Halka · ${data.year}: ${data.rings} gün alışkanlıklarımı yaptım, en uzun serim ${data.longest} gün.`;
    try {
      if (navigator.share) await navigator.share({ title: 'Halka', text });
      else {
        await navigator.clipboard.writeText(text);
        toast('Panoya kopyalandı');
      }
    } catch {
      // paylasim iptal edildi
    }
  };

  const months = data ? MONTHS.map((name, m) => ({ name, color: MONTH_COLORS[m], days: data.days.filter((d) => Number(d.day.slice(5, 7)) === m + 1) })) : [];

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to="/gelisim">Gelişim</BackLink>
        {data && (
          <button className="avatar" aria-label="Yıl kartını paylaş" onClick={share}>
            <Sf name="square.and.arrow.up" size={19} stroke={2} />
          </button>
        )}
      </div>

      <Alert>{error}</Alert>
      {!data && !error && <Skeleton height={140} count={2} />}
      {data && (
        <>
          <div>
            <div className="sub">Yılın günleri · {data.year}</div>
            <h1 className="h1">{data.rings} gün</h1>
            <div className="sub">
              Bu kadar gün en az bir alışkanlık yaptın. Şu anki serin {data.streak} gün.
            </div>
          </div>

          <div className="stat3">
            <div className="mini-stat">
              <b>{data.longest} gün</b>
              <span>en uzun seri</span>
            </div>
            <div className="mini-stat">
              <b>{data.miniSaved}</b>
              <span>gün kolay hali</span>
            </div>
            <div className="mini-stat">
              <b>{data.remaining}</b>
              <span>gün kaldı (bu yıl)</span>
            </div>
          </div>

          <div className="chain-legend">
            <span>
              <i className="link-ring full" /> yapıldı
            </span>
            <span>
              <i className="link-ring mini" /> kolay hali
            </span>
            <span>
              <i className="link-ring missed" /> yapılmadı
            </span>
            <span>
              <i className="link-ring off" /> planlı iş yok ya da atlandı
            </span>
            <span>
              <i className="link-ring future" /> gelecek gün
            </span>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }} role="img" aria-label={`${data.year}: ${data.rings} gün alışkanlık yapıldı`}>
            {months.map((m) => (
              <div key={m.name} style={{ '--m': m.color }}>
                <div className="chain-month">{m.name}</div>
                <div className="chain-row">
                  {m.days.map((d) => (
                    <i key={d.day} className={`link-ring ${d.off ? 'off' : d.status}`} title={d.day} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>Bu takvim ne gösteriyor?</b>
            <span className="sub" style={{ lineHeight: 1.45 }}>
              Her halka bir gündür. O gün en az bir alışkanlık yaptıysan halka renklenir. Yalnızca kolay halini yaptıysan halka ince görünür ve serin devam eder. Planlı alışkanlığın olmayan ve atladığın günler serini bozmaz.
            </span>
          </div>
        </>
      )}
      {toastView}
    </Screen>
  );
}
