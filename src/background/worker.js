importScripts('sync.js', '../shared/review.js');

// All local and remote changes pass through one queue.
let pending = Promise.resolve();
function enqueue(action) {
  const task = pending.then(action);
  pending = task.catch(error => console.error('Estudo em Camadas:', error));
  return task;
}
enqueue(reconcile);

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
  enqueue(reconcile);
});
chrome.runtime.onStartup.addListener(() => enqueue(reconcile));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && Object.keys(changes).some(key => key.startsWith(SYNC_PREFIX))) {
    enqueue(reconcile);
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || !['get', 'save', 'delete', 'review', 'sync'].includes(message.type)) return;
  const task = enqueue(async () => {
    if (message.type === 'sync') return reconcile();
    const { items = [] } = await chrome.storage.local.get('items');
    if (message.type === 'get') return items;
    // Incorporate any incoming changes before assigning a new version.
    await reconcile();
    if (message.type === 'save') {
      const item = message.item;
      if (!item || typeof item.id !== 'string') throw new Error('Registro inválido');
      return changeRecord(item.id, item);
    }
    if (message.type === 'delete') {
      if (typeof message.id !== 'string') throw new Error('Registro inválido');
      return changeRecord(message.id, null);
    }
    const latest = (await chrome.storage.local.get('items')).items || [];
    const item = latest.find(x => x.id === message.id && x.kind === 'card');
    if (!item) throw new Error('Cartão não encontrado');
    return changeRecord(item.id, ReviewRules.schedule(item, message.rating));
  });
  task.then(items => respond({ ok: true, items }), error => respond({ ok: false, error: error.message }));
  return true;
});
