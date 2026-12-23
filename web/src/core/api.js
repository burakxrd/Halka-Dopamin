import { HABITS_EVENT } from './events.js';

const TOKEN_KEY = 'halka.token';
export const SESSION_EXPIRED = 'halka:session-expired';
// Web'de bos (Vite /api'yi yonlendirir). Telefon uygulamasinda sunucunun tam adresi: VITE_API_URL=https://...
const API_BASE = import.meta.env.VITE_API_URL ?? '';

// "Oturumum acik kalsin" isaretliyse (varsayilan) anahtar cihazda kalir, degilse uygulama kapaninca silinir.
let keep = null; // giriste secilir; sifre degisikligi gibi yenilemelerde anahtar nerede duruyorsa orada kalir
export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY),
  set: (token) => {
    const store = (keep ?? sessionStorage.getItem(TOKEN_KEY) === null) ? localStorage : sessionStorage;
    tokenStore.clear();
    store.setItem(TOKEN_KEY, token);
  },
  // Anahtarin durdugu yer; cevrimdisi kopyalar da orada tutulur
  place: () => (sessionStorage.getItem(TOKEN_KEY) === null ? localStorage : sessionStorage),
  clear: () => {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  },
  setKeep: (value) => {
    keep = value;
  },
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// file verilirse govde dosyanin kendisidir (JSON degil); adi X-File-Name basliginda gider
async function request(path, { method = 'GET', body, file } = {}) {
  const token = tokenStore.get();
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (file) {
    headers['Content-Type'] = 'application/octet-stream';
    headers['X-File-Name'] = encodeURIComponent(file.name);
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, { method, headers, body: file ?? (body && JSON.stringify(body)) });
  } catch {
    throw new ApiError('Sunucuya ulaşılamadı. Bağlantını kontrol et.', 0);
  }
  const data = await res.json().catch(() => ({}));
  // Oturum suresi doldu ya da hesap silindi: token'i birak, AuthContext girise yonlendirir
  if (res.status === 401 && token && (!path.startsWith('/auth/') || path === '/auth/me')) {
    tokenStore.clear();
    window.dispatchEvent(new Event(SESSION_EXPIRED));
  }
  if (!res.ok) throw new ApiError(data.error || 'Bir şeyler ters gitti. Biraz sonra tekrar dene.', res.status);
  if (method !== 'GET' && /^\/(habits|days\/off)/.test(path)) window.dispatchEvent(new Event(HABITS_EVENT));
  return data;
}

const post = (path, body) => request(path, { method: 'POST', body });

export const habitApi = {
  today: (day) => request(`/habits/today${day ? `?day=${day}` : ''}`),
  setLog: (id, body) => request(`/habits/${id}/log`, { method: 'PUT', body }),
  list: () => request('/habits'),
  archived: () => request('/habits/archived'),
  reminders: () => request('/habits/reminders'), // telefonun kuracagi bildirimler
  detail: (id, month) => request(`/habits/${id}${month ? `?month=${month}` : ''}`),
  create: (body) => post('/habits', body),
  createMany: (items) => post('/habits/bulk', { items }),
  update: (id, body) => request(`/habits/${id}`, { method: 'PUT', body }),
  reorder: (ids) => request('/habits/order', { method: 'PUT', body: { ids } }),
  archive: (id) => post(`/habits/${id}/archive`),
  restore: (id) => post(`/habits/${id}/restore`),
  remove: (id) => request(`/habits/${id}`, { method: 'DELETE' }),
  removeMany: (ids) => post('/habits/bulk-delete', { ids }),
  categories: () => request('/categories'),
  createCategory: (name) => post('/categories', { name }),
  removeCategory: (id) => request(`/categories/${id}`, { method: 'DELETE' }),
};

export const dayApi = {
  week: () => request('/days/week'),
  close: (body) => request('/days/close', { method: 'PUT', body }),
  setPromise: (day, done) => request('/days/promise', { method: 'PUT', body: { day, done } }),
  setOff: (from, to, off) => request('/days/off', { method: 'PUT', body: { from, to, off } }), // atlanan gunler
  streak: () => request('/streak'),
  setReason: (reason) => request('/streak/reason', { method: 'PUT', body: { reason } }),
};

// Kisi birden fazla arkadas grubunda olabilir: id hangi grup oldugunu soyler
const inCircle = (path, id) => (id ? `${path}?circleId=${encodeURIComponent(id)}` : path);
// Sekme noktasi (TabsLayout) ve dürtü bildirimi (PokeBanner) acilista ve one gelince ayni anda /circle/news
// ister: yolda olan istek paylasilir. Dürtme durumunu degistiren istekler paylasimi bitirir, sonraki cagri
// degisiklikten sonraki hali alir.
let newsInFlight = null;
const changesNews = (promise) =>
  promise.finally(() => {
    newsInFlight = null;
  });

export const circleApi = {
  groups: () => request('/circle/groups'),
  get: (id) => request(inCircle('/circle', id)),
  create: (name) => post('/circle', { name }),
  rename: (circleId, name) => request('/circle', { method: 'PATCH', body: { circleId, name } }),
  newInvite: (circleId) => post('/circle/invites', { circleId }),
  invite: (code) => request(`/circle/invites/${encodeURIComponent(code)}`),
  join: (code) => post('/circle/join', { code }),
  news: () =>
    (newsInFlight ??= request('/circle/news').finally(() => {
      newsInFlight = null;
    })),
  avatar: (id) => request(`/circle/avatars/${encodeURIComponent(id)}`),
  poke: (to, message, circleId) => changesNews(post('/circle/poke', { to, message, circleId })),
  pokes: () => request('/circle/pokes'),
  hidePoke: (id) => changesNews(request(`/circle/pokes/${encodeURIComponent(id)}`, { method: 'DELETE' })),
  hidePokes: () => changesNews(request('/circle/pokes', { method: 'DELETE' })),
  seePokes: () => changesNews(post('/circle/pokes/seen')),
  support: (to, on, circleId) => post('/circle/support', { to, on, circleId }),
  updateMe: (circleId, patch) => request('/circle/me', { method: 'PATCH', body: { ...patch, circleId } }),
  leave: (circleId) => request(inCircle('/circle/me', circleId), { method: 'DELETE' }),
};

// Grubun ortak calisma alani
const A = (id = '') => `/circle/activities${id && `/${encodeURIComponent(id)}`}`;
export const activityApi = {
  // Gelisim > Grup gelisimi; project verilmezse en son paylasim yapilan proje
  contributions: (period, project) => request(`/circle/contributions?period=${period}${project ? `&project=${encodeURIComponent(project)}` : ''}`),
  myTodos: () => request('/circle/todos/mine'), // Bugun'deki "Bana verilen isler"
  // classId (sinif, ekip...) ya da circleId (arkadas grubu) ile tek grup; ikisi de yoksa butun arkadas gruplari
  list: ({ classId, circleId } = {}) => request(classId ? `${A()}?classId=${encodeURIComponent(classId)}` : inCircle(A(), circleId)),
  create: (data) => post(A(), data),
  get: (id) => request(A(id)),
  update: (id, patch) => request(A(id), { method: 'PATCH', body: patch }),
  remove: (id) => request(A(id), { method: 'DELETE' }),
  setRole: (id, uid, role) => request(`${A(id)}/roles/${encodeURIComponent(uid)}`, { method: 'PUT', body: { role } }),
  // dueOn: odevin teslim gunu (yalnizca sinifta)
  addTodo: (id, text, dueOn = null, topic = null) => post(`${A(id)}/todos`, { text, dueOn, topic }),
  // from: ekranda gorunen sahip (bosta ise null); to: yeni sahip, null bosa cikarir
  assignTodo: (id, tid, from, to) => request(`${A(id)}/todos/${encodeURIComponent(tid)}/assignee`, { method: 'PUT', body: { from, to } }),
  // Yonetici: gorevi teslim etmeyenlere hatirlatma (ayni gorev icin gunde bir kez)
  remind: (id, tid) => post(`${A(id)}/todos/${encodeURIComponent(tid)}/remind`),
  editTodo: (id, tid, text, topic) => request(`${A(id)}/todos/${encodeURIComponent(tid)}`, { method: 'PUT', body: { text, topic } }),
  setReportTopic: (id, rid, topic) => request(`${A(id)}/reports/${encodeURIComponent(rid)}/topic`, { method: 'PUT', body: { topic } }),
  // Yapilanlarda arama; bos alanlar gonderilmez
  findReports: (id, params) => request(`${A(id)}/reports?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  removeTodo: (id, tid) => request(`${A(id)}/todos/${encodeURIComponent(tid)}`, { method: 'DELETE' }),
  report: (id, data) => post(`${A(id)}/reports`, data),
  editReport: (id, rid, data) => request(`${A(id)}/reports/${encodeURIComponent(rid)}`, { method: 'PATCH', body: data }),
  removeReport: (id, rid) => request(`${A(id)}/reports/${encodeURIComponent(rid)}`, { method: 'DELETE' }),
  reportPhoto: (id, rid) => request(`${A(id)}/reports/${encodeURIComponent(rid)}/photo`),
  // Paylasim dosyalari: tek tek yuklenir; acmak icin kisa omurlu indirme baglantisi alinir
  addFile: (id, rid, file) => request(`${A(id)}/reports/${encodeURIComponent(rid)}/files`, { method: 'POST', file }),
  removeFile: (id, rid, fid) => request(`${A(id)}/reports/${encodeURIComponent(rid)}/files/${encodeURIComponent(fid)}`, { method: 'DELETE' }),
  fileUrl: (id, rid, fid) => request(`${A(id)}/reports/${encodeURIComponent(rid)}/files/${encodeURIComponent(fid)}`),
};

// Gruplar (sinif, ekip, kurs, topluluk): biri kurar, digerleri kodla katilir. Projeleri activityApi (classId ile) kullanir.
const K = (id = '') => `/classes${id && `/${encodeURIComponent(id)}`}`;
export const classApi = {
  list: () => request(K()),
  create: (name, type) => post(K(), { name, type }),
  get: (id) => request(K(id)),
  join: (code) => post(`${K()}/join`, { code }),
  update: (id, patch) => request(K(id), { method: 'PATCH', body: patch }),
  setRole: (id, uid, role) => request(`${K(id)}/members/${encodeURIComponent(uid)}/role`, { method: 'PUT', body: { role } }),
  renewCode: (id) => post(`${K(id)}/code`),
  removeStudent: (id, uid) => request(`${K(id)}/students/${encodeURIComponent(uid)}`, { method: 'DELETE' }),
  leave: (id) => request(`${K(id)}/me`, { method: 'DELETE' }),
  remove: (id) => request(K(id), { method: 'DELETE' }),
};

// Ek paketler (or. Grup Paketi): durum ve lisans koduyla acma
export const packageApi = {
  status: () => request('/packages'),
  redeem: (code) => post('/packages/redeem', { code }),
};

export const gameApi = {
  list: () => request('/games'),
  scores: (circleId) => request(inCircle('/games/scores', circleId)),
  create: (type, friend, opts = {}) => post('/games', { type, friend, ...opts }),
  solo: () => request('/games/solo'),
  get: (id) => request(`/games/${id}`),
  move: (id, move) => post(`/games/${id}/move`, move),
  resign: (id) => post(`/games/${id}/resign`),
};

export const profileApi = {
  summary: () => request('/profile/summary'),
  rename: (name) => request('/profile', { method: 'PATCH', body: { name } }),
  setAvatar: (image) => request('/profile/avatar', { method: 'PUT', body: { image } }),
  // Sifre degisince diger oturumlar kapanir; sunucu bu cihaza yeni anahtar verir
  changePassword: (current, next, code) =>
    post('/profile/password', { current, next, code }).then((r) => {
      if (r?.token) tokenStore.set(r.token);
      return r;
    }),
  // E-posta degisikligi: once kimlik (sifre ya da Apple hesabinda eski adrese gelen kod) + yeni adrese kod,
  // sonra o kodla onay. Onayda diger oturumlar kapanir; sunucu bu cihaza yeni anahtar verir.
  startEmailChange: ({ email, password, code }) => post('/profile/email', { email, password, code }),
  confirmEmailChange: (code) =>
    post('/profile/email/confirm', { code }).then((r) => {
      if (r?.token) tokenStore.set(r.token);
      return r;
    }),
  exportData: () => request('/profile/export'),
  // Hesap kalir, kisisel kayitlar silinir; silme gibi sifre ya da e-postaya gelen kodla onaylanir
  resetData: ({ password, code }) => post('/profile/reset', { password, code }),
  // Sifresi olmayan (yalnizca Apple) hesap: silme ya da ilk sifre icin e-postaya onay kodu
  sendCode: (purpose) => post('/profile/code', { purpose }),
  // Dogrulama uygulamasi (iki adimli giris)
  twoFactor: () => request('/profile/2fa'),
  startTotp: (password) => post('/profile/2fa/totp', { password }),
  confirmTotp: (code) => post('/profile/2fa/totp/confirm', { code }),
  removeTotp: (code) => request('/profile/2fa/totp', { method: 'DELETE', body: { code } }),
  // Sifresi olan hesap sifresiyle, yalnizca Apple hesabi e-postaya gelen kodla onaylar
  remove: ({ password, code }) => request('/profile', { method: 'DELETE', body: { password, code } }),
};

export const progressApi = {
  get: (period) => request(`/progress?period=${period}`),
  chain: () => request('/progress/chain'),
};

export const prefsApi = {
  get: () => request('/prefs'),
  update: (patch) => request('/prefs', { method: 'PATCH', body: patch }),
};

export const paymentsApi = {
  list: () => request('/payments'),
  create: (body) => post('/payments', body),
  update: (id, body) => request(`/payments/${id}`, { method: 'PATCH', body }),
  pay: (id, due, paid) => post(`/payments/${id}/paid`, { due, paid }),
  remove: (id) => request(`/payments/${id}`, { method: 'DELETE' }),
};

// Sikayet ve engelleme. complain: { activityId, reportId } ya da { userId }, reason, details
export const safetyApi = {
  complain: (body) => post('/safety/complaints', body),
  blocks: () => request('/safety/blocks'),
  block: (id) => request(`/safety/blocks/${encodeURIComponent(id)}`, { method: 'PUT' }),
  unblock: (id) => request(`/safety/blocks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const remindersApi = {
  list: () => request('/reminders'),
  create: (body) => post('/reminders', body),
  update: (id, body) => request(`/reminders/${id}`, { method: 'PATCH', body }),
  seen: (id, remindAt) => post(`/reminders/${id}/seen`, { remindAt }), // her gun tekrarlanan: siradaki gune gecer
  remove: (id) => request(`/reminders/${id}`, { method: 'DELETE' }),
};

export const focusApi = {
  summary: () => request('/focus/summary'),
  log: (body) => post('/focus', body),
  setTaskDone: (id, taskDone) => request(`/focus/${id}`, { method: 'PATCH', body: { taskDone } }),
};

export const focusTestApi = {
  status: () => request('/focus-tests'),
  submit: (body) => post('/focus-tests', body),
  submitBaseline: (body) => post('/focus-tests/baseline', body),
};

export const pushApi = {
  key: () => request('/push/key'),
  subscribe: (sub) => post('/push/subscribe', sub),
  unsubscribe: (endpoint) => post('/push/unsubscribe', { endpoint }),
};

export const authApi = {
  // Sifre dogruysa { twoFactor: { ticket, methods, email } } doner; oturum verify2fa ile acilir
  login: (body) => post('/auth/login', body),
  verify2fa: (body) => post('/auth/2fa', body),
  send2faEmail: (ticket) => post('/auth/2fa/email', { ticket }),
  // Oturum degil { twoFactor } doner (girisle ayni ikinci adim)
  register: (body) => post('/auth/register', body),
  me: () => request('/auth/me'),
  logout: () => post('/auth/logout'),
  forgotPassword: (body) => post('/auth/forgot-password', body),
  resetPassword: (body) => post('/auth/reset-password', body),
};
