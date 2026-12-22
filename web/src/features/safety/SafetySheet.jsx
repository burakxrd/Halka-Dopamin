import { useState } from 'react';
import { safetyApi } from '../../core/api.js';
import AutoGrowText from '../../ui/AutoGrowText.jsx';
import { Alert, ConfirmSheet, Sheet } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';

// Sunucudaki COMPLAINT_REASONS ve COMPLAINT_DETAILS_MAX ile ayni
const REASONS = [
  { id: 'abuse', label: 'Hakaret ya da taciz' },
  { id: 'sexual', label: 'Cinsel içerik' },
  { id: 'violence', label: 'Şiddet ya da tehdit' },
  { id: 'spam', label: 'İstenmeyen içerik' },
  { id: 'other', label: 'Başka bir neden' },
];
const DETAILS_MAX = 500;

function ComplaintSheet({ person, post, onClose, onDone }) {
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const needsText = reason === 'other' && !details.trim();
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await safetyApi.complain({ ...(post ?? { userId: person.id }), reason, details: details.trim() || undefined });
    } catch (e) {
      setError(e.message);
      setBusy(false);
      return;
    }
    onDone('Şikâyetin bize ulaştı');
  };
  return (
    <Sheet title={post ? 'Paylaşımı şikâyet et' : `${person.name} adlı kişiyi şikâyet et`} action="Vazgeç" onClose={onClose}>
      <div className="sub">Şikâyetini Halka ekibi inceler. {person.name} bunu senin gönderdiğini görmez.</div>
      <div className="list-card" style={{ background: 'var(--field)' }}>
        {REASONS.map((r) => (
          <button key={r.id} className="list-row" aria-pressed={reason === r.id} onClick={() => setReason(r.id)}>
            <span style={{ flex: 1 }}>{r.label}</span>
            {reason === r.id && <Sf name="checkmark" size={18} stroke={2.4} style={{ color: 'var(--acc)' }} />}
          </button>
        ))}
      </div>
      <AutoGrowText
        aria-label="Açıklama"
        placeholder={reason === 'other' ? 'Ne olduğunu kısaca yaz' : 'Eklemek istediğin bir şey varsa yaz (isteğe bağlı)'}
        maxLength={DETAILS_MAX}
        value={details}
        onChange={setDetails}
      />
      <Alert>{error}</Alert>
      <button className="btn btn-primary" disabled={!reason || needsText || busy} onClick={send}>
        {busy ? 'Gönderiliyor…' : 'Şikâyeti Gönder'}
      </button>
    </Sheet>
  );
}

// Kisi ya da paylasim icin sikayet ve engelleme. post: { activityId, reportId } verilirse paylasim sikayet edilir.
// start: 'menu' | 'complain' | 'block'. onDone(mesaj): islem bitti, cagiran sayfa pencereyi kapatir ve yeniden yukler.
export default function SafetySheet({ person, post = null, start = 'menu', onClose, onDone }) {
  const [step, setStep] = useState(start);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const unblock = async () => {
    setBusy(true);
    setError('');
    try {
      await safetyApi.unblock(person.id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
      return;
    }
    onDone(`${person.name} artık engelli değil`);
  };

  if (step === 'complain') return <ComplaintSheet person={person} post={post} onClose={onClose} onDone={onDone} />;
  if (step === 'block') {
    return (
      <ConfirmSheet
        title={`${person.name} engellensin mi?`}
        text="Paylaşımlarını görmezsin. Birbirinizin gününü ve fotoğrafını göremez, dürtme, destek ve oyun daveti gönderemezsiniz. Süren oyunlarınız silinir. Ona haber verilmez. Ortak projelerdeki paylaşımlarını o görmeye devam eder; istemiyorsan gruptan ayrıl."
        button="Engelle"
        busyLabel="Engelleniyor…"
        onYes={async () => {
          await safetyApi.block(person.id);
          onDone(`${person.name} engellendi`);
        }}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet title={person.name} action="Vazgeç" onClose={onClose}>
      <div className="list-card" style={{ background: 'var(--field)' }}>
        <button className="list-row" onClick={() => setStep('complain')}>
          <Sf name="hand.raised" size={20} />
          Şikâyet et
        </button>
        {person.blocked ? (
          <button className="list-row" disabled={busy} onClick={unblock}>
            <Sf name="person" size={20} />
            {busy ? 'Kaldırılıyor…' : 'Engeli kaldır'}
          </button>
        ) : (
          <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={() => setStep('block')}>
            <Sf name="lock" size={20} />
            Engelle
          </button>
        )}
      </div>
      <Alert>{error}</Alert>
    </Sheet>
  );
}
