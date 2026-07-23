import { describe, it, expect } from 'vitest';
import { pickPrompt, computeAnsweredNumbers, listCategories, sessionCommitMessage } from './session.js';

const DECK = [
  { number: 1, category: 'A', question: 'q1' },
  { number: 2, category: 'A', question: 'q2' },
  { number: 3, category: 'B', question: 'q3' },
];

describe('pickPrompt', () => {
  it('picks from the whole deck with no filter', () => {
    const p = pickPrompt(DECK);
    expect(DECK.map((x) => x.number)).toContain(p.number);
  });

  it('scopes to a category', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(pickPrompt(DECK, { category: 'B' }).category).toBe('B');
    }
  });

  it('returns null when the category has no prompts', () => {
    expect(pickPrompt(DECK, { category: 'Nonexistent' })).toBeNull();
  });

  it('avoids repeating excludeNumber when another option exists', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(pickPrompt(DECK, { category: 'A', excludeNumber: 1 }).number).toBe(2);
    }
  });

  it('falls back to repeating when excludeNumber is the only option', () => {
    expect(pickPrompt(DECK, { category: 'B', excludeNumber: 3 }).number).toBe(3);
  });
});

describe('computeAnsweredNumbers', () => {
  it('collects prompt numbers from pieces, ignoring pieces with no prompt', () => {
    const pieces = [{ prompt: 24 }, { prompt: 93 }, {}, { prompt: 24 }];
    expect(computeAnsweredNumbers(pieces)).toEqual(new Set([24, 93]));
  });
});

describe('listCategories', () => {
  it('returns distinct categories in first-appearance order', () => {
    expect(listCategories(DECK)).toEqual(['A', 'B']);
  });
});

describe('sessionCommitMessage', () => {
  it('matches the plan\'s example format', () => {
    expect(sessionCommitMessage("on why I don't grade on a curve", 24)).toBe(
      "draft: on why I don't grade on a curve (session, prompt #24)"
    );
  });

  it('falls back to (untitled) for an empty title', () => {
    expect(sessionCommitMessage('', 5)).toBe('draft: (untitled) (session, prompt #5)');
  });
});
