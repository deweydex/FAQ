import { describe, it, expect } from 'vitest';
import { publicSiteUrl } from './Settings.jsx';

describe('publicSiteUrl', () => {
  it('goes up one directory from /app/', () => {
    expect(publicSiteUrl('https://deweydex.github.io/FAQ/app/')).toBe('https://deweydex.github.io/FAQ/');
  });

  it('works the same behind a custom domain', () => {
    expect(publicSiteUrl('https://writing.example.com/app/')).toBe('https://writing.example.com/');
  });

  it('handles the URL bar showing index.html explicitly', () => {
    expect(publicSiteUrl('https://deweydex.github.io/FAQ/app/index.html')).toBe(
      'https://deweydex.github.io/FAQ/'
    );
  });

  it('returns null for an unparseable URL rather than throwing', () => {
    expect(publicSiteUrl('not a url')).toBeNull();
  });
});
