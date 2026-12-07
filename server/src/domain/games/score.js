// Oyun skorlari: biten oyunlardan hesaplanir, ayrica saklanmaz.
// Puan: galibiyet 3, beraberlik 1, maglubiyet 0.
export const POINTS = { won: 3, drawn: 1, lost: 0 };

// finished: [{players: [a, b], winner}] (beraberlikte winner null)
// members: [{userId, name}] - yalnizca su an grupta olanlar tabloda yer alir
export function scoreboard(finished, members) {
  const rows = new Map(members.map((m) => [m.userId, { id: m.userId, name: m.name, played: 0, won: 0, drawn: 0, lost: 0, points: 0 }]));
  for (const g of finished) {
    for (const p of g.players) {
      const r = rows.get(p);
      if (!r) continue;
      r.played++;
      const key = g.winner === null ? 'drawn' : g.winner === p ? 'won' : 'lost';
      r[key]++;
      r.points += POINTS[key];
    }
  }
  // Puan, sonra galibiyet, sonra daha az oyun (verimlilik), sonra isim
  return [...rows.values()].sort((x, y) => y.points - x.points || y.won - x.won || x.played - y.played || x.name.localeCompare(y.name, 'tr'));
}

// Iki kisinin birbirine karsi skoru
export function headToHead(finished, me, friend) {
  const s = { me: 0, friend: 0, draws: 0 };
  for (const g of finished) {
    if (!g.players.includes(me) || !g.players.includes(friend)) continue;
    if (g.winner === null) s.draws++;
    else if (g.winner === me) s.me++;
    else if (g.winner === friend) s.friend++;
  }
  return s;
}

// Tek basina oyunlar: results eskiden yeniye [true (buldu) / false (bulamadi)]
export function soloStats(results) {
  let streak = 0;
  let best = 0;
  for (const won of results) {
    streak = won ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return { played: results.length, won: results.filter(Boolean).length, streak, best };
}
