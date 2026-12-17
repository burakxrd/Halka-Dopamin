// Cihazin yerel saatiyle tarih/saat yazimi. "Bugun" icin sunucunun gonderdigi gun kullanilir;
// bunlar yalnizca verilen bir ani (ya da acilis sozu gibi cihaza ait durumu) yaziya cevirir.
export const pad2 = (n) => String(n).padStart(2, '0');

// YYYY-MM-DD (UTC degil, yerel takvim; toISOString kullanilmaz)
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

// 14:05
export const clockText = (iso) => new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
