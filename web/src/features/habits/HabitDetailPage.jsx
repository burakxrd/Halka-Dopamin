import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { habitApi } from '../../core/api.js';
import { BackLink, ConfirmSheet, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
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
  return `${date}, ${d.skipped ? 'atlandı' : (DAY_STATUS[d.status] ?? '')}`;
};

export default function HabitDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  // Geri: Bugun'deki menuden gelindiyse Bugun'e; Gelisim'den gelindiyse gecmisten Gelisim'e
  // (secili donem korunur); dogrudan acildiysa Aliskanliklar
  const location = useLocation();
  const from = location.state?.from;
  // Arsivle/sil sonrasi gelinen sayfaya gecmisten donulur (Gelisim, Bugun ya da Aliskanliklar listesi);
  // detay dogrudan acildiysa (gecmiste onceki sayfa yok) Aliskanliklar'a, detayin yerine gecerek
  const leave = () => (location.key !== 'default' ? navigate(-1) : navigate('/aliskanliklar', { replace: true }));
  const backLink =
    from === 'today' ? (
      <BackLink to="/">Bugün</BackLink>
    ) : from === 'progress' ? (
      <BackLink
        to="/gelisim"
        onClick={(e) => {
          e.preventDefault();
          navigate(-1);
        }}
      >
        Gelişim
      </BackLink>
    ) : (
      <BackLink to="/aliskanliklar">Alışkanlıklar</BackLink>
    );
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
        {backLink}
        <div className="card empty sub">{error}</div>
      </Screen>
    );
  }
  if (!data)
    return (
      <Screen>
        {backLink}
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
      setTimeout(leave, 1200);
    } catch (e) {
      setBusy(false);
      toast.error(e.message);
    }
  };
  // Hata onay penceresinde kalir (ConfirmSheet)
  const remove = async () => {
    await habitApi.remove(h.id);
    leave();
  };

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {backLink}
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
            <span key={d.day} className={`cal-day ${d.skipped ? 'skipped' : d.status}`} role="img" aria-label={dayLabel(d)}>
              <span aria-hidden="true">{Number(d.day.slice(8))}</span>
            </span>
          ))}
        </div>
        <div className="cal-legend" style={{ '--c': h.color }}>
          <span className="done">Yapıldı</span>
          <span className="mini">Kolay hali</span>
          <span className="none">Yapılmadı</span>
          {data.days.some((d) => d.skipped) && <span className="skipped">Atlandı</span>}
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
        <ConfirmSheet
          title="Alışkanlık silinsin mi?"
          text={`“${h.name}” ve tüm geçmişi silinir. Yalnızca ara vermek istiyorsan arşivle; geçmişi silinmez.`}
          button="Kalıcı Olarak Sil"
          onYes={remove}
          onClose={() => setConfirm(false)}
        />
      )}
      {toastView}
    </Screen>
  );
}
