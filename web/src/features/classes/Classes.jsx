import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { classApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, Sheet, Skeleton } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { PACKAGE_INFO } from '../packages/packageMeta.js';
import RedeemSheet from '../packages/RedeemSheet.jsx';
import { GROUP_TYPES, lower, TYPE_KEYS, wordsFor } from './groupTypes.js';

export const CLASS_NAME_MAX = 60;

// Arkadaslar > Gruplarım: yonetilen ve uye olunan gruplar (sinif, ekip, kurs, topluluk), grup kurma ve kodla katilma.
// Herkes ucretsiz 1 grup kurar; sinira gelince Grup Paketi anlatilir. Kodla katilmak herkese acik.
export default function Classes() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null); // 'create' | 'join' | 'package' | 'redeem'

  const load = useCallback(
    () =>
      classApi
        .list()
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [],
  );
  // 60 sn: tek sorgu, kisinin gruplari (en fazla 20 satir)
  usePoll(load, 60_000);

  const open = (id) => {
    play('done');
    navigate(`/siniflar/${id}`);
  };

  if (!data) return error ? <Alert>{error}</Alert> : <Skeleton height={96} count={2} />;
  const managing = data.classes.filter((c) => c.role === 'teacher');
  const joined = data.classes.filter((c) => c.role === 'student');
  const plan = data.plan ?? { paid: false, groups: 0, maxGroups: 1, maxMembers: 10 };
  // Ucretsiz planda sinir doldu: "Grup Kur" paketi anlatir. Paketle sinir dolduysa dugme gizlenir.
  const upsell = !data.canCreate && !plan.paid;

  return (
    <>
      <Alert>{error}</Alert>
      {data.classes.length === 0 && (
        <div className="card sub" style={{ fontSize: 15 }}>
          Sınıfın, iş ekibin, kursun ya da kulübün için bir grup kur ve kodunu paylaş. Görev ver, teslimleri tek yerden takip et.
        </div>
      )}
      {managing.length > 0 && <ClassList label="YÖNETTİĞİN GRUPLAR" items={managing} onOpen={(c) => navigate(`/siniflar/${c.id}`)} />}
      {joined.length > 0 && <ClassList label="ÜYESİ OLDUĞUN GRUPLAR" items={joined} onOpen={(c) => navigate(`/siniflar/${c.id}`)} />}

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="dashed-btn" style={{ flex: 1 }} onClick={() => setSheet('join')}>
          Kodla Katıl
        </button>
        {(data.canCreate || upsell) && (
          <button className="dashed-btn" style={{ flex: 1 }} onClick={() => setSheet(upsell ? 'package' : 'create')}>
            + Grup Kur
          </button>
        )}
      </div>
      <div className="small" style={{ textAlign: 'center' }}>
        {plan.paid
          ? `Grup Paketi açık · ${plan.groups}/${plan.maxGroups} grup, grup başına ${plan.maxMembers} üye`
          : `Ücretsiz plan · ${plan.groups}/${plan.maxGroups} grup, en fazla ${plan.maxMembers} üye`}
      </div>

      {sheet === 'package' && <PackageSheet onUnlock={() => setSheet('redeem')} onClose={() => setSheet(null)} />}
      {sheet === 'redeem' && (
        <RedeemSheet
          onClose={() => setSheet(null)}
          onDone={() => {
            setSheet('create'); // paket acildi: hemen yeni grubu kur
            load();
          }}
        />
      )}
      {sheet === 'create' && (
        <CreateSheet
          maxMembers={plan.maxMembers}
          onSave={async (name, type) => open((await classApi.create(name, type)).id)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'join' && <JoinSheet onSave={async (code) => open((await classApi.join(code)).id)} onClose={() => setSheet(null)} />}
    </>
  );
}

function ClassList({ label, items, onOpen }) {
  return (
    <>
      <div className="section-label">{label}</div>
      <div className="list-card">
        {items.map((c) => {
          const w = wordsFor(c.type);
          return (
            <button key={c.id} className="list-row" onClick={() => onOpen(c)}>
              <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
                <Sf name={w.icon} size={16} stroke={2} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', overflowWrap: 'anywhere' }}>{c.name}</span>
                <span className="small">
                  {w.label}
                  {c.role === 'teacher' && ` · ${c.students} üye`}
                  {c.role === 'teacher' && !c.owner && ` · ${w.manager}`}
                  {c.locked && ' · Salt okunur'}
                </span>
              </span>
              <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
            </button>
          );
        })}
      </div>
    </>
  );
}

// Hatayi pencerede gosterir, pencere kapanmaz
const useSubmit = (onSave) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (...args) => {
    setBusy(true);
    setError('');
    try {
      await onSave(...args);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const errorView = error && (
    <div className="small" role="alert" style={{ color: 'var(--red)' }}>
      {error}
    </div>
  );
  return { busy, submit, errorView };
};

// Yeni grup: once tur, sonra ad. Tur, grubun ekrandaki kelimelerini belirler.
function CreateSheet({ maxMembers, onSave, onClose }) {
  const [type, setType] = useState('class');
  const [name, setName] = useState('');
  const { busy, submit, errorView } = useSubmit(onSave);
  const w = wordsFor(type);
  const ready = name.trim().length >= 2 && !busy;
  return (
    <Sheet title="Yeni Grup" action="Vazgeç" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) submit(name, type);
        }}
      >
        <div className="list-card" role="radiogroup" aria-label="Grubun türü">
          {TYPE_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={type === k}
              className="list-row"
              onClick={() => setType(k)}
            >
              <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
                <Sf name={GROUP_TYPES[k].icon} size={16} stroke={2} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block' }}>{GROUP_TYPES[k].label}</span>
                <span className="small">{GROUP_TYPES[k].hint}</span>
              </span>
              {type === k && <Sf name="checkmark" size={16} stroke={2.4} style={{ color: 'var(--acc)' }} />}
            </button>
          ))}
        </div>
        <div className="sub" style={{ fontSize: 15 }}>
          Sen {lower(w.manager)} olursun: {lower(w.project)} açar, {lower(w.task)} verir, teslimleri görürsün. Grupta en fazla {maxMembers} üye
          olabilir.
        </div>
        <input
          className="input-plain"
          aria-label="Grubun adı"
          placeholder={w.sample}
          maxLength={CLASS_NAME_MAX}
          autoComplete="off"
          enterKeyHint="go"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {errorView}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          Grubu Kur
        </button>
      </form>
    </Sheet>
  );
}

function JoinSheet({ onSave, onClose }) {
  const [code, setCode] = useState('');
  const { busy, submit, errorView } = useSubmit(onSave);
  const ready = code.trim().length >= 6 && !busy;
  return (
    <Sheet title="Gruba Katıl" action="Vazgeç" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) submit(code);
        }}
      >
        <div className="sub" style={{ fontSize: 15 }}>
          Grubun yöneticisinin verdiği kodu yaz (öğretmen, yönetici, eğitmen ya da lider). Teslimlerini kimin göreceğini grubun ayarı belirler.
        </div>
        <input
          className="input-plain"
          aria-label="Grup kodu"
          placeholder="GRP-XXXXXX"
          maxLength={12}
          autoCapitalize="characters"
          autoComplete="off"
          enterKeyHint="go"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        {errorView}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          Katıl
        </button>
      </form>
    </Sheet>
  );
}

// Ucretsiz plan doldu: Grup Paketi'nin anlatimi ve lisans kodu
function PackageSheet({ onUnlock, onClose }) {
  const info = PACKAGE_INFO.classroom;
  return (
    <Sheet title={info.name} action="Kapat" onClose={onClose}>
      <div className="sub" style={{ fontSize: 15 }}>
        Ücretsiz planda 1 grup kurabilirsin. Daha fazla grup ve üye için {info.name} gerekir.
      </div>
      <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {info.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button className="btn btn-primary" onClick={onUnlock}>
        Lisans Kodunu Gir
      </button>
    </Sheet>
  );
}
