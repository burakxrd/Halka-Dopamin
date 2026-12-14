import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { classApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, BackLink, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Workspace from '../workspace/Workspace.jsx';
import LockedBanner from './LockedBanner.jsx';

// Ogrenci listesi once bu kadar gorunur, gerisi "Tümünü göster" ile acilir
const STUDENT_PREVIEW = 10;

// Sinif sayfasi: dersler; ogretmene ayrica katilma kodu ve ogrenci listesi
export default function ClassPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null); // 'renew' | 'delete' | 'leave' | { remove: ogrenci }
  const [allStudents, setAllStudents] = useState(false);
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
  // 60 sn: tek sinif ve en fazla 41 uye
  usePoll(load, 60_000);

  const act = async (fn, { msg, sound, after } = {}) => {
    try {
      await fn();
      if (sound) play(sound);
      if (msg) toast(msg);
      setSheet(null);
      if (after) after();
      else await load();
    } catch (e) {
      toast(e.message);
    }
  };
  const toList = () => navigate('/arkadaslar', { replace: true });

  const teacher = c?.role === 'teacher';
  const teacherName = c?.members.find((m) => m.role === 'teacher')?.name;
  const students = c?.members.filter((m) => m.role === 'student') ?? [];
  const shown = allStudents ? students : students.slice(0, STUDENT_PREVIEW);

  return (
    <Screen>
      <BackLink to="/arkadaslar">Sınıflar</BackLink>
      <Alert>{error}</Alert>
      {!c && !error && <Skeleton height={140} count={2} />}
      {c && (
        <>
          <div>
            <div className="eyebrow">SINIF</div>
            <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>
              {c.name}
            </h1>
            <div className="sub">{teacher ? `${c.students} / ${c.maxStudents} öğrenci` : `Öğretmen: ${teacherName ?? '—'}`}</div>
          </div>

          {c.locked && <LockedBanner teacher={teacher} onRenew={() => navigate('/paketler')} />}
          {teacher && !c.locked && <CodeCard code={c.code} onRenew={() => setSheet('renew')} />}

          <Workspace classId={c.id} teacher={teacher} locked={c.locked} />

          {teacher && (
            <>
              <div className="section-label">ÖĞRENCİLER{students.length > 0 && ` · ${students.length}`}</div>
              {students.length === 0 ? (
                <div className="card sub" style={{ fontSize: 15 }}>
                  {c.locked ? 'Henüz öğrenci yok.' : 'Henüz öğrenci yok. Sınıf kodunu öğrencilerinle paylaş.'}
                </div>
              ) : (
                <div className="list-card">
                  {shown.map((m) => (
                    <div key={m.id} className="list-row">
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {m.name}
                      </span>
                      <button
                        className="nav-btn"
                        style={{ color: 'var(--sub)' }}
                        aria-label={`Sınıftan çıkar: ${m.name}`}
                        onClick={() => setSheet({ remove: m })}
                      >
                        Çıkar
                      </button>
                    </div>
                  ))}
                  {students.length > STUDENT_PREVIEW && (
                    <button className="nav-btn" style={{ fontSize: 15, padding: '0 16px' }} onClick={() => setAllStudents((v) => !v)}>
                      {allStudents ? 'Daha az göster' : `Tümünü göster (${students.length})`}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red)', marginTop: 8 }} onClick={() => setSheet(teacher ? 'delete' : 'leave')}>
            {teacher ? 'Sınıfı Sil' : 'Sınıftan Ayrıl'}
          </button>
        </>
      )}

      {sheet === 'renew' && (
        <Confirm
          title="Kod yenilensin mi?"
          text={`Şu anki kod (${c.code}) hemen çalışmaz olur. Sınıftaki öğrenciler etkilenmez; yeni katılacaklar yeni kodu kullanır.`}
          button="Kodu Yenile"
          onYes={() =>
            act(() => classApi.renewCode(c.id), {
              msg: 'Yeni kod hazır',
              sound: 'tap',
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.remove && (
        <Confirm
          title={`${sheet.remove.name} çıkarılsın mı?`}
          text={`${sheet.remove.name} bu sınıfın derslerini ve ödevlerini artık göremez. Teslim ettikleri derslerde kalır. Kodla yeniden katılabilir.`}
          button="Sınıftan Çıkar"
          onYes={() =>
            act(() => classApi.removeStudent(c.id, sheet.remove.id), {
              msg: `${sheet.remove.name} çıkarıldı`,
              sound: 'undo',
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'delete' && (
        <Confirm
          title="Sınıf silinsin mi?"
          text={`“${c.name}” sınıfı; ${c.students} öğrencinin üyeliği, tüm dersler, ödevler ve teslimlerle birlikte silinir. Bu geri alınamaz.`}
          button="Sınıfı Sil"
          onYes={() => act(() => classApi.remove(c.id), { sound: 'undo', after: toList })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'leave' && (
        <Confirm
          title="Sınıftan ayrılmak istiyor musun?"
          text={`“${c.name}” sınıfının derslerini ve ödevlerini artık göremezsin. Teslimlerin öğretmende kalır. Yeniden katılmak için kod gerekir.`}
          button="Sınıftan Ayrıl"
          onYes={() => act(() => classApi.leave(c.id), { sound: 'undo', after: toList })}
          onClose={() => setSheet(null)}
        />
      )}
      {toastView}
    </Screen>
  );
}

// Ogretmenin katilma kodu: kopyala, paylas, yenile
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
        text: `Halka’da sınıfıma katıl. Arkadaşlar > Sınıflarım > Kodla Katıl: ${code}`,
      });
    } catch {
      // paylasim iptal edildi
    }
  };
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="small">Öğrencilerin bu kodla katılır. Kod birden çok kişi tarafından kullanılabilir.</div>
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
      <button className="nav-btn" style={{ alignSelf: 'center', fontSize: 15 }} onClick={onRenew}>
        Kodu Yenile
      </button>
    </div>
  );
}

// Geri alinamayan islem icin onay: ne kaybedilecegini yazar
function Confirm({ title, text, button, onYes, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} action="Vazgeç" onClose={onClose}>
      <div className="sub" style={{ overflowWrap: 'anywhere' }}>
        {text}
      </div>
      <button
        className="btn"
        style={{ background: 'var(--red)', color: '#fff' }}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await onYes();
          setBusy(false);
        }}
      >
        {button}
      </button>
    </Sheet>
  );
}
