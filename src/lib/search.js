// Pure helpers for Home's search/filter UI — kept out of the component so
// they're unit-testable without Fuse.js or a rendered DOM.

/** Attaches each piece's prompt question text (from the deck) for search to
 * cover, per the plan's "title, tags, and prompt text." Deck is optional —
 * fetching it is non-critical, so search still works over title/tags alone
 * if it hasn't loaded (or failed to). */
export function attachPromptText(pieces, deck) {
  if (!deck) return pieces.map((p) => ({ ...p, promptText: '' }));
  const byNumber = new Map(deck.map((p) => [p.number, p.question]));
  return pieces.map((p) => ({
    ...p,
    promptText: p.prompt != null ? byNumber.get(p.prompt) || '' : '',
  }));
}

export function filterByStatus(pieces, statusFilter) {
  if (statusFilter === 'all') return pieces;
  return pieces.filter((p) => p.status === statusFilter);
}
