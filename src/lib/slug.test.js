import { describe, it, expect } from 'vitest';
import { slugify, uniqueSlug } from './slug.js';

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify("On why I don't grade on a curve")).toBe('on-why-i-don-t-grade-on-a-curve');
  });

  it('strips accents', () => {
    expect(slugify('Café résumé')).toBe('cafe-resume');
  });

  it('falls back to a timestamp slug for an empty title', () => {
    const slug = slugify('');
    expect(slug).toMatch(/^untitled-\d+$/);
  });

  it('collapses punctuation runs instead of leaving multiple hyphens', () => {
    expect(slugify('Wait -- really?!')).toBe('wait-really');
  });
});

describe('uniqueSlug', () => {
  it('returns the base slug when there is no collision', () => {
    expect(uniqueSlug('my-piece', ['other-piece'])).toBe('my-piece');
  });

  it('appends -2 on first collision', () => {
    expect(uniqueSlug('my-piece', ['my-piece'])).toBe('my-piece-2');
  });

  it('keeps incrementing past existing numbered collisions', () => {
    expect(uniqueSlug('my-piece', ['my-piece', 'my-piece-2', 'my-piece-3'])).toBe('my-piece-4');
  });
});
