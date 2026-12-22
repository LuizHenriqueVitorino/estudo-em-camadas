importScripts('sync.js', '../shared/review.js', '../shared/backup.js');

let pending = Promise.resolve();
function enqueue(action) {
  const task = pending.then(action);
  pending = task.catch(error => console.error('Estudo em Camadas:', error));
  return task;
}
async function preferences() {
  return (await chrome.storage.local.get('preferences')).preferences || { consent: false, syncEnabled: false };
}
async function updateStorage() {
  const prefs = await preferences();
  if (prefs.consent && prefs.syncEnabled) return reconcile();
  const items = await storeRecords(await loadRecords());
  const status = { pending: false, message: 'Dados salvos apenas neste perfil do Chrome.' };
  const current = (await chrome.storage.local.get('syncStatus')).syncStatus;
  if (current?.message !== status.message) await chrome.storage.local.set({ syncStatus: status });
  return items;
}
enqueue(updateStorage);
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  enqueue(updateStorage);
});
chrome.runtime.onStartup.addListener(() => enqueue(updateStorage));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && Object.keys(changes).some(key => key.startsWith(SYNC_PREFIX))) enqueue(updateStorage);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || !['get', 'save', 'delete', 'review', 'sync', 'configure', 'import'].includes(message.type)) return;
  const task = enqueue(async () => {
    if (message.type === 'configure') {
      if (message.consent !== true) throw new Error('Confirme a política de dados para continuar.');
      await chrome.storage.local.set({ preferences: { consent: true, syncEnabled: message.syncEnabled === true } });
      return updateStorage();
    }
    const prefs = await preferences();
    if (message.type === 'get') return (await chrome.storage.local.get('items')).items || [];
    if (!prefs.consent) throw new Error('Abra o painel da extensão e confirme as preferências de dados.');
    if (message.type === 'sync') return updateStorage();
    await updateStorage();
    if (message.type === 'import') {
      const parsed = BackupFormat.parse(message.backup);
      const records = await loadRecords();
      let imported = 0, skipped = parsed.invalid;
      for (const item of parsed.items) {
        if (records[item.id]?.item) { skipped++; continue; }
        records[item.id] = { version: nextVersion(records[item.id]), item };
        imported++;
      }
      await storeRecords(records);
      return { items: await updateStorage(), imported, skipped };
    }
    if (message.type === 'save') {
      const item = message.item;
      if (!item || typeof item.id !== 'string') throw new Error('Registro inválido');
      return changeRecord(item.id, item, prefs.syncEnabled);
    }
    if (message.type === 'delete') {
      if (typeof message.id !== 'string') throw new Error('Registro inválido');
      return changeRecord(message.id, null, prefs.syncEnabled);
    }
    const latest = (await chrome.storage.local.get('items')).items || [];
    const item = latest.find(x => x.id === message.id && x.kind === 'card');
    if (!item) throw new Error('Cartão não encontrado');
    return changeRecord(item.id, ReviewRules.schedule(item, message.rating), prefs.syncEnabled);
  });
  task.then(result => respond({ ok: true, ...(Array.isArray(result) ? { items: result } : result) }),
    error => respond({ ok: false, error: error.message }));
  return true;
});
