// Shared by the panel, service worker and Node tests.
globalThis.ReviewRules = (() => {
  const intervals = { again: 600000, hard: 86400000, good: 259200000, easy: 604800000 };
  function queue(items, { all = false, reviewedIds = new Set(), practiceId = null } = {}, now = Date.now()) {
    return items.filter(item => item.kind === 'card')
      .sort((a, b) => (a.due || 0) - (b.due || 0))
      .filter(item => all ? !reviewedIds.has(item.id) : (item.due || 0) <= now || item.id === practiceId);
  }
  function schedule(item, rating, now = Date.now()) {
    if (!Object.hasOwn(intervals, rating)) throw new Error('Avaliação inválida');
    return { ...item, due: now + intervals[rating], reviews: (item.reviews || 0) + 1, lastReviewed: now };
  }
  return { queue, schedule };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.ReviewRules;
