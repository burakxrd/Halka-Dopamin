import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dayApi } from '../../core/api.js';
import { isMotionReduced } from '../../core/flowGlow.js';

// Bugunun halkasi dolunca: halkanin kucuk bir kopyasi son yedi gunun yanindaki yerine oturur, sayi kisa sure tike doner.

const DAY_LETTERS = ['P', 'S', 'Ç', 'P', 'C', 'C', 'P']; // pazartesiden baslar
export const dayLetter = (day) => DAY_LETTERS[(new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7];

const TAB_SPACE = 100; // alt menunun kapladigi yer
const LATE_MS = 1500; // gunler bundan gec gelirse animasyon oynamaz: isaretlemeyle bagi kopar

// Ne zaman oynayacagini bilir. Donen: week (oynuyorsa son yedi gun, yoksa null), away (halka ekranda degil), box (kutunun ref'i), stop
export function useRingWeek({ day, fills, left, isToday }) {
  const box = useRef(null);
  const seen = useRef(fills);
  const [days, setDays] = useState(null);
  const [run, setRun] = useState(null); // { away }
  // Gunler son aliskanlik kalinca istenir, boylece halka dolunca hazirdir.
  const lastOne = isToday && left === 1;
  useEffect(() => {
    if (!lastOne) return;
    dayApi
      .week()
      .then(setDays)
      .catch(() => {}); // baglanti yoksa yalnizca animasyon oynamaz; halka yine dolar
  }, [lastOne, day]);
  useEffect(() => {
    if (seen.current === fills) return undefined;
    seen.current = fills;
    const r = box.current.getBoundingClientRect();
    setRun({ away: r.top < 0 || r.bottom > window.innerHeight - TAB_SPACE });
    return undefined;
  }, [fills]);
  const ready = days?.[0]?.day === day;
  const full = isToday && left === 0;
  // Isaret geri alindiysa hemen, gunler gelmediyse biraz bekleyip vazgec
  useEffect(() => {
    if (!run || (full && ready)) return undefined;
    const id = setTimeout(() => setRun(null), full ? LATE_MS : 0);
    return () => clearTimeout(id);
  }, [run, full, ready]);
  return { box, week: run && full && ready ? days : null, away: Boolean(run?.away), stop: () => setRun(null) };
}

const OUT = 'cubic-bezier(.16, 1, .3, 1)';
const INOUT = 'cubic-bezier(.65, 0, .35, 1)';
const R = 8; // kucuk halkanin yaricapi (20'lik cizimde)
const LEN = 2 * Math.PI * R;
const SEAT = 1080; // kopyanin yerine oturdugu an (ms)
const END = 2900;
const FADE = [{ opacity: 0 }, { opacity: 1 }];
const HIDE = [{ opacity: 1 }, { opacity: 0 }];

// Kutunun (.blk-ring) icinde, halkanin ve yazinin tam ustune yerlesir. days: bugunden geriye dogru
export function RingWeek({ days, floating, onDone }) {
  const root = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  const cells = [...days].reverse();

  useLayoutEffect(() => {
    const week = root.current;
    const card = week.parentElement;
    const [copy, check] = [card.querySelector('.ring-copy'), card.querySelector('.ring-check')];
    const [ring, words, num] = [card.querySelector('.pring'), card.querySelector('.ring-words'), card.querySelector('.ring-pct')];
    const still = isMotionReduced();
    const live = [];
    const go = (el, frames, options) => live.push(el.animate(frames, { fill: 'both', easing: OUT, ...options }));

    const rect = (el) => {
      const [a, b] = [card.getBoundingClientRect(), el.getBoundingClientRect()];
      return { left: b.left - a.left - card.clientLeft, top: b.top - a.top - card.clientTop, width: b.width, height: b.height };
    };
    const place = (el, r) => Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const from = rect(ring);
    place(week, rect(words.parentElement));
    place(copy, from);
    place(check, from);
    const spans = [...week.querySelectorAll('div > span')];
    const to = rect(spans.at(-1).firstElementChild);
    const dx = to.left + to.width / 2 - from.left - from.width / 2;
    const dy = to.top + to.height / 2 - from.top - from.height / 2;
    const size = to.width / from.width;

    if (floating) {
      go(card, still ? FADE : [{ opacity: 0, transform: 'translateY(-16px)' }, { opacity: 1, transform: 'none' }], { duration: 320 });
    }
    go(words, HIDE, { duration: 180 });
    go(week, FADE, { duration: 300, delay: 160 });
    if (still) {
      // Hareketi azalt: ucus yok, bugunun halkasi yerinde belirir
      Object.assign(copy.style, { transform: `translate(${dx}px, ${dy}px) scale(${size})` });
      go(copy, FADE, { duration: 300, delay: 480 });
    } else {
      spans.forEach((el, i) => go(el, [{ transform: 'translateX(14px)' }, { transform: 'none' }], { duration: 360, delay: 160 + i * 35 }));
      const arc = [0, 0.25, 0.5, 0.75, 1].map((k) => ({ transform: `translate(${dx * k}px, ${dy * k - 30 * Math.sin(Math.PI * k)}px) scale(${1 - (1 - size) * k})` }));
      go(copy, arc, { duration: 620, delay: 480, easing: INOUT });
      go(copy, FADE, { duration: 60, delay: 480 });
      // Yerine otururken yanindaki gunleri hafifce iter
      spans.slice(0, -1).forEach((el, i, all) =>
        go(el, [{ transform: 'none' }, { transform: `translateX(${-1 - i * 0.6}px)`, offset: 0.3 }, { transform: 'none' }], { duration: 420, delay: SEAT + (all.length - i) * 30, fill: 'none' }),
      );
    }
    go(num, HIDE, { duration: 160, delay: SEAT });
    go(check, FADE, { duration: 1, delay: SEAT + 110 });
    go(check, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: still ? 1 : 380, delay: SEAT + 110 });
    [week, copy, check].forEach((el) => go(el, HIDE, { duration: 240, delay: END, fill: 'forwards' }));
    if (floating) go(card, HIDE, { duration: 280, delay: END, fill: 'forwards' });
    [num, words].forEach((el) => go(el, FADE, { duration: 300, delay: END + 120, fill: 'forwards' }));
    live.at(-1).onfinish = () => done.current();
    return () => live.forEach((a) => a.cancel());
  }, [floating]);

  return (
    <>
      <span ref={root} className="ring-week" aria-hidden="true">
        <b>Son yedi gün</b>
        <div>
          {cells.map((d, i) => {
            const v = d.total && i < cells.length - 1 ? d.done / d.total : 0; // bugunun halkasini ucan kopya doldurur
            return (
              <span key={d.day}>
                <svg viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r={R} stroke="var(--track)" />
                  {v > 0 && <circle cx="10" cy="10" r={R} stroke="var(--ring-ink)" strokeDasharray={`${LEN * v} ${LEN}`} transform="rotate(-90 10 10)" />}
                </svg>
                <small>{dayLetter(d.day)}</small>
              </span>
            );
          })}
        </div>
      </span>
      <svg className="ring-copy" viewBox="0 0 92 92" aria-hidden="true">
        <circle cx="46" cy="46" r="37" />
      </svg>
      <svg className="ring-check" viewBox="0 0 92 92" aria-hidden="true">
        <path pathLength="1" d="M31 47.5l10.5 10.5L62 36.5" />
      </svg>
    </>
  );
}
