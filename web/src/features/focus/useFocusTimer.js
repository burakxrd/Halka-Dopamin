import { useEffect, useRef, useState } from 'react';

// Odak sayaci. Durum tarayicida saklanir: baska sekmeye gecince ya da sayfa yenilenince seans kaldigi yerden surer.
// Kalan sure, bitis aninin saatinden hesaplanir; sekme arka plandayken bile kaymaz.
const DEFAULT = { task: '', minutes: 25, status: 'ready', remaining: 25 * 60, endsAt: null, startedAt: null, result: null };

const load = (key) => {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(key)) };
  } catch {
    return DEFAULT;
  }
};

export function useFocusTimer(userId, onFinish) {
  const key = `halka.focus.${userId}`;
  const [s, setS] = useState(() => load(key));
  const [now, setNow] = useState(Date.now);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => localStorage.setItem(key, JSON.stringify(s)), [key, s]);

  const total = s.minutes * 60;
  const remaining = s.status === 'running' ? Math.max(0, Math.ceil((s.endsAt - now) / 1000)) : s.remaining;

  useEffect(() => {
    if (s.status !== 'running') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [s.status]);

  const finishedRef = useRef(null); // ayni seans iki kez kaydedilmesin
  const finish = () => {
    if (s.status !== 'running' && s.status !== 'paused') return;
    if (finishedRef.current === s.startedAt) return;
    finishedRef.current = s.startedAt;
    const actualMinutes = Math.max(1, Math.round((total - remaining) / 60));
    setS((x) => ({ ...x, status: 'done', remaining, endsAt: null, result: { minutes: actualMinutes, id: null, answer: null } }));
    finishRef.current({ task: s.task, plannedMinutes: s.minutes, actualMinutes, startedAt: s.startedAt });
  };

  // Sure dolunca seansi kendiliginden bitir
  useEffect(() => {
    if (s.status === 'running' && remaining <= 0) finish();
  });

  return {
    ...s,
    total,
    remaining,
    setTask: (task) => setS((x) => ({ ...x, task })),
    // Seans surerken sure degisirse sayac yeni sureyle bastan baslar
    setMinutes: (minutes) =>
      setS((x) =>
        x.status === 'running'
          ? { ...x, minutes, endsAt: Date.now() + minutes * 60_000 }
          : { ...x, minutes, remaining: minutes * 60 },
      ),
    start: () =>
      setS((x) => ({
        ...x,
        status: 'running',
        endsAt: Date.now() + x.remaining * 1000,
        startedAt: x.startedAt ?? new Date().toISOString(),
      })),
    toggle: () =>
      setS((x) =>
        x.status === 'running'
          ? { ...x, status: 'paused', remaining, endsAt: null }
          : { ...x, status: 'running', endsAt: Date.now() + x.remaining * 1000 },
      ),
    finish,
    setResultId: (id) => setS((x) => (x.result ? { ...x, result: { ...x.result, id } } : x)),
    setAnswer: (answer) => setS((x) => ({ ...x, result: { ...x.result, answer } })),
    // Yeni seans: gorev bittiyse kutu bosalir, "yarin devam" ise ayni gorev kalir
    reset: () =>
      setS((x) => ({
        ...DEFAULT,
        minutes: x.minutes,
        remaining: x.minutes * 60,
        task: x.result?.answer === 'done' ? '' : x.task,
      })),
  };
}
