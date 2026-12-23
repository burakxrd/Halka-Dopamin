import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { activityApi, circleApi, classApi, dayApi, habitApi } from '../../core/api.js';
import { loadToday, saveLog as storeLog } from '../../core/offline.js';
import { DaysOffSheet } from './DaysOffSheet.jsx';
import { wordsFor } from '../classes/groupTypes.js';
import { ClassTile, FriendTile } from '../friends/GroupTiles.jsx';
import { useQuery } from '../../core/useQuery.js';
import { NEWS_EVENT, SYNCED_EVENT } from '../../core/events.js';
import { play } from '../../core/sound.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { useAuth } from '../../core/AuthContext.jsx';
import { ConfirmSheet, Screen, Sheet, Skeleton, useToast } from '../../ui/components.jsx';
import { Sf } from '../../ui/sf.jsx';
import Tip, { useTips } from '../../ui/Tip.jsx';
import { capOf, dayTitle, isCounter, isShield, isSuccess, stepOf, unitOf } from '../habits/habitMeta.js';
import { useDragSort } from '../habits/useDragSort.js';
import { moveHabit, useHabitOrder } from '../habits/useHabitOrder.js';
import { PROGRAM_DAYS, programState } from '../calm/programData.js';
import { DayStrip, TodayHead } from './TodayHead.jsx';
import { AddSheet, DEFAULT_LAYOUT, EditControls, GROUPS_SLOT, TodayGrid, WIDGETS, move, removable, resizable, groupIdOf, groupWidget, projectIdOf, projectWidget, sizeOf, toSaved, widgetOf, widgetOn, withGroups } from './todayLayout.jsx';
import { HeatmapBlock, MyTodosBlock, NextBlock, ProjectBlock, RingBlock, ShortcutBlock, StreakBlock } from './todayBlocks.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { QuitBlock } from '../quit/QuitBlock.jsx';
import { PaymentBlock } from '../payments/PaymentBlock.jsx';
import { ReminderBlock } from '../reminder/Reminder.jsx';
import { PageErrorBoundary, withReload } from '../../core/chunkReload.jsx';
import { HabitRow } from './HabitRow.jsx';
import { BlockMenuSheet, ValueSheet, isSunday, FocusTestCard, MOODS, CloseDaySheet, WeekSheet } from './todayParts.jsx';
import { haptic } from '../../core/haptic.js';

// Seyrek acilan sayfalar ilk indirmeye girmez, dokununca iner (inerken bir an hicbir sey gorunmez)
const NewsSheet = lazy(withReload(() => import('./NewsSheet.jsx')));
const PaletteSheet = lazy(withReload(() => import('../appearance/PaletteSheet.jsx')));
const LazySheet = ({ children }) => (
  <PageErrorBoundary>
    <Suspense fallback={null}>{children}</Suspense>
  </PageErrorBoundary>
);

const STREAK_SEEN = 'halka.streakSeen';
const EVENING_HOUR = 20; // "Gunu degerlendir" bu saatten sonra gorunur
const LAYOUT_CACHE = 'halka.todayLayout'; // duzenin cihazdaki kopyasi (kullanici kimligiyle)

// ---- Ekran ----
const SETTLE_MS = 1000; // biten satirin yer degistirmeden once bekledigi sure

export default function TodayPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const pastDay = params.get('gun');
  // Son gorulen veri hemen gosterilir, arka planda yenilenir
  const { data, error, reload: load, mutate: setData } = useQuery(`today:${pastDay ?? ''}`, () => loadToday(pastDay));
  // Baglantisizken yapilan isaretler gonderildi ya da bildirimden isaretlendi
  useEffect(() => {
    window.addEventListener(SYNCED_EVENT, load);
    return () => window.removeEventListener(SYNCED_EVENT, load);
  }, [load]);
  // Uygulama gece arka planda kalip sabah acilinca dunku liste kalmasin (isaretlemeler dune yazilirdi).
  // Gunu sunucu soyler: one gelince ve acik kaldikca 15 dakikada bir yenilenir.
  // Maliyet: /habits/today, ekran acikken en fazla saatte 4 kez.
  useEffect(() => {
    if (pastDay) return;
    const refresh = () => document.visibilityState === 'visible' && load();
    const id = setInterval(refresh, 15 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pastDay, load]);
  // Baska gune gecerken veri bir an bosalir; serit kaybolmasin diye sunucunun son soyledigi bugun tutulur
  const [today, setToday] = useState(null);
  if (data && data.today !== today) setToday(data.today);
  const dayStrip = <DayStrip today={today} selected={pastDay ?? today} onPick={(day) => setParams(day ? { gun: day } : {})} onWeek={() => setSheet('week')} />;
  const [menu, setMenu] = useState(null);
  const [ringFills, setRingFills] = useState(0); // bugunun halkasi her doldugunda artar: RingBlock animasyonu oynatir
  const [valueFor, setValueFor] = useState(null); // deger girilen sayili aliskanlik
  const [blockMenu, setBlockMenu] = useState(null); // duzenleme modunda dokunulan kutu (erisilebilir tasima menusu)
  const [closed, setClosed] = useState({});
  const [sheet, setSheet] = useState(null); // 'close' | 'news' | 'week' | 'category' | 'add'
  const [editing, setEditing] = useState(false); // Bugun'u duzenle: bloklari sirala, kaldir
  useEffect(() => {
    if (!editing) return;
    const onKey = (e) => e.key === 'Escape' && setEditing(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);
  // Gelisim'deki "Ekle" (?duzenle=ekle): Bugun duzenleme modunda, kutu ekleme listesi acik gelir
  // Bir kez calisir: adres temizligi gecis olarak sonra islenir, efekt o arada yeniden calismasin
  const addOpened = useRef(false);
  useEffect(() => {
    if (addOpened.current || params.get('duzenle') !== 'ekle') return;
    addOpened.current = true;
    setEditing(true);
    setSheet('add');
    setParams({}, { replace: true });
  }, [params, setParams]);
  const [toast, toastView] = useToast();
  const { prefs: p, loaded: prefsLoaded, update: updatePrefs } = usePrefs();
  const { markTip } = useTips();
  const { user } = useAuth();
  const cacheKey = `${LAYOUT_CACHE}.${user.id}`;
  const [cachedLayout] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(cacheKey));
    } catch {
      return null; // bozuk kopya: tercihler gelince duzelir
    }
  });
  useEffect(() => {
    if (prefsLoaded) localStorage.setItem(cacheKey, JSON.stringify({ layout: p.todayLayout ?? null, sizes: p.todaySizes ?? null }));
  }, [prefsLoaded, p.todayLayout, p.todaySizes, cacheKey]);
  // Eklenebilecek ve eklenmis ortak projeler
  const { data: projectData, error: projectError } = useQuery('activities', activityApi.list);
  // Eklenebilecek ve eklenmis gruplar; arkadas gruplari istegi Gruplar ekraniyla ortaktir
  const { data: circleData, error: circleError, reload: reloadGroups } = useQuery('groups', circleApi.groups);
  const { data: classData, error: classError } = useQuery('classes', classApi.list);
  // Yeni durtme gelince ya da bildirimden geri durtunce grup kutulari da yenilensin
  useEffect(() => {
    window.addEventListener(NEWS_EVENT, reloadGroups);
    return () => window.removeEventListener(NEWS_EVENT, reloadGroups);
  }, [reloadGroups]);
  const news = useOutletContext(); // arkadaslardan gelenler (TabsLayout)
  const newsCount = news.pokes.length + (p.modGames !== false ? news.turns : 0); // alt menudeki noktayla ayni kural
  const prefs = {
    ...p,
    showEvening: p.showEvening !== false,
    showCompleted: p.showCompleted !== false,
  };

  // Yeni kullanici: ilk acilis akisina yonlendir (alışkanligi yoksa ve henuz gecmediyse)
  useEffect(() => {
    if (prefsLoaded && !p.onboarded && data && !data.habits.length && data.day === data.today) navigate('/baslangic', { replace: true });
  }, [prefsLoaded, p.onboarded, data, navigate]);

  // Dun halka bos kaldiysa (gunde bir kez) "seri bitti" ekranini goster
  useEffect(() => {
    if (pastDay) return;
    const today = new Date().toLocaleDateString('en-CA');
    if (localStorage.getItem(STREAK_SEEN) === today) return;
    dayApi
      .streak()
      .then((s) => {
        localStorage.setItem(STREAK_SEEN, today);
        if (s.broken) navigate('/seri', { replace: true });
      })
      .catch((e) => console.error('Seri kontrolu:', e.message)); // gorulduk isareti yazilmadi: sonraki acilista yeniden sorulur
  }, [pastDay, navigate]);

  // Biten satir hemen listenin sonuna inmez: parmagin altindaki satir yer degistirip ikinci dokunus
  // baska bir aliskanligi isaretlemesin diye yer degisikligi SETTLE_MS gecikir (UI-11, UX-302).
  const [settling, setSettling] = useState(() => new Set());
  const settleTimers = useRef(new Map());
  const settle = (id) => {
    clearTimeout(settleTimers.current.get(id));
    setSettling((s) => new Set(s).add(id));
    settleTimers.current.set(
      id,
      setTimeout(() => {
        settleTimers.current.delete(id);
        setSettling((s) => {
          const next = new Set(s);
          next.delete(id);
          return next;
        });
      }, SETTLE_MS),
    );
  };
  useEffect(() => () => settleTimers.current.forEach(clearTimeout), []);

  const patchHabit = (id, log) => setData((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? { ...h, log } : h)) }));

  // Ayni aliskanligin kayitlari sirayla gider (hizli dokunuslarda son yazilan kazanir, sira karismaz)
  const queues = useRef(new Map());
  const latest = useRef(new Map());
  const sendLog = (h, body) => {
    const { id } = h;
    const p = (queues.current.get(id) ?? Promise.resolve()).catch(() => {}).then(() => storeLog(h, body));
    queues.current.set(id, p);
    return p;
  };

  // Iyimser guncelleme: ekran hemen degisir, sunucu hata verirse geri alinir
  const saveLog = async (h, next, message) => {
    const prev = h.log;
    const n = (latest.current.get(h.id) ?? 0) + 1;
    latest.current.set(h.id, n);
    const isLatest = () => latest.current.get(h.id) === n;
    setMenu(null);
    patchHabit(h.id, { ...next, updatedAt: new Date().toISOString() });
    // Ses dokunur dokunmaz calar; sunucuyu beklemez
    // Zaten tamamlanmis sayaca eklemek tamamlanma sesini tekrar caldirmaz
    const completes = isSuccess(next) && !isSuccess(prev);
    const ringFull = completes && data.habits.every((x) => x.id === h.id || isSuccess(x.log));
    if (isSuccess(next) !== isSuccess(prev)) settle(h.id);
    if (completes) haptic('success'); // aliskanlik tamamlandi
    if (ringFull && data.day === data.today) setRingFills((x) => x + 1);
    play(ringFull ? 'ringFull' : completes ? 'done' : (isSuccess(prev) && !isSuccess(next)) || (next.value ?? 0) < (prev?.value ?? 0) ? 'undo' : 'tap');
    try {
      const saved = await sendLog(h, { day: data.day, value: next.value, status: next.status });
      if (!isLatest()) return; // arkadan yeni dokunus geldi; ekrani o belirler
      patchHabit(h.id, saved);
      const undo = async () => {
        latest.current.set(h.id, n + 1);
        play('undo');
        patchHabit(h.id, prev);
        await sendLog(h, { day: data.day, value: prev?.value ?? 0, status: prev?.status ?? null }).catch(load);
      };
      toast(saved.queued ? `${message} · Bağlantı gelince göndereceğiz` : message, undo);
      const willComplete = data.habits.every((x) => (x.id === h.id ? isSuccess(next) : isSuccess(x.log)));
      if (willComplete && completes) haptic('success'); // halka doldu
    } catch (e) {
      if (!isLatest()) return;
      patchHabit(h.id, prev);
      toast.error(e.message);
    }
  };

  const onTap = (h) => {
    const value = h.log?.value ?? 0;
    // Sayili aliskanlik: her dokunus ekler; hedef dolunca "tamamlandi" olur ama sayim surer (30 / 20).
    // Sifirlamak icin menudeki "Sifirla" ya da "Miktarı Gir"; yeni gun zaten 0'dan baslar.
    if (isCounter(h)) {
      const n = capOf(h, +(value + stepOf(h)).toFixed(1));
      if (n <= value) return toast(`${h.name} tamamlandı · ${value} / ${h.target}`); // hedefte duruyor: gereksiz istek gitmez
      const full = n >= h.target;
      const status = full ? 'done' : (h.log?.status ?? null); // tamamlanmis olan eklemeyle geri acilmaz
      const msg = full && !isSuccess(h.log) ? `${h.name} tamamlandı · ${n} / ${h.target}` : `+${stepOf(h)} ${unitOf(h)} · ${n} / ${h.target}`;
      return saveLog(h, { value: n, status }, msg);
    }
    // Digerlerinde tamamlanmisa dokunmak isareti kaldirir ("Geri al" ile geri alinir)
    if (isSuccess(h.log)) return saveLog(h, { value: 0, status: null }, `${h.name} sıfırlandı`);
    if (isShield(h)) return saveLog(h, { value, status: 'done' }, 'Bugün başardın');
    saveLog(h, { value, status: 'done' }, `${h.name} tamamlandı`);
  };

  // "Bugünü atla" ve tatil modu
  const endOff = async (from, to, message) => {
    try {
      await dayApi.setOff(from, to, false);
      load();
      toast(message);
    } catch (e) {
      toast.error(e.message);
    }
  };
  const offSaved = ({ from, to }) => {
    setSheet(null);
    load();
    toast(from === to ? 'Gün atlandı, serin korunuyor' : 'Tatil modu açıldı, serin korunuyor', () => endOff(from, to, 'Geri alındı'));
  };

  // Dunku soz: iyimser isaretleme, hata olursa geri alinir
  const togglePromise = async () => {
    const next = !data.promise.done;
    const setDone = (done) => setData((d) => ({ ...d, promise: d.promise && { ...d.promise, done } }));
    setDone(next);
    play(next ? 'done' : 'undo');
    try {
      await dayApi.setPromise(data.day, next);
      if (next) toast('Sözünü tuttun');
    } catch (e) {
      setDone(!next);
      toast.error(e.message);
    }
  };

  // Sira: aliskanligi kategorisindeki komsusunun yerine tasir
  const saveOrder = useHabitOrder((e) => {
    toast.error(`Sıra kaydedilemedi: ${e.message}`);
    load();
  });
  const moveTo = (id, targetId) => {
    const next = moveHabit(data.habits, id, targetId);
    setData((d) => ({ ...d, habits: next }));
    saveOrder(next);
    play('tap');
    markTip('today-order');
  };
  const dragHabit = useDragSort(moveTo);

  // Kaydirarak ya da menuden silme: once onay, aliskanlik ve tum gecmisi kalici olarak silinir
  const [removing, setRemoving] = useState(null);
  // Hata onay penceresinde kalir (ConfirmSheet); pencere yalnizca silinince kapanir
  const remove = async () => {
    const h = removing;
    await habitApi.remove(h.id);
    setRemoving(null);
    setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
    toast(`${h.name} silindi`);
  };

  const archive = async (h) => {
    setMenu(null);
    try {
      await habitApi.archive(h.id);
      setData((d) => ({ ...d, habits: d.habits.filter((x) => x.id !== h.id) }));
      toast(`${h.name} arşivlendi`, async () => {
        try {
          await habitApi.restore(h.id);
          load();
        } catch (e) {
          toast.error(e.message || 'Geri alınamadı. Arşivden geri getirebilirsin.');
        }
      });
    } catch (e) {
      toast.error(e.message);
    }
  };

  if (!data) {
    return (
      <Screen className="today-glass">
        <TodayHead day={pastDay ?? today} />
        {dayStrip}
        {!error && <Skeleton height={250} />}
        {!error && <Skeleton height={72} count={3} />}
        {error && (
          <div className="card empty">
            <div className="sub">{error}</div>
            <button className="nav-btn" onClick={load}>
              Tekrar Dene
            </button>
          </div>
        )}
      </Screen>
    );
  }

  const { habits, categories } = data;
  const isToday = data.day === data.today;
  const dayMood = MOODS.find((m) => m.id === data.dayNote?.mood);

  // Kategorilere gore grupla; kategorisiz olanlar "Diger" altinda
  const groupDefs = [...categories, { id: null, name: 'Diğer' }];
  const groups = groupDefs
    .map((c) => {
      const list = habits.filter((h) => (h.categoryId ?? null) === c.id);
      const chain = list.some((h) => h.anchor);
      // Yeni isaretlenen satir SETTLE_MS boyunca eski yerinde kalir
      const sinks = (h) => isSuccess(h.log) && !settling.has(h.id);
      const visible = (chain ? list : [...list.filter((h) => !sinks(h)), ...list.filter(sinks)]).filter(
        (h) => prefs.showCompleted || !sinks(h),
      );
      return { ...c, list, visible, chain, doneCount: list.filter((h) => isSuccess(h.log)).length };
    })
    .filter((g) => g.list.length); // bos kategoriler aliskanlik formunda secilir

  // Arasinda tasinabilecegi satirlar. Bitenler listenin altina indigi icin (zincirli kategori haric) bitenler kendi icinde tasinir.
  const peersOf = (g, h) => (g.chain ? g.visible : g.visible.filter((x) => isSuccess(x.log) === isSuccess(h.log))).map((x) => x.id);

  // Kullanici duzeni: null ise hic duzenlenmemis, varsayilan pano gosterilir
  // Duzen once cihazdaki kopyadan, tercihler gelince hesaptan okunur (acilista varsayilan duzen yanip sonmesin)
  const saved = prefsLoaded ? { layout: p.todayLayout ?? null, sizes: p.todaySizes ?? null } : (cachedLayout ?? { layout: null, sizes: null });
  const custom = Array.isArray(saved.layout);
  const sizes = saved.sizes;
  const ids = withGroups(custom ? saved.layout : DEFAULT_LAYOUT, circleData?.groups);
  const projects = projectData?.activities ?? [];
  const projectOf = (id) => projects.find((a) => a.id === projectIdOf(id));
  const circleOf = (id) => circleData?.groups.find((g) => g.id === groupIdOf(id));
  const classOf = (id) => classData?.classes.find((c) => c.id === groupIdOf(id));
  const groupsLoaded = Boolean(circleData && classData);
  const titleOf = (id) => projectOf(id)?.title ?? (circleOf(id) ? (circleOf(id).name ?? 'Arkadaş grubu') : classOf(id)?.name) ?? widgetOf(id).title;
  // Proje karti: liste inene kadar yer tutar; proje bittiyse ya da liste alinamadiysa (or. gruptan ayrilinca) gizlenir
  const shown = (id) => {
    if (!widgetOn(p, id)) return false;
    if (id === GROUPS_SLOT) return !circleData && !circleError;
    if (id === 'todos' && !custom) return Boolean(circleData?.groups.length); // grubu olmayana bos kutu gosterilmez; kendisi eklediyse hep durur
    if (groupIdOf(id)) return Boolean(circleOf(id) || classOf(id)) || (!groupsLoaded && !circleError && !classError);
    if (!projectIdOf(id)) return true;
    return projectData ? projectOf(id)?.status === 'active' : !projectError;
  };
  const layout = ids.filter(shown);
  // Gosterilmeyen kutular duzende saklanir: proje yeniden acilinca donerler.
  // Kaldirilmis kutular ve silinmis projeler bir sonraki kayitta duzenden duser.
  const gone = (id) =>
    !widgetOf(id) ||
    (projectData && projectIdOf(id) && !projectOf(id)) ||
    (groupsLoaded && groupIdOf(id) && !circleOf(id) && !classOf(id));
  const hidden = ids.filter((id) => !shown(id) && (id === GROUPS_SLOT || (custom && !gone(id))));
  const editItems = layout;
  // Gunu degerlendir aksam cikar; bugun zaten kaydedildiyse kalir. Duzenlerken hep gorunur ki tasinabilsin.
  // Dunku soz varsa kutu gunduz yalnizca onu gosterir. (Sayfa duzenli yenilendigi icin saat gelince kendiliginden cikar.)
  const reviewOn = isToday && (editing || Boolean(data.dayNote) || new Date().getHours() >= EVENING_HOUR);
  const visibleItems = layout.filter((id) => id !== 'evening' || reviewOn || data.promise);
  // Siradaki: listede yapilmamis ilk aliskanlik
  const next = groups.flatMap((g) => g.list).find((h) => !isSuccess(h.log));
  const saveLayout = (next) => updatePrefs({ todayLayout: toSaved([...next, ...hidden]) });
  const resize = (id) => {
    if (!resizable(id) || id === GROUPS_SLOT) return;
    // Duzende olmayan projelerin ve gruplarin boyutu birikmesin
    const kept = Object.entries(sizes ?? {}).filter(([x]) => !(projectIdOf(x) || groupIdOf(x)) || ids.includes(x));
    updatePrefs({ todaySizes: { ...Object.fromEntries(kept), [id]: sizeOf(sizes, id) === 'small' ? 'wide' : 'small' } });
    play('tap');
  };
  const removeWidget = (id) => {
    setBlockMenu(null);
    saveLayout(editItems.filter((x) => x !== id));
    // Geri donus yolu soylenir: her kutu Kutu Ekle listesinde durur (UX-303)
    toast(`${titleOf(id)} kaldırıldı. Ekranı Düzenle › Kutu Ekle’den geri ekleyebilirsin.`, () => saveLayout(editItems));
  };
  const moveWidget = (id, by) => {
    const i = editItems.indexOf(id);
    if (i + by < 0 || i + by >= editItems.length) return;
    saveLayout(move(editItems, i, i + by));
    play('tap');
  };
  const addWidget = (id) => {
    // Ekle sayfası açık kalır: art arda birkaç kutu eklenebilir; eklenen listeden düşer
    saveLayout(id === 'quit' ? [id, ...editItems] : [...editItems, id]); // sigarasiz sayac en uste gelir
    play('tap');
    toast(`${titleOf(id)} eklendi`);
  };
  const addable = [
    ...Object.keys(WIDGETS).map((id) => ({ id, ...WIDGETS[id] })),
    ...(circleData?.groups ?? []).map((g) => ({
      ...widgetOf(groupWidget(g.id)),
      id: groupWidget(g.id),
      title: g.name ?? 'Arkadaş grubu',
      desc: g.name ? 'Arkadaş grubu' : g.members.filter((m) => !m.me).map((m) => m.name).join(', ') || 'Henüz kimse yok',
    })),
    ...(classData?.classes ?? []).map((c) => ({ ...widgetOf(groupWidget(c.id)), id: groupWidget(c.id), title: c.name, desc: wordsFor(c.type).label })),
    ...projects.filter((a) => a.status === 'active').map((a) => ({ ...widgetOf(projectWidget(a.id)), id: projectWidget(a.id), title: a.title })),
  ].filter((w) => widgetOn(p, w.id) && !editItems.includes(w.id));
  const canAdd = addable.length > 0;
  const program = programState(p);
  const chevron = (
    <span style={{ color: 'var(--sub2)', display: 'flex' }}>
      <Sf name="chevron.right" size={16} stroke={2.2} />
    </span>
  );
  // Kisayol blogu: kucukken kutucuk, tek basina kalinca satir
  const shortcut = (id, to, text) => (wide) => <ShortcutBlock title={WIDGETS[id].title} text={text} to={to} icon={WIDGETS[id].icon} color={WIDGETS[id].color} wide={wide} />;

  // Bloklar: tam genislikte mi cizildigini alanlar fonksiyon
  const blocks = {
    ring: (wide) => <RingBlock habits={habits} next={next} day={data.day} fills={ringFills} isToday={isToday} off={data.off?.day} wide={wide} />,
    streak: (wide) => <StreakBlock streak={data.streak} wide={wide} />,
    next: (wide) => <NextBlock habit={next} wide={wide} onTap={() => next && onTap(next)} />,
    todos: (wide) => <MyTodosBlock wide={wide} />,
    heatmap: (wide) => <HeatmapBlock wide={wide} />,
    quit: (wide) => <QuitBlock wide={wide} />,
    payments: (wide) => <PaymentBlock wide={wide} />,
    reminder: <ReminderBlock toast={toast} />,
    focus: shortcut('focus', '/odak-seansi', 'Süre tut ve çalış'),
    program: shortcut(
      'program',
      '/program',
      program.finished
        ? '21 günü tamamladın'
        : program.paused
          ? 'Ara verildi'
          : program.doneToday
            ? 'Bugünkü görevi yaptın'
            : `Gün ${program.index + 1}: ${PROGRAM_DAYS[program.index][0]}`,
    ),

    evening: (
      <GlassCard className="blk-stack">
        {data.promise && (
          <button
            className={`row-card promise-card ${data.promise.done ? 'done' : ''}`}
            aria-pressed={data.promise.done}
            aria-label={`${isToday ? 'Dün' : 'Önceki gün'} kendine söz verdin: ${data.promise.text}. ${data.promise.done ? 'Yapıldı' : 'Yapıldı olarak işaretle'}`}
            onClick={togglePromise}
          >
            <span className={data.promise.done ? 'badge' : 'badge badge-mono'} style={data.promise.done ? { background: 'var(--green)' } : undefined}>
              <Sf name="target" size={20} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="sub" style={{ display: 'block', fontSize: 'var(--fs-14)' }}>
                {isToday ? 'Dün' : 'Önceki gün'} kendine söz verdin
              </span>
              <span style={{ display: 'block', fontSize: 'var(--fs-16)', fontWeight: 600, textDecoration: data.promise.done ? 'line-through' : 'none' }}>{data.promise.text}</span>
            </span>
            {data.promise.done ? (
              <span className="tick" style={{ background: 'var(--green)' }}>
                <Sf name="checkmark" size={18} stroke={2.6} />
              </span>
            ) : (
              <span className="empty-circle" />
            )}
          </button>
        )}

        {reviewOn && (
          <button className="row-card" style={{ marginTop: 4 }} onClick={() => setSheet('close')}>
            <span className="badge badge-mono">
              <Sf name="moon" size={20} />
            </span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block', fontSize: 'var(--fs-20)', fontWeight: 600 }}>Günü değerlendir</span>
              <span className="sub" style={{ display: 'block' }}>
                {dayMood ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--text)', fontWeight: 500 }}>
                    <i style={{ width: 10, height: 10, borderRadius: '50%', background: dayMood.color, flexShrink: 0 }} />
                    {dayMood.text}
                  </span>
                ) : data.dayNote ? (
                  'Kaydedildi · Değiştirmek için dokun'
                ) : (
                  'Bugün nasıl geçti? · 1 dakika'
                )}
              </span>
              {data.dayNote?.intention && (
                <span className="small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Yarın: {data.dayNote.intention}
                </span>
              )}
            </span>
            {chevron}
          </button>
        )}
      </GlassCard>
    ),

    habits: (
      <GlassCard className="blk-habits">
        <div className="habits-head">
          <h2>Alışkanlıklar</h2>
          {habits.length > 0 && !data.off?.day && (
            <button className="habits-link" onClick={() => setSheet('off')}>
              {isToday ? 'Bugünü atla' : 'Günü atla'}
            </button>
          )}
          <Link to="/aliskanliklar" className="habits-link">
            Tümü
          </Link>
        </div>

        {!habits.length && (
          <div className="empty" style={{ gap: 8, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 'var(--fs-20)', fontWeight: 600 }}>{isToday ? 'Henüz alışkanlık eklemedin' : 'Bu gün için alışkanlık yok'}</div>
            <div className="sub">Örneğin su içmek, kitap okumak ya da yürümek. Eklediğin alışkanlıkları her gün burada işaretlersin.</div>
            <Link to="/aliskanlik/yeni" className="grad-btn" style={{ marginTop: 8, justifyContent: 'center' }}>
              İlk Alışkanlığını Ekle
            </Link>
            <Link to="/baslangic?bolum=hedef" className="nav-btn" style={{ alignSelf: 'center', display: 'flex', alignItems: 'center' }}>
              Bana Öneri Ver
            </Link>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {groups.map((g) => {
            const key = g.id ?? 'other';
            const open = !closed[key];
            return (
              <div key={key} style={{ display: 'flex', flexDirection: 'column' }}>
                {g.name && (
                  <button className="group-head" aria-expanded={open} onClick={() => setClosed((c) => ({ ...c, [key]: open }))}>
                    <span className="name">
                      {g.name}
                      {g.chain && <span className="chain-badge">sıralı</span>}
                    </span>
                    <span className="count">{`${g.doneCount}/${g.list.length}`}</span>
                    <span className="chev" style={{ transform: `rotate(${open ? 0 : -90}deg)` }}>
                      <Sf name="chevron.down" size={16} stroke={2.6} />
                    </span>
                  </button>
                )}
                {open && (
                  <div className="ghabit-list">
                    {g.visible.map((h, i) => (
                      <HabitRow
                        key={h.id}
                        h={h}
                        onGrab={(e, onLift) => dragHabit(e, h.id, peersOf(g, h), onLift)}
                        menuOpen={menu === h.id}
                        onMenu={() => setMenu(menu === h.id ? null : h.id)}
                        onTap={() => onTap(h)}
                        onLong={() => setMenu(h.id)}
                        onSwiped={() => markTip('today-swipe')}
                        onValue={() => {
                          setMenu(null);
                          setValueFor(h.id);
                        }}
                        onFull={() => saveLog(h, { value: isCounter(h) ? Math.max(h.target, h.log?.value ?? 0) : h.log?.value ?? 0, status: 'done' }, `${h.name} tamamlandı`)}
                        onReset={() => saveLog(h, { value: 0, status: null }, `${h.name} sıfırlandı`)}
                        onMini={() => saveLog(h, { value: h.log?.value ?? 0, status: 'mini' }, `${h.name}: kolay hali yapıldı`)}
                        onArchive={() => archive(h)}
                        onDelete={() => {
                          setMenu(null);
                          setRemoving(h);
                        }}
                        chained={g.chain && i < g.visible.length - 1}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {habits.length > 0 && (
            <Link to="/aliskanlik/yeni" className="dashed-btn" style={{ marginTop: 8 }}>
              + Alışkanlık ekle
            </Link>
          )}
        </div>
      </GlassCard>
    ),
  };

  return (
    <Screen className="today-glass">
      {editing ? (
        <div className="today-head today-head-edit">
          <h1 className="today-title">Düzenle</h1>
          <div className="today-actions">
            {canAdd && (
              <button className="glass-pill icon-pill" aria-label="Kutu ekle" onClick={() => setSheet('add')}>
                <Sf name="plus" size={20} stroke={2.4} />
              </button>
            )}
            {p.glass && (
              <button className="glass-pill icon-pill palette-btn" aria-label="Renk paleti" aria-pressed={sheet === 'palette'} onClick={() => setSheet(sheet === 'palette' ? null : 'palette')}>
                <Sf name="paintpalette" size={20} stroke={2} />
              </button>
            )}
            <button
              className="grad-btn"
              onClick={() => {
                setEditing(false);
                if (sheet === 'palette') setSheet(null); // palet acikken Bitti onu da kapatir
              }}
            >
              Bitti
            </button>
          </div>
        </div>
      ) : (
        <>
          <TodayHead day={data.day} onDate={() => setSheet('week')}>
            <button className="glass-pill icon-pill today-bell" aria-label={newsCount ? 'Bildirimler, yeni var' : 'Bildirimler'} onClick={() => setSheet('news')}>
              <Sf name="bell" size={20} stroke={2} />
              {newsCount > 0 && <i className="tab-dot" />}
            </button>
          </TodayHead>
          {dayStrip}
        </>
      )}
      {/* Ilk karsilasmada, uygulamanin her acilisinda en fazla biri */}
      {!editing && isToday && (
        <Tip
          screen="today"
          show={[
            visibleItems.includes('habits') && habits.some((h) => h.kind === 'build') && 'today-check',
            layout.length > 0 && 'today-boxes',
            visibleItems.includes('habits') && habits.length > 0 && 'today-past',
            visibleItems.includes('habits') && habits.length > 1 && 'today-order',
            visibleItems.includes('habits') && habits.length > 0 && 'today-swipe',
          ].filter(Boolean)}
        />
      )}

      {!isToday && (
        <div className="banner">
          <span>Bu günü düzenliyorsun.</span>
          <button className="nav-btn" style={{ fontSize: 'var(--fs-16)', minHeight: 32 }} onClick={() => setParams({})}>
            Bugün’e Dön
          </button>
        </div>
      )}

      {!editing && data.off?.day && (
        <div className="banner">
          <span>
            {isToday && data.off.until > data.today ? (
              <>
                <b>Tatil modu açık.</b> Son gün {dayTitle(data.off.until)}.
              </>
            ) : (
              <>
                <b>{isToday ? 'Bugünü atladın.' : 'Bu günü atladın.'}</b> Serin korunuyor.
              </>
            )}
          </span>
          <button
            className="nav-btn"
            onClick={() =>
              isToday && data.off.until > data.today ? endOff(data.today, data.off.until, 'Tatil modu kapandı') : endOff(data.day, data.day, 'Gün yeniden listende')
            }
          >
            {isToday && data.off.until > data.today ? 'Bitir' : 'Geri al'}
          </button>
        </div>
      )}

      {/* Haftalik odak testi duzenden bagimsiz: her pazar kendiliginden cikar */}
      {!editing && isToday && isSunday(data.today) && <FocusTestCard />}

      {editing || layout.length ? (
        <>
          <TodayGrid
            items={editing ? editItems : visibleItems}
            editing={editing}
            titleOf={titleOf}
            renderBlock={(id, wide) => {
              if (projectIdOf(id)) return <ProjectBlock a={projectOf(id)} />;
              if (groupIdOf(id)) return circleOf(id) ? <FriendTile g={circleOf(id)} /> : classOf(id) ? <ClassTile c={classOf(id)} /> : <GlassCard className="blk" />;
              return typeof blocks[id] === 'function' ? blocks[id](wide) : blocks[id];
            }}
            onStartEdit={() => {
              setEditing(true);
              markTip('today-boxes'); // basili tutmayi kendisi buldu
            }}
            sizes={sizes}
            onChange={saveLayout}
            onResize={resize}
            onRemove={removeWidget}
            onMenu={setBlockMenu}
          />
          {editing ? (
            <EditControls
              items={editItems}
              canAdd={canAdd}
              showCompleted={prefs.showCompleted}
              onAdd={() => setSheet('add')}
              onShowCompleted={(v) => updatePrefs({ showCompleted: v })}
              onReset={() => setSheet('reset')}
            />
          ) : (
            <button className="glass-pill today-edit" onClick={() => setEditing(true)}>
              Ekranı Düzenle
            </button>
          )}
        </>
      ) : (
        <button className="today-add" onClick={() => setSheet('add')}>
          <Sf name="plus" size={40} stroke={2.2} />
          Ekle
        </button>
      )}

      {removing && (
        <ConfirmSheet
          title="Alışkanlık silinsin mi?"
          text={`“${removing.name}” ve tüm geçmişi kalıcı olarak silinir. Yalnızca ara vermek istiyorsan arşivle; geçmişi silinmez.`}
          button="Kalıcı Olarak Sil"
          onYes={remove}
          onClose={() => setRemoving(null)}
        />
      )}
      {toastView}
      {valueFor && habits.some((h) => h.id === valueFor) && (
        <ValueSheet
          h={habits.find((h) => h.id === valueFor)}
          onClose={() => setValueFor(null)}
          onSave={(typed) => {
            const h = habits.find((x) => x.id === valueFor);
            setValueFor(null);
            const n = capOf(h, typed);
            const status = n >= h.target ? 'done' : h.log?.status === 'mini' ? 'mini' : null;
            saveLog(h, { value: n, status }, `${h.name} · ${n} / ${h.target}`);
          }}
        />
      )}
      {sheet === 'close' && (
        <CloseDaySheet
          day={data.day}
          initial={data.dayNote}
          onClose={() => setSheet(null)}
          onSaved={(note) => {
            const first = !data.dayNote;
            setData((d) => ({ ...d, dayNote: note }));
            setSheet(null);
            // Ilk degerlendirmede kutlama; sonraki degisikliklerde yalnizca kisa bir bildirim
            // Bos kayit (ruh hali ve niyet yok) kutlama acmaz
            if (first && note) navigate(`/kutlama?seri=${data.streak}`, { replace: true });
            else if (note) toast('Güncellendi');
          }}
        />
      )}
      {sheet === 'news' && <LazySheet><NewsSheet onClose={() => setSheet(null)} /></LazySheet>}
      {sheet === 'off' && <DaysOffSheet day={data.day} today={data.today} onClose={() => setSheet(null)} onSaved={offSaved} />}
      {sheet === 'week' && (
        <WeekSheet
          onSkip={data.off?.day ? null : () => setSheet('off')}
          skipLabel={isToday ? 'Bugünü atla ya da tatil modunu aç' : 'Açık olan günü atla'}
          onClose={() => setSheet(null)}
          onEdit={(day) => {
            setSheet(null);
            setParams({ gun: day });
          }}
        />
      )}
      {blockMenu && editItems.includes(blockMenu) && (
        <BlockMenuSheet
          title={titleOf(blockMenu)}
          index={editItems.indexOf(blockMenu)}
          count={editItems.length}
          size={sizeOf(sizes, blockMenu)}
          canResize={resizable(blockMenu)}
          onMove={(by) => moveWidget(blockMenu, by)}
          onResize={() => resize(blockMenu)}
          onRemove={removable(blockMenu) ? () => removeWidget(blockMenu) : null}
          onClose={() => setBlockMenu(null)}
        />
      )}
      {sheet === 'palette' && <LazySheet><PaletteSheet onClose={() => setSheet(null)} /></LazySheet>}
      {sheet === 'reset' && (
        <Sheet title="Varsayılan düzene dönülsün mü?" action="Vazgeç" onClose={() => setSheet(null)}>
          <div className="sub">Kutuların sırası, boyutları ve eklediğin ya da kaldırdığın kutular sıfırlanır. Alışkanlıkların ve kayıtların silinmez.</div>
          <button
            className="grad-btn"
            style={{ justifyContent: 'center' }}
            onClick={() => {
              setSheet(null);
              updatePrefs({ todayLayout: null, todaySizes: null });
              toast('Varsayılan düzene dönüldü');
            }}
          >
            Varsayılana Dön
          </button>
        </Sheet>
      )}
      {sheet === 'add' && <AddSheet options={addable} onAdd={addWidget} onClose={() => setSheet(null)} />}
    </Screen>
  );
}
