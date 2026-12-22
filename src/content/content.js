(() => {
  if (window.top !== window.self) return;
  const page = location.href.split('#')[0];
  let toolbar, editor, timer, consent = false;
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  const send = async message => {
    const result = await chrome.runtime.sendMessage(message);
    if (!result?.ok) throw new Error(result?.error || 'Falha ao salvar');
    return result.items;
  };
  function textNodes() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement?.closest('script,style,noscript,textarea,input,select,button,[contenteditable],#ec-toolbar,#ec-editor')
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }
  function capture(range) {
    const nodes = textNodes();
    const full = nodes.map(n => n.data).join('');
    let offset = 0, start = -1, end = -1;
    for (const node of nodes) {
      if (node === range.startContainer) start = offset + range.startOffset;
      if (node === range.endContainer) end = offset + range.endOffset;
      offset += node.length;
    }
    if (start < 0 || end <= start) return null;
    return { quote: full.slice(start, end), start, prefix: full.slice(Math.max(0, start - 32), start), suffix: full.slice(end, end + 32) };
  }
  function restore(anchor, nodes, full) {
    let start = anchor.start;
    if (full.slice(start, start + anchor.quote.length) !== anchor.quote) {
      let pos = -1, best = -Infinity;
      for (let i = full.indexOf(anchor.quote); i !== -1; i = full.indexOf(anchor.quote, i + 1)) {
        const score = (full.slice(Math.max(0, i - (anchor.prefix || '').length), i) === anchor.prefix ? 10000 : 0)
          + (full.slice(i + anchor.quote.length, i + anchor.quote.length + (anchor.suffix || '').length) === anchor.suffix ? 10000 : 0)
          - Math.abs(i - anchor.start);
        if (score > best) { best = score; pos = i; }
      }
      start = pos;
    }
    if (start < 0) return null;
    const end = start + anchor.quote.length;
    let offset = 0, a, b;
    for (const node of nodes) {
      if (!a && start >= offset && start < offset + node.length) a = [node, start - offset];
      if (end > offset && end <= offset + node.length) { b = [node, end - offset]; break; }
      offset += node.length;
    }
    if (!a || !b) return null;
    const range = document.createRange();
    range.setStart(...a); range.setEnd(...b);
    return range;
  }
  async function paint() {
    if (!consent || !document.body || !globalThis.CSS?.highlights || !globalThis.Highlight) return;
    const items = await send({ type: 'get' });
    const nodes = textNodes(), full = nodes.map(n => n.data).join('');
    for (const color of ['yellow', 'blue', 'purple']) {
      const highlights = new Highlight();
      for (const item of items.filter(x => x.kind === 'note' && x.url === page && x.color === color && x.anchor?.quote)) {
        const range = restore(item.anchor, nodes, full);
        if (range) highlights.add(range);
      }
      CSS.highlights.set('ec-' + color, highlights);
    }
  }
  function closeToolbar() { toolbar?.remove(); toolbar = null; }
  function position(el, x, y) {
    el.style.left = Math.max(8, Math.min(x, innerWidth - el.offsetWidth - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(y, innerHeight - el.offsetHeight - 8)) + 'px';
  }
  async function save(kind, data, fields = {}) {
    const item = { id: newId(), kind, url: page, title: document.title, anchor: data,
      created: Date.now(), ...fields };
    await send({ type: 'save', item });
    window.getSelection()?.removeAllRanges();
    closeToolbar(); editor?.remove(); editor = null;
    await paint();
  }
  function showEditor(kind, data) {
    closeToolbar(); editor?.remove();
    editor = document.createElement('div'); editor.id = 'ec-editor';
    const heading = document.createElement('strong');
    heading.textContent = kind === 'card' ? 'Criar flashcard' : 'Adicionar anotação';
    editor.append(heading);
    const label = document.createElement('label');
    label.textContent = kind === 'card' ? 'Pergunta' : 'Anotação';
    const input = document.createElement('textarea');
    input.placeholder = kind === 'card' ? 'Escreva uma pergunta' : 'Escreva sua nota';
    label.append(input); editor.append(label);
    let answer;
    if (kind === 'card') {
      const answerLabel = document.createElement('label'); answerLabel.textContent = 'Resposta';
      answer = document.createElement('textarea'); answer.value = data.quote;
      answerLabel.append(answer); editor.append(answerLabel);
    }
    const submit = document.createElement('button'); submit.textContent = 'Salvar';
    const cancel = document.createElement('button'); cancel.textContent = 'Cancelar';
    cancel.onclick = () => { editor.remove(); editor = null; };
    submit.onclick = async () => {
      if (!input.value.trim() || (answer && !answer.value.trim())) return;
      submit.disabled = true;
      try {
        await save(kind, data, kind === 'card'
          ? { front: input.value.trim(), back: answer.value.trim(), due: Date.now() }
          : { note: input.value.trim(), color: 'yellow' });
      } catch (e) { submit.disabled = false; alert(e.message); }
    };
    const actions = document.createElement('div');
    actions.className = 'ec-editor-actions';
    actions.append(submit, cancel);
    editor.append(actions); document.body.append(editor);
    position(editor, innerWidth - 350, 75); input.focus();
  }
  function showToolbar() {
    if (editor || !document.body) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) { closeToolbar(); return; }
    const range = selection.getRangeAt(0);
    if (range.commonAncestorContainer.parentElement?.closest('#ec-toolbar,#ec-editor')) return;
    if (!consent) {
      closeToolbar();
      const rect = range.getBoundingClientRect();
      toolbar = document.createElement('div'); toolbar.id = 'ec-toolbar';
      toolbar.textContent = 'Abra o painel da extensão para ativar.';
      document.body.append(toolbar); position(toolbar, rect.left, rect.bottom + 8);
      return;
    }
    const data = capture(range);
    if (!data?.quote.trim()) { closeToolbar(); return; }
    const rect = range.getBoundingClientRect();
    closeToolbar();
    toolbar = document.createElement('div'); toolbar.id = 'ec-toolbar';
    const actions = [
      ['Destacar', () => save('note', data, { color: 'yellow', note: '' }).catch(e => alert(e.message))],
      ['Anotar', () => showEditor('note', data)],
      ['Cartão', () => showEditor('card', data)]
    ];
    for (const [label, action] of actions) {
      const button = document.createElement('button'); button.textContent = label;
      button.onmousedown = e => e.preventDefault(); button.onclick = action; toolbar.append(button);
    }
    document.body.append(toolbar); position(toolbar, rect.left, rect.bottom + 8);
  }
  document.addEventListener('mouseup', e => {
    if (e.target.closest?.('#ec-toolbar,#ec-editor')) return;
    clearTimeout(timer); timer = setTimeout(showToolbar, 20);
  });
  document.addEventListener('keyup', e => {
    if (e.key === 'Escape') { closeToolbar(); editor?.remove(); editor = null; return; }
    if (e.shiftKey || e.key === 'Shift') { clearTimeout(timer); timer = setTimeout(showToolbar, 20); }
  });
  document.addEventListener('mousedown', e => {
    if (!e.target.closest?.('#ec-toolbar')) closeToolbar();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.preferences) {
      consent = !!changes.preferences.newValue?.consent;
      closeToolbar();
      paint().catch(console.error);
    }
    if (changes.items) paint().catch(console.error);
  });
  chrome.storage.local.get('preferences').then(result => {
    consent = !!result.preferences?.consent;
    return paint();
  }).catch(console.error);
})();
