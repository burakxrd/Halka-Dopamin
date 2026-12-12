import { useEffect, useState } from 'react';
import { circleApi } from '../../core/api.js';

// Arkadas fotograflari listede gelmez (her yenilemede yuzlerce KB olurdu); ozetine gore bir kez
// indirilip sayfa acik kaldikca bellekte tutulur. Fotograf degisince ozet de degisir, yenisi iner.
const avatarCache = new Map(); // `${id}:${key}` -> Promise<string|null>

export function useAvatar(id, key) {
  const k = key ? `${id}:${key}` : null;
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!k) return setSrc(null);
    let alive = true;
    if (!avatarCache.has(k)) {
      avatarCache.set(
        k,
        circleApi.avatar(id).then(
          (r) => r.avatar,
          () => {
            avatarCache.delete(k); // sonraki yenilemede yeniden denensin
            return null; // inemezse bas harf gorunur; liste ve butonlar calismaya devam eder
          },
        ),
      );
    }
    avatarCache.get(k).then((v) => alive && setSrc(v));
    return () => {
      alive = false;
    };
  }, [id, k]);
  return src;
}
