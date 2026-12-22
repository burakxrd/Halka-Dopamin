import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './core/AuthContext.jsx';
import App from './App.jsx';
import { PrefsProvider } from './core/PrefsContext.jsx';
import './core/theme.js';
import './core/glow.js'; // son secilen arka plan paleti, ilk boyamadan once
import './ui/theme.css';
import { registerServiceWorker } from './core/push.js';
import { tokenStore } from './core/api.js';
import { loadPrefs, loadToday } from './core/offline.js';
import { prefetch } from './core/useQuery.js';

registerServiceWorker();

// Kayitli oturum varsa tercihler ve Bugun listesi, oturum dogrulamasini (/auth/me) ve acilis animasyonunu
// beklemeden paralel istenir; ekranlar acilinca ayni cevabi devralir. Yalnizca Bugun ile acilista:
// baska bir sayfa (davet baglantisi gibi) aciliyorsa Bugun listesi bosuna istenmez.
if (tokenStore.get()) {
  prefetch('prefs', loadPrefs);
  if (location.pathname === '/' && !location.search) prefetch('today:', () => loadToday());
}

// Android (Chrome ve uygulama icindeki WebView) ic ice cam efektini (backdrop-filter) kaydirirken
// zamaninda cizemiyor, ekranda siyah alanlar kaliyor. Bu sinifla kaydirilan yuzeyler duz kart olur (theme.css).
if (/Android/i.test(navigator.userAgent)) document.documentElement.classList.add('android');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <PrefsProvider>
          <App />
        </PrefsProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
