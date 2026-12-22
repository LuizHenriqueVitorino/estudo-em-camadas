const { test } = require('node:test');
const assert = require('node:assert/strict');
const { create, parse } = require('../src/shared/backup.js');

test('exporta e restaura registros válidos', () => {
  const note = { id: 'n', kind: 'note', url: 'https://example.com/', anchor: { quote: 'Trecho' } };
  const backup = create([note], 0);
  assert.deepEqual(parse(JSON.parse(JSON.stringify(backup))), { items: [note], invalid: 0 });
});
test('rejeita formato desconhecido e conta registros inválidos', () => {
  assert.throws(() => parse({ version: 9 }));
  const backup = create([{ id: 'x', kind: 'card' }, null]);
  assert.equal(parse(backup).invalid, 2);
});
