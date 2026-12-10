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
