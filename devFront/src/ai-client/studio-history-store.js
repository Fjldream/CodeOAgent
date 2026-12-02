// modified by jinlong.feng at 2026-12-02 工程个人对话与话题上下文
// Each turn has its own key so concurrent tabs never replace an entire conversation.
const pageSize = 12;
let database;
function openDatabase() {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open('kf-smart-client-conversations', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('records', {keyPath:['scope', 'record.id']});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => { database = undefined; throw error; });
  return database;
}

export function browserHistory(tenant, userId, projectId) {
  const scope = JSON.stringify([tenant, userId, projectId]);
  async function open() {
    if (!userId || !projectId) throw Error('缺少用户或工程标识。');
    return openDatabase();
  }
  return {
    async put(record) {
      const db = await open();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('records', 'readwrite');
        const records = transaction.objectStore('records');
        const current = records.get([scope, record.id]);
        current.onsuccess = () => {
          const previous = current.result?.record;
          if (!previous || previous.answer?.status === 'active') records.put({scope, record});
        };
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
      });
    },
    async acknowledge(record) {
      const db = await open();
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('records', 'readwrite');
        const records = transaction.objectStore('records');
        const key = [scope, record.id];
        const existing = records.get(key);
        existing.onsuccess = () => {
          const current = existing.result?.record;
          if (current && current.answer?.status === record.answer?.status) records.delete(key);
        };
        transaction.oncomplete = resolve;
        transaction.onabort = () => reject(transaction.error);
      });
    },
    async page(before) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const range = IDBKeyRange.bound([scope, ''], [scope, before || '\uffff'], false, Boolean(before));
        const cursor = db.transaction('records').objectStore('records').openCursor(range, 'prev');
        const records = [];
        cursor.onerror = () => reject(cursor.error);
        cursor.onsuccess = () => {
          const current = cursor.result;
          if (!current || records.length === pageSize) {
            const next = current ? records.at(-1).id : null;
            resolve({records:records.reverse(), before:next});
            return;
          }
          records.push(current.value.record);
          current.continue();
        };
      });
    },
  };
}

export function withProjectHistory(local, remote) {
  // Flush older browser-only history when this KF service first gains account storage.
  async function upload(record) {
    await remote.put(record);
    await local.acknowledge(record);
  }
  return {
    async page(before) {
      if (!before) {
        let cursor = null;
        do {
          const batch = await local.page(cursor);
          for (const record of batch.records) await upload(record);
          cursor = batch.before;
        } while (cursor);
      }
      return remote.page(before);
    },
    async put(record) {
      await local.put(record);
      await upload(record);
    },
  };
}
// end
