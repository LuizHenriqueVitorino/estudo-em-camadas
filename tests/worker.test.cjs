const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

function worker(preferences = { consent: true, syncEnabled: true }) {
  const base = path.join(__dirname, '../src/background');
  const local = { preferences }, sync = {}, listeners = {};
  const area = (data, constants = {}) => ({
    ...constants,
    async get(keys) {
      if (keys === null) return structuredClone(data);
      return Object.fromEntries((Array.isArray(keys) ? keys : [keys])
        .filter(key => key in data).map(key => [key, structuredClone(data[key])]));
    },
    async set(values) { Object.assign(data, structuredClone(values)); }
  });
  const event = name => ({ addListener(fn) { listeners[name] = fn; } });
  const context = vm.createContext({
    chrome: {
      storage: {
        local: area(local),
        sync: area(sync, { QUOTA_BYTES_PER_ITEM: 8192, QUOTA_BYTES: 102400, MAX_ITEMS: 512 }),
        onChanged: event('changed')
      },
      runtime: { onInstalled: event('installed'), onStartup: event('startup'), onMessage: event('message') },
      sidePanel: { async setPanelBehavior() {} }
    },
    crypto: webcrypto, TextEncoder, URL,
    console: {
      ...console,
      error(...args) {
        if (!args.some(value => ['Avaliação inválida', 'Abra o painel da extensão e confirme as preferências de dados.'].includes(value?.message))) console.error(...args);
      }
    }
  });
  const run = file => vm.runInContext(fs.readFileSync(path.resolve(base, file), 'utf8'), context);
  context.importScripts = (...files) => files.forEach(run);
  run('worker.js');
  return {
    send: message => new Promise(resolve => listeners.message(message, {}, resolve)),
    local: () => structuredClone(local),
    sync: () => structuredClone(sync)
  };
}
test('salva, revisa e exclui pelo fluxo de mensagens', async () => {
  const app = worker();
  const card = { id: 'card', kind: 'card', front: 'Pergunta', back: 'Resposta', due: 0 };
  assert.equal((await app.send({ type: 'save', item: card })).ok, true);
  const review = await app.send({ type: 'review', id: 'card', rating: 'good' });
  assert.equal(review.items[0].reviews, 1);
  assert.ok(review.items[0].due > Date.now());
  assert.equal((await app.send({ type: 'review', id: 'card', rating: 'invalid' })).ok, false);
  assert.equal((await app.send({ type: 'delete', id: 'card' })).items.length, 0);
  assert.equal(app.local().items.length, 0);
});
test('exige consentimento e mantém dados locais quando a sincronização está desligada', async () => {
  const app = worker({ consent: false, syncEnabled: false });
  const card = { id: 'local', kind: 'card', front: 'Q', back: 'A' };
  assert.equal((await app.send({ type: 'save', item: card })).ok, false);
  await app.send({ type: 'configure', consent: true, syncEnabled: false });
  assert.equal((await app.send({ type: 'save', item: card })).ok, true);
  assert.equal(Object.keys(app.sync()).length, 0);
  await app.send({ type: 'configure', consent: true, syncEnabled: true });
  assert.equal(app.sync()['ec:v1:local'].item.id, 'local');
});
test('importa sem substituir registros existentes', async () => {
  const app = worker();
  const item = { id: 'a', kind: 'note', url: 'https://example.com/', anchor: { quote: 'Original' } };
  await app.send({ type: 'save', item });
  const backup = {
    format: 'estudo-em-camadas-backup', version: 1,
    items: [{ ...item, anchor: { quote: 'Alterado' } }, { ...item, id: 'b' }, {}]
  };
  const result = await app.send({ type: 'import', backup });
  assert.equal(result.imported, 1);
  assert.equal(result.skipped, 2);
  assert.equal(result.items.find(x => x.id === 'a').anchor.quote, 'Original');
});
