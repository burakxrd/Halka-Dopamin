import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { activityApi } from '../../core/api.js';
import { play } from '../../core/sound.js';
import { usePoll } from '../../core/usePoll.js';
import { Alert, BackLink, ConfirmSheet, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip from '../../ui/Tip.jsx';
import { PhotoViewer, shrinkImage } from '../../ui/photo.jsx';
import { MEMBER_COLORS } from '../friends/FriendsPage.jsx';
import { useAvatar } from '../friends/useAvatar.js';
import SafetySheet from '../safety/SafetySheet.jsx';
import Homework from '../classes/Homework.jsx';
import LockedBanner from '../classes/LockedBanner.jsx';
import { upper, wordsFor } from '../classes/groupTypes.js';
import DateSelect from '../../ui/DateSelect.jsx';
import AutoGrowText from '../../ui/AutoGrowText.jsx';
import Countdown from './Countdown.jsx';
import { DESCRIPTION_MAX, DESCRIPTION_MIN, ROLE_MAX, TODO_MAX, TOPIC_MAX, endsLabel, progressText, stampLabel } from './activityMeta.js';
import { EMPTY_FILTER, ReportFilterBar, filterActive, useReportSearch } from './ReportFilter.jsx';

// Yapilanlar once bu kadar gorunur, "Daha fazla goster" her basista bu kadar acar.
// Gorunmeyen paylasimlarin fotografi da inmez.
const REPORT_PAGE = 10;

const initial = (name) => name.charAt(0).toLocaleUpperCase('tr-TR');

// Kisinin fotografi; yoksa (ya da inene kadar) renkli daire icinde bas harf
function MemberAvatar({ id, avatarKey, name, color }) {
  const src = useAvatar(id, avatarKey);
  return (
    <span className="row-icon" style={{ background: color, borderRadius: '50%', fontWeight: 600, color: '#fff', overflow: 'hidden' }}>
      {src ? <img className="friend-photo" src={src} alt="" /> : initial(name)}
    </span>
  );
}

// Kim kac paylasim yapti: sutun boyu paylasim sayisi, altinda kisinin fotografi.
// Sira rol listesiyle ayni kalir; sutunlar tek renktir, kisiyi fotografi ve adi ayirt eder.
function ShareChart({ members }) {
  const max = Math.max(1, ...members.map((t) => t.count));
  return (
    <ul className="card share-chart">
      {members.map((t, i) => (
        <li key={t.id} aria-label={`${t.me ? 'Sen' : t.name}: ${t.count} paylaşım`}>
          <div className="share-plot" aria-hidden="true">
            <b>{t.count}</b>
            {t.count > 0 && <i style={{ '--h': t.count / max }} />}
          </div>
          <MemberAvatar id={t.id} avatarKey={t.avatarKey} name={t.name} color={MEMBER_COLORS[i % MEMBER_COLORS.length]} />
          <span className="share-name" aria-hidden="true">
            {t.me ? 'Sen' : t.name}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Bir ortak proje: tanim, paylasim grafigi, herkesin gorevi, paylasimlar
export default function ActivityPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [a, setA] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);
  const [reportCount, setReportCount] = useState(REPORT_PAGE); // yapilanlardan kac tanesi gorunur
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState(EMPTY_FILTER);
  // Arama yalnizca paylasimlar gercekten degisince yenilenir. Yoklama her 20 sn'de yeni bir nesne getirir;
  // nesnenin kendisi verilirse "Daha fazla goster" ile acilanlar her yoklamada kaybolurdu (UI-06, UX-602).
  const reportsVersion = a?.reports.map((r) => `${r.id}:${r.editedAt ?? ''}`).join(',');
  const search = useReportSearch(id, filter, reportsVersion);
  const [toast, toastView] = useToast();

  const load = useCallback(
    () =>
      activityApi
        .get(id)
        .then((d) => {
          setA(d);
          setError('');
        })
        .catch((e) => setError(e.message)),
    [id],
  );
  usePoll(load, 20_000);

  // fn bir metin dondururse msg yerine o gosterilir (or. paylasim kaydedildi ama bir dosya yuklenemedi)
  // Istek surerken ikinci dokunus yok sayilir: ayni silme iki kez gidip hata gostermesin
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // inline: hata onay penceresinde kalsin diye firlatilir (ConfirmSheet gosterir, UI-07); yoksa toast
  const act = async (fn, { msg, sound, close = true, inline = false } = {}) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const note = await fn();
      if (sound) play(sound);
      if (typeof note === 'string') toast(note);
      else if (msg) toast(msg);
      if (close) setSheet(null);
      await load();
      return true;
    } catch (e) {
      if (inline) throw e;
      toast.error(e.message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // Paylasim kaydedildikten sonra dosyalar: once kaldirilanlar, sonra yeniler tek tek. Paylasim zaten kaydedildigi
  // icin hata olursa pencere yine kapanir (tekrar basilip ikinci paylasim acilmasin); eksik dosya sonra eklenir.
  const sendFiles = async (rid, { files = [], removed = [] }) => {
    const failed = [];
    for (const fid of removed) await activityApi.removeFile(a.id, rid, fid).catch(() => failed.push('Bir dosya kaldırılamadı.'));
    for (const f of files) {
      try {
        await activityApi.addFile(a.id, rid, f);
      } catch (e) {
        failed.push(`“${f.name}” eklenmedi: ${e.message.split('. ')[0].replace(/\.$/, '').toLocaleLowerCase('tr')}.`); // ilk cumle yeter
      }
    }
    return failed.length ? `${failed.join(' ')} Paylaşım kaydedildi.` : undefined;
  };
  const saveReport = (d, extra, msg) =>
    act(
      async () => {
        const { id: rid } = await activityApi.report(a.id, { note: d.note, photo: d.photo, topic: d.topic, ...extra });
        return sendFiles(rid, d);
      },
      { msg, sound: 'done' },
    );

  // Isi birine ver; person yoksa bosa cikar
  const assign = (t, person) =>
    act(() => activityApi.assignTodo(a.id, t.id, t.assignee?.id ?? null, person?.id ?? null), {
      msg: !person ? 'İş boşa çıktı' : person.me ? 'İş sende' : `Bunu ${person.name} yapacak`,
      sound: 'tap',
    });

  const active = a?.status === 'active';
  // Grup projesi (ders, modul, etkinlik): roller ve is atama yok; yapilacaklar gorev/odevdir, yoneticiler yonetir
  const isClass = Boolean(a?.isClass);
  // Yapilanlari alintilama: arkadas grubunun acik projesinde, yazisi olan her paylasim
  const canQuote = (r) => active && !isClass && Boolean(r.note || r.quote);
  const w = wordsFor(a?.type);
  const back = isClass ? `/siniflar/${a.classId}` : a?.circleId ? `/arkadaslar/grup/${a.circleId}` : '/arkadaslar';
  const colorOf = (userId) => MEMBER_COLORS[Math.max(0, a.tasks.findIndex((t) => t.id === userId)) % MEMBER_COLORS.length];
  // Gruptan ayrilan kisi rol listesinde yoktur: fotografi istenmez, bas harfi gorunur
  const avatarKeyOf = (userId) => a.tasks.find((t) => t.id === userId)?.avatarKey;

  return (
    <Screen>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackLink to={back}>{a ? 'Grup' : 'Gruplar'}</BackLink>
        {a && (!isClass || a.canManage) && (
          <button className="nav-btn" onClick={() => setSheet('manage')}>
            Düzenle
          </button>
        )}
      </div>
      <Alert>{error}</Alert>
      {!a && !error && <Skeleton height={140} count={2} />}
      {a && (
        <>
          <div>
            <div className="eyebrow">{isClass ? (active ? upper(w.project) : `BİTEN ${upper(w.project)}`) : active ? 'ORTAK PROJE' : 'BİTEN PROJE'}</div>
            <h1 className="h1" style={{ overflowWrap: 'anywhere' }}>{a.title}</h1>
          </div>
          {a.endsAt && active && <Countdown endsAt={a.endsAt} label={a.endsOn < a.progress.today ? `Son gün ${a.endsOn.split('-').reverse().join('.')} idi` : endsLabel(a.endsOn, a.progress.today)} />}

          {a.locked && <LockedBanner owner={a.owner} onRenew={() => navigate('/paketler')} />}

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {a.description ? (
              <p className="activity-desc full">{a.description}</p>
            ) : (
              <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
                Bu projenin tanımı yok. “Düzenle”den birkaç cümleyle anlatabilirsin.
              </div>
            )}
            <div className="small">{progressText(a.progress)}</div>
          </div>

          {active && !a.locked && (
            <div className="share-bar">
              <button className="btn btn-primary" onClick={() => setSheet('report')}>
                {isClass && a.role === 'teacher' ? 'Duyuru Yaz' : isClass ? 'Not Yaz' : 'Yaptığımı Paylaş'}
              </button>
            </div>
          )}

          {isClass && (
            <>
              <div className="section-label">{upper(w.tasks)}{a.todos.length > 0 && ` · ${a.todos.length}`}</div>
              {a.canManage && !a.locked && a.todos.length > 0 && <Tip screen="group-project" show={['group-submissions']} />}
              <Homework
                a={a}
                onAdd={(text, dueOn) => act(() => activityApi.addTodo(a.id, text, dueOn), { msg: `${w.task} verildi`, sound: 'tap', close: false })}
                onSubmit={(t) => setSheet({ submit: t })}
                onRemove={(t) => setSheet({ removeTodo: t })}
                onRemind={async (t) => {
                  try {
                    const { count } = await activityApi.remind(a.id, t.id);
                    play('tap');
                    toast(`${count} kişiye hatırlatma gönderildi`);
                    await load();
                    return true;
                  } catch (e) {
                    toast.error(e.message);
                    return false;
                  }
                }}
              />
            </>
          )}

          {!isClass && (
            <>
              <div className="section-label">PAYLAŞIM SAYISI</div>
              <ShareChart members={a.tasks} />

              <div className="section-label">ROLLER</div>
              <div className="list-card">
                {a.tasks.map((t, i) => (
                  <div key={t.id} className="list-row feed-row">
                    <MemberAvatar id={t.id} avatarKey={t.avatarKey} name={t.name} color={MEMBER_COLORS[i % MEMBER_COLORS.length]} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block' }}>{t.me ? 'Sen' : t.name}</b>
                      <span className="small" style={{ display: 'block', overflowWrap: 'anywhere' }}>
                        {t.role ?? (t.me ? 'Projedeki rolünü yaz' : 'Henüz rolü yok')}
                      </span>
                      {t.count > 0 && <span className="small">{t.count} paylaşım</span>}
                    </span>
                    {active && (
                      <button
                        className="nav-btn"
                        style={{ fontSize: 'var(--fs-16)' }}
                        aria-label={t.me ? (t.role ? 'Rolünü değiştir' : 'Rol al') : t.role ? `${t.name} adlı kişinin rolünü değiştir` : `${t.name} kişisine rol ver`}
                        onClick={() => setSheet({ role: t })}
                      >
                        {t.role ? 'Değiştir' : t.me ? 'Rol Al' : 'Rol Ver'}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {(active || a.todos.length > 0) && (
                <>
                  <div className="section-label">YAPILACAKLAR{a.todos.length > 0 && ` · ${a.todos.length}`}</div>
                  {active && a.todos.length > 0 && <Tip screen="project" show={['project-todo']} />}
                  <TodoList
                    todos={a.todos}
                    active={active}
                    avatar={(p) => <MemberAvatar id={p.id} avatarKey={avatarKeyOf(p.id)} name={p.name} color={colorOf(p.id)} />}
                    onAdd={(text, topic) => act(() => activityApi.addTodo(a.id, text, null, topic), { sound: 'tap', close: false })}
                    onDone={(t) => setSheet({ todo: t })}
                    onTake={(t) => assign(t, a.tasks.find((p) => p.me))}
                    onAssign={(t) => setSheet({ assign: t })}
                    onEdit={(t) => setSheet({ editTodo: t })}
                    onRemove={(t) => setSheet({ removeTodo: t })}
                  />
                </>
              )}
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="section-label">{isClass ? (a.role === 'teacher' || a.shareReports ? 'TESLİMLER VE DUYURULAR' : 'TESLİMLERİN VE DUYURULAR') : 'YAPILANLAR'}</div>
            {(a.reports.length > 0 || filterActive(filter)) && (
              <button className="nav-btn" style={{ fontSize: 'var(--fs-16)' }} aria-expanded={filterOpen} onClick={() => setFilterOpen((v) => !v)}>
                <Sf name="magnifyingglass" size={15} stroke={2.2} /> {filterActive(filter) ? 'Filtre açık' : 'Filtrele'}
              </button>
            )}
          </div>
          {filterOpen && <ReportFilterBar
              filter={filter}
              onChange={setFilter}
              people={a.tasks}
              today={a.progress.today}
              topics={a.topics}
              avatar={(p) => <MemberAvatar id={p.id} avatarKey={p.avatarKey} name={p.name} color={colorOf(p.id)} />}
            />}
          {search?.error && (
            <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
              {search.error}
            </div>
          )}
          {(() => {
            // Filtre aciksa sunucudan gelen sonuc, degilse sayfadaki son kayitlar
            const list = search ? search.list : a.reports.slice(0, reportCount);
            if (search && !list) return <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>Aranıyor…</div>;
            if (!list.length)
              return (
                <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
                  {search ? 'Bu filtreye uyan kayıt yok.' : isClass ? 'Henüz teslim ya da duyuru yok.' : 'Henüz yapılan bir şey yok. Projede ne yaptığını ilk sen yaz.'}
                </div>
              );
            return (
              <div className="list-card">
                {list.map((r) => (
                <div key={r.id} className="list-row feed-row">
                  <MemberAvatar id={r.userId} avatarKey={avatarKeyOf(r.userId)} name={r.name} color={colorOf(r.userId)} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block' }}>{r.me ? 'Sen' : r.name}</b>
                    {r.todoId && a.todos.some((t) => t.id === r.todoId) && (
                      <span className="small" style={{ display: 'block', overflowWrap: 'anywhere' }}>
                        {w.task}: {a.todos.find((t) => t.id === r.todoId).text}
                      </span>
                    )}
                    {r.topic && <span className="topic-tag">{r.topic}</span>}
                    {r.quote && <Quote by={r.quotedBy}>{r.quote}</Quote>}
                    {r.note && <span style={{ display: 'block', fontSize: 'var(--fs-16)', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{r.note}</span>}
                    {r.hasPhoto && <ReportPhoto activityId={a.id} report={r} />}
                    {r.files?.length > 0 && <ReportFiles activityId={a.id} report={r} onError={toast} />}
                    <span className="small">
                      <time dateTime={r.createdAt ?? r.day}>{stampLabel(r.day, r.createdAt, a.progress.today)}</time>
                      {r.editedAt && ' · mesaj düzenlendi'}
                    </span>
                  </span>
                  <button className="report-more" aria-haspopup="dialog" aria-label="Paylaşım seçenekleri" onClick={() => setSheet({ more: r })}>
                    <Sf name="ellipsis" size={20} stroke={3} />
                  </button>
                </div>
                ))}
                {search?.more && (
                  <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', padding: '0 16px' }} disabled={search.busy} onClick={search.loadMore}>
                    {search.busy ? 'Yükleniyor…' : 'Daha fazla göster'}
                  </button>
                )}
                {!search && a.reports.length > reportCount && (
                  <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', padding: '0 16px' }} onClick={() => setReportCount((n) => n + REPORT_PAGE)}>
                    Daha fazla göster ({a.reports.length - reportCount})
                  </button>
                )}
              </div>
            );
          })()}
        </>
      )}

      {sheet === 'report' && a && (
        <ReportSheet
          topics={isClass ? null : allTopics(a)}
          filesEnabled={a.filesEnabled}
          onClose={() => setSheet(null)}
          onSave={(d) => saveReport(d, {}, 'Paylaşımın eklendi')}
        />
      )}
      {sheet?.todo && (
        <ReportSheet
          title="Yapılanlara geçsin mi?"
          quote={sheet.todo.text}
          submitLabel="Yaptım"
          topics={isClass ? null : allTopics(a)}
          initialTopic={sheet.todo.topic ?? ''}
          filesEnabled={a.filesEnabled}
          onClose={() => setSheet(null)}
          onSave={(d) => saveReport(d, { todoId: sheet.todo.id }, 'Yapılanlara geçti')}
        />
      )}
      {sheet?.quote && (
        <ReportSheet
          title="Alıntıla"
          quote={sheet.quote.quote ?? sheet.quote.note} // sunucudaki kuralla ayni: not degil, isin kendisi
          quotedBy={sheet.quote.quotedBy ?? { name: sheet.quote.name, me: sheet.quote.me }}
          initialNote="Revize edildi"
          topics={allTopics(a)}
          initialTopic={sheet.quote.topic ?? ''}
          filesEnabled={a.filesEnabled}
          onClose={() => setSheet(null)}
          onSave={(d) => saveReport(d, { quoteId: sheet.quote.id }, 'Paylaşımın eklendi')}
        />
      )}
      {sheet?.submit && (
        <ReportSheet
          title="Teslim et"
          quote={sheet.submit.text} // hangi odev oldugu gorunur; not isteğe bağlı (UX-601)
          submitLabel="Teslim Et"
          busyLabel="Teslim ediliyor…"
          filesEnabled={a.filesEnabled}
          onClose={() => setSheet(null)}
          onSave={(d) => saveReport(d, { todoId: sheet.submit.id }, 'Teslim edildi')}
        />
      )}
      {sheet?.more && (
        <Sheet title={sheet.more.me ? 'Paylaşımın' : `${sheet.more.name} paylaştı`} action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="list-card">
            {canQuote(sheet.more) && (
              <button className="list-row" onClick={() => setSheet({ quote: sheet.more })}>
                <Sf name="text.quote" size={20} />
                Alıntıla
              </button>
            )}
            {!isClass && (sheet.more.me || a.canManage) && (
              <button className="list-row" onClick={() => setSheet({ topic: sheet.more })}>
                <Sf name="pencil" size={20} />
                {sheet.more.topic ? 'Başlığı değiştir' : 'Başlık ver'}
              </button>
            )}
            {sheet.more.me && (
              <>
                <button className="list-row" onClick={() => setSheet({ edit: sheet.more })}>
                  <Sf name="pencil" size={20} />
                  Düzenle
                </button>
                <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={() => setSheet({ remove: sheet.more })}>
                  <Sf name="trash" size={20} />
                  Sil
                </button>
              </>
            )}
            {!sheet.more.me && (
              <>
                <button className="list-row" onClick={() => setSheet({ safety: sheet.more, start: 'complain' })}>
                  <Sf name="hand.raised" size={20} />
                  Paylaşımı şikâyet et
                </button>
                <button className="list-row" style={{ color: 'var(--red-text)' }} onClick={() => setSheet({ safety: sheet.more, start: 'block' })}>
                  <Sf name="lock" size={20} />
                  {sheet.more.name} adlı kişiyi engelle
                </button>
              </>
            )}
          </div>
        </Sheet>
      )}
      {sheet?.safety && (
        <SafetySheet
          person={{ id: sheet.safety.userId, name: sheet.safety.name }}
          post={{ activityId: a.id, reportId: sheet.safety.id }}
          start={sheet.start}
          onClose={() => setSheet(null)}
          onDone={(msg) => {
            setSheet(null);
            toast(msg);
            load();
          }}
        />
      )}
      {sheet?.topic && (
        <TopicSheet
          report={sheet.topic}
          topics={allTopics(a)}
          onClose={() => setSheet(null)}
          onSave={(topic) => act(() => activityApi.setReportTopic(a.id, sheet.topic.id, topic), { msg: 'Başlık kaydedildi', sound: 'tap' })}
        />
      )}
      {sheet?.edit && (
        <ReportSheet
          title="Paylaşımı düzenle"
          activityId={a.id}
          report={sheet.edit}
          quote={sheet.edit.quote ?? a.todos.find((t) => t.id === sheet.edit.todoId)?.text ?? null} // odev tesliminde odevin metni
          quotedBy={sheet.edit.quotedBy}
          initialNote={sheet.edit.note ?? ''}
          submitLabel="Kaydet"
          busyLabel="Kaydediliyor…"
          filesEnabled={a.filesEnabled}
          onClose={() => setSheet(null)}
          onSave={(d) =>
            act(
              async () => {
                await activityApi.editReport(a.id, sheet.edit.id, { note: d.note, photo: d.photo });
                return sendFiles(sheet.edit.id, d);
              },
              { msg: 'Paylaşımın güncellendi', sound: 'tap' },
            )
          }
        />
      )}
      {sheet?.editTodo && (
        <EditTodoSheet
          todo={sheet.editTodo}
          topics={isClass ? null : allTopics(a)}
          onClose={() => setSheet(null)}
          onSave={(text, topic) => act(() => activityApi.editTodo(a.id, sheet.editTodo.id, text, topic), { msg: 'Yapılacak güncellendi', sound: 'tap' })}
        />
      )}
      {sheet?.removeTodo && (
        <ConfirmSheet
          title={isClass ? `${w.task} silinsin mi?` : 'Yapılacak silinsin mi?'}
          text={
            isClass
              ? `“${sheet.removeTodo.text}” herkesin listesinden kalkar. Yapılan teslimler silinmez ama bu maddeyle bağı kopar.`
              : `“${sheet.removeTodo.text}” herkesin listesinden kalkar. Yapıldıysa silme, yanındaki daireye dokun.`
          }
          button={isClass ? 'Sil' : 'Yapılacağı Sil'}
          onYes={() => act(() => activityApi.removeTodo(a.id, sheet.removeTodo.id), { sound: 'undo', inline: true })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.role && (
        <RoleSheet
          person={sheet.role}
          onClose={() => setSheet(null)}
          onSave={(role) => act(() => activityApi.setRole(a.id, sheet.role.id, role), { msg: role.trim() ? 'Rol kaydedildi' : 'Rol kaldırıldı', sound: 'tap' })}
        />
      )}
      {sheet?.assign && (
        <Sheet title="Kim yapsın?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub" style={{ fontSize: 'var(--fs-16)', overflowWrap: 'anywhere' }}>
            {sheet.assign.text}
          </div>
          <div className="list-card">
            {a.tasks.map((p) => {
              const current = sheet.assign.assignee?.id === p.id;
              return (
                <button key={p.id} className="list-row feed-row" aria-pressed={current} onClick={() => (current ? setSheet(null) : assign(sheet.assign, p))}>
                  <MemberAvatar id={p.id} avatarKey={p.avatarKey} name={p.name} color={colorOf(p.id)} />
                  <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <b style={{ display: 'block' }}>{p.me ? 'Sen' : p.name}</b>
                    <span className="small" style={{ overflowWrap: 'anywhere' }}>
                      {p.role ?? 'Henüz rolü yok'}
                    </span>
                  </span>
                  {current && <Sf name="checkmark" size={17} stroke={2.6} style={{ color: 'var(--green)', alignSelf: 'center' }} />}
                </button>
              );
            })}
          </div>
          {sheet.assign.assignee && (
            <button className="btn btn-plain" onClick={() => assign(sheet.assign, null)}>
              Boşa Çıkar
            </button>
          )}
        </Sheet>
      )}
      {sheet?.remove && (
        <ConfirmSheet
          title="Paylaşımın silinsin mi?"
          text={removeText(sheet.remove)}
          button="Paylaşımı Sil"
          onYes={() =>
            act(
              async () => {
                const { todo } = await activityApi.removeReport(a.id, sheet.remove.id);
                if (todo === 'full') return 'Paylaşım silindi. Yapılacaklar dolu olduğu için iş listeye dönmedi.';
                return todo === 'restored' ? 'İş yapılacaklara döndü' : undefined;
              },
              { sound: 'undo', inline: true },
            )
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'manage' && a && (
        <ManageSheet
          a={a}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={(patch, msg) => act(() => activityApi.update(a.id, patch), { msg })}
          onDelete={async () => {
            if (await act(() => activityApi.remove(a.id), { inline: true })) navigate(back, { replace: true });
          }}
        />
      )}
      {toastView}
    </Screen>
  );
}

// Silme onayi neyin kaybolacagini soyler: notun basi, fotograf ve dosya sayisi
function removeText(r) {
  const note = r.note ? ` (“${r.note.length > 80 ? `${r.note.slice(0, 80)}…` : r.note}”)` : '';
  const extra = [r.hasPhoto && 'fotoğrafı', r.files?.length > 0 && `${r.files.length} dosyası`].filter(Boolean).join(' ve ');
  return `Paylaşımın${note}${extra ? `, ${extra} ile birlikte` : ''} silinir. Bu geri alınamaz.${r.quote && !r.quotedBy ? ` “${r.quote}” işi yeniden yapılacaklara eklenir.` : ''}`;
}

// Yapilacaklar en fazla bu kadar gorunur, gerisi "+N daha" ile acilir
const TODO_PREVIEW = 8;

const topicsOf = (todos) => [...new Set(todos.map((t) => t.topic).filter(Boolean))];
// Secilebilecek basliklar: yapilacaklardakiler ve yapilanlarda kullanilmis olanlar
const allTopics = (a) => [...new Set([...topicsOf(a.todos), ...(a.topics ?? [])])];

// Yapilmis bir ise sonradan baslik verme, degistirme ya da kaldirma
function TopicSheet({ report, topics, onSave, onClose }) {
  const [topic, setTopic] = useState(report.topic ?? '');
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Başlık" action="Vazgeç" onClose={onClose}>
      <TopicPicker topics={topics} value={topic} onChange={setTopic} />
      <button
        className="btn btn-primary"
        disabled={busy || topic.trim() === (report.topic ?? '')}
        onClick={async () => {
          setBusy(true);
          if (!(await onSave(topic))) setBusy(false); // basarida pencere kapanir
        }}
      >
        {busy ? 'Kaydediliyor…' : 'Kaydet'}
      </button>
    </Sheet>
  );
}

// Istege bagli baslik: var olanlardan secilir ya da yenisi yazilir. Secili hapa yeniden dokunmak basligi kaldirir.
function TopicPicker({ topics, value, onChange }) {
  const [typing, setTyping] = useState(false);
  const all = value && !typing && !topics.includes(value) ? [...topics, value] : topics;
  return (
    <div className="topic-picker">
      {!typing &&
        all.map((t) => (
          <button key={t} type="button" className="topic-chip" aria-pressed={t === value} onClick={() => onChange(t === value ? '' : t)}>
            {t}
          </button>
        ))}
      {typing ? (
        <input
          className="input-plain"
          aria-label="Başlık"
          placeholder="Başlık yaz"
          maxLength={TOPIC_MAX}
          enterKeyHint="done"
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setTyping(false)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // Enter isi eklemez, yalnizca basligi onaylar
            setTyping(false);
          }}
        />
      ) : (
        <button
          type="button"
          className="topic-chip"
          onClick={() => {
            onChange('');
            setTyping(true);
          }}
        >
          + Başlık
        </button>
      )}
    </div>
  );
}

// Yapilacaklar: bostaki is ustlenilir ya da birine atanir, kisi rozetine dokununca yapan degisir. Daireye dokununca paylasim penceresi acilir; kaydedilince madde yapilanlara gecer.
function TodoList({ todos, active, avatar, onAdd, onDone, onTake, onAssign, onEdit, onRemove }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [topic, setTopic] = useState(''); // eklemeden sonra secili kalir: ayni basliga art arda is yazilir
  const topics = topicsOf(todos);
  // Basliklar ilk gorundukleri sirayla, basliksizlar en sonda
  const rank = (t) => (t.topic ? topics.indexOf(t.topic) : topics.length);
  const ordered = [...todos].sort((x, y) => rank(x) - rank(y));
  const shown = all ? ordered : ordered.slice(0, TODO_PREVIEW);
  const ready = text.trim().length >= 2 && !busy;
  const add = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    if (await onAdd(text, topic)) {
      setText('');
      setAll(true); // yeni madde en alta eklenir, gorunsun
    }
    setBusy(false);
  };
  return (
    <div className="todo-block">
      {todos.length === 0 ? (
        <div className="card sub" style={{ fontSize: 'var(--fs-16)' }}>
          Listede iş yok. İlk fikri sen ekle.
        </div>
      ) : (
        <div className="list-card">
          {shown.map((t, i) => (
            <Fragment key={t.id}>
              {topics.length > 0 && rank(t) !== (i ? rank(shown[i - 1]) : -1) && <div className="todo-topic">{t.topic || 'Diğer'}</div>}
            <div className="list-row todo-row">
              {active && (
                <button className="todo-check" aria-label={`Yaptım: ${t.text}`} onClick={() => onDone(t)}>
                  <i />
                </button>
              )}
              <span style={{ flex: 1, minWidth: 0, paddingLeft: active ? 0 : 8 }}>
                <span style={{ display: 'block', fontSize: 'var(--fs-16)', overflowWrap: 'anywhere' }}>{t.text}</span>
                {!t.assignee && (t.me || t.name) && <span className="small">{t.me ? 'Sen ekledin' : `${t.name} ekledi`}</span>}
                {(active || t.assignee || t.canRemove) && (
                  <span className="todo-actions">
                    {active ? (
                      <button
                        className="todo-who"
                        aria-haspopup="dialog"
                        aria-label={t.assignee ? `${t.assignee.me ? 'Sen yapıyorsun' : `${t.assignee.name} yapıyor`}, değiştir: ${t.text}` : `Ata: ${t.text}`}
                        onClick={() => onAssign(t)}
                      >
                        <span>
                          {t.assignee ? avatar(t.assignee) : <Sf name="person" size={16} />}
                          <b>{t.assignee ? (t.assignee.me ? 'Sen' : t.assignee.name) : 'Ata'}</b>
                          <Sf name="chevron.down" size={12} stroke={2.4} />
                        </span>
                      </button>
                    ) : (
                      t.assignee && (
                        <span className="todo-who">
                          <span>
                            {avatar(t.assignee)}
                            <b>{t.assignee.me ? 'Sen' : t.assignee.name}</b>
                          </span>
                        </span>
                      )
                    )}
                    {active && !t.assignee && (
                      <button className="nav-btn" aria-label={`Üstlen: ${t.text}`} onClick={() => onTake(t)}>
                        Üstlen
                      </button>
                    )}
                    {/* Silmeyi herkes yapar; duzenlemeyi ekleyen ya da projeyi yoneten, yalnizca suren projede */}
                    {active && t.canEdit && (
                      <button className="nav-btn" aria-haspopup="dialog" aria-label={`Düzenle: ${t.text}`} onClick={() => onEdit(t)}>
                        Düzenle
                      </button>
                    )}
                    {t.canRemove && (
                      <button className="nav-btn todo-remove" style={{ color: 'var(--sub)' }} aria-label={`Sil: ${t.text}`} onClick={() => onRemove(t)}>
                        Sil
                      </button>
                    )}
                  </span>
                )}
              </span>
            </div>
            </Fragment>
          ))}
          {todos.length > TODO_PREVIEW && (
            <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', padding: '0 16px' }} onClick={() => setAll((v) => !v)}>
              {all ? 'Daha az göster' : `+${todos.length - TODO_PREVIEW} daha`}
            </button>
          )}
        </div>
      )}
      {active && (
        <TopicPicker topics={topics} value={topic} onChange={setTopic} />
      )}
      {active && (
        <form className="todo-add" onSubmit={add}>
          <AutoGrowText aria-label="Yapılacak iş" placeholder="Aklına gelen fikri yaz" maxLength={TODO_MAX} enterKeyHint="done" value={text} onChange={setText} />
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            Ekle
          </button>
        </form>
      )}
    </div>
  );
}

// Yapilacak maddenin metnini duzeltme penceresi
function EditTodoSheet({ todo, topics, onSave, onClose }) {
  const [text, setText] = useState(todo.text);
  const [topic, setTopic] = useState(todo.topic ?? '');
  const [busy, setBusy] = useState(false);
  const clean = text.trim().replace(/\s+/g, ' ');
  const ready = clean.length >= 2 && (clean !== todo.text || topic.trim() !== (todo.topic ?? '')) && !busy;
  const save = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    if (!(await onSave(clean, topics ? topic : undefined))) setBusy(false); // basarida pencere kapanir
  };
  return (
    <Sheet title="Yapılacağı düzenle" action="Vazgeç" onClose={onClose}>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <AutoGrowText aria-label="Yapılacak iş" maxLength={TODO_MAX} enterKeyHint="done" autoFocus value={text} onChange={setText} />
        <div className="small" style={{ textAlign: 'right' }}>
          {[...text].length} / {TODO_MAX}
        </div>
        {topics && <TopicPicker topics={topics} value={topic} onChange={setTopic} />}
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          {busy ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </form>
    </Sheet>
  );
}

// Paylasimin fotografi: ilk gorundugunde yuklenir, sayfa yenilense de tekrar indirilmez.
// Paylasim duzenlenince (editedAt degisir) yeniden iner. report null ise ya da fotografi yoksa istek atilmaz.
const photoCache = new Map(); // `${id}:${editedAt}` -> fotograf
function useReportPhoto(activityId, report) {
  const id = report?.hasPhoto ? report.id : null;
  const key = `${id}:${report?.editedAt ?? ''}`;
  const [got, setGot] = useState(() => ({ key, src: photoCache.get(key) ?? null, failed: false }));
  useEffect(() => {
    if (!id) return;
    if (photoCache.has(key)) return setGot({ key, src: photoCache.get(key), failed: false });
    let live = true;
    activityApi
      .reportPhoto(activityId, id)
      .then(({ photo }) => {
        photoCache.set(key, photo);
        if (live) setGot({ key, src: photo, failed: false });
      })
      .catch(() => live && setGot({ key, src: null, failed: true }));
    return () => {
      live = false;
    };
  }, [activityId, id, key]);
  return got.key === key ? got : { key, src: null, failed: false };
}

function ReportPhoto({ activityId, report }) {
  const { src, failed } = useReportPhoto(activityId, report);
  const [open, setOpen] = useState(false);
  if (failed) return null;
  const who = report.me ? 'Senin' : report.name;
  return (
    <>
      <button className="report-photo" aria-label={`${who} paylaştığı fotoğrafı büyüt`} disabled={!src} onClick={() => setOpen(true)}>
        {src ? <img src={src} alt={`${who} paylaşımındaki fotoğraf`} /> : <span className="report-photo-wait" />}
      </button>
      {open && <PhotoViewer src={src} name={report.me ? 'Sen' : report.name} label="paylaşım fotoğrafı" rect onClose={() => setOpen(false)} />}
    </>
  );
}

// Dosya boyutu: 350 KB, 1,2 MB
const sizeText = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
const FILE_MAX_BYTES = 10 * 1024 * 1024;
const FILE_MAX_PER_REPORT = 3;
const FILE_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp';

// Paylasimin dosyalari: dokununca kisa omurlu bir indirme baglantisi alinir ve dosya iner.
// Telefon uygulamasinda baglanti sistem tarayicisinda acilir.
function ReportFiles({ activityId, report, onError }) {
  const [busy, setBusy] = useState(null);
  const open = async (f) => {
    setBusy(f.id);
    try {
      const { url } = await activityApi.fileUrl(activityId, report.id, f.id);
      window.location.assign(url);
    } catch (e) {
      onError(e.message);
    }
    setBusy(null);
  };
  return (
    <span className="report-files">
      {report.files.map((f) => (
        <button key={f.id} className="report-file" title={f.name} disabled={busy === f.id} onClick={() => open(f)} aria-label={`${f.name} dosyasını indir`}>
          <Sf name="paperclip" size={16} />
          <span className="report-file-name">{f.name}</span>
          <span className="small">{busy === f.id ? 'Açılıyor…' : sizeText(f.size)}</span>
        </button>
      ))}
    </span>
  );
}

// Paylasimin ustundeki alinti: yapilacaklardan bitirilen isin ya da (by verilirse) baska bir paylasimin metni
const Quote = ({ by, children }) => (
  <blockquote className="report-quote">
    {by && <b>{by.me ? 'Sen' : by.name}</b>}
    {children}
  </blockquote>
);

// Yeni paylasim ya da (report verilirse) var olanin duzenlenmesi. quote varsa not bos birakilabilir; quotedBy varsa (paylasim alintisi) birakilamaz.
function ReportSheet({
  title = 'Ne yaptın?',
  quote = null,
  quotedBy = null,
  initialNote = '',
  topics = null, // secilebilecek basliklar; null ise baslik alani gorunmez (sinif, duzenleme)
  initialTopic = '',
  submitLabel = 'Paylaş',
  busyLabel = 'Paylaşılıyor…',
  activityId,
  report = null,
  filesEnabled = false,
  onSave,
  onClose,
}) {
  const [note, setNote] = useState(initialNote);
  const [topic, setTopic] = useState(initialTopic);
  // Dosyalar: kept = paylasimda duranlar (kaldirilmayanlar), files = yeni secilenler. Kaydedince gonderilir.
  const [removed, setRemoved] = useState([]);
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState('');
  const kept = (report?.files ?? []).filter((f) => !removed.includes(f.id));
  const filePicker = useRef(null);
  const pickFiles = (e) => {
    const chosen = [...(e.target.files ?? [])];
    e.target.value = '';
    setFileError('');
    const big = chosen.find((f) => f.size > FILE_MAX_BYTES);
    if (big) return setFileError(`“${big.name}” çok büyük. Dosya en fazla 10 MB olabilir.`);
    const room = FILE_MAX_PER_REPORT - kept.length - files.length;
    if (chosen.length > room) {
      const left = chosen.slice(Math.max(0, room)).map((f) => `“${f.name}”`).join(', ');
      setFileError(`${left} eklenmedi: bir paylaşıma en fazla ${FILE_MAX_PER_REPORT} dosya eklenebilir.`);
    }
    setFiles([...files, ...chosen.slice(0, Math.max(0, room))]);
  };
  const [photo, setPhoto] = useState(undefined); // undefined: dokunulmadi, null: kaldirildi
  const current = useReportPhoto(activityId, report);
  const keeping = photo === undefined && Boolean(report?.hasPhoto); // paylasimin eski fotografi duruyor
  const shown = photo ?? (keeping ? current.src : null);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const camera = useRef(null);
  const gallery = useRef(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      setPhoto(await shrinkImage(file));
    } catch {
      setPhotoError('Bu fotoğraf açılamadı. Başka bir fotoğraf dene.');
    }
  };
  const save = async () => {
    setBusy(true);
    if (!(await onSave({ note, photo, files, removed, topic: topics ? topic : undefined }))) setBusy(false);
  };
  return (
    <Sheet title={title} action="Vazgeç" onClose={onClose}>
      {quote && <Quote by={quotedBy}>{quote}</Quote>}
      <textarea
        className="input-plain"
        style={{ height: 110, padding: 12, resize: 'none', lineHeight: 1.35 }}
        aria-label="Ne yaptığını kısaca yaz"
        placeholder={quotedBy ? 'Ne değişti? Kısaca yaz' : quote ? 'Not ekle (isteğe bağlı): sorun çözüldü…' : 'Ne yaptığını birkaç cümleyle yaz'}
        maxLength={300}
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {topics && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="small">Başlık (isteğe bağlı)</span>
          <TopicPicker topics={topics} value={topic} onChange={setTopic} />
        </div>
      )}
      {shown || keeping ? (
        <div className="report-photo-preview">
          {shown ? (
            <img src={shown} alt="Paylaşımın fotoğrafı" />
          ) : current.failed ? (
            <div className="small" style={{ padding: '16px 56px 16px 16px' }}>
              Fotoğraf şu an gösterilemiyor. Kaydedersen olduğu gibi kalır.
            </div>
          ) : (
            <span className="report-photo-wait" />
          )}
          <button className="photo-remove" aria-label="Fotoğrafı kaldır" onClick={() => setPhoto(null)}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          {/* capture: telefonda dogrudan kamera acilir; bilgisayarda dosya secimi */}
          <button className="btn photo-pick" onClick={() => camera.current?.click()}>
            <Sf name="camera" size={18} />
            Fotoğraf Çek
          </button>
          <button className="btn photo-pick" onClick={() => gallery.current?.click()}>
            <Sf name="square.grid.2x2" size={18} />
            Galeriden Seç
          </button>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
          <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} />
        </div>
      )}
      {photoError && (
        <div className="small" role="alert" style={{ color: 'var(--red-text)' }}>
          {photoError}
        </div>
      )}
      {filesEnabled && (
        <>
          {((report?.files ?? []).length > 0 || files.length > 0) && (
            <div className="list-card">
              {/* Kayitli dosya hemen gitmez: "Kaydedince silinecek" diye isaretlenir, Geri Al ile kalir */}
              {[
                ...(report?.files ?? []).map((f) => ({
                  key: f.id,
                  name: f.name,
                  size: f.size,
                  gone: removed.includes(f.id),
                  drop: () => setRemoved([...removed, f.id]),
                  undo: () => setRemoved(removed.filter((x) => x !== f.id)),
                })),
                ...files.map((f, i) => ({ key: `n${i}`, name: f.name, size: f.size, drop: () => setFiles(files.filter((_, j) => j !== i)) })),
              ].map((f) => (
                <div key={f.key} className="list-row">
                  <Sf name="paperclip" size={18} />
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                    <span style={f.gone ? { textDecoration: 'line-through', color: 'var(--sub)' } : undefined}>{f.name}</span>{' '}
                    {f.gone ? <span className="small miss-text">Kaydedince silinecek</span> : <span className="small">{sizeText(f.size)}</span>}
                  </span>
                  {f.gone ? (
                    <button className="nav-btn" style={{ minHeight: 44 }} aria-label={`${f.name} dosyasını silme`} onClick={f.undo}>
                      Geri Al
                    </button>
                  ) : (
                    <button className="report-more" aria-label={`${f.name} dosyasını kaldır`} onClick={f.drop}>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {kept.length + files.length < FILE_MAX_PER_REPORT && (
            <button className="btn photo-pick file-pick" onClick={() => filePicker.current?.click()}>
              <Sf name="paperclip" size={18} />
              Dosya Ekle
            </button>
          )}
          <input ref={filePicker} type="file" accept={FILE_ACCEPT} multiple hidden onChange={pickFiles} />
          {fileError && (
            <div className="small miss-text" role="alert">
              {fileError}
            </div>
          )}
        </>
      )}
      <div className="small" style={{ marginTop: -8 }}>
        {filesEnabled
          ? 'Fotoğraf ve dosyalar isteğe bağlı; yalnızca grubundakiler görür. PDF, Word, Excel, PowerPoint ya da resim, en fazla 3 dosya, her biri 10 MB.'
          : 'Fotoğraf isteğe bağlı; yalnızca grubundakiler görür.'}
      </div>
      <button className="btn btn-primary" disabled={(note.trim().length < 2 && !(quote && !quotedBy && !note.trim())) || busy} onClick={save}>
        {busy ? busyLabel : submitLabel}
      </button>
    </Sheet>
  );
}

function RoleSheet({ person, onSave, onClose }) {
  const [role, setRole] = useState(person.role ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    if (!(await onSave(role))) setBusy(false);
  };
  return (
    <Sheet title={person.me ? 'Projedeki rolün' : `${person.name}: projedeki rolü`} action="Vazgeç" onClose={onClose}>
      <input className="input-plain" aria-label="Rol" placeholder="Örneğin: Tasarım" maxLength={ROLE_MAX} value={role} onChange={(e) => setRole(e.target.value)} />
      <div className="small">{person.me ? 'Gruptaki herkes görür.' : 'Gruptaki herkes görür. Rol verdiğin kişiye bildirim gider.'}</div>
      <button className="btn btn-primary" disabled={busy || (!role.trim() && !person.role)} onClick={save}>
        {role.trim() || !person.role ? 'Kaydet' : 'Rolü Kaldır'}
      </button>
    </Sheet>
  );
}

// Proje bilgilerini gruptaki herkes duzenler; bitirme ve silme yalnizca yonetende (canManage) gorunur
function ManageSheet({ a, busy, onSave, onDelete, onClose }) {
  // Pencere acildigi andaki hali: yalnizca degisen alan gonderilir, baskasinin o sirada yazdigi ezilmesin
  const [first] = useState(a);
  const [title, setTitle] = useState(a.title);
  const [description, setDescription] = useState(a.description ?? '');
  const [endsOn, setEndsOn] = useState(a.endsOn ?? '');
  const [confirm, setConfirm] = useState(false);
  const active = a.status === 'active';
  // Grupta ture gore (Ders, Modül, Etkinlik), arkadas grubunda hep Proje
  const word = a.isClass ? wordsFor(a.type).project : 'Proje';
  const descOk = (!a.description && !description.trim()) || description.trim().length >= DESCRIPTION_MIN;
  if (confirm) {
    return (
      <ConfirmSheet
        title={`“${a.title}” silinsin mi?`}
        text={
          a.isClass
            ? `${wordsFor(a.type).tasks}, teslimler ve duyurular da silinir. Bu geri alınamaz.`
            : 'Roller, yapılacaklar ve yapılanlar da silinir. Bu geri alınamaz.'
        }
        button={a.isClass ? 'Kalıcı Olarak Sil' : 'Projeyi Sil'}
        onYes={onDelete}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet title={`${word} bilgileri`} action="Vazgeç" onClose={onClose}>
      <input className="input-plain" aria-label={`${word} konusu`} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea
        className="input-plain"
        style={{ height: 120, padding: 12, resize: 'none', lineHeight: 1.35 }}
        aria-label={`${word} tanımı`}
        placeholder="Birkaç cümleyle anlat"
        maxLength={DESCRIPTION_MAX}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="setting-row" style={{ padding: 0, borderBottom: 0, flexWrap: 'wrap', gap: 8 }}>
        <span>Bitiş tarihi</span>
        <DateSelect label="Bitiş tarihi" optional value={endsOn} onChange={setEndsOn} />
      </div>
      <button
        className="btn btn-primary"
        disabled={busy || title.trim().length < 3 || !descOk}
        onClick={() =>
          onSave(
            {
              ...(title !== first.title && { title }),
              ...(description.trim() && description !== first.description && { description }),
              ...(endsOn !== (first.endsOn ?? '') && { endsOn: endsOn || null }),
            },
            'Kaydedildi',
          )
        }
      >
        Kaydet
      </button>
      {a.canManage ? (
        <>
          <button className="btn" style={{ background: 'var(--field)', color: 'var(--text)' }} onClick={() => onSave({ status: active ? 'done' : 'active' }, active ? `${word} bitti` : `${word} yeniden açıldı`)}>
            {active ? 'Bitti Olarak İşaretle' : 'Yeniden Aç'}
          </button>
          <button className="nav-btn" style={{ alignSelf: 'center', color: 'var(--red-text)' }} onClick={() => setConfirm(true)}>
            {a.isClass ? 'Kalıcı Olarak Sil' : 'Projeyi Sil'}
          </button>
        </>
      ) : (
        <div className="small">Projeyi yalnızca açan kişi bitirebilir ya da silebilir.</div>
      )}
    </Sheet>
  );
}
