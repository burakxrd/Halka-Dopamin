const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Tek basina oyunda player2 bostur
const SELECT = `select g.*, a.name as name1, b.name as name2 from games g
  join users a on a.id = g.player1 left join users b on b.id = g.player2`;

const toGame = (r) => ({
  id: r.id,
  circleId: r.circle_id, // oyunun acildigi grup (tek basinaysa bos)
  type: r.type,
  players: [r.player1, r.player2],
  names: [r.name1, r.name2],
  turn: r.turn,
  status: r.status,
  winner: r.winner,
  reason: r.reason,
  state: r.state,
  version: r.version,
});

/** @returns {import('../../application/ports.js').GameRepository} */
export const makeGameRepository = (pool) => ({
  // Rakip oyunlari kapattiysa suren oyun listede gorunmez; silinmez, acinca geri gelir
  async listFor(userId) {
    const { rows } = await pool.query(
      `${SELECT} where $1 in (g.player1, g.player2) and (g.status = 'active' or g.updated_at > now() - interval '3 days')
          and (g.status <> 'active' or not exists (
            select 1 from user_prefs p
             where p.user_id = case when g.player1 = $1 then g.player2 else g.player1 end and p.data->>'modGames' = 'false'))
        order by g.status, g.updated_at desc limit 20`,
      [userId],
    );
    return rows.map(toGame);
  },
  async get(id) {
    if (!UUID_RE.test(id)) return null;
    const { rows } = await pool.query(`${SELECT} where g.id = $1`, [id]);
    return rows[0] ? toGame(rows[0]) : null;
  },
  // Skor icin biten oyunlar: yalnizca oyuncular ve kazanan
  async finishedBetween(a, b, type) {
    const { rows } = await pool.query(
      `select player1, player2, winner from games where status = 'finished' and type = $3
          and ((player1 = $1 and player2 = $2) or (player1 = $2 and player2 = $1))`,
      [a, b, type],
    );
    return rows.map((r) => ({ players: [r.player1, r.player2], winner: r.winner }));
  },
  async finishedIn(circleId) {
    const { rows } = await pool.query(`select player1, player2, winner from games where circle_id = $1 and status = 'finished'`, [circleId]);
    return rows.map((r) => ({ players: [r.player1, r.player2], winner: r.winner }));
  },
  async findActiveSolo(type, userId) {
    const { rows } = await pool.query(
      `select id from games where type = $1 and status = 'active' and player1 = $2 and player2 is null order by created_at desc limit 1`,
      [type, userId],
    );
    return rows[0]?.id ?? null;
  },
  // Tek basina biten oyunlar, eskiden yeniye: buldu mu (istatistik icin)
  async soloResults(userId, type) {
    const { rows } = await pool.query(
      `select winner = $1 as won from games where player1 = $1 and player2 is null and type = $2 and status = 'finished' order by updated_at`,
      [userId, type],
    );
    return rows.map((r) => r.won === true);
  },
  async findActive(type, a, b) {
    const { rows } = await pool.query(
      `select id from games where type = $1 and status = 'active'
          and ((player1 = $2 and player2 = $3) or (player1 = $3 and player2 = $2)) limit 1`,
      [type, a, b],
    );
    return rows[0]?.id ?? null;
  },
  // Ayni turden ayni ciftte (ya da tek basina ayni oyuncuda) tek aktif oyun: unique index zorlar.
  // Ayni anda iki istek gelirse ikincisi yeni oyun acmaz, suren oyunun id'si doner.
  async create({ circleId, type, players, state }) {
    const { rows } = await pool.query(
      `with added as (
         insert into games (circle_id, type, player1, player2, turn, state) values ($1, $2, $3, $4, $3, $5)
         on conflict do nothing returning id)
       select id from added
       union all
       select id from games
        where not exists (select 1 from added) and type = $2 and status = 'active'
          and (($4::uuid is null and player1 = $3 and player2 is null)
            or ($4::uuid is not null and least(player1, player2) = least($3::uuid, $4::uuid) and greatest(player1, player2) = greatest($3::uuid, $4::uuid)))
        limit 1`,
      [circleId, type, players[0], players[1], state],
    );
    return rows[0].id;
  },
  async save({ id, version, state, turn, status, winner, reason }) {
    const { rowCount } = await pool.query(
      `update games set state = $3, turn = $4, status = $5, winner = $6, reason = $7, version = version + 1, updated_at = now()
        where id = $1 and version = $2`,
      [id, version, state, turn, status, winner, reason],
    );
    return rowCount > 0;
  },
});
