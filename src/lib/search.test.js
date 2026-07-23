import { describe, it, expect } from 'vitest';
import { attachPromptText, filterByStatus } from './search.js';

const deck = [
  { number: 24, question: 'On why I don’t grade on a curve' },
  { number: 121, question: 'What does fairness mean in the classroom?' },
];

describe('attachPromptText', () => {
  it('maps a piece’s prompt number to the deck question text', () => {
    const pieces = [{ path: 'a.md', title: 'Grading', prompt: 24 }];
    expect(attachPromptText(pieces, deck)[0].promptText).toBe('On why I don’t grade on a curve');
  });

  it('leaves promptText empty for pieces with no prompt number', () => {
    const pieces = [{ path: 'a.md', title: 'Freeform', prompt: undefined }];
    expect(attachPromptText(pieces, deck)[0].promptText).toBe('');
  });

  it('leaves promptText empty for a prompt number missing from the deck', () => {
    const pieces = [{ path: 'a.md', title: 'Orphaned', prompt: 999 }];
    expect(attachPromptText(pieces, deck)[0].promptText).toBe('');
  });

  it('returns empty promptText for every piece when the deck failed to load', () => {
    const pieces = [{ path: 'a.md', title: 'Grading', prompt: 24 }];
    expect(attachPromptText(pieces, null)[0].promptText).toBe('');
  });
});

describe('filterByStatus', () => {
  const pieces = [
    { path: 'a.md', status: 'draft' },
    { path: 'b.md', status: 'published' },
  ];

  it('returns everything for "all"', () => {
    expect(filterByStatus(pieces, 'all')).toEqual(pieces);
  });

  it('filters to drafts', () => {
    expect(filterByStatus(pieces, 'draft')).toEqual([pieces[0]]);
  });

  it('filters to published', () => {
    expect(filterByStatus(pieces, 'published')).toEqual([pieces[1]]);
  });
});
