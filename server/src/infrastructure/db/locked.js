// Sayim + ekleme tek transaction'da, anahtar basina kilit altinda: "en fazla N" kurali ayni anda
// gelen iki istekle asilamaz. fn(client) sonucunu dondurur; hata olursa geri alinir.
export const withLock = async (pool, lockKey, fn) => {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(hashtext($1))', [lockKey]);
    const r = await fn(client);
    await client.query('commit');
    return r;
  } catch (e) {
    await client.query('rollback').catch(() => {}); // asil hata asagida firlatilir
    throw e;
  } finally {
    client.release();
  }
};

// Kullanicinin saat diliminde bugunun baslangici (index kullanilabilsin diye kolon degil sinir hesaplanir)
export const TODAY_START = (tzParam) => `((now() at time zone ${tzParam})::date)::timestamp at time zone ${tzParam}`;
