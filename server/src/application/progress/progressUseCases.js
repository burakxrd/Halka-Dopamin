import { Habit, overallStreak, restDays, successByHabit } from '../../domain/Habit.js';
import { ValidationError } from '../../domain/errors.js';
import { HISTORY_DAYS } from '../habits/habitUseCases.js';
import { addDays, daysInMonth, monthStart, todayIn, weekday, weekStart } from '../../domain/dates.js';

const PERIODS = ['week', 'month', 'year'];
const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const BUCKETS = ['Sabah', 'Öğle', 'Akşam', '22+'];
const bucketOf = (h) => (h >= 5 && h < 11 ? 0 : h >= 11 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3);
const BUCKET_TEXT = ['sabahları', 'öğlenleri', 'akşamları', 'geceleri'];
// Donem sonu ozetinin metinleri; minDue: bir aliskanligin oneriye girmesi icin donemde en az kac gun planli olmasi gerektigi
const SUMMARY_WORDS = {
  week: { last: 'geçen hafta', Last: 'Geçen hafta', this: 'Bu hafta', than: 'bir önceki haftaya', minDue: 3 },
  month: { last: 'geçen ay', Last: 'Geçen ay', this: 'Bu ay', than: 'bir önceki aya', minDue: 8 },
  year: { last: 'geçen yıl', Last: 'Geçen yıl', this: 'Bu yıl', than: 'bir önceki yıla', minDue: 30 },
};
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (v) => (v == null ? null : Math.round(v * 100));
const focusRow = (x) => (x ? { day: x.day, score: x.score, medianRt: x.medianRt, lapses: x.lapses, falseStarts: x.falseStarts } : null);

export const makeProgressUseCases = ({ habits, cravings, focus, focusTests, timezone }) => ({
  // "Zinciri kirma": yilin her gunu bir halka. full = en az bir tam, mini = yalnizca mini hal, missed = kacan gun
  // (off: o gun planli aliskanlik yoktu, seri bozulmaz; eski istemci off'u bilmez, missed cizer)
  async chain(userId) {
    const t = todayIn(timezone);
    const year = t.slice(0, 4);
    const start = `${year}-01-01`;
    // Halkalar yalnizca bu yil; genel seri ise Bugun ekranindaki gibi son HISTORY_DAYS gunden ve
    // kurtarilan gunlerle hesaplanir (yoksa her 1 Ocak'ta sifirlanmis gorunurdu)
    const from = addDays(t, -HISTORY_DAYS);
    const [logs, history, notes, active, archived, offList] = await Promise.all([
      habits.logs(userId, start, t),
      habits.successLogs(userId, from, t),
      habits.dayNotes(userId, from, t),
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.offDays(userId, from, t),
    ]);
    const isRest = restDays([...active, ...archived], successByHabit(history), new Set(offList));
    const streakDays = new Set(history.map((l) => l.day));
    for (const n of notes) if (n.repaired) streakDays.add(n.day);
    const byDay = new Map();
    for (const l of logs) {
      if (l.status === 'done') byDay.set(l.day, 'full');
      else if (l.status === 'mini' && byDay.get(l.day) !== 'full') byDay.set(l.day, 'mini');
    }
    const first = [...byDay.keys()].sort()[0] ?? t; // ilk aktif gunden once "bos" sayilmaz
    const days = [];
    let longest = 0;
    let run = 0;
    for (let d = start; d.startsWith(year); d = addDays(d, 1)) {
      const status = d > t ? 'future' : byDay.get(d) ?? (d < first ? 'before' : d === t ? 'today' : 'missed');
      const off = status === 'missed' && isRest(d);
      days.push(off ? { day: d, status, off } : { day: d, status });
      if (status === 'full' || status === 'mini') longest = Math.max(longest, ++run);
      else if (status === 'missed' && !off) run = 0;
    }
    const counted = new Set(byDay.keys());
    return {
      year,
      today: t,
      days,
      rings: counted.size,
      miniSaved: [...byDay.values()].filter((s) => s === 'mini').length,
      longest,
      streak: overallStreak(streakDays, t, isRest),
      remaining: days.filter((d) => d.status === 'future').length,
    };
  },

  async progress(userId, period = 'week') {
    if (!PERIODS.includes(period)) throw ValidationError('Geçersiz dönem.');
    const t = todayIn(timezone);
    const year = t.slice(0, 4);

    // Donem ve bir onceki donem
    let start, prevStart, prevEnd, slots;
    if (period === 'week') {
      start = weekStart(t);
      prevStart = addDays(start, -7);
      slots = Array.from({ length: 7 }, (_, i) => ({ from: addDays(start, i), to: addDays(start, i), label: ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'][i], name: WEEKDAYS[i] }));
    } else if (period === 'month') {
      start = monthStart(t);
      prevStart = monthStart(addDays(start, -1));
      const n = daysInMonth(t.slice(0, 7));
      const mName = MONTHS[Number(t.slice(5, 7)) - 1];
      slots = Array.from({ length: n }, (_, i) => {
        const d = addDays(start, i);
        return { from: d, to: d, label: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '', name: `${i + 1} ${mName}` };
      });
    } else {
      start = `${year}-01-01`;
      prevStart = `${Number(year) - 1}-01-01`;
      slots = MONTHS.map((name, i) => {
        const m = `${year}-${String(i + 1).padStart(2, '0')}`;
        return { from: `${m}-01`, to: `${m}-${daysInMonth(m)}`, label: name[0], name };
      });
    }
    prevEnd = addDays(start, -1);
    // Odak testi pazar gunu yapilir: haftalik gorunumde son pazardan (bugun pazarsa bugunden) baslar,
    // yoksa pazar yapilan test pazartesi haftasi degisince kaybolurdu. Ay ve yil donemin basindan.
    const focusStart = period === 'week' ? addDays(t, -((weekday(t) + 1) % 7)) : start;

    const [active, archived, logs, cravingRows, notes, tests, baseline, focusDays, lastFocus, offList] = await Promise.all([
      habits.list(userId),
      habits.list(userId, { archived: true }),
      habits.logs(userId, addDays(prevStart, -400), t),
      cravings.listSince(userId, start),
      habits.dayNotes(userId, addDays(start, -1), t),
      // Tablo henuz yoksa (migrate edilmediyse) Gelisim yine acilir
      focusTests ? focusTests.recent(userId, 60).catch(() => []) : [],
      focusTests?.getBaseline ? focusTests.getBaseline(userId).catch(() => null) : null,
      focus.minutesByDay(userId, prevStart, t),
      focus.last ? focus.last(userId) : null, // en son seans (donemden bagimsiz)
      habits.offDays(userId, addDays(prevStart, -400), t),
    ]);
    const off = new Set(offList); // atlanan gunler hicbir orana girmez
    // Gunun degerlendirmesi: bugunku kayit gun icinde degisebilir, gun bitince (00.00) son hali yazilir
    const moodOf = new Map(notes.filter((n) => n.mood && n.day >= start && n.day < t).map((n) => [n.day, n.mood]));
    // Soz: bir onceki gun yazilan hedef, ertesi gune ait. Bugunku yalnizca yapildiysa sayilir (gun bitmedi).
    const promiseOf = new Map();
    for (const n of notes) {
      const d = addDays(n.day, 1);
      if (n.intention && d >= start && (d < t || (d === t && n.intentionDone))) promiseOf.set(d, { day: d, text: n.intention, done: n.intentionDone });
    }
    // Gune gore sirali; yil icin en fazla 366 kayit (veri zaten yuklu, ek sorgu yok)
    const promises = [...promiseOf.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
    const all = [...active, ...archived];
    const status = new Map(logs.map((l) => [`${l.habitId}|${l.day}`, l.status]));
    const success = new Map();
    for (const l of logs) if (Habit.isSuccess(l)) (success.get(l.habitId) ?? success.set(l.habitId, new Set()).get(l.habitId)).add(l.day);

    // Arsiv gunu kullanicinin saat diliminde (UTC'de gece yarisindan sonraki arsiv onceki gune kayardi).
    // Arsiv gunu "bugun" gibidir: o gun yapildiysa sayilir, yapilmadiysa hesaba girmez.
    const archivedDay = new Map(archived.map((h) => [h.id, todayIn(timezone, h.archivedAt)]));
    const countsOn = (h, d) => {
      const a = archivedDay.get(h.id);
      return !a || a > d || (a === d && success.get(h.id)?.has(d));
    };

    // Gunluk skor: vadesi gelen aliskanliklarin tamamlanma orani; mini hal yarim puan
    const score = (d) => {
      const due = all.filter((h) => countsOn(h, d) && Habit.isDue(h, d, success.get(h.id) ?? new Set(), off));
      if (!due.length || d > t) return null;
      const s = due.reduce((acc, h) => acc + ({ done: 1, mini: 0.5 }[status.get(`${h.id}|${d}`)] ?? 0), 0);
      return s / due.length;
    };
    const scoresBetween = (from, to) => {
      const out = [];
      for (let d = from; d <= to && d <= t; d = addDays(d, 1)) {
        const s = score(d);
        if (s != null && !(d === t && s === 0)) out.push(s); // bugun henuz bos ise ortalamayi dusurmesin
      }
      return out;
    };

    const bars = slots.map((s) => ({
      label: s.label,
      name: s.name,
      date: s.from, // gunun (yilda ayin ilk gununun) tarihi: isi haritasi haftanin gunlerine hizalanir
      value: pct(avg(scoresBetween(s.from, s.to))),
      future: s.from > t,
      mood: s.from === s.to ? moodOf.get(s.from) ?? null : null,
      promise: s.from === s.to ? promiseOf.get(s.from) ?? null : null,
    }));
    // Odak seanslari: donemin toplami, cubuklari ve bir onceki donemin toplami
    const focusBetween = (from, to) => focusDays.filter((x) => x.day >= from && x.day <= to);
    const sum = (rows, key) => rows.reduce((n, x) => n + x[key], 0);
    const focusNow = focusBetween(start, t);

    const average = pct(avg(scoresBetween(start, t)));
    const previous = pct(avg(scoresBetween(prevStart, prevEnd)));
    const best = bars.filter((b) => b.value != null).sort((a, b) => b.value - a.value)[0];

    // Aliskanlik bazinda: donem orani, son 7 gun vs onceki 7 gun, son 7 gunun cizgisi
    const tally = (h, from, to) => {
      let due = 0;
      let hit = 0;
      for (let d = from; d <= to && d <= t; d = addDays(d, 1)) {
        if (!Habit.isDue(h, d, success.get(h.id) ?? new Set(), off) || !countsOn(h, d)) continue;
        const ok = success.get(h.id)?.has(d);
        if (d === t && !ok) continue;
        due++;
        if (ok) hit++;
      }
      return { due, hit };
    };
    const rate = (h, from, to) => {
      const { due, hit } = tally(h, from, to);
      return due ? hit / due : null;
    };
    // Cizginin bir gunu: plan disi gun bos (null), basari 100, mini yarim (gunluk skordaki gibi);
    // miktar/sure hedefli aliskanlikta yapilmamis gun hedefe gore doluluk, digerlerinde 0
    const valueOf = new Map(logs.map((l) => [`${l.habitId}|${l.day}`, Number(l.value) || 0]));
    const fill = (h, d) => {
      if (d > t || !Habit.isDue(h, d, success.get(h.id) ?? new Set(), off)) return null;
      const s = status.get(`${h.id}|${d}`);
      if (s === 'done') return 100;
      if (s === 'mini') return 50;
      const partial = h.kind === 'build' && (h.measure === 'count' || h.measure === 'duration') && h.target > 0;
      return partial ? Math.min(99, Math.round(((valueOf.get(`${h.id}|${d}`) ?? 0) / h.target) * 100)) : 0;
    };
    // Haftada cizgi bu haftanin pazartesisinden pazarina (yuzdeyle ayni gunler); ay ve yilda son 7 gun
    const sparkDays = Array.from({ length: 7 }, (_, i) => (period === 'week' ? addDays(start, i) : addDays(t, i - 6)));
    // Ay ve yilda donem icinde arsivlenen aliskanliklar: oran arsiv gunune kadar (countsOn), ustteki gunluk
    // skor da onlari ayni sekilde sayar. Haftada liste yalnizca guncel aliskanliklar.
    const archivedRows =
      period === 'week'
        ? []
        : archived
            .filter((h) => archivedDay.get(h.id) >= start)
            .map((h) => ({ id: h.id, name: h.name, color: h.color, rate: pct(rate(h, start, archivedDay.get(h.id))), archivedDay: archivedDay.get(h.id) }));
    const habitRows = active.map((h) => {
      const now = rate(h, addDays(t, -6), t);
      const before = rate(h, addDays(t, -13), addDays(t, -7));
      return {
        id: h.id,
        name: h.name,
        color: h.color,
        rate: pct(rate(h, start, t)),
        trend: now != null && before != null ? pct(now) - pct(before) : null,
        spark: sparkDays.map((d) => fill(h, d)),
      };
    });

    // Durtu haritasi (donem icinde)
    const heat = BUCKETS.map(() => Array(7).fill(0));
    const types = new Map();
    for (const c of cravingRows) {
      heat[bucketOf(c.hour)][weekday(c.day)]++;
      const e = types.get(c.type) ?? { type: c.type, count: 0, passed: 0 };
      e.count++;
      if (c.outcome === 'passed') e.passed++;
      types.set(c.type, e);
    }
    let peak = null;
    heat.forEach((row, b) => row.forEach((n, d) => (!peak || n > peak.n) && n > 0 && (peak = { n, b, d })));
    const passed = cravingRows.filter((c) => c.outcome === 'passed').length;

    // Senin icin: son 4 haftada en cok bos kalan gun
    let insight = null;
    for (const h of active) {
      const miss = Array(7).fill(0);
      const due = Array(7).fill(0);
      for (let i = 1; i <= 28; i++) {
        const d = addDays(t, -i);
        if (!Habit.isDue(h, d, success.get(h.id) ?? new Set(), off)) continue;
        due[weekday(d)]++;
        if (!success.get(h.id)?.has(d)) miss[weekday(d)]++;
      }
      const w = miss.indexOf(Math.max(...miss));
      if (miss[w] >= 2 && due[w] >= 2 && (!insight || miss[w] > insight.misses)) {
        insight = {
          habitId: h.id,
          misses: miss[w],
          text: `${WEEKDAYS[w]} günleri “${h.name}” alışkanlığını çoğunlukla yapmıyorsun. ${h.mini ? 'Kolay halini daha da kısaltabilirsin.' : 'Zor günler için daha kolay bir hali ekleyebilirsin.'}`,
          action: h.mini ? 'Kolay Halini Değiştir' : 'Kolay Hali Ekle',
        };
      }
    }

    const summarize = () => {
      const total = pct(avg(scoresBetween(prevStart, prevEnd)));
      if (total == null) return null;
      const w = SUMMARY_WORDS[period];
      const beforeStart = period === 'week' ? addDays(prevStart, -7) : period === 'month' ? monthStart(addDays(prevStart, -1)) : `${Number(year) - 2}-01-01`;
      const before = pct(avg(scoresBetween(beforeStart, addDays(prevStart, -1))));
      const rows = active
        .map((h) => ({ h, ...tally(h, prevStart, prevEnd) }))
        .filter((x) => x.due >= w.minDue)
        .map((x) => ({ ...x, r: x.hit / x.due }));
      const good = [];
      const strong = [...rows].sort((a, b) => b.r - a.r)[0];
      if (strong && strong.r >= 0.7) good.push({ kind: 'good', habitId: strong.h.id, text: `“${strong.h.name}” ${w.last} en istikrarlı alışkanlığındı: ${strong.hit}/${strong.due} gün.` });
      // En iyi birim: haftada gun, ayda haftanin gunu (ortalama), yilda ay
      const units = Array.from({ length: period === 'year' ? 12 : 7 }, () => []);
      for (let d = prevStart; d <= prevEnd; d = addDays(d, 1)) {
        const s = score(d);
        if (s != null) units[period === 'year' ? Number(d.slice(5, 7)) - 1 : weekday(d)].push(s);
      }
      const means = units.map(avg);
      const top = Math.max(...means.filter((x) => x != null));
      if (top > 0 && means.filter((x) => x === top).length === 1) {
        const i = means.indexOf(top);
        good.push({ kind: 'good', text: period === 'year' ? `En iyi ayın ${MONTHS[i]} oldu.` : period === 'month' ? `En iyi günlerin ${WEEKDAYS[i]} günleriydi.` : `En iyi günün ${WEEKDAYS[i]} oldu.` });
      }
      if (before != null && total > before) good.push({ kind: 'good', text: `Genel oranın ${w.than} göre ${total - before} puan arttı.` });
      const focusMin = sum(focusBetween(prevStart, prevEnd), 'minutes');
      if (focusMin > 0) good.push({ kind: 'good', text: `${w.Last} ${focusMin} dakika odak seansı yaptın.` });

      let tip = null;
      const weak = [...rows].sort((a, b) => a.r - b.r)[0];
      if (weak && weak.r < 0.5 && weak !== strong) {
        tip = {
          kind: 'tip',
          habitId: weak.h.id,
          text: `“${weak.h.name}” ${w.last} ${weak.hit}/${weak.due} gün yapıldı. ${weak.h.mini ? `${w.this} zor günlerde kolay halini yapmayı dene.` : 'Hedefini küçültmeyi ya da kolay bir hal eklemeyi dene.'}`,
          action: weak.h.mini ? 'Kolay halini değiştir' : 'Kolay hali ekle',
        };
      } else if (total < 50) {
        tip = { kind: 'tip', text: `${w.this} tek bir alışkanlık seç ve her gün yalnızca onu işaretle.` };
      }
      const tips = tip ? [...good.slice(0, 2), tip] : good.slice(0, 3);
      return { key: prevStart, from: prevStart, to: prevEnd, average: total, change: before != null ? total - before : null, tips };
    };

    const result = {
      period,
      average,
      change: average != null && previous != null ? average - previous : null,
      best: best ? best.name : null,
      bars,
      promises: { total: promises.length, kept: promises.filter((x) => x.done).length, items: promises },
      // Haftalik odak testi (PVT-B): donem icindeki testler (eskiden yeniye) ve donemden onceki son test (karsilastirma icin)
      focusTests: tests.filter((x) => x.day >= focusStart).reverse().map(focusRow),
      focusPrev: focusRow(tests.find((x) => x.day < focusStart)),
      // Hesap acilisindaki 1 dakikalik baslangic testi (gelisimin cikis noktasi)
      focusBaseline: focusRow(baseline),
      focusSessions: {
        minutes: sum(focusNow, 'minutes'),
        sessions: sum(focusNow, 'sessions'),
        previous: sum(focusBetween(prevStart, prevEnd), 'minutes'),
        // date: ay takviminin (isi haritasi) gunleri haftanin gunune hizalamasi icin
        bars: slots.map((s) => ({ label: s.label, name: s.name, date: s.from, minutes: sum(focusBetween(s.from, s.to), 'minutes'), future: s.from > t })),
        last: lastFocus ?? null,
      },
      habits: habitRows,
      archivedHabits: archivedRows,
      insight,
      cravings: {
        total: cravingRows.length,
        passed,
        heat: heat.map((row, i) => ({ label: BUCKETS[i], cells: row })),
        peak: peak ? `${WEEKDAYS[peak.d].toLocaleLowerCase('tr-TR')} ${BUCKET_TEXT[peak.b]}` : null,
        types: [...types.values()].sort((a, b) => b.count - a.count),
      },
    };

    // Donem sonu ozeti: biten haftanin / ayin / yilin orani ve en fazla 3 oneri (once iyi giden, sonra
    // en fazla bir tavsiye). key istemcinin "bu ozeti kapattim" bilgisini doneme baglamasi icin.
    // Veri zaten yuklu (kayitlar prevStart-400 gunden), ek sorgu yok.
    result.summary = summarize();
    if (period === 'month') {
      const pages = logs
        .filter((l) => l.day >= start && all.find((h) => h.id === l.habitId)?.unit === 'sayfa')
        .reduce((s, l) => s + Number(l.value), 0);
      result.mirror = {
        cravingsPassed: passed,
        focusMinutes: result.focusSessions.minutes,
        pages,
        perfectDays: scoresBetween(start, t).filter((s) => s === 1).length,
      };
    }
    if (period === 'year') {
      const counted = new Set(logs.filter(Habit.isSuccess).map((l) => l.day));
      result.chain = { daysThisYear: [...counted].filter((d) => d >= start).length, streak: overallStreak(counted, t, restDays(all, success, off)) };
    }
    return result;
  },
});
