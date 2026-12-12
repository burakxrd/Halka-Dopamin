// Veritabani havuzunun boyutu ve bostaki baglanti davranisi.
// Supabase Session pooler (port 5432) ucretsiz planda TUM istemcilere toplam 15 baglanti verir: canli sunucu ve
// bilgisayarinda `npm run dev` calistiran her gelistirici ayni 15'i paylasir. Dolunca yeni baglanti
// "max clients reached in session mode" hatasiyla reddedilir.
// - Canli (NODE_ENV=production): 10 baglanti, hic kapatilmaz, acilista isitilir (uzak sunucuya yeni baglanti 1 sn+ surer).
// - Gelistirme: en fazla 2 baglanti, 30 sn bosta kalan kapatilir; unutulan bir dev sunucusu havuzu tutmaz.
// - DB_POOL_MAX ile ikisi de ezilebilir.
export const poolSettings = (env = process.env) => {
  const production = env.NODE_ENV === 'production';
  const requested = Math.floor(Number(env.DB_POOL_MAX));
  return {
    max: requested > 0 ? requested : production ? 10 : 2,
    idleTimeoutMillis: production ? 0 : 30_000,
    warm: production,
  };
};
