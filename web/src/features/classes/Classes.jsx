import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { classApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { PACKAGE_INFO } from '../packages/packageMeta.js';
import RedeemSheet from '../packages/RedeemSheet.jsx';

export const CLASS_NAME_MAX = 60;

// Arkadaslar > Sınıflarım: ogretmeni ve ogrencisi olunan siniflar, sinif kurma ve kodla katilma.
// Sinif kurmak Sinif Paketi ister (canCreate); yoksa paketi anlatan kart gorunur. Kodla katilmak herkese acik.
export default function Classes({ onChange }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null); // 'create' | 'join' | 'redeem'
  // Ust sayfaya (sekmedeki kilit) haber verir; ref: her cizimde yeni gelen fonksiyon yoklamayi yeniden baslatmasin
  const notify = useRef(onChange);
  notify.current = onChange;

  const load = useCallback(
    () =>
      classApi
        .list()
        .then((d) => {
          setData(d);
          setError('');
          notify.current?.(d);
        })
        .catch((e) => setError(e.message)),
    [],
  );
  // 60 sn: tek sorgu, kisinin siniflari (en fazla 15 satir)
  usePoll(load, 60_000);

  const open = (id) => {
    play('done');
    navigate(`/siniflar/${id}`);
  };

  if (!data) return error ? <Alert>{error}</Alert> : <Skeleton height={96} count={2} />;
  const teaching = data.classes.filter((c) => c.role === 'teacher');
  const learning = data.classes.filter((c) => c.role === 'student');

  return (
    <>
      <Alert>{error}</Alert>
      {!data.canCreate && teaching.length === 0 && <PackageCard onUnlock={() => setSheet('redeem')} />}
      {data.canCreate && data.classes.length === 0 && (
        <div className="card sub" style={{ fontSize: 15 }}>
          Bir sınıf kur ve kodunu öğrencilerinle paylaş. Ödevler ve teslimler sınıfın derslerinde toplanır.
        </div>
      )}
      {teaching.length > 0 && <ClassList label="ÖĞRETMENİ OLDUĞUN SINIFLAR" items={teaching} onOpen={(c) => navigate(`/siniflar/${c.id}`)} />}
      {learning.length > 0 && <ClassList label="ÖĞRENCİSİ OLDUĞUN SINIFLAR" items={learning} onOpen={(c) => navigate(`/siniflar/${c.id}`)} />}

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="dashed-btn" style={{ flex: 1 }} onClick={() => setSheet('join')}>
          Kodla Katıl
        </button>
        {data.canCreate && teaching.length < data.limits.teach && (
          <button className="dashed-btn" style={{ flex: 1 }} onClick={() => setSheet('create')}>
            + Sınıf Kur
          </button>
        )}
      </div>

      {sheet === 'redeem' && (
        <RedeemSheet
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet('create'); // paket acildi: hemen ilk sinifi kur
            load();
          }}
        />
      )}
      {sheet === 'create' && (
        <FormSheet
          title="Yeni Sınıf"
          hint="Sınıfı kuran öğretmen olur. Ders açar, ödev verir ve teslimleri görürsün."
          label="Sınıfın adı"
          placeholder="Örneğin: 9-A Matematik"
          maxLength={CLASS_NAME_MAX}
          submit="Sınıfı Kur"
          minLength={2}
          onSave={async (name) => open((await classApi.create(name)).id)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'join' && (
        <FormSheet
          title="Sınıfa Katıl"
          hint="Öğretmeninin verdiği sınıf kodunu yaz. Sınıf arkadaşların seni ve teslimlerini görmez; yalnızca öğretmenin görür."
          label="Sınıf kodu"
          placeholder="SNF-XXXXXX"
          maxLength={12}
          submit="Katıl"
          minLength={6}
          code
          onSave={async (code) => open((await classApi.join(code)).id)}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  );
}

function ClassList({ label, items, onOpen }) {
  return (
    <>
      <div className="section-label">{label}</div>
      <div className="list-card">
        {items.map((c) => (
          <button key={c.id} className="list-row" onClick={() => onOpen(c)}>
            <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
              <Sf name={c.role === 'teacher' ? 'graduationcap' : 'book'} size={16} stroke={2} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', overflowWrap: 'anywhere' }}>{c.name}</span>
              <span className="small">
                {c.role === 'teacher' ? `${c.students} öğrenci` : 'Öğrencisin'}
                {c.locked && ' · Salt okunur'}
              </span>
            </span>
            <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
          </button>
        ))}
      </div>
    </>
  );
}

// Tek alanli pencere (sinif adi ya da kod). Hata pencerede gorunur, pencere kapanmaz.
function FormSheet({ title, hint, label, placeholder, maxLength, minLength, submit, code = false, onSave, onClose }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = value.trim().length >= minLength && !busy;
  const save = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      await onSave(value);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Sheet title={title} action="Vazgeç" onClose={onClose}>
      <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={save}>
        <div className="sub" style={{ fontSize: 15 }}>
          {hint}
        </div>
        <input
          className="input-plain"
          aria-label={label}
          placeholder={placeholder}
          maxLength={maxLength}
          autoCapitalize={code ? 'characters' : 'sentences'}
          autoComplete="off"
          enterKeyHint="go"
          value={value}
          onChange={(e) => setValue(code ? e.target.value.toUpperCase() : e.target.value)}
        />
        {error && (
          <div className="small" role="alert" style={{ color: 'var(--red)' }}>
            {error}
          </div>
        )}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          {submit}
        </button>
      </form>
    </Sheet>
  );
}

// Sinif Paketi kapaliyken: paketin anlatimi, lisans kodu ve ogrenci icin kodla katilma
function PackageCard({ onUnlock }) {
  const info = PACKAGE_INFO.classroom;
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
          <Sf name="lock" size={16} stroke={2} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 17 }}>{info.name}</b>
          <span className="small">Ek paket</span>
        </span>
      </div>
      <div className="sub" style={{ fontSize: 15 }}>
        {info.pitch}
      </div>
      <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {info.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button className="btn btn-primary" onClick={onUnlock}>
        Lisans Kodunu Gir
      </button>
      <div className="small">Öğrenciysen pakete ihtiyacın yok: öğretmeninin verdiği sınıf koduyla aşağıdan katıl.</div>
    </div>
  );
}
