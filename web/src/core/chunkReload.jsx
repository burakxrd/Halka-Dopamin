import { Component } from 'react';

// Yeni surum yayina cikinca, telefonda acik kalan eski surum artik sunucuda olmayan sayfa dosyalarini ister
// ("Failed to fetch dynamically imported module"). Boyle bir hatada sayfa bir kez yenilenir ve yeni surum iner.
// Yenileme dongusu olmasin diye 30 saniye icinde ikinci kez yenilenmez; o durumda hata ekrani gorunur.
const KEY = 'halka.chunkReload';
const WINDOW_MS = 30_000;

export const isChunkError = (e) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(String(e?.message ?? e));

export function reloadOnce() {
  const last = Number(sessionStorage.getItem(KEY) || 0);
  if (Date.now() - last < WINDOW_MS) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  location.reload();
  return true;
}

// React.lazy icin: dosya inmezse sayfayi yeniler (yenilenene kadar iskelet gorunur), yenilenemezse hatayi iletir
export const withReload = (load) => () =>
  load().catch((e) => {
    if (isChunkError(e) && reloadOnce()) return new Promise(() => {});
    throw e;
  });

// Vite'in on yukleme hatasi (sayfanin CSS/JS parcasi inmedi): ayni cozum
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnce()) event.preventDefault();
});

// Sayfa cizilirken hata olursa bos ekran yerine yenileme onerisi. ground: tam sayfada temanin zemini
export class PageErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error('Sayfa yüklenemedi:', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    const update = isChunkError(this.state.error);
    return (
      <>
        {this.props.ground}
        <div className="card" role="alert" style={{ margin: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <b style={{ fontSize: 'var(--fs-16)' }}>{update ? 'Uygulamanın yeni sürümü hazır' : 'Bu sayfa açılamadı'}</b>
          <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
            {update ? 'Devam etmek için uygulamayı yenile.' : 'Bir şeyler ters gitti. Yenilemek çoğu zaman düzeltir.'}
          </div>
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Yenile
          </button>
        </div>
      </>
    );
  }
}
