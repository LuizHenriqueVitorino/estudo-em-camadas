globalThis.BackupFormat = (() => {
  const format = 'estudo-em-camadas-backup';
  function create(items, now = Date.now()) {
    return { format, version: 1, exportedAt: new Date(now).toISOString(), items };
  }
  function parse(data) {
    if (!data || data.format !== format || data.version !== 1 || !Array.isArray(data.items)) {
      throw new Error('Arquivo de backup inválido ou versão não suportada.');
    }
    const items = [];
    let invalid = 0;
    for (const item of data.items) {
      let validUrl = false;
      try { validUrl = ['http:', 'https:'].includes(new URL(item?.url).protocol); } catch {}
      const valid = item && typeof item.id === 'string' && item.id.length > 0 && item.id.length <= 128 &&
        ['note', 'card'].includes(item.kind) && validUrl &&
        typeof item.anchor?.quote === 'string' && item.anchor.quote.trim() &&
        (item.kind !== 'card' || (typeof item.front === 'string' && item.front.trim() &&
          typeof item.back === 'string' && item.back.trim() && Number.isFinite(item.due))) &&
        (item.kind !== 'note' || item.note === undefined || typeof item.note === 'string');
      if (!valid) { invalid++; continue; }
      items.push(item);
    }
    return { items, invalid };
  }
  return { create, parse };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.BackupFormat;
