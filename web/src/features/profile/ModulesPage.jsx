import { usePrefs } from '../../core/PrefsContext.jsx';
import { BackLink, Screen, Switch } from '../../ui/components.jsx';

export const MODULES = [
  ['modCraving', 'Canım çekiyor', '90 saniyelik nefes egzersizi'],
  ['modPause', 'Ekran Süresi', 'Telefonda geçirdiğin süreyi gör ve sınırla'],
  ['modFocus', 'Odak', 'Çalışırken süre tut'],
  ['modFriends', 'Arkadaşlar', 'Arkadaşlarını takip et, dürt ve oyun oyna'],
  ['modCategories', 'Kategoriler', 'Alışkanlıkları gruplara ayırır'],
  ['modEvening', 'Günü değerlendir', 'Günün nasıl geçtiğini kaydet · 20:00’den sonra görünür'],
  ['modPrograms', '21 günlük program', 'Telefonu azaltmak için günlük görevler'],
  ['modDetailed', 'Ayrıntılı gelişim', 'Grafikler ve öneriler'],
];
// Bu modullerin hepsi kapaliysa Sakinles sekmesi gizlenir
const CALM_MODULES = ['modCraving', 'modPause', 'modFocus', 'modPrograms'];

export default function ModulesPage() {
  const { prefs, update } = usePrefs();
  const on = (k) => prefs[k] !== false;
  const count = MODULES.filter(([k]) => on(k)).length;
  const calm = CALM_MODULES.some(on);

  const preview = [
    'Günlük ilerleme halkası',
    on('modEvening') && 'Günü değerlendir',
    on('modCategories') ? 'Alışkanlıklar · kategorilere göre' : 'Alışkanlıklar · tek liste',
    on('modCraving') && 'Canım çekiyor düğmesi',
  ].filter(Boolean);
  const tabs = ['Bugün', ...(calm ? ['Sakinleş'] : []), ...(on('modFriends') ? ['Arkadaşlar'] : []), 'Gelişim'];

  return (
    <Screen>
      <BackLink to="/profil">Profil</BackLink>
      <div>
        <h1 className="h1">Uygulamanı düzenle</h1>
        <div className="sub">Kullanmadığın bölümleri kapatabilirsin. Kapattığın bölümün bilgileri silinmez.</div>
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
          {tabs.length} sekme · {count} bölüm açık
        </span>
      </div>

      <div className="section-label">HER ZAMAN AÇIK</div>
      <div className="list-card">
        {[
          ['Bugün', 'Alışkanlıkların ve günlük ilerlemen'],
          ['Seri', 'Üst üste kaç gün alışkanlık yaptığın'],
        ].map(([t, d]) => (
          <div key={t} className="setting-row" style={{ padding: '10px 16px' }}>
            <span>
              <span style={{ display: 'block' }}>{t}</span>
              <span className="small">{d}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="section-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>BÖLÜMLER</span>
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
        <button className="btn btn-glass" style={{ color: 'var(--text)' }} onClick={() => update(Object.fromEntries(MODULES.map(([k]) => [k, false])))}>
          Hepsini Kapat
        </button>
        <button className="btn btn-primary" onClick={() => update(Object.fromEntries(MODULES.map(([k]) => [k, true])))}>
          Hepsini Aç
        </button>
      </div>
    </Screen>
  );
}
