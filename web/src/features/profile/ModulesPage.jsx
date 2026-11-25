import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Switch } from '../../ui/components.jsx';

export const MODULES = [
  ['modCraving', 'Canım çekiyor', 'Dürtü düğmesi, 90 sn nefes, dürtü kaydı'],
  ['modPause', 'Duraklama ve Ekran Süresi', 'Uygulama açılmadan önce kısa bir nefes, gece kilidi'],
  ['modFocus', 'Odak', 'Odak seansı ve sayaç'],
  ['modCircle', 'Çember', 'Yakınlarınla sessiz destek, Yanındayım'],
  ['modCategories', 'Kategoriler ve rutinler', 'Alışkanlıkları gruplar, zincir rutinleri'],
  ['modEvening', 'Akşam kapanışı', 'Günün sonunda 1 dakikalık kapanış'],
  ['modPrograms', 'Programlar', '21 günlük dijital denge ve kütüphanedeki programlar'],
  ['modDetailed', 'Ayrıntılı gelişim', 'Grafikler, dürtü haritası ve öneriler'],
];
// Bu modullerin hepsi kapaliysa Sakinles sekmesi gizlenir
export const CALM_MODULES = ['modCraving', 'modPause', 'modFocus', 'modPrograms'];

export default function ModulesPage() {
  const { prefs, update } = usePrefs();
  const on = (k) => prefs[k] !== false;
  const count = MODULES.filter(([k]) => on(k)).length;
  const calm = CALM_MODULES.some(on);

  const preview = [
    'Halka',
    on('modCircle') && 'Çember satırı',
    on('modEvening') && 'Akşam kapanışı',
    on('modCategories') ? 'Alışkanlıklar · kategorilere göre' : 'Alışkanlıklar · tek liste',
    on('modCraving') && 'Canım çekiyor düğmesi',
  ].filter(Boolean);
  const tabs = ['Bugün', ...(calm ? ['Sakinleş'] : []), 'Gelişim'];

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Uygulamanı düzenle</h1>
        <div className="sub">Sadece işine yarayanı aç. Kapattığın modül her yerden kaybolur, verisi silinmez; açınca kaldığın yerden devam eder.</div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span className="section-label" style={{ padding: 0 }}>
          ÖNİZLEME
        </span>
        <div className="mod-preview">
          {preview.map((p) => (
            <div key={p}>{p}</div>
          ))}
          <div className="mod-tabs">
            {tabs.map((t, i) => (
              <span key={t} style={{ color: i === 0 ? 'var(--acc)' : 'var(--sub)' }}>
                {t}
              </span>
            ))}
          </div>
        </div>
        <span className="small">
          {tabs.length} sekme · {count} modül açık{count === 0 ? ' · en sade hal' : count === MODULES.length ? ' · uygulamanın tamamı' : ''}
        </span>
      </div>

      <div className="section-label">ÇEKİRDEK</div>
      <div className="list-card">
        {[
          ['Bugün', 'Halka ve alışkanlıkların'],
          ['Seri ve mini hal', 'Zinciri kırma, zor günde küçük adım'],
        ].map(([t, d]) => (
          <div key={t} className="setting-row" style={{ padding: '10px 16px' }}>
            <span>
              <span style={{ display: 'block' }}>{t}</span>
              <span className="small">{d}</span>
            </span>
            <span className="small">Her zaman açık</span>
          </div>
        ))}
      </div>

      <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>MODÜLLER</span>
        <span>
          {count} / {MODULES.length} açık
        </span>
      </div>
      <div className="list-card">
        {MODULES.map(([k, t, d]) => (
          <div key={k} className="setting-row" style={{ padding: '10px 16px' }}>
            <span>
              <span style={{ display: 'block' }}>{t}</span>
              <span className="small">{d}</span>
            </span>
            <Switch checked={on(k)} onChange={(v) => update({ [k]: v })} label={t} />
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn" style={{ background: 'var(--card)', color: 'var(--text)' }} onClick={() => update(Object.fromEntries(MODULES.map(([k]) => [k, false])))}>
          En Sade
        </button>
        <button className="btn btn-primary" onClick={() => update(Object.fromEntries(MODULES.map(([k]) => [k, true])))}>
          Hepsini Aç
        </button>
      </div>
    </Screen>
  );
}
