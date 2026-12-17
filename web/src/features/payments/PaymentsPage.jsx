import { useState } from 'react';
import { paymentsApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { enablePush, pushPermission } from '../../core/push.js';
import { play } from '../../core/sound.js';
import { parseNumber } from '../../core/number.js';
import { useAction } from '../../core/useAction.js';
import { useQuery } from '../../core/useQuery.js';
import { BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import { ServiceIcon } from './ServiceIcon.jsx';
import { CATEGORIES, KINDS, LEADS, PAYMENT_LIMIT, PAYMENT_NAME_MAX, SERVICES, isFinished, leftText, monthlyTotal, tl, yearlyTotal } from './paymentData.js';

// Duzenli odemeler: kira, fatura, taksit, aidat ve abonelikler. Veri hesapta; gunu yaklasinca sunucu bildirim yollar.

const ErrorText = ({ children }) =>
  children ? (
    <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
      {children}
    </div>
  ) : null;

// onPaid verilirse satirin altinda "Ödendi" dugmesi cikar (yaklasan odemeler)
function Row({ p, onOpen, onPaid, busy }) {
  const done = isFinished(p);
  const soon = !done && p.daysLeft <= 3;
  const row = (
    <button className="reminder-note reminder-row" style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left' }} onClick={() => onOpen(p)}>
      <ServiceIcon service={p.service} kind={p.kind} name={p.name} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontWeight: 600 }}>{p.name}</span>
        <span className="small">
          Her ayın {p.day}. günü{p.remaining > 0 ? ` · ${p.remaining} taksit kaldı` : ''}{p.category ? ` · ${CATEGORIES[p.category]}` : ''}
        </span>
      </span>
      <span style={{ textAlign: 'right' }}>
        <span style={{ display: 'block', fontWeight: 600 }}>{tl(p.amount)}</span>
        <span className="small" style={soon ? { color: p.daysLeft === 0 ? 'var(--red-text)' : 'var(--late-text)', fontWeight: 600 } : undefined}>
          {done ? 'Bitti' : leftText(p.daysLeft)}
        </span>
      </span>
    </button>
  );
  if (!onPaid) return row;
  return (
    <div>
      {row}
      <button className="nav-btn" style={{ display: 'block', marginLeft: 'auto', padding: '0 16px' }} disabled={busy} aria-label={`${p.name}: ödendi olarak işaretle`} onClick={() => onPaid(p)}>
        Ödendi
      </button>
    </div>
  );
}

const Section = ({ title, items, ...rowProps }) =>
  items.length > 0 && (
    <>
      <div className="small" style={{ fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase', margin: '8px 4px 0' }}>{title}</div>
      <GlassCard>
        {items.map((p) => (
          <Row key={p.id} p={p} {...rowProps} />
        ))}
      </GlassCard>
    </>
  );

export default function PaymentsPage() {
  const { data, error, reload } = useQuery('payments', paymentsApi.list);
  const [open, setOpen] = useState(null); // 'yeni' ya da duzenlenen odeme
  const list = data?.payments;
  const [showAll, setShowAll] = useState(false);
  const month = list ? monthlyTotal(list) : 0;
  // Her odeme tek bolumde gorunur: yaklasan, biten ya da kendi turu
  const active = list?.filter((p) => !isFinished(p)) ?? [];
  const upcoming = active.filter((p) => p.daysLeft <= 7);
  const later = active.filter((p) => p.daysLeft > 7);
  const regular = later.filter((p) => p.kind !== 'subscription');
  const subs = later.filter((p) => p.kind === 'subscription');
  const finished = list?.filter(isFinished) ?? [];
  const [toast, toastView] = useToast();
  const [busy, setBusy] = useState(false); // cift dokunus ikinci istek gondermesin
  const markPaid = async (p, paid) => {
    setBusy(true);
    try {
      await paymentsApi.pay(p.id, p.nextDue, paid);
      play(paid ? 'done' : 'undo');
      if (paid) toast(`${p.name} ödendi`, () => markPaid(p, false));
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
      reload();
    }
  };
  const shown = (items) => (showAll ? items : items.slice(0, 10)); // buyuyebilen liste: sabit sayida, sonra "daha fazla"

  return (
    <Screen>
      <BackLink to="/">Bugün</BackLink>
      <h1 className="h1">Düzenli ödemeler</h1>
      {!list && error && (
        <>
          <ErrorText>{error}</ErrorText>
          <button className="btn btn-soft" onClick={reload}>Tekrar dene</button>
        </>
      )}
      {!list && !error && <Skeleton count={3} />}
      {list && (
        <>
          <GlassCard>
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div className="small">Aylık toplam</div>
                <div style={{ fontSize: 'var(--fs-28)', fontWeight: 800 }}>{tl(month)}</div>
              </div>
              <div style={{ flex: 1 }}>
                <div className="small">12 aylık toplam</div>
                <div style={{ fontSize: 'var(--fs-28)', fontWeight: 800 }}>{tl(yearlyTotal(list))}</div>
              </div>
            </div>
          </GlassCard>
          <Section title="Yaklaşan (7 gün)" items={upcoming} onOpen={setOpen} onPaid={(p) => markPaid(p, true)} busy={busy} />
          <Section title="Düzenli ödemeler" items={shown(regular)} onOpen={setOpen} />
          <Section title="Abonelikler" items={shown(subs)} onOpen={setOpen} />
          <Section title="Biten taksitler" items={shown(finished)} onOpen={setOpen} />
          {!showAll && (regular.length > 10 || subs.length > 10 || finished.length > 10) && (
            <button className="btn btn-soft" onClick={() => setShowAll(true)}>Daha fazla göster</button>
          )}
          {list.length === 0 && <div className="sub">Henüz ödeme yok. Kira, fatura, taksit, aidat ya da bir abonelik ekle; gününde bildirim gelsin.</div>}
          {list.length < PAYMENT_LIMIT ? (
            <button className="btn btn-strong" onClick={() => setOpen('yeni')}>
              <Sf name="plus" size={18} /> Ödeme ekle
            </button>
          ) : (
            <div className="small">En fazla {PAYMENT_LIMIT} ödeme olabilir.</div>
          )}
        </>
      )}
      {open && <PaymentSheet item={open === 'yeni' ? null : open} onClose={() => setOpen(null)} onSaved={reload} />}
      {toastView}
    </Screen>
  );
}

const KIND_ORDER = ['subscription', 'rent', 'bill', 'installment', 'dues', 'other'];

// Ekle / duzenle / sil
function PaymentSheet({ item, onClose, onSaved }) {
  const [kind, setKind] = useState(item?.kind ?? 'subscription');
  const [service, setService] = useState(item?.service ?? null);
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? String(item.amount).replace('.', ',') : '');
  const [day, setDay] = useState(item ? String(item.day) : '');
  const firstRemaining = item?.remaining ? String(item.remaining) : '';
  const [remaining, setRemaining] = useState(firstRemaining); // kalan taksit; bos: suresiz
  const [category, setCategory] = useState(item?.category ?? 'entertainment');
  const [leads, setLeads] = useState(item?.leads ?? [3, 1, 0]);
  const [confirm, setConfirm] = useState(false);
  const [find, setFind] = useState('');
  const [more, setMore] = useState(false);
  const [perm, setPerm] = useState(pushPermission);
  const { prefs } = usePrefs();

  const pick = (id) => {
    setService(id);
    if (id) {
      setName(SERVICES[id].name);
      setCategory(SERVICES[id].category);
    }
  };
  // Ilk 8 servis gorunur; aramada hepsi taranir, "Daha fazla" hepsini acar
  const q = find.trim().toLocaleLowerCase('tr');
  const all = Object.entries(SERVICES);
  const services = q ? all.filter(([, s]) => s.name.toLocaleLowerCase('tr').includes(q)) : more ? all : all.slice(0, 8);
  const toggleLead = (n) => setLeads((l) => (l.includes(n) ? l.filter((x) => x !== n) : [...l, n]));

  const save = useAction(async () => {
    const body = { name, kind, amount: parseNumber(amount), day: Number(day), leads, ...(kind === 'subscription' ? { service, category } : {}) };
    // Dokunulmadiysa gonderilmez: sunucudaki bitis korunur (biten taksit suresize donmesin)
    if (kind === 'installment' && (item?.kind !== kind || remaining !== firstRemaining)) body.remaining = remaining ? Number(remaining) : null;
    if (Number.isNaN(body.amount)) throw new Error('Geçerli bir tutar yaz. Örn. 1.250 ya da 1.250,50');
    // Izin istegi dokunusla ayni anda olmali (iPhone baska turlu sormaz); kayit izni beklemez
    if (perm === 'default' && leads.length) enablePush().then(setPerm).catch((e) => console.error('Bildirim izni:', e.message));
    await (item ? paymentsApi.update(item.id, body) : paymentsApi.create(body));
    play('done');
    onSaved();
    onClose();
  });
  const remove = useAction(async () => {
    await paymentsApi.remove(item.id);
    play('undo');
    onSaved();
    onClose();
  });

  if (confirm)
    return (
      <Sheet title="Ödeme silinsin mi?" action="Vazgeç" onClose={() => setConfirm(false)}>
        <div className="sub">“{item.name}” ({tl(item.amount)}) silinecek; toplamlardan çıkar ve bildirimi gelmez. Bu geri alınamaz.</div>
        <ErrorText>{remove.error}</ErrorText>
        <button className="btn btn-primary" style={{ background: 'var(--red)' }} disabled={remove.busy} onClick={remove.run}>Sil</button>
      </Sheet>
    );

  return (
    <Sheet title={item ? 'Ödemeyi düzenle' : 'Yeni ödeme'} action="Vazgeç" onClose={onClose}>
      <div className="chips">
        {KIND_ORDER.map((k) => (
          <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {KINDS[k].label}
          </button>
        ))}
      </div>
      {kind === 'subscription' && (
        <>
          <input className="input-plain" style={{ height: 44 }} aria-label="Servis ara" placeholder="Servis ara (örn. Claude)" value={find} onChange={(e) => setFind(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
            {[...services, [null, { name: 'Diğer' }]].map(([id, s]) => (
              <button key={id ?? 'diger'} className="svc-tile" aria-pressed={service === id} onClick={() => pick(id)}>
                {id ? <ServiceIcon service={id} size={40} /> : <ServiceIcon kind="other" size={40} />}
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          {!q && !more && (
            <button className="btn btn-soft" style={{ height: 40 }} onClick={() => setMore(true)}>
              Daha fazla servis ({all.length - 8})
            </button>
          )}
        </>
      )}
      <input className="input-plain" aria-label="Ad" placeholder="Ad (örn. Kira)" maxLength={PAYMENT_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
      <div style={{ display: 'flex', gap: 8 }}>
        <input className="input-plain" style={{ flex: 1, minWidth: 0 }} aria-label="Tutar (₺)" placeholder="Tutar ₺" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="input-plain" style={{ flex: 1, minWidth: 0 }} aria-label="Ayın günü" placeholder="Ayın günü (1-31)" inputMode="numeric" maxLength={2} value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, ''))} />
      </div>
      {!Number.isNaN(parseNumber(amount)) && <div className="small">Kaydedilecek tutar: {tl(parseNumber(amount))}</div>}
      {kind === 'installment' && (
        <>
          <input className="input-plain" aria-label="Kalan taksit sayısı" placeholder="Kaç taksit kaldı? (isteğe bağlı)" inputMode="numeric" maxLength={3} value={remaining} onChange={(e) => setRemaining(e.target.value.replace(/\D/g, ''))} />
          <div className="small">Son taksitten sonra bildirim gelmez ve toplamlardan çıkar.</div>
        </>
      )}
      {kind === 'subscription' && (
        <div className="chips">
          {Object.entries(CATEGORIES).map(([k, label]) => (
            <button key={k} className="chip" aria-pressed={category === k} onClick={() => setCategory(k)}>{label}</button>
          ))}
        </div>
      )}
      <div className="small">Ne zaman haber verelim?</div>
      <div className="chips">
        {LEADS.map(([n, label]) => (
          <button key={n} className="chip" aria-pressed={leads.includes(n)} onClick={() => toggleLead(n)}>{label}</button>
        ))}
      </div>
      {prefs.notifPayment === false && <div className="small">Ödeme bildirimlerini kapattın. Profil → Bildirimler’den açabilirsin.</div>}
      <ErrorText>{save.error}</ErrorText>
      <button className="btn btn-strong" disabled={save.busy || !name.trim() || !day} onClick={save.run}>Kaydet</button>
      {item && <button className="btn btn-plain" style={{ color: 'var(--red-text)' }} onClick={() => setConfirm(true)}>Sil</button>}
    </Sheet>
  );
}
