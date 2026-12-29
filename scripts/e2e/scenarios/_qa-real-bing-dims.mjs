// QA 真实网络：Bing 元数据与图片实际分辨率（应为 3840×2160）。
export default async function qaRealBingDims(t) {
  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });
  await t.page.waitForFunction(
    () => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes('· Bing'),
    undefined,
    { timeout: 90_000 },
  );
  const info = await t.page.getByTestId('wallpaper-info').innerText();
  const data = await t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const state = await new Promise((resolve, reject) => {
      const tx = db.transaction('state', 'readonly');
      const req = tx.objectStore('state').get('engine');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    const metas = await new Promise((resolve, reject) => {
      const tx = db.transaction('meta', 'readonly');
      const req = tx.objectStore('meta').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const current = metas.find((meta) => meta.id === state?.currentId) ?? null;
    let blobInfo = null;
    if (current) {
      const blob = await new Promise((resolve, reject) => {
        const tx = db.transaction('blobs', 'readonly');
        const req = tx.objectStore('blobs').get(current.id);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => reject(req.error);
      });
      if (blob) {
        const bitmap = await createImageBitmap(blob);
        blobInfo = { size: blob.size, type: blob.type, width: bitmap.width, height: bitmap.height };
        bitmap.close();
      }
    }
    db.close();
    return { current, blobInfo, metaCount: metas.length };
  });
  t.log('REAL BING DIMS', JSON.stringify({ info, ...data }, null, 1));
  t.assert(data.current?.width === 3840 && data.current?.height === 2160, `Bing meta 应为 3840×2160，实际 ${data.current?.width}×${data.current?.height}`);
  t.assert(data.blobInfo?.width === 3840 && data.blobInfo?.height === 2160, `Bing 实际图片应为 3840×2160，实际 ${data.blobInfo?.width}×${data.blobInfo?.height}`);
  t.assert(data.blobInfo?.size > 100 * 1024, 'Bing 图片体积异常');
  await t.shot('M0-real-bing-4k');
}
