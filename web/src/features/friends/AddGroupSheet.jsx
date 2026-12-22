import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { circleApi, classApi } from '../../core/api.js';
import { isIosApp } from '../../core/screenTime.js';
import { play } from '../../core/sound.js';
import { Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import { GROUP_TYPES, lower, TYPE_KEYS, wordsFor } from '../classes/groupTypes.js';
import { PACKAGE_INFO } from '../packages/packageMeta.js';
import RedeemSheet from '../packages/RedeemSheet.jsx';

export const CLASS_NAME_MAX = 60;
export const CIRCLE_NAME_MAX = 30; // sunucudaki CIRCLE_NAME_MAX ile ayni

// "Grup ekle": once tur secilir. Arkadas grubu herkese acik; digerleri Grup Paketi ister (kilitli gorunur).
// Kodla katilmak her turde ucretsiz.
export default function AddGroupSheet({ circles, classes, onPackage, onClose }) {
  const navigate = useNavigate();
  const [step, setStep] = useState('pick'); // 'pick' | 'friends' | 'join' | 'package' | 'redeem' | grup turu
  const [wanted, setWanted] = useState(null); // paket acilinca donulecek tur
  const { plan } = classes;
  const friendsFull = circles.groups.length >= circles.max;
  const classFull = plan.paid && !classes.canCreate;

  const choose = (type) => {
    if (plan.paid) return setStep(type);
    setWanted(type);
    setStep('package');
  };

  if (step === 'friends') {
    return (
      <NameSheet
        title="Yeni Arkadaş Grubu"
        text="En fazla 6 kişi olabilirsiniz. Grubu kurunca arkadaşına göndereceğin davet bağlantısı çıkar."
        sample="Örneğin: Ev arkadaşları"
        max={CIRCLE_NAME_MAX}
        onClose={onClose}
        onSave={async (name) => {
          const { id, ...invite } = await circleApi.create(name);
          play('done');
          navigate(`/arkadaslar/grup/${id}`, { state: { invite } });
        }}
      />
    );
  }
  if (step === 'join') return <JoinSheet onClose={onClose} />;
  if (step === 'package') return <PackageSheet onUnlock={() => setStep('redeem')} onClose={onClose} />;
  if (step === 'redeem') {
    return (
      <RedeemSheet
        onClose={onClose}
        onDone={() => {
          onPackage();
          setStep(wanted); // paket acildi: secilen turde grubu hemen kur
        }}
      />
    );
  }
  if (step !== 'pick') {
    const w = wordsFor(step);
    return (
      <NameSheet
        title={w.label}
        text={`Sen ${lower(w.manager)} olursun: ${lower(w.project)} açar, ${lower(w.task)} verir, teslimleri görürsün.`}
        sample={w.sample}
        max={CLASS_NAME_MAX}
        onClose={onClose}
        onSave={async (name) => {
          const { id } = await classApi.create(name, step);
          play('done');
          navigate(`/siniflar/${id}`);
        }}
      />
    );
  }

  return (
    <Sheet title="Grup Ekle" action="Vazgeç" onClose={onClose}>
      <div className="list-card">
        <TypeRow
          icon="heart"
          label="Arkadaş grubu"
          hint={friendsFull ? `En fazla ${circles.max} arkadaş grubunda olabilirsin` : 'Dürtün, birlikte proje yapın, oyun oynayın'}
          disabled={friendsFull}
          onClick={() => setStep('friends')}
        />
        {/* iPhone uygulamasinda paketi olmayana kilitli turler gosterilmez (App Store 3.1.1) */}
        {(plan.paid || !isIosApp) && TYPE_KEYS.map((k) => (
          <TypeRow
            key={k}
            icon={GROUP_TYPES[k].icon}
            label={GROUP_TYPES[k].label}
            hint={classFull ? `En fazla ${plan.maxGroups} grup kurabilirsin` : GROUP_TYPES[k].hint}
            locked={!plan.paid}
            disabled={classFull}
            onClick={() => choose(k)}
          />
        ))}
      </div>
      <button className="dashed-btn" onClick={() => setStep('join')}>
        Kodla Katıl
      </button>
    </Sheet>
  );
}

function TypeRow({ icon, label, hint, locked = false, disabled, onClick }) {
  return (
    <button type="button" className="list-row" disabled={disabled} style={disabled ? { opacity: 0.5 } : undefined} onClick={onClick}>
      <span className="row-icon" style={{ background: 'var(--glass2)', color: 'var(--text)' }}>
        <Sf name={icon} size={16} stroke={2} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block' }}>{label}</span>
        <span className="small">{hint}</span>
      </span>
      {locked ? (
        <span className="small" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Sf name="lock" size={15} stroke={2} />
          Paket
        </span>
      ) : (
        <Sf name="chevron.right" size={14} stroke={2.2} style={{ color: 'var(--sub2)' }} />
      )}
    </button>
  );
}

// Hatayi pencerede gosterir, pencere kapanmaz
const useSubmit = (onSave) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (value) => {
    setBusy(true);
    setError('');
    try {
      await onSave(value);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const errorView = error && (
    <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
      {error}
    </div>
  );
  return { busy, submit, errorView };
};

export function NameSheet({ title, text, sample, max, initial = '', button = 'Grubu Kur', onSave, onClose }) {
  const [name, setName] = useState(initial);
  const { busy, submit, errorView } = useSubmit(onSave);
  const ready = name.trim().length >= 2 && !busy;
  return (
    <Sheet title={title} action="Vazgeç" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) submit(name);
        }}
      >
        {text && (
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
            {text}
          </div>
        )}
        <input
          className="input-plain"
          aria-label="Grubun adı"
          placeholder={sample}
          maxLength={max}
          autoComplete="off"
          enterKeyHint="go"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {errorView}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          {button}
        </button>
      </form>
    </Sheet>
  );
}

// Tek kutu, iki tur kod: HLK- arkadas daveti (once davet sayfasi acilir), GRP- / eski SNF- diger gruplar
function JoinSheet({ onClose }) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const raw = code.replace(/[^A-Z0-9]/g, '');
  const { busy, submit, errorView } = useSubmit(async () => {
    if (raw.startsWith('HLK')) return navigate(`/arkadaslar/davet/${raw}`);
    const { id } = await classApi.join(code);
    play('done');
    navigate(`/siniflar/${id}`);
  });
  const ready = /^(HLK|GRP|SNF)[A-Z0-9]{6}$/.test(raw) && !busy;
  return (
    <Sheet title="Kodla Katıl" action="Vazgeç" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) submit();
        }}
      >
        <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
          Sana gönderilen kodu baştaki harfleriyle yaz. Arkadaş grubu kodları HLK, diğer gruplar GRP ile başlar.
        </div>
        <input
          className="input-plain"
          aria-label="Grup kodu"
          placeholder="HLK-XXXXXX ya da GRP-XXXXXX"
          maxLength={12}
          autoCapitalize="characters"
          autoComplete="off"
          enterKeyHint="go"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
        {errorView}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          Devam
        </button>
      </form>
    </Sheet>
  );
}

// Kilitli tur secildi: Grup Paketi'nin anlatimi ve lisans kodu
function PackageSheet({ onUnlock, onClose }) {
  const info = PACKAGE_INFO.classroom;
  return (
    <Sheet title={info.name} action="Kapat" onClose={onClose}>
      <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
        Sınıf, iş ekibi, kurs ya da topluluk kurmak için {info.name} gerekir. Arkadaş grubu kurmak ve kodla katılmak ücretsizdir.
      </div>
      <ul className="small" style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 4 }}>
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
