import { useEffect, useState } from 'react';
import { progressApi } from '../../core/api.js';
import { BackLink, Screen, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

const MONTHS = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK'];
// Her ayin kendi rengi
const MONTH_COLORS = ['#ff5f8f', '#e9579f', '#c95fd8', '#a066f0', '#7c6cf0', '#5e8bff', '#4fb0f5', '#34c3b5', '#3cc76a', '#9cc84a', '#f2b13c', '#ff8a5b'];

// "Zinciri kirma": yilin her gunu bir halka
export default function ChainPage() {
  const [data, setData] = useState(null);
  const [toast, toastView] = useToast({ low: true });

  useEffect(() => {
    progressApi.chain().then(setData).catch(() => {});
  }, []);

  const share = async () => {
    const text = `Halka · ${data.year}: ${data.rings} halka, en uzun zincir ${data.longest} gün.`;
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
  const todayLabel = data ? new Date(data.today + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) : '';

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

      {data && (
        <>
          <div>
            <div className="sub">Zinciri kırma · {data.year}</div>
            <h1 className="h1">{data.rings} halka</h1>
            <div className="sub">
              Bugün {todayLabel} · seri {data.streak} gün
            </div>
          </div>

          <div className="stat3">
            <div className="mini-stat">
              <b>{data.longest} gün</b>
              <span>en uzun zincir</span>
            </div>
            <div className="mini-stat">
              <b>{data.miniSaved}</b>
              <span>mini halle kurtarılan</span>
            </div>
            <div className="mini-stat">
              <b>{data.remaining}</b>
              <span>gün kaldı</span>
            </div>
          </div>

          <div className="chain-legend">
            <span>
              <i className="link-ring full" /> tam gün
            </span>
            <span>
              <i className="link-ring mini" /> mini hal
            </span>
            <span>
              <i className="link-ring missed" /> kaçan gün
            </span>
            <span>
              <i className="link-ring future" /> gelecek
            </span>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} role="img" aria-label={`${data.year} zinciri: ${data.rings} gün tamamlandı`}>
            {months.map((m) => (
              <div key={m.name} style={{ '--m': m.color }}>
                <div className="chain-month">{m.name}</div>
                <div className="chain-row">
                  {m.days.map((d) => (
                    <i key={d.day} className={`link-ring ${d.status}`} title={d.day} />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <b>Zinciri kırma</b>
            <span className="sub" style={{ lineHeight: 1.45 }}>
              Her gün bir halka. Bir alışkanlığını tamamladığın her gün halka ayın renginde dolar ve bir öncekine kenetlenir. Mini hal ince halka bırakır, zincir kopmaz. Kaçan gün
              kesik kalır; ertesi gün kaldığın yerden devam edersin.
            </span>
          </div>
        </>
      )}
      {toastView}
    </Screen>
  );
}
