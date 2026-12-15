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

registerServiceWorker();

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
