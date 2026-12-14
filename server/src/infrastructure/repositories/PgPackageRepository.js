import { inTransaction } from './PgCircleRepository.js';

/** Ek paketler ve lisans kodlari */
export const makePackageRepository = (pool) => ({
  // Hesabin paketleri (bitmis olanlar da: ekranda "sona erdi" yazilir)
  async get(userId) {
    const { rows } = await pool.query('select package, expires_at from user_packages where user_id = $1', [userId]);
    return rows.map((r) => ({ pkg: r.package, expiresAt: r.expires_at }));
  },

  // Kodla paket acma tek islemde: kod satiri kilitlenir, ayni anda gelen istekler kisi sayisini asamaz.
  // decide(current, days): yeni bitis (null = suresiz) ya da false (uzatmiyor; kod harcanmaz).
  // Sonuc: { result: 'ok' | 'invalid' | 'used' | 'full' | 'noextend', pkg?, expiresAt? }
  async redeem(hash, userId, decide) {
    return inTransaction(pool, async (client) => {
      const { rows: [c] } = await client.query(
        `select id, package, seats, used, days from license_codes
          where code_hash = $1 and revoked_at is null and (valid_until is null or valid_until > now()) for update`,
        [hash],
      );
      if (!c) return { result: 'invalid' };
      const { rowCount: usedBefore } = await client.query('select 1 from license_redemptions where code_id = $1 and user_id = $2', [c.id, userId]);
      if (usedBefore) return { result: 'used' };
      if (c.used >= c.seats) return { result: 'full' };
      const { rows: [cur] } = await client.query('select expires_at from user_packages where user_id = $1 and package = $2 for update', [userId, c.package]);
      const next = decide(cur ? cur.expires_at : undefined, c.days);
      if (next === false) return { result: 'noextend', pkg: c.package };
      await client.query(
        `insert into user_packages (user_id, package, expires_at, code_id) values ($1, $2, $3, $4)
         on conflict (user_id, package) do update set expires_at = excluded.expires_at, code_id = excluded.code_id, granted_at = now()`,
        [userId, c.package, next, c.id],
      );
      await client.query('update license_codes set used = used + 1 where id = $1', [c.id]);
      await client.query('insert into license_redemptions (code_id, user_id) values ($1, $2)', [c.id, userId]);
      return { result: 'ok', pkg: c.package, expiresAt: next };
    });
  },

  // ---- Yonetici komutu (npm run license) ----
  // Kodlar tek sorguda eklenir (hepsi ya da hicbiri)
  async createCodes(hashes, { pkg, seats, days, label, validDays }) {
    await pool.query(
      `insert into license_codes (code_hash, package, seats, days, label, valid_until)
       select h, $2, $3, $4, $5, case when $6::int is null then null else now() + make_interval(days => $6::int) end
         from unnest($1::text[]) as h`,
      [hashes, pkg, seats, days, label, validDays],
    );
  },
  async listCodes(limit = 100) {
    const { rows } = await pool.query(
      `select left(code_hash, 8) as ref, package, seats, used, days, label, valid_until, revoked_at, created_at
         from license_codes order by created_at desc limit $1`,
      [limit],
    );
    return rows;
  },
  async revokeCode(hash) {
    const { rowCount } = await pool.query('update license_codes set revoked_at = now() where code_hash = $1 and revoked_at is null', [hash]);
    return rowCount > 0;
  },
});
