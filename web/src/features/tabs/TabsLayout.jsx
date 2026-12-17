import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { usePoll } from '../../core/usePoll.js';
import { GlassTabBar } from '../../ui/glass.jsx';
import { NEWS_EVENT } from '../../core/events.js';
import { ChartIcon, FriendsIcon, PersonIcon, TargetIcon } from '../../ui/icons.jsx';

// Sakinles sekmesi kalkti (2026-12-09): araclarina Bugun kutularindan ulasilir
const TABS = [
  { to: '/', label: 'Bugün', Icon: TargetIcon, paths: [] },
  { to: '/arkadaslar', label: 'Gruplar', Icon: FriendsIcon, paths: ['/arkadaslar', '/siniflar', '/oyun'] },
  { to: '/gelisim', label: 'Gelişim', Icon: ChartIcon, paths: ['/gelisim', '/bahce'] },
  { to: '/profil', label: 'Profil', Icon: PersonIcon, paths: ['/profil', '/bildirimler', '/paketler', '/rehber', '/planlananlar', '/ekran-suresi', '/duraklama'] },
];
// Alt ekranlarda da ait oldugu sekme secili gorunur; hicbirine girmeyen ekran (aliskanliklar, araclar) Bugun'e aittir
const tabOf = (pathname) => TABS.find((t) => t.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`)))?.to ?? '/';
const NO_NEWS = { pokes: [], turns: 0 };

export default function TabsLayout() {
  const { prefs } = usePrefs();
  const current = tabOf(useLocation().pathname);
  const friends = prefs.modFriends !== false;
  const tabs = TABS.filter((t) => t.to !== '/arkadaslar' || friends);

  // Durtmeler ve sira bekleyen oyunlar: sekmedeki sayi ve Bugun'deki bildirim
  const [news, setNews] = useState(NO_NEWS);
  const refresh = useCallback(() => {
    if (!friends) return setNews(NO_NEWS);
    circleApi.news().then(setNews).catch((e) => console.error('Haberler alinamadi:', e.message)); // yalnizca sekmedeki sayi; 30 sn sonra yeniden denenir
  }, [friends]);
  usePoll(refresh, 30_000);
  // Dürtü bildirimi kapaninca ya da geri dürtülünce nokta hemen guncellensin
  useEffect(() => {
    window.addEventListener(NEWS_EVENT, refresh);
    return () => window.removeEventListener(NEWS_EVENT, refresh);
  }, [refresh]);
  const context = useMemo(() => ({ ...news, refresh }), [news, refresh]);
  const count = news.pokes.length + (prefs.modGames !== false ? news.turns : 0); // oyunlar kapaliysa sira bekleyen oyun nokta yakmaz

  return (
    <div className="tabbed">
      <Outlet context={context} />
      {/* Durtme ya da sira bekleyen oyun varsa sayi yerine gradyan nokta */}
      <GlassTabBar items={tabs.map((t) => ({ ...t, active: t.to === current, dot: t.to === '/arkadaslar' && count > 0 }))} />
    </div>
  );
}
