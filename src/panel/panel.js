const main = document.querySelector('#main');
const status = document.querySelector('#status');
let tab = 'notes', items = [], practiceId = null, reviewTimer, reviewAll = false, editing = false;
let preferences = { consent: false, syncEnabled: false };
const revealedIds = new Set();
const reviewedIds = new Set();
async function request(message) {
  const result = await chrome.runtime.sendMessage(message);
  if (!result?.ok) throw new Error(result?.error || 'Falha ao acessar os dados');
  items = result.items;
  return result;
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, action, cls = 'btn') {
  const node = el('button', text, cls);
  node.onclick = async () => {
    try { status.textContent = ''; await action(); }
    catch (e) { status.textContent = e.message; }
  };
  return node;
}
async function refresh() { await request({ type: 'get' }); if (!editing) render(); }
async function save(item) { await request({ type: 'save', item }); render(); }
function source(item) {
  const link = el('a', item.title || item.url);
  try {
    const url = new URL(item.url);
    if (['https:', 'http:'].includes(url.protocol)) link.href = url.href;
  } catch {}
  link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}
function removeButton(item) {
  return button('Excluir', async () => {
    if (confirm('Excluir este registro?')) { await request({ type: 'delete', id: item.id }); render(); }
  }, 'btn danger');
}
function edit(item) {
  editing = true;
  main.replaceChildren();
  main.append(el('h2', item.kind === 'card' ? 'Editar cartão' : 'Editar anotação'));
  const fields = item.kind === 'card' ? [['front', 'Pergunta'], ['back', 'Resposta']] : [['note', 'Anotação']];
  const inputs = {};
  for (const [key, label] of fields) {
    const wrap = el('label', label), input = el('textarea');
    input.value = item[key] || ''; inputs[key] = input; wrap.append(input); main.append(wrap);
  }
  const actions = el('div', undefined, 'actions');
  actions.append(button('Salvar', async () => {
    const updated = { ...item };
    for (const [key] of fields) updated[key] = inputs[key].value.trim();
    if (item.kind === 'card' && (!updated.front || !updated.back)) return;
    await save(updated);
  }, 'btn primary'), button('Cancelar', render));
  main.append(actions);
}
function makeCard(item) {
  editing = true;
  main.replaceChildren(el('h2', 'Criar cartão'));
  const q = el('textarea'), a = el('textarea'); a.value = item.anchor.quote;
  const ql = el('label', 'Pergunta'), al = el('label', 'Resposta');
  ql.append(q); al.append(a); main.append(ql, al);
  const actions = el('div', undefined, 'actions');
  actions.append(button('Salvar', async () => {
    if (!q.value.trim() || !a.value.trim()) return;
    await save({ ...item, id: crypto.randomUUID(), kind: 'card', front: q.value.trim(), back: a.value.trim(), due: Date.now(), created: Date.now() });
  }, 'btn primary'), button('Cancelar', render));
  main.append(actions);
}
function dataNotice() {
  main.append(el('h2', 'Seus dados de estudo'));
  main.append(el('p', 'A extensão salva os trechos selecionados, anotações, perguntas, respostas, título e URL da página, contexto do trecho e dados de revisão no perfil do Chrome.'));
  main.append(el('p', 'Se você ativar o Chrome Sync, esses registros serão enviados ao serviço de sincronização do Google para aparecerem nos outros dispositivos. Você pode desativar essa opção em Dados.'));
  main.append(el('p', 'Ao desativar, a extensão deixa de enviar e receber atualizações. Cópias já sincronizadas podem permanecer no Chrome Sync.'));
  main.append(el('p', 'A extensão não envia dados ao desenvolvedor.'));
}
function syncChoice(checked) {
  const label = el('label', undefined, 'choice');
  const input = el('input'); input.type = 'checkbox'; input.checked = checked;
  label.append(input, document.createTextNode(' Ativar Chrome Sync'));
  main.append(label);
  return input;
}
async function configure(syncEnabled) {
  await request({ type: 'configure', consent: true, syncEnabled });
  preferences = { consent: true, syncEnabled };
  render();
}
function showData() {
  dataNotice();
  const choice = syncChoice(preferences.syncEnabled);
  main.append(button('Salvar preferência', () => configure(choice.checked), 'btn primary'));
  main.append(el('h2', 'Backup e restauração'));
  main.append(el('p', 'Exporte seus registros em JSON. Ao importar, registros com o mesmo ID são preservados e ignorados.'));
  const actions = el('div', undefined, 'actions');
  actions.append(button('Exportar backup', async () => {
    await request({ type: 'get' });
    const blob = new Blob([JSON.stringify(BackupFormat.create(items), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a'); link.href = url; link.download = 'estudo-em-camadas-backup.json';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'btn primary'));
  main.append(actions);
  const label = el('label', 'Importar arquivo JSON');
  const file = el('input'); file.type = 'file'; file.accept = '.json,application/json';
  label.append(file); main.append(label);
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 10 * 1024 * 1024) throw new Error('O backup excede 10 MB.');
      const backup = JSON.parse(await selected.text());
      const parsed = BackupFormat.parse(backup);
      if (!confirm('Importar até ' + parsed.items.length + ' registro(s)? IDs existentes serão ignorados.')) return;
      const result = await request({ type: 'import', backup });
      render();
      status.textContent = result.imported + ' importado(s), ' + result.skipped + ' ignorado(s).';
    } catch (e) { status.textContent = e.message; }
    finally { file.value = ''; }
  };
}
function render() {
  editing = false;
  clearTimeout(reviewTimer);
  main.replaceChildren();
  document.querySelector('nav').hidden = !preferences.consent;
  document.querySelector('.sync-bar').hidden = !preferences.consent;
  if (!preferences.consent) {
    dataNotice();
    const choice = syncChoice(false);
    main.append(button('Aceitar e começar', () => configure(choice.checked), 'btn primary'));
    return;
  }
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'data') { showData(); return; }
  if (tab === 'review') {
    const cards = items.filter(x => x.kind === 'card').sort((a,b) => a.due - b.due);
    const queue = ReviewRules.queue(items, { all: reviewAll, reviewedIds, practiceId });
    main.append(el('h2', 'Revisão diária'), el('p',
      queue.length + (reviewAll || practiceId ? ' cartão(ões) nesta revisão' : ' cartão(ões) para revisar'), 'muted'));
    const next = cards.find(x => x.due > Date.now());
    if (next) {
      main.append(el('p', 'Próxima revisão: ' + new Date(next.due).toLocaleString('pt-BR'), 'muted'));
      reviewTimer = setTimeout(render, Math.min(60000, Math.max(50, next.due - Date.now() + 50)));
    }
    if (cards.length) {
      const actions = el('div', undefined, 'actions');
      actions.append(button(reviewAll ? 'Voltar aos pendentes' : 'Revisar todos agora', () => {
        reviewAll = !reviewAll; practiceId = null; revealedIds.clear(); reviewedIds.clear(); render();
      }));
      main.append(actions);
    }
    if (!queue.length) {
      main.append(el('div', cards.length ? 'Tudo em dia! Você pode revisar antecipadamente na aba Cartões.' : 'Crie um cartão para começar a revisar.', 'empty'));
      return;
    }
    for (const card of queue) {
      const box = el('section', undefined, 'entry');
      if (card.due > Date.now()) box.append(el('p', 'Revisão antecipada', 'muted'));
      const origin = el('p', undefined, 'card-source');
      origin.append(source(card));
      box.append(el('p', card.front), origin);
      if (!revealedIds.has(card.id)) box.append(button('Mostrar resposta', () => {
        revealedIds.add(card.id); render();
      }, 'btn primary'));
      else {
        box.append(el('blockquote', card.back));
        const actions = el('div', undefined, 'actions');
        for (const [label, rating] of [['Repetir', 'again'], ['Difícil', 'hard'], ['Bom', 'good'], ['Fácil', 'easy']]) {
          actions.append(button(label, async () => {
            await request({ type: 'review', id: card.id, rating });
            revealedIds.delete(card.id); reviewedIds.add(card.id);
            if (practiceId === card.id) practiceId = null;
            render();
          }));
        }
        box.append(actions);
      }
      main.append(box);
    }
    return;
  }
  const kind = tab === 'notes' ? 'note' : 'card';
  const list = items.filter(x => x.kind === kind).sort((a,b) => b.created - a.created);
  main.append(el('h2', tab === 'notes' ? 'Marcações salvas' : 'Seus cartões'), el('p', list.length + ' registro(s)', 'muted'));
  if (!list.length) main.append(el('div', 'Selecione um texto em uma página e escolha uma ação no menu que aparece.', 'empty'));
  for (const item of list) {
    const box = el('section', undefined, 'entry');
    box.append(source(item));
    if (kind === 'note') {
      box.append(el('blockquote', item.anchor.quote));
      if (item.note) box.append(el('p', item.note, 'note'));
    } else {
      box.append(el('p', item.front, 'note'), el('p', 'Revisão: ' + new Date(item.due).toLocaleString('pt-BR'), 'muted'));
    }
    const actions = el('div', undefined, 'actions');
    if (kind === 'note') actions.append(button('Criar cartão', () => makeCard(item)));
    if (kind === 'card') actions.append(button('Revisar agora', () => {
      practiceId = item.id; reviewAll = false; revealedIds.clear(); reviewedIds.clear(); tab = 'review'; render();
    }));
    actions.append(button('Editar', () => edit(item)), removeButton(item));
    box.append(actions); main.append(box);
  }
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab;
  render();
});
const syncStatus = document.querySelector('#sync-status');
const syncRetry = document.querySelector('#sync-retry');
function showSync(value) {
  syncStatus.textContent = value?.message || 'Verificando sincronização…';
  syncStatus.classList.toggle('pending', !!value?.pending);
  syncRetry.hidden = !value?.pending;
}
chrome.storage.local.get('syncStatus').then(result => showSync(result.syncStatus));
syncRetry.onclick = async () => {
  syncRetry.disabled = true;
  syncStatus.textContent = 'Verificando sincronização…';
  try {
    await request({ type: 'sync' });
    const result = await chrome.storage.local.get('syncStatus');
    showSync(result.syncStatus);
    if (!editing) render();
  } catch (e) { syncStatus.textContent = e.message; syncRetry.hidden = false; }
  finally { syncRetry.disabled = false; }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.preferences) { preferences = changes.preferences.newValue || { consent: false, syncEnabled: false }; render(); }
  if (changes.syncStatus) showSync(changes.syncStatus.newValue);
  if (changes.items) refresh().catch(e => status.textContent = e.message);
});
chrome.storage.local.get('preferences').then(result => {
  if (result.preferences) preferences = result.preferences;
  return refresh();
}).catch(e => status.textContent = e.message);
