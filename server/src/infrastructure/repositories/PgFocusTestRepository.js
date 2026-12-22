const row = (r) => ({
  day: r.day,
  score: r.score,
  medianRt: r.median_rt,
  speed: r.speed,
  lapses: r.lapses,
  falseStarts: r.false_starts,
  stimuli: r.stimuli,
});

export const makeFocusTestRepository = (pool) => ({
  // Gunde bir test: ayni gun ikinci kayit eklenmez (false doner)
  async create(userId, day, t) {
    const { rowCount } = await pool.query(
      `insert into focus_tests (user_id, day, score, median_rt, speed, lapses, false_starts, stimuli)
       values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (user_id, day) do nothing`,
      [userId, day, t.score, t.medianRt, t.speed, t.lapses, t.falseStarts, t.stimuli],
    );
    return rowCount > 0;
  },

  // Baslangic testi: kullanici basina tek kayit
  async getBaseline(userId) {
    const { rows } = await pool.query("select *, to_char(created_at, 'YYYY-MM-DD') as day from focus_baselines where user_id = $1", [userId]);
    return rows[0] ? row(rows[0]) : null;
  },

  async createBaseline(userId, t) {
    const { rowCount } = await pool.query(
      `insert into focus_baselines (user_id, score, median_rt, speed, lapses, false_starts, stimuli)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (user_id) do nothing`,
      [userId, t.score, t.medianRt, t.speed, t.lapses, t.falseStarts, t.stimuli],
    );
    return rowCount > 0;
  },

  async listAll(userId) {
    const { rows } = await pool.query('select * from focus_tests where user_id = $1 order by day', [userId]);
    return rows.map(row);
  },

  async recent(userId, limit) {
    const { rows } = await pool.query('select * from focus_tests where user_id = $1 order by day desc limit $2', [userId, limit]);
    return rows.map(row);
  },
});
