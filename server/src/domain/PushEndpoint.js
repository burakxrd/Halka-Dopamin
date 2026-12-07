// Bildirim aboneligi adresi yalnizca bilinen push servislerinden biri olabilir.
// Aksi halde sunucumuz, kullanicinin verdigi herhangi bir adrese istek atmaya zorlanabilir (SSRF).
const EXACT_HOSTS = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com']);
const HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com'];

export const isAllowedPushEndpoint = (endpoint) => {
  if (typeof endpoint !== 'string' || endpoint.length >= 1000) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return EXACT_HOSTS.has(host) || HOST_SUFFIXES.some((s) => host.endsWith(s));
};
