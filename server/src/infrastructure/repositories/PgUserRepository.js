import { User } from '../../domain/User.js';
import { inTransaction, leaveCircle } from './PgCircleRepository.js';

const toUser = (row) =>
  row &&
  new User({
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    appleSub: row.apple_sub,
    createdAt: row.created_at,
    avatar: row.avatar,
    tokenVersion: row.token_version ?? 0,
  });

/** @returns {import('../../application/ports.js').UserRepository} */
// Sabit liste (kullanici girdisi degil); sira yabanci anahtarlara gore
const RESET_TABLES = ['habit_logs', 'day_notes', 'habits', 'habit_categories', 'craving_notes', 'cravings', 'focus_tests', 'focus_baselines', 'focus_sessions', 'reminders'];

export const makeUserRepository = (pool) => ({
  async findByEmail(email) {
    const { rows } = await pool.query('select * from users where email = $1', [email]);
    return toUser(rows[0]) ?? null;
  },
  async findById(id) {
    const { rows } = await pool.query('select * from users where id = $1', [id]);
    return toUser(rows[0]) ?? null;
  },
  // Her istekte oturum kontrolu icin: yalnizca oturum surumu (fotograf gibi buyuk kolonlar okunmaz). Hesap yoksa null.
  async sessionVersion(id) {
    const { rows } = await pool.query('select token_version from users where id = $1', [id]);
    return rows[0]?.token_version ?? null;
  },
  async create({ name, email, passwordHash = null, appleSub = null }) {
    const { rows } = await pool.query(
      'insert into users (name, email, password_hash, apple_sub) values ($1, $2, $3, $4) returning *',
      [name, email, passwordHash, appleSub],
    );
    return toUser(rows[0]);
  },
  // Sifreyle birlikte oturum surumu de artar: eski oturumlar ayni anda gecersiz olur
  async updatePassword(id, passwordHash) {
    const { rows } = await pool.query(
      'update users set password_hash = $2, token_version = token_version + 1 where id = $1 returning token_version',
      [id, passwordHash],
    );
    return rows[0]?.token_version ?? 0;
  },
  // E-posta degisikligi tek transaction'da: adres degisir, oturum surumu artar (diger cihazlar cikar) ve
  // eski adrese gonderilmis kullanilmamis sifre sifirlama baglantilari kapanir. Yeni oturum surumunu dondurur.
  // Adres baska hesaptaysa users.email unique kisiti 23505 hatasi verir; hicbir sey degismez.
  async changeEmail(id, email) {
    return inTransaction(pool, async (client) => {
      const { rows } = await client.query(
        'update users set email = $2, token_version = token_version + 1 where id = $1 returning token_version',
        [id, email],
      );
      await client.query('update password_resets set used_at = now() where user_id = $1 and used_at is null', [id]);
      return rows[0]?.token_version ?? 0;
    });
  },
  // Cikista: oturum surumu artar, eski anahtarlarin hepsi gecersiz olur (bkz. application/auth/logout.js)
  async endSessions(id) {
    await pool.query('update users set token_version = token_version + 1 where id = $1', [id]);
  },
  async updateAvatar(id, avatar) {
    await pool.query('update users set avatar = $2 where id = $1', [id, avatar]);
  },
  async updateName(id, name) {
    await pool.query('update users set name = $2 where id = $1', [id, name]);
  },
  // Verileri sifirlama: kisisel kayit tablolari tek transaction'da bosalir; hesap, gruplar, tercihler, paketler kalir.
  // habit_logs habits'e, habits'in category_id'si kategoriye bagli: once kayitlar, sonra aliskanliklar, en son kategoriler.
  async resetData(id) {
    await inTransaction(pool, async (client) => {
      for (const table of RESET_TABLES) await client.query(`delete from ${table} where user_id = $1`, [id]);
    });
  },
  // Tum veriler (aliskanliklar, kayitlar, durtuler, seanslar...) "on delete cascade" ile birlikte silinir
  // Hesap silme tek transaction'da: once gruplarindan ayrilir (son uyeyse grup da kalkar), sonra kullanici silinir
  async remove(id) {
    await inTransaction(pool, async (client) => {
      const { rows } = await client.query('select circle_id from circle_members where user_id = $1', [id]);
      for (const r of rows) await leaveCircle(client, r.circle_id, id); // en fazla CIRCLE_MAX_PER_USER grup
      // Kurdugu gruplar da kalkar: sahipsiz grup silinemez (diger uyelikleri cascade ile gider)
      await client.query(`delete from circles where kind = 'class' and created_by = $1`, [id]);
      await client.query('delete from users where id = $1', [id]);
    });
  },
});
