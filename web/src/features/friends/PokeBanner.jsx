import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { NEWS_EVENT } from '../../core/events.js';
import { useModule } from '../../core/PrefsContext.jsx';
import { play } from '../../core/sound.js';
import { Sf } from '../../ui/sf.jsx';
import { accusative, namesText, sinceText } from './names.js';

// Uygulama ici dürtü bildirimi: uygulama acilinca ya da one gelince okunmamis dürtü varsa, hangi ekranda
// olunursa olsun ustten kayarak iner. "Geri dürt" herkese geri dürter; geri dürtmeye (reply) yeniden
// "Geri dürt" cikmaz, karsilikli dürtme orada biter; ✕, "Sonra" ve yukari kaydirma kapatir.
// Kapaninca dürtüler okundu sayilir. Telefon bildirimine dokunarak gelindiyse (?durtme=goruldu) gosterilmez;
// bildirimdeki "Geri dürt" eylemiyle gelindiyse (?geri-durt=<kimlik>) geri dürtme burada yapilir.

const DONE_MS = 1500;
const SWIPE_CLOSE = 40; // bu kadar yukari kaydirinca kapanir
const AVATAR_COLORS = ['#ffa057', '#22c38e', '#7c6cff', '#2fa8ff', '#ff6680', '#c47be0'];

const notifyChanged = () => window.dispatchEvent(new Event(NEWS_EVENT));
const vibrate = (p) => navigator.vibrate?.(p);

function Avatar({ p, i }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!p.avatarKey) return undefined;
    let alive = true;
    // Fotograf yuklenemezse bas harf kalir (zararsiz)
    circleApi
      .avatar(p.id)
      .then((r) => alive && setSrc(r.avatar ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [p.id, p.avatarKey]);
  return (
    <span className="poke-avatar" style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length], zIndex: 3 - i }}>
      {src ? <img src={src} alt="" /> : p.name.charAt(0).toLocaleUpperCase('tr-TR')}
    </span>
  );
}

// Bir kisiye geri dürt; "az once dürttün" gibi bir sinira takilirsa da dürtülmüs sayilir
const pokeBack = async (ids) => {
  const results = await Promise.allSettled(ids.map((id) => circleApi.poke(id)));
  const failed = results.filter((r) => r.status === 'rejected' && !/dürttün/.test(r.reason?.message ?? ''));
  if (failed.length === ids.length) throw failed[0].reason;
};

export default function PokeBanner() {
  const friendsOn = useModule('modFriends');
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState(null); // { pokers, phase: 'show' | 'busy' | 'done' | 'leaving', error }
  const drag = useRef(null);
  const [dy, setDy] = useState(0);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const close = useCallback(async () => {
    setState((s) => s && { ...s, phase: 'leaving' });
    timers.current.push(setTimeout(() => setState(null), 320));
    try {
      await circleApi.seePokes();
    } catch {
      // okundu isareti gitmezse bir sonraki acilista yine gorunur (zararsiz)
    }
    notifyChanged();
  }, []);

  const check = useCallback(async () => {
    if (!friendsOn || document.visibilityState !== 'visible') return;
    try {
      const n = await circleApi.news();
      if (n.pokers?.length) {
        setState((s) => (s && s.phase !== 'leaving' ? { ...s, pokers: n.pokers } : { pokers: n.pokers, phase: 'show' }));
        vibrate(12);
      }
    } catch {
      // ag hatasi: bildirim bu sefer cikmaz, bir sonraki acilista denenir
    }
  }, [friendsOn]);

  // Telefon bildiriminden gelindiyse: dokunma = goruldu; "Geri dürt" eylemi = burada geri dürt
  const params = new URLSearchParams(location.search);
  const seenParam = params.get('durtme');
  const backParam = params.get('geri-durt');
  useEffect(() => {
    if (!seenParam && !backParam) return;
    params.delete('durtme');
    params.delete('geri-durt');
    const qs = params.toString();
    navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
    (async () => {
      try {
        if (backParam) {
          // Yalnizca seni gercekten dürtmüs ve dürtüsü henuz okunmamis kisiye geri dürtülür:
          // disaridan gelen bir baglantiyla (?geri-durt=...) kullanici adina baskasi dürtülemesin
          const n = await circleApi.news();
          const who = n.pokers?.find((p) => p.id === backParam);
          if (!who || who.reply) {
            check(); // taninmayan kimlik ya da zaten geri dürtme: hicbir sey gonderme, normal bildirim akisina don
            return;
          }
          await pokeBack([who.id]);
          setState({ pokers: [who], phase: 'done' });
          vibrate([10, 40, 10]);
          timers.current.push(setTimeout(close, DONE_MS));
        }
        await circleApi.seePokes();
      } catch {
        // geri dürtme gitmediyse uygulama ici bildirim normal akisla cikar
      }
      notifyChanged();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seenParam, backParam]);

  // Acilista ve uygulama one gelince
  useEffect(() => {
    if (seenParam || backParam) return undefined;
    check();
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check]);

  if (!state) return null;
  const { pokers, phase, error } = state;
  const targets = pokers.filter((p) => !p.reply); // geri dürtülebilecekler
  const names = targets.map((p) => p.name);
  const title = `${namesText(pokers.map((p) => p.name))} seni ${targets.length ? '' : 'geri '}dürttü`;

  const onBack = async () => {
    setState((s) => ({ ...s, phase: 'busy', error: '' }));
    try {
      await pokeBack(targets.map((p) => p.id));
      setState((s) => ({ ...s, phase: 'done' }));
      vibrate([10, 40, 10]);
      play('pop');
      timers.current.push(setTimeout(close, DONE_MS));
    } catch (e) {
      setState((s) => ({ ...s, phase: 'show', error: e.message }));
    }
  };

  // Yukari kaydirarak kapatma
  const onDown = (e) => {
    if (e.target.closest('button')) return;
    drag.current = { y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag.current) return;
    drag.current.dy = Math.min(0, e.clientY - drag.current.y); // birakma aninda guncel mesafe (state gec gelir)
    setDy(drag.current.dy);
  };
  const onUp = () => {
    if (!drag.current) return;
    const moved = drag.current.dy ?? 0;
    drag.current = null;
    setDy(0);
    if (moved < -SWIPE_CLOSE) close();
  };

  const doneText = targets.length > 0 && `${
    names.length === 1 ? accusative(names[0]) : names.length === 2 ? `${names[0]} ve ${accusative(names[1])}` : `${names[0]} ve ${names.length - 1} kişiyi`
  } geri dürttün`;

  return (
    <div className="poke-layer">
      <div
        className={`poke-card ${phase === 'leaving' ? 'leaving' : ''}`}
        role="dialog"
        aria-modal="false"
        aria-label={phase === 'done' ? doneText : targets.length ? `${title}. Geri dürt düğmesi.` : title}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {phase === 'done' ? (
          <div className="poke-done" aria-live="polite">
            <span className="poke-check" aria-hidden="true">
              <Sf name="checkmark" size={20} stroke={3} />
            </span>
            <span>
              <b>{doneText}</b>
              <span className="poke-sub">Birbirinizi motive edin</span>
            </span>
          </div>
        ) : (
          <>
            <div className="poke-head">
              <span className="poke-avatars" aria-hidden="true">
                {pokers.slice(0, 3).map((p, i) => (
                  <Avatar key={p.id} p={p} i={i} />
                ))}
                <span className="poke-hand">
                  <Sf name="hand.wave" size={14} stroke={2} />
                </span>
              </span>
              <span className="poke-text">
                <b>{title}</b>
                <span className="poke-sub">{sinceText(pokers[0].at)}</span>
              </span>
              <button className="poke-x" aria-label="Kapat" onClick={close}>
                <span aria-hidden="true">×</span>
              </button>
            </div>
            {error && <div className="poke-error">{error}</div>}
            <div className="poke-actions">
              {targets.length > 0 ? (
                <>
                  <button className="grad-btn" disabled={phase === 'busy'} onClick={onBack}>
                    <Sf name="hand.wave" size={16} stroke={2.2} />
                    Geri dürt
                  </button>
                  <button className="poke-later" onClick={close}>
                    Sonra
                  </button>
                </>
              ) : (
                <button className="grad-btn" onClick={close}>
                  Tamam
                </button>
              )}
            </div>
          </>
        )}
        <span className="poke-grabber" aria-hidden="true" />
      </div>
    </div>
  );
}
