import { useCallback, useMemo, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { circleApi } from '../../core/api.js';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { usePoll } from '../../core/usePoll.js';
import { ChartIcon, FriendsIcon, TargetIcon, WindIcon } from '../../ui/icons.jsx';
import { CALM_MODULES } from '../profile/ModulesPage.jsx';

const TABS = [
  { to: '/', label: 'Bugün', Icon: TargetIcon },
  { to: '/sakinles', label: 'Sakinleş', Icon: WindIcon },
  { to: '/arkadaslar', label: 'Arkadaşlar', Icon: FriendsIcon },
  { to: '/gelisim', label: 'Gelişim', Icon: ChartIcon },
];
const NO_NEWS = { pokes: [], turns: 0 };

export default function TabsLayout() {
  const { prefs } = usePrefs();
  // Sakinles'teki moduller hepsi kapaliysa sekme gizlenir
  const calm = CALM_MODULES.some((k) => prefs[k] !== false);
  const friends = prefs.modFriends !== false;
  const tabs = TABS.filter((t) => (t.to !== '/sakinles' || calm) && (t.to !== '/arkadaslar' || friends));

  // Durtmeler ve sira bekleyen oyunlar: sekmedeki sayi ve Bugun'deki bildirim
  const [news, setNews] = useState(NO_NEWS);
  const refresh = useCallback(() => {
    if (!friends) return setNews(NO_NEWS);
    circleApi.news().then(setNews).catch(() => {});
  }, [friends]);
  usePoll(refresh, 30_000);
  const context = useMemo(() => ({ ...news, refresh }), [news, refresh]);
  const count = news.pokes.length + news.turns;

  return (
    <>
      <Outlet context={context} />
      <div className="tab-fade" aria-hidden="true" />
      <nav className="tabbar" aria-label="Sekmeler">
        {tabs.map(({ to, label, Icon }) => (
          // Bugun yalnizca "/" iken secili; digerleri alt sayfalarda da secili kalir (or. /sakinles/odak)
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : undefined)}>
            <Icon />
            {label}
            {to === '/arkadaslar' && count > 0 && (
              <span className="tab-badge" aria-label={`${count} yeni`}>
                {count}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
