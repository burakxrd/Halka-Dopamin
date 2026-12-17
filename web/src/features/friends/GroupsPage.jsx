import { useCallback, useRef, useState } from 'react';
import { circleApi, classApi } from '../../core/api.js';
import { usePoll } from '../../core/usePoll.js';
import { useQuery } from '../../core/useQuery.js';
import { Alert, Screen, Skeleton } from '../../ui/components.jsx';
import { GlassCard } from '../../ui/glass.jsx';
import { Sf } from '../../ui/sf.jsx';
import PageHeader from '../tabs/PageHeader.jsx';
import AddGroupSheet from './AddGroupSheet.jsx';
import { ClassTile, FriendTile } from './GroupTiles.jsx';

// Gruplar sekmesi: arkadas gruplari ve digerleri (sinif, ekip, kurs, topluluk) Bugun'deki gibi kutularda.
// Kutuya dokununca o grubun sayfasi acilir; sondaki bos kutu yeni grup ekler.
export default function GroupsPage() {
  const circles = useQuery('groups', circleApi.groups);
  const classes = useQuery('classes', classApi.list);
  const [adding, setAdding] = useState(false);
  // 60 sn: iki istek; en fazla 5 arkadas grubu ve 20 diger grup, grup basina sorgu yok.
  // Ilk istegi useQuery atar; usePoll'un acilistaki cagrisi atlanir.
  const opened = useRef(false);
  const { reload: reloadCircles } = circles;
  const { reload: reloadClasses } = classes;
  const refresh = useCallback(() => {
    if (opened.current) {
      reloadCircles();
      reloadClasses();
    }
    opened.current = true;
  }, [reloadCircles, reloadClasses]);
  usePoll(refresh, 60_000);

  const error = circles.error || classes.error;
  const ready = circles.data && classes.data;

  return (
    <Screen>
      <PageHeader title="Gruplar" profile={false} />
      <Alert>{error}</Alert>
      {!ready && !error && <Skeleton height={156} count={2} />}
      {(ready || error) && (
        <div className="today-grid">
          {circles.data?.groups.map((g) => (
            <FriendTile key={g.id} g={g} />
          ))}
          {classes.data?.classes.map((c) => (
            <ClassTile key={c.id} c={c} />
          ))}
          {ready && (
            <GlassCard as="button" type="button" className="blk group-tile add" onClick={() => setAdding(true)}>
              <span className="plus" aria-hidden="true">
                <Sf name="plus" size={22} stroke={2.4} />
              </span>
              <b>Grup ekle</b>
            </GlassCard>
          )}
        </div>
      )}
      {ready && circles.data.groups.length + classes.data.classes.length === 0 && (
        <div className="sub" style={{ fontSize: 'var(--fs-16)' }}>
          Arkadaşlarınla bir grup kur: birbirinizin gününü görün, dürtün, birlikte proje yapın ve oyun oynayın.
        </div>
      )}
      {adding && <AddGroupSheet circles={circles.data} classes={classes.data} onPackage={classes.reload} onClose={() => setAdding(false)} />}
    </Screen>
  );
}
