const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '../src/background/sync.js'), 'utf8');
function device(shared, initial = {}, options = {}) {
  let local = structuredClone(initial);
  const localArea = {
    async get(keys) {
      if (keys === null) return structuredClone(local);
      return Object.fromEntries((Array.isArray(keys) ? keys : [keys])
        .filter(k => k in local).map(k => [k, structuredClone(local[k])]));
    },
    async set(values) { Object.assign(local, structuredClone(values)); }
  };
  const syncArea = {
    QUOTA_BYTES_PER_ITEM: 8192, QUOTA_BYTES: 102400, MAX_ITEMS: 512,
    async get() {
      if (options.offline) throw new Error('offline');
      return structuredClone(shared);
    },
    async set(values) { Object.assign(shared, structuredClone(values)); }
  };
  const context = vm.createContext({
    chrome: { storage: { local: localArea, sync: syncArea } },
    crypto: webcrypto, TextEncoder, console
  });
  vm.runInContext(source, context);
  return {
    call: expression => vm.runInContext(expression, context),
    local: () => structuredClone(local)
  };
}
test('migra dados locais e replica alterações e exclusões', async () => {
  const shared = {};
  const a = device(shared, { items: [{ id: 'a', kind: 'card', front: 'Q', back: 'A' }] });
  await a.call('reconcile()');
  const b = device(shared);
  await b.call('reconcile()');
  assert.equal(b.local().items[0].front, 'Q');
  await b.call('changeRecord("a", { id: "a", kind: "card", front: "Nova", back: "A" })');
  await a.call('reconcile()');
  assert.equal(a.local().items[0].front, 'Nova');
  await a.call('changeRecord("a", null)');
  await b.call('reconcile()');
  assert.equal(b.local().items.length, 0);
  assert.equal(shared['ec:v1:a'].item, null);
});
test('mantém localmente um item maior que a cota', async () => {
  const shared = {}, a = device(shared);
  await a.call('changeRecord("big", { id: "big", note: "x".repeat(9000) })');
  assert.equal(a.local().items.length, 1);
  assert.equal(a.local().syncStatus.pending, true);
  assert.equal(Object.keys(shared).length, 0);
});
test('mescla registros criados em dispositivos diferentes', async () => {
  const shared = {}, a = device(shared), b = device(shared);
  await a.call('changeRecord("a", { id: "a" })');
  await b.call('changeRecord("b", { id: "b" })');
  await a.call('reconcile()');
  assert.deepEqual(a.local().items.map(x => x.id).sort(), ['a', 'b']);
  assert.deepEqual(b.local().items.map(x => x.id).sort(), ['a', 'b']);
});
test('preserva alterações offline e envia na próxima tentativa', async () => {
  const shared = {}, options = { offline: true }, a = device(shared, {}, options);
  await a.call('changeRecord("offline", { id: "offline", kind: "card" })');
  assert.equal(a.local().syncStatus.pending, true);
  assert.equal(a.local().items.length, 1);
  options.offline = false;
  await a.call('reconcile()');
  assert.equal(a.local().syncStatus.pending, false);
  assert.equal(shared['ec:v1:offline'].item.id, 'offline');
});
