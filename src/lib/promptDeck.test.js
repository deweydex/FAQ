import { describe, it, expect } from 'vitest';
import { parsePromptDeck, PromptDeckError } from './promptDeck.js';

const HEADER =
  '#,Category,Question / Topic,Keywords / Tags,References to Other Questions,Explanation of Connections,References to Outside Works / Authors';

describe('parsePromptDeck', () => {
  it('parses rows by header', () => {
    const csv = [
      HEADER,
      '1,Practical,Can I submit late?,"late work, deadlines",,,',
      '2,Practical,What about extensions?,extensions,#1,1 covers the base case.,',
    ].join('\n');

    const prompts = parsePromptDeck(csv);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toEqual({
      number: 1,
      category: 'Practical',
      question: 'Can I submit late?',
      tags: ['late work', 'deadlines'],
      seeAlso: [],
      connections: '',
      outsideWorks: '',
    });
    expect(prompts[1].seeAlso).toEqual([1]);
  });

  it('parses multiple comma-separated see-also references', () => {
    const csv = [HEADER, '8,Practical,Why did I lose marks?,grading,"#72, #68",see both,'].join('\n');
    const prompts = parsePromptDeck(csv);
    expect(prompts[0].seeAlso).toEqual([72, 68]);
  });

  it('handles quoted fields containing commas, escaped quotes, and embedded newlines', () => {
    const csv = [
      HEADER,
      '1,Practical,"Say ""hi"" to me?","a, b, c",,"Line one\nLine two",',
    ].join('\n');
    const prompts = parsePromptDeck(csv);
    expect(prompts[0].question).toBe('Say "hi" to me?');
    expect(prompts[0].tags).toEqual(['a', 'b', 'c']);
    expect(prompts[0].connections).toBe('Line one\nLine two');
  });

  it('throws PromptDeckError when a required column is missing', () => {
    const badHeader = HEADER.replace('Category,', '');
    const csv = [badHeader, '1,q,,,,'].join('\n');
    expect(() => parsePromptDeck(csv)).toThrow(PromptDeckError);
  });

  it('throws PromptDeckError on an empty file rather than returning an empty deck', () => {
    expect(() => parsePromptDeck('')).toThrow(PromptDeckError);
  });

  it('throws PromptDeckError when there are headers but no data rows', () => {
    expect(() => parsePromptDeck(HEADER)).toThrow(PromptDeckError);
  });
});
