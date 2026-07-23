import { describe, it, expect } from 'vitest';
import { parseFrontmatter, stringifyFrontmatter } from './frontmatter.js';

const EXAMPLE = `---
title: "On why I don't grade on a curve"
status: draft
prompt: 24
tags: [grading curve, fairness]
created: 2026-07-23T10:14:00Z
updated: 2026-07-23T10:52:00Z
---
Some body text.

More body text.
`;

describe('parseFrontmatter', () => {
  it('parses the plan\'s example exactly', () => {
    const { data, body } = parseFrontmatter(EXAMPLE);
    expect(data.title).toBe("On why I don't grade on a curve");
    expect(data.status).toBe('draft');
    expect(data.prompt).toBe(24);
    expect(data.tags).toEqual(['grading curve', 'fairness']);
    expect(data.created).toBe('2026-07-23T10:14:00Z');
    expect(data.updated).toBe('2026-07-23T10:52:00Z');
    expect(body).toBe('Some body text.\n\nMore body text.\n');
  });

  it('handles an empty tags array', () => {
    const raw = '---\ntitle: "x"\nstatus: draft\ntags: []\ncreated: 2026-01-01T00:00:00Z\nupdated: 2026-01-01T00:00:00Z\n---\nbody';
    const { data } = parseFrontmatter(raw);
    expect(data.tags).toEqual([]);
  });

  it('treats a file with no frontmatter block as pure body', () => {
    const { data, body } = parseFrontmatter('just some text\nwith no frontmatter');
    expect(data).toEqual({});
    expect(body).toBe('just some text\nwith no frontmatter');
  });

  it('is defensive about an unterminated frontmatter block', () => {
    const { data, body } = parseFrontmatter('---\ntitle: "x"\nno closing delimiter');
    expect(data).toEqual({});
    expect(body).toContain('no closing delimiter');
  });
});

describe('stringifyFrontmatter', () => {
  it('round-trips through parse', () => {
    const data = {
      title: 'A piece with: a colon',
      status: 'published',
      prompt: 93,
      tags: ['identity', 'first-gen'],
      created: '2026-01-01T00:00:00Z',
      updated: '2026-02-02T00:00:00Z',
    };
    const body = 'The body.\n';
    const serialized = stringifyFrontmatter(data, body);
    const { data: reparsed, body: rebody } = parseFrontmatter(serialized);
    expect(reparsed).toEqual(data);
    expect(rebody).toBe(body);
  });

  it('keeps extra keys (e.g. a future published_path) and preserves them on reparse', () => {
    const data = {
      title: 'x',
      status: 'published',
      tags: [],
      created: '2026-01-01T00:00:00Z',
      updated: '2026-01-01T00:00:00Z',
      published_path: 'posts/x.html',
    };
    const serialized = stringifyFrontmatter(data, 'body');
    const { data: reparsed } = parseFrontmatter(serialized);
    expect(reparsed.published_path).toBe('posts/x.html');
  });

  it('omits prompt entirely when not present, rather than writing prompt: undefined', () => {
    const data = {
      title: 'x',
      status: 'draft',
      tags: [],
      created: '2026-01-01T00:00:00Z',
      updated: '2026-01-01T00:00:00Z',
    };
    const serialized = stringifyFrontmatter(data, '');
    expect(serialized).not.toContain('prompt');
  });
});
