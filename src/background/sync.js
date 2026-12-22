// Each record has its own sync key. Deletions are retained as tombstones so
// an offline device cannot restore an already deleted record.
const SYNC_PREFIX = 'ec:v1:';
const byteSize = (key, value) => new TextEncoder().encode(key + JSON.stringify(value)).length;
const newer = (a, b) => !b || a.version > b.version;
const nextVersion = previous => {
  const previousTime = Number(previous?.version?.split(':')[0] || 0);
  const time = Math.max(Date.now(), previousTime + 1);
  return String(time).padStart(16, '0') + ':' + crypto.randomUUID();
};

async function loadRecords() {
  const local = await chrome.storage.local.get(['syncRecords', 'items']);
  if (local.syncRecords) return local.syncRecords;
  const records = {};
  for (const item of local.items || []) {
    if (item?.id) records[item.id] = { version: '0000000000000000:legacy', item };
  }
  await chrome.storage.local.set({ syncRecords: records });
  return records;
}

async function storeRecords(records) {
  const items = Object.values(records).filter(record => record.item).map(record => record.item);
  await chrome.storage.local.set({ syncRecords: records, items });
  return items;
}

async function reconcile() {
  const records = await loadRecords();
  let remote;
  try {
    remote = await chrome.storage.sync.get(null);
  } catch (error) {
    await chrome.storage.local.set({ syncStatus: { pending: true, message: 'Chrome Sync indisponível. Tente novamente.' } });
    return storeRecords(records);
  }
  for (const [key, record] of Object.entries(remote)) {
    if (!key.startsWith(SYNC_PREFIX) || !record?.version) continue;
    const id = key.slice(SYNC_PREFIX.length);
    if (record.item && record.item.id !== id) continue;
    if (newer(record, records[id])) records[id] = record;
  }
  // Save the merged state before attempting uploads, including on quota errors.
  const items = await storeRecords(records);
  let used = Object.entries(remote).reduce((sum, [key, value]) => sum + byteSize(key, value), 0);
  let count = Object.keys(remote).length;
  const updates = {};
  let blocked = 0;
  for (const [id, record] of Object.entries(records)) {
    const key = SYNC_PREFIX + id;
    if (remote[key]?.version === record.version) continue;
    const size = byteSize(key, record);
    const oldSize = key in remote ? byteSize(key, remote[key]) : 0;
    if (size > chrome.storage.sync.QUOTA_BYTES_PER_ITEM ||
        used - oldSize + size > chrome.storage.sync.QUOTA_BYTES ||
        (!(key in remote) && count >= chrome.storage.sync.MAX_ITEMS)) {
      blocked++;
      continue;
    }
    updates[key] = record;
    used += size - oldSize;
    if (!(key in remote)) count++;
  }
  let message = blocked
    ? blocked + ' registro(s) excedem os limites do Chrome Sync. Permanecem neste computador.'
    : 'Dados preparados para sincronização pelo Chrome.';
  if (Object.keys(updates).length) {
    try { await chrome.storage.sync.set(updates); }
    catch (error) {
      blocked += Object.keys(updates).length;
      message = 'Falha ao enviar ao Chrome Sync. Os dados continuam locais. Tente novamente.';
      console.warn('Chrome Sync:', error);
    }
  }
  await chrome.storage.local.set({ syncStatus: { pending: blocked > 0, message } });
  return items;
}

async function changeRecord(id, item, syncEnabled = true) {
  const records = await loadRecords();
  records[id] = { version: nextVersion(records[id]), item: item || null };
  const items = await storeRecords(records);
  return syncEnabled ? reconcile() : items;
}
