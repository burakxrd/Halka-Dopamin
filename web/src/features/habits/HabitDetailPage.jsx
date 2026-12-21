import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ICONS, WEEKDAYS_LONG, listSubtitle } from './habitMeta.js';

const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
const monthTitle = (m) => new Date(m + '-15T12:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });

const DAY_STATUS = { done: 'yapıldı', mini: 'kolay hali yapıldı', none: 'yapılmadı', off: 'planda yok', future: 'henüz gelmedi' };
// "3 Aralık, yapıldı" (gun adi tarihin kendisinden; bugun hesaplanmaz)
const dayLabel = (d) => {
  const [y, m, day] = d.day.split('-').map(Number);
  const date = new Date(y, m - 1, day).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return `${date}, ${DAY_STATUS[d.status] ?? ''}`;
};

export default function HabitDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fromToday = useLocation().state?.from === 'today'; // Bugun'deki menuden gelindiyse oraya donulur
  const [month, setMonth] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [thisMonth, setThisMonth] = useState(null); // icinde bulunulan ay: sunucunun ilk cevabindan (cihaz saatine bakilmaz)
  const [toast, toastView] = useToast();

  useEffect(() => {
    habitApi
      .detail(id, month)
      .then((d) => {
        setData(d);
        if (!month) setThisMonth(d.month);
      })
      .catch((e) => setError(e.message));
  }, [id, month]);

  if (error) {
    return (
      <Screen>
        <BackLink to={fromToday ? '/' : '/aliskanliklar'}>{fromToday ? 'Bugün' : 'Alışkanlıklar'}</BackLink>
        <div className="card empty sub">{error}</div>
      </Screen>
    );
  }
  if (!data)
    return (
      <Screen>
        <BackLink to={fromToday ? '/' : '/aliskanliklar'}>{fromToday ? 'Bugün' : 'Alışkanlıklar'}</BackLink>
        <Skeleton height={160} />
        <Skeleton height={88} count={2} />
      </Screen>
    );

  const { habit: h } = data;
  const lead = (new Date(data.month + '-01T12:00').getDay() + 6) % 7; // ayin ilk gunu hangi haftaici
  const counted = ['daily', 'days'].includes(h.frequency);

  const archive = async () => {
    setBusy(true);
    try {
      await habitApi.archive(h.id);
      toast('Arşivlendi · Alışkanlıklar › Arşiv’den geri getirebilirsin');
      setTimeout(() => navigate('/aliskanliklar'), 1200);
    } catch (e) {
      setBusy(false);
      toast(e.message);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await habitApi.remove(h.id);
      navigate('/aliskanliklar', { replace: true });
    } catch (e) {
      setConfirm(false);
      setBusy(false);
      toast(e.message);
    }
  };

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to={fromToday ? '/' : '/aliskanliklar'}>{fromToday ? 'Bugün' : 'Alışkanlıklar'}</BackLink>
        <Link to={`/aliskanlik/${h.id}/duzenle`} className="nav-btn" style={{ display: 'flex', alignItems: 'center' }}>
          Düzenle
        </Link>
      </div>

      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <span className="badge" style={{ background: h.color, width: 52, height: 52, borderRadius: 14 }}>
          <Sf name={ICONS[h.icon]} size={26} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="h1" style={{ fontSize: 'var(--fs-28)', overflowWrap: 'anywhere' }}>
            {h.name}
          </h1>
          <div className="sub">{listSubtitle(h)}</div>
        </div>
      </div>

      <div className="stat3">
        <div className="mini-stat">
          <b>{counted ? `${data.current} gün` : '—'}</b>
          <span>şu anki seri</span>
        </div>
        <div className="mini-stat">
          <b>{counted ? `${data.longest} gün` : '—'}</b>
          <span>en uzun seri</span>
        </div>
        <div className="mini-stat">
          <b>{data.monthRate != null ? `%${data.monthRate}` : '—'}</b>
          <span>{data.month === thisMonth ? 'bu ay' : 'o ay'}</span>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="step-btn" aria-label="Önceki ay" onClick={() => setMonth(shiftMonth(data.month, -1))}>
            <Sf name="chevron.left" size={16} stroke={2.4} />
          </button>
          <b style={{ textTransform: 'capitalize' }}>{monthTitle(data.month)}</b>
          <button
            className="step-btn"
            aria-label="Sonraki ay"
            disabled={data.month >= thisMonth}
            style={{ opacity: data.month >= thisMonth ? 0.35 : 1 }}
            onClick={() => setMonth(shiftMonth(data.month, 1))}
          >
            <Sf name="chevron.right" size={16} stroke={2.4} />
          </button>
        </div>
        <div className="cal" style={{ '--c': h.color }}>
          {['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => (
            <span key={d} className="cal-head">
              {d}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={'b' + i} />
          ))}
          {data.days.map((d) => (
            // Durum renkle birlikte bicimle de ayrilir (kolay hali kesik cizgi) ve ekran okuyucu gunu durumuyla okur (UI-03, UI-16)
            <span key={d.day} className={`cal-day ${d.status}`} role="img" aria-label={dayLabel(d)}>
              <span aria-hidden="true">{Number(d.day.slice(8))}</span>
            </span>
          ))}
        </div>
        <div className="cal-legend" style={{ '--c': h.color }}>
          <span className="done">Yapıldı</span>
          <span className="mini">Kolay hali</span>
          <span className="none">Yapılmadı</span>
        </div>
      </div>

      {data.miniCount > 0 || data.weakestWeekday != null ? (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)', lineHeight: 1.45 }}>
          {data.miniCount > 0 && (
            <>
              Bu ay <b style={{ color: 'var(--text)' }}>{data.miniCount} kez</b> kolay halini yaptın.{' '}
            </>
          )}
          {data.weakestWeekday != null && (
            <>
              Bu alışkanlığı en az <b style={{ color: 'var(--text)' }}>{WEEKDAYS_LONG[data.weakestWeekday].toLocaleLowerCase('tr-TR')} günleri</b> yapıyorsun.
            </>
          )}
        </div>
      ) : null}

      <div className="section-label">YÖNET</div>
      <div className="list-card">
        <button className="list-row" disabled={busy} onClick={archive}>
          Arşivle
        </button>
        <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={() => setConfirm(true)}>
          Alışkanlığı Sil
        </button>
      </div>

      {confirm && (
        <Sheet title="Alışkanlık silinsin mi?" action="Vazgeç" onClose={() => setConfirm(false)}>
          <div className="sub">“{h.name}” ve tüm geçmişi silinir. Yalnızca ara vermek istiyorsan arşivle; geçmişi silinmez.</div>
          <button className="btn btn-danger" disabled={busy} onClick={remove}>
            Kalıcı Olarak Sil
          </button>
        </Sheet>
      )}
      {toastView}
    </Screen>
  );
}
