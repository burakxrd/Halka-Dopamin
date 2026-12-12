import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { usePoll } from '../../core/usePoll.js';
import { GlassTabBar } from '../../ui/glass.jsx';
import { NEWS_EVENT } from '../../core/events.js';
import { ChartIcon, FriendsIcon, TargetIcon } from '../../ui/icons.jsx';

// Sakinles sekmesi kalkti (2026-12-09): araclarina Bugun kutularindan ulasilir
const TABS = [
  { to: '/', label: 'Bugün', Icon: TargetIcon, end: true },
  { to: '/arkadaslar', label: 'Arkadaşlar', Icon: FriendsIcon },
  { to: '/gelisim', label: 'Gelişim', Icon: ChartIcon },
];
const NO_NEWS = { pokes: [], turns: 0 };

export default function TabsLayout() {
  const { prefs } = usePrefs();
  const friends = prefs.modFriends !== false;
  const tabs = TABS.filter((t) => t.to !== '/arkadaslar' || friends);

  // Durtmeler ve sira bekleyen oyunlar: sekmedeki sayi ve Bugun'deki bildirim
  const [news, setNews] = useState(NO_NEWS);
  const refresh = useCallback(() => {
    if (!friends) return setNews(NO_NEWS);
    circleApi.news().then(setNews).catch(() => {});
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
    <>
      <Outlet context={context} />
      {/* Durtme ya da sira bekleyen oyun varsa sayi yerine gradyan nokta */}
      <GlassTabBar items={tabs.map((t) => ({ ...t, dot: t.to === '/arkadaslar' && count > 0 }))} />
    </>
  );
}
