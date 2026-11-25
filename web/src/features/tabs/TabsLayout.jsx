import { NavLink, Outlet } from 'react-router-dom';
import { usePrefs } from '../../core/PrefsContext.jsx';
import { ChartIcon, TargetIcon, WindIcon } from '../../ui/icons.jsx';
import { CALM_MODULES } from '../profile/ModulesPage.jsx';

const TABS = [
  { to: '/', label: 'Bugün', Icon: TargetIcon },
  { to: '/sakinles', label: 'Sakinleş', Icon: WindIcon },
  { to: '/gelisim', label: 'Gelişim', Icon: ChartIcon },
];

export default function TabsLayout() {
  const { prefs } = usePrefs();
  // Sakinles'teki moduller hepsi kapaliysa sekme gizlenir
  const calm = CALM_MODULES.some((k) => prefs[k] !== false);
  const tabs = TABS.filter((t) => t.to !== '/sakinles' || calm);

  return (
    <>
      <Outlet />
      <div className="tab-fade" aria-hidden="true" />
      <nav className="tabbar" aria-label="Sekmeler">
        {tabs.map(({ to, label, Icon }) => (
          // Bugun yalnizca "/" iken secili; digerleri alt sayfalarda da secili kalir (or. /sakinles/odak)
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : undefined)}>
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
