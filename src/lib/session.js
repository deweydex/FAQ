// Pure logic for the session screen — prompt selection and progress
// tracking — kept separate from Session.jsx so it's cheap to test without a
// DOM. See writing-app-plan.md's "Session" screen and "answered/unanswered"
// progress-view note.

/**
 * Picks a random prompt from the deck, optionally scoped to a category
 * ("session from: Math Confidence") and avoiding an immediate repeat of
 * `excludeNumber` when there's more than one candidate to choose from.
 * @returns the chosen prompt, or null if the (possibly category-filtered)
 *   deck is empty.
 */
export function pickPrompt(deck, { category, excludeNumber } = {}) {
  let pool = category ? deck.filter((p) => p.category === category) : deck;
  if (pool.length === 0) return null;
  if (excludeNumber != null && pool.length > 1) {
    const withoutRepeat = pool.filter((p) => p.number !== excludeNumber);
    if (withoutRepeat.length > 0) pool = withoutRepeat;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/** The set of prompt numbers already answered — derived from existing
 * pieces' frontmatter, not tracked separately, so it can never drift from
 * what's actually in the content repo. */
export function computeAnsweredNumbers(pieces) {
  const answered = new Set();
  for (const piece of pieces) {
    if (typeof piece.prompt === 'number') answered.add(piece.prompt);
  }
  return answered;
}

/** Distinct categories in deck order of first appearance — for the
 * "session from: <category>" filter and the progress view. */
export function listCategories(deck) {
  const seen = new Set();
  const categories = [];
  for (const p of deck) {
    if (!seen.has(p.category)) {
      seen.add(p.category);
      categories.push(p.category);
    }
  }
  return categories;
}

/** Commit message format from the plan's example:
 * "draft: on why I don't grade on a curve (session, prompt #24)" */
export function sessionCommitMessage(title, promptNumber) {
  return `draft: ${title || '(untitled)'} (session, prompt #${promptNumber})`;
}
