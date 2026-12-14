// Silinen dosya kayitlarinin (storage_trash) dosyalarini depolamadan siler. Birkac dakikada bir calisir.
// Depolama hata verirse kuyruk silinmez, sonraki turda yeniden denenir. Silinen dosya sayisini dondurur.
export const makeFileSweeper = ({ reportFiles, storage, batch = 100 }) => async () => {
  if (!storage?.enabled) return 0;
  let total = 0;
  for (;;) {
    const items = await reportFiles.trash(batch);
    if (!items.length) return total;
    await storage.remove(items.map((x) => x.path));
    await reportFiles.clearTrash(items.map((x) => x.id));
    total += items.length;
    if (items.length < batch) return total;
  }
};
