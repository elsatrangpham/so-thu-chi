// IndexedDB trên máy. Ghi xuống đĩa thành công rồi mới đổi dữ liệu trong bộ nhớ.
export const STORES = ['txns', 'sources', 'cats', 'counts', 'budgets', 'recurring', 'meta'];
export const S = Object.fromEntries(STORES.map(s => [s, new Map()]));
export const all = s => [...S[s].values()];
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
let db;
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('so-thu-chi', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => { db = r.result; db.onclose = db.onversionchange = () => { db?.close(); db = null; }; ok(db); };
  r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  for (let tries = 0; ; tries++) {
    try {
      const d = db || await open();
      return await new Promise((ok, no) => {
        const t = d.transaction(STORES, mode);
        let res;
        try { res = fn(t); } catch (e) { t.abort(); throw e; } // lỗi giữa chừng thì bỏ cả lượt, không để ghi dở
        t.oncomplete = () => ok(res);
        t.onerror = t.onabort = () => no(t.error || new Error('Bộ nhớ từ chối ghi'));
      });
    } catch (e) { db = null; if (tries) throw e; } // iOS đôi khi ngắt kết nối khi app chạy nền
  }
}
export async function load() {
  const got = await run('readonly', t => STORES.map(s => t.objectStore(s).getAll()));
  got.forEach((r, i) => { S[STORES[i]].clear(); r.result.forEach(o => S[STORES[i]].set(o.id, o)); });
}
/** ops: [kho, 'put', đối tượng] | [kho, 'del', id]. Tất cả cùng thành công hoặc cùng không. */
export async function commit(ops) {
  await run('readwrite', t => ops.forEach(([s, op, v]) => op === 'put' ? t.objectStore(s).put(v) : t.objectStore(s).delete(v)));
  for (const [s, op, v] of ops) op === 'put' ? S[s].set(v.id, v) : S[s].delete(v);
}
export async function replaceAll(data) {
  await run('readwrite', t => STORES.forEach(s => { const o = t.objectStore(s); o.clear(); (data[s] || []).forEach(v => o.put(v)); }));
  await load();
}
export const meta = (k, d) => S.meta.get(k)?.value ?? d;
export const setMeta = (k, value) => ['meta', 'put', { id: k, value }];
