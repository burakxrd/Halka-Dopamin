import { useCallback, useEffect, useRef } from 'react';
import { habitApi } from '../../core/api.js';

const SAVE_MS = 500; // art arda dokunuslar tek istekte kaydedilir

// list icinde id'li aliskanligi, komsusunun (targetId) yerine tasir: yukari giderken onune, asagi giderken arkasina
export const moveHabit = (list, id, targetId) => {
  const from = list.findIndex((h) => h.id === id);
  const to = list.findIndex((h) => h.id === targetId);
  if (from < 0 || to < 0) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
};

// Sirayi kaydeder: ekrandaki butun aliskanliklarin sirasi gider, sunucu ekranda olmayanlarin yerini korur.
// Sayfadan cikilinca bekleyen kayit hemen gonderilir. onError: kaydedilemezse (sunucudaki siraya donmek icin)
export function useHabitOrder(onError) {
  const pending = useRef(null); // { ids, timer }
  const failed = useRef(onError);
  failed.current = onError;
  const chain = useRef(Promise.resolve()); // istekler sirayla gider, eskisi yenisinin ustune yazmaz

  const flush = useCallback(() => {
    if (!pending.current) return;
    const { ids, timer } = pending.current;
    clearTimeout(timer);
    pending.current = null;
    chain.current = chain.current.then(() => habitApi.reorder(ids)).catch((e) => failed.current(e));
  }, []);
  useEffect(() => flush, [flush]);

  return useCallback(
    (list) => {
      clearTimeout(pending.current?.timer);
      pending.current = { ids: list.map((h) => h.id), timer: setTimeout(flush, SAVE_MS) };
    },
    [flush],
  );
}
