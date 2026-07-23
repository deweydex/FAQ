/**
 * Turns a title into a filename-safe slug: lowercase, ascii, hyphenated.
 * Falls back to a timestamp-based slug for an empty/untitled piece — the
 * plan doesn't say what an untitled piece's filename should be, so this is
 * the smallest reasonable choice (see DECISIONS.md).
 */
export function slugify(title) {
  const base = (title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (base) return base;
  return `untitled-${Date.now()}`;
}

/**
 * Given a desired base slug and the set of slugs already in use, returns a
 * slug guaranteed not to collide — appending -2, -3, ... as needed. This is
 * the same suffix convention the plan specifies for "Duplicate draft", reused
 * here for the rarer case of two new pieces reducing to the same slug.
 */
export function uniqueSlug(baseSlug, existingSlugs) {
  const taken = new Set(existingSlugs);
  if (!taken.has(baseSlug)) return baseSlug;

  let n = 2;
  while (taken.has(`${baseSlug}-${n}`)) n += 1;
  return `${baseSlug}-${n}`;
}
