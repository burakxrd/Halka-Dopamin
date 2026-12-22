import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { classApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, BackLink, ConfirmSheet, Screen, Sheet, Skeleton, Switch, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip from '../../ui/Tip.jsx';
import { CLASS_NAME_MAX, NameSheet } from '../friends/AddGroupSheet.jsx';
import Workspace from '../workspace/Workspace.jsx';
import SafetySheet from '../safety/SafetySheet.jsx';
import LockedBanner from './LockedBanner.jsx';
import { lower, upper, wordsFor } from './groupTypes.js';

// Uye listesi once bu kadar gorunur, gerisi "Tümünü göster" ile acilir
const MEMBER_PREVIEW = 10;

// Grup sayfasi: projeler; yoneticilere ayrica katilma kodu, ayarlar ve uye listesi.
// Kuran kisi uyeleri yonetici yapar ve grubu siler; yoneticiler uyeleri cikarir.
export default function ClassPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  // 'rename' | 'renew' | 'delete' | 'leave' | { member } | { safety: uye } | { remove: uye }
  const [sheet, setSheet] = useState(null);
  const [allMembers, setAllMembers] = useState(false);
  const [toast, toastView] = useToast();

  const load = useCallback(
    () =>
      classApi
        .get(id)
        .then((d) => {
          setC(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [id],
  );
  // 60 sn: tek grup ve en fazla 101 uye
  usePoll(load, 60_000);

  // inline: hata onay penceresinde kalsin diye firlatilir (ConfirmSheet gosterir, UI-07); yoksa toast
  const act = async (fn, { msg, sound, after, inline = false } = {}) => {
    try {
      await fn();
      if (sound) play(sound);
      if (msg) toast(msg);
      setSheet(null);
      if (after) after();
      else await load();
    } catch (e) {
      if (inline) throw e;
      toast.error(e.message);
    }
  };
  const toList = () => navigate('/arkadaslar', { replace: true });

  const w = wordsFor(c?.type);
  const manager = c?.role === 'teacher';
  const managers = c?.members.filter((m) => m.role === 'teacher') ?? [];
  const others = c?.members.filter((m) => !m.me) ?? [];
  const shown = allMembers ? others : others.slice(0, MEMBER_PREVIEW);
  // Uye listesi yoneticilere hep, uyelere grup paylasimliysa gorunur
  const showMembers = manager || c?.shareReports;
  const badge = (m) => (m.owner ? 'Kurucu' : m.role === 'teacher' ? w.manager : null);
  // Yoneticiye uyenin gorev ozeti: "4/6 teslim · 1 geç · 1 kaçırdı" (kacirilan: teslim gunu gecip yapilmayan)
  // Gec amber, kacirilan kirmizi; teslim sayisi notr kalir
  const progressText = (p) =>
    p && p.total > 0 ? (
      <>
        {p.submitted}/{p.total} teslim
        {p.late > 0 && <span className="late-text"> · {p.late} geç</span>}
        {p.missed > 0 && <span className="miss-text"> · {p.missed} kaçırdı</span>}
      </>
    ) : null;

  return (
    <Screen>
      <BackLink to="/arkadaslar">Gruplar</BackLink>
      <Alert>{error}</Alert>
      {!c && !error && <Skeleton height={140} count={2} />}
      {c && (
        <>
          <div>
            <div className="eyebrow">{upper(w.label)}</div>
            <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>
              {c.name}
            </h1>
            <div className="sub">
              {manager
                ? `${c.students} / ${c.maxStudents} üye`
                : `${managers.length > 1 ? w.managers : w.manager}: ${managers.map((m) => m.name).join(', ') || '—'}`}
            </div>
          </div>

          {c.locked && <LockedBanner owner={c.owner} onRenew={() => navigate('/paketler')} />}
          {manager && !c.locked && <CodeCard code={c.code} onRenew={() => setSheet('renew')} />}

          <Workspace classId={c.id} type={c.type} teacher={manager} locked={c.locked} />

          {manager && (
            <>
              <div className="section-label">AYARLAR</div>
              <div className="list-card">
                <button className="list-row" onClick={() => setSheet('rename')}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block' }}>Grubun adı</span>
                    <span className="small" style={{ overflowWrap: 'anywhere' }}>{c.name}</span>
                  </span>
                  <Sf name="pencil" size={17} stroke={2} style={{ color: 'var(--sub2)' }} />
                </button>
                <div className="list-row" style={{ paddingTop: 12, paddingBottom: 12 }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block' }}>Üyeler birbirini görsün</span>
                    <span className="small">
                      {c.shareReports
                        ? 'Üyeler birbirinin teslimlerini ve üye listesini görür.'
                        : `Üyeler yalnızca kendi teslimlerini ve ${lower(w.managers)}in yazdıklarını görür.`}
                    </span>
                  </span>
                  <Switch
                    checked={c.shareReports}
                    label="Üyeler birbirini görsün"
                    onChange={(v) => act(() => classApi.update(c.id, { shareReports: v }), { msg: v ? 'Üyeler birbirini görür' : 'Teslimler gizli' })}
                  />
                </div>
              </div>
            </>
          )}

          {showMembers && (
            <>
              <div className="section-label">ÜYELER{others.length > 0 && ` · ${others.length}`}</div>
              {c.owner && others.some((m) => m.role === 'student') && <Tip screen="group" show={['group-managers']} />}
              {others.length === 0 ? (
                <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
                  {c.locked || !manager ? 'Henüz başka üye yok.' : 'Henüz üye yok. Grup kodunu paylaş.'}
                </div>
              ) : (
                <div className="list-card">
                  {shown.map((m) => {
                    // Kuran herkesi yonetir; yonetici yalnizca uyeleri cikarir
                    const canAct = manager && !m.owner && (c.owner || m.role === 'student');
                    return (
                      <div key={m.id} className="list-row">
                        <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                          {m.name}
                          {badge(m) && <span className="small"> · {badge(m)}</span>}
                          {progressText(m.progress) && (
                            <span className="small" style={{ display: 'block' }}>
                              {progressText(m.progress)}
                            </span>
                          )}
                        </span>
                        <button className="nav-btn" style={{ color: 'var(--sub)' }} aria-label={`Seçenekler: ${m.name}`} onClick={() => setSheet(canAct ? { member: m } : { safety: m })}>
                          <Sf name="ellipsis" size={18} stroke={2.2} />
                        </button>
                      </div>
                    );
                  })}
                  {others.length > MEMBER_PREVIEW && (
                    <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', padding: '0 16px' }} onClick={() => setAllMembers((v) => !v)}>
                      {allMembers ? 'Daha az göster' : `Tümünü göster (${others.length})`}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red-text)', marginTop: 8 }} onClick={() => setSheet(c.owner ? 'delete' : 'leave')}>
            {c.owner ? 'Grubu Sil' : 'Gruptan Ayrıl'}
          </button>
        </>
      )}

      {sheet?.member && (
        <Sheet title={sheet.member.name} action="Vazgeç" onClose={() => setSheet(null)}>
          {c.owner && (
            <button
              className="btn"
              style={{ background: 'var(--field)', color: 'var(--text)' }}
              onClick={() => {
                const m = sheet.member;
                const make = m.role !== 'teacher';
                act(() => classApi.setRole(c.id, m.id, make ? 'teacher' : 'student'), {
                  msg: make ? `${m.name} artık ${lower(w.manager)}` : `${m.name} artık üye`,
                  sound: 'tap',
                });
              }}
            >
              {sheet.member.role === 'teacher' ? `${w.manager} yetkisini al` : `${w.manager} yetkisi ver`}
            </button>
          )}
          {c.owner && (
            <div className="small">
              {w.managers} {lower(w.project)} açar, {lower(w.task)} verir, teslimleri görür, üye çıkarır ve kodu yeniler. Grubu yalnızca sen silebilirsin.
            </div>
          )}
          <button className="btn btn-danger" onClick={() => setSheet({ remove: sheet.member })}>
            Gruptan Çıkar
          </button>
          <button className="nav-btn" style={{ alignSelf: 'center' }} onClick={() => setSheet({ safety: sheet.member })}>
            Şikâyet et ya da engelle
          </button>
        </Sheet>
      )}
      {sheet?.safety && (
        <SafetySheet
          person={sheet.safety}
          onClose={() => setSheet(null)}
          onDone={(msg) => {
            setSheet(null);
            toast(msg);
            load();
          }}
        />
      )}
      {sheet === 'rename' && (
        <NameSheet
          title="Grubun Adı"
          text="Yeni adı gruptaki herkes görür."
          sample={w.sample}
          max={CLASS_NAME_MAX}
          initial={c.name}
          button="Kaydet"
          onClose={() => setSheet(null)}
          onSave={async (name) => {
            await classApi.update(c.id, { name });
            await load();
            setSheet(null);
            toast('Grubun adı değişti');
          }}
        />
      )}
      {sheet === 'renew' && (
        <ConfirmSheet
          title="Kod yenilensin mi?"
          text={`Şu anki kod (${c.code}) hemen çalışmaz olur. Gruptaki üyeler etkilenmez; yeni katılacaklar yeni kodu kullanır.`}
          button="Kodu Yenile"
          onYes={() =>
            act(() => classApi.renewCode(c.id), {
              msg: 'Yeni kod hazır',
              sound: 'tap',
              inline: true,
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.remove && (
        <ConfirmSheet
          title={`${sheet.remove.name} çıkarılsın mı?`}
          text={`${sheet.remove.name} bu grubu artık göremez. Teslim ettikleri grupta kalır. Kodla yeniden katılabilir.`}
          button="Gruptan Çıkar"
          onYes={() =>
            act(() => classApi.removeStudent(c.id, sheet.remove.id), {
              msg: `${sheet.remove.name} çıkarıldı`,
              sound: 'undo',
              inline: true,
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'delete' && (
        <ConfirmSheet
          title="Grup silinsin mi?"
          text={`“${c.name}” grubu; ${c.students} üyenin üyeliği, tüm ${lower(w.projects)}, ${lower(w.tasks)} ve teslimlerle birlikte silinir. Bu geri alınamaz.`}
          button="Grubu Sil"
          onYes={() => act(() => classApi.remove(c.id), { sound: 'undo', after: toList, inline: true })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'leave' && (
        <ConfirmSheet
          title="Gruptan ayrılmak istiyor musun?"
          text={`“${c.name}” grubunu artık göremezsin. Teslimlerin grupta kalır. Yeniden katılmak için kod gerekir.`}
          button="Gruptan Ayrıl"
          busyLabel="Ayrılıyor…"
          onYes={() => act(() => classApi.leave(c.id), { sound: 'undo', after: toList, inline: true })}
          onClose={() => setSheet(null)}
        />
      )}
      {toastView}
    </Screen>
  );
}

// Yoneticinin katilma kodu: kopyala, paylas, yenile
function CodeCard({ code, onRenew }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // kopyalanamazsa kod ekranda yazili ve secilebilir (user-select: all)
    }
  };
  const share = async () => {
    try {
      await navigator.share({
        title: 'Halka',
        text: `Halka’da grubuma katıl. Gruplar > Grup ekle > Kodla Katıl: ${code}`,
      });
    } catch {
      // paylasim iptal edildi
    }
  };
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="small">Üyeler bu kodla katılır. Kod birden çok kişi tarafından kullanılabilir.</div>
      <div className="invite-code">{code}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={copy}>
          <Sf name="doc.on.doc" size={18} stroke={2} />
          {copied ? 'Kopyalandı' : 'Kopyala'}
        </button>
        {navigator.share && (
          <button className="btn btn-primary" onClick={share}>
            Paylaş
          </button>
        )}
      </div>
      <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 'var(--fs-16)' }} onClick={onRenew}>
        Kodu Yenile
      </button>
    </div>
  );
}
