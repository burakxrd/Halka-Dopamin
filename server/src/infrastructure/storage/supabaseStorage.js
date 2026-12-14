import { FILE_MAX_BYTES, FILE_MIMES } from '../../domain/ReportFile.js';

// Supabase Storage (REST, ek paket yok). Dosyalar herkese kapali bir alanda (bucket) durur; tarayici oraya
// yalnizca sunucunun verdigi, birkac dakikalik imzali baglantiyla erisir. Anahtar yalnizca sunucudadir.
// url ya da key bossa dosya yukleme kapali kalir (enabled: false), uygulama calismaya devam eder.
export const makeSupabaseStorage = ({ url, key, bucket = 'teslimler', fetch: doFetch = globalThis.fetch } = {}) => {
  const enabled = Boolean(url && key);
  const base = `${String(url ?? '').replace(/\/+$/, '')}/storage/v1`;
  // Yeni "sb_secret_" anahtarlari yalnizca apikey basligiyla gider; eski service_role anahtari bir JWT'dir
  const headers = (extra = {}) => ({ apikey: key, ...(String(key).startsWith('eyJ') && { Authorization: `Bearer ${key}` }), ...extra });
  const objectPath = (path) => `${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`;

  const call = async (method, path, { body, json, contentType } = {}) => {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: headers(json !== undefined ? { 'Content-Type': 'application/json' } : contentType ? { 'Content-Type': contentType } : {}),
      body: json !== undefined ? JSON.stringify(json) : body,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Depolama ${method} ${res.status}: ${text.slice(0, 200)}`);
      err.status = res.status;
      throw err;
    }
    return res;
  };

  return {
    enabled,

    // Alan yoksa kurar, varsa sinirlarini gunceller (her acilista calisir; tekrar calismasi zararsiz)
    async ensureBucket() {
      const spec = { public: false, file_size_limit: FILE_MAX_BYTES, allowed_mime_types: FILE_MIMES };
      try {
        await call('POST', '/bucket', { json: { id: bucket, name: bucket, ...spec } });
      } catch (err) {
        if (![400, 409].includes(err.status)) throw err; // zaten var
        await call('PUT', `/bucket/${encodeURIComponent(bucket)}`, { json: { id: bucket, ...spec } });
      }
    },

    async put(path, bytes, mime) {
      await call('POST', `/object/${objectPath(path)}`, { body: bytes, contentType: mime });
    },

    // Indirme baglantisi: download parametresi dosyayi tarayicida acmak yerine verilen adla indirtir
    async signedUrl(path, name, seconds = 120) {
      const res = await call('POST', `/object/sign/${objectPath(path)}`, { json: { expiresIn: seconds } });
      const { signedURL } = await res.json();
      return `${base}${signedURL}${signedURL.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;
    },

    async remove(paths) {
      if (paths.length) await call('DELETE', `/object/${encodeURIComponent(bucket)}`, { json: { prefixes: paths } });
    },
  };
};
