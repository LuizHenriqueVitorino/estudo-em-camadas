const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

function worker() {
  const base = path.join(__dirname, '../src/background');
  const local = {}, sync = {}, listeners = {};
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
    crypto: webcrypto, TextEncoder,
    console: {
      ...console,
      error(...args) {
        if (!args.some(value => value?.message === 'Avaliação inválida')) console.error(...args);
      }
    }
  });
  const run = file => vm.runInContext(fs.readFileSync(path.resolve(base, file), 'utf8'), context);
  context.importScripts = (...files) => files.forEach(run);
  run('worker.js');
  return {
    send: message => new Promise(resolve => listeners.message(message, {}, resolve)),
    local: () => structuredClone(local)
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
