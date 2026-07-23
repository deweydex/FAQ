import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { parsePromptDeck, PromptDeckError } from './promptDeck.js';

// Builds a workbook in memory rather than committing a real faq-chart.xlsx
// fixture — the real one is Josh's private content, and doesn't belong in
// this public repo. Shape matches the real file exactly (see DECISIONS.md):
// a "How to Use This" sheet to skip by name, and "FAQ Chart" with these
// headers verbatim.
const HEADERS = [
  '#',
  'Category',
  'Question / Topic',
  'Keywords / Tags',
  'References to Other Questions',
  'Explanation of Connections',
  'References to Outside Works / Authors',
];

function buildWorkbook(rows, { headers = HEADERS, sheetName = 'FAQ Chart', includeHowTo = true } = {}) {
  const wb = XLSX.utils.book_new();
  if (includeHowTo) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Read this first.']]), 'How to Use This');
  }
  const aoa = [headers, ...rows];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

describe('parsePromptDeck', () => {
  it('parses rows by header, ignoring "How to Use This"', () => {
    const b64 = buildWorkbook([
      [1, 'Practical', 'Can I submit late?', 'late work, deadlines', '', '', ''],
      [2, 'Practical', 'What about extensions?', 'extensions', '#1', '1 covers the base case.', ''],
    ]);
    const prompts = parsePromptDeck(b64);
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
    const b64 = buildWorkbook([
      [8, 'Practical', 'Why did I lose marks?', 'grading', '#72, #68', 'see both', ''],
    ]);
    const prompts = parsePromptDeck(b64);
    expect(prompts[0].seeAlso).toEqual([72, 68]);
  });

  it('throws PromptDeckError when the FAQ Chart sheet is missing', () => {
    const b64 = buildWorkbook([[1, 'x', 'q', '', '', '', '']], { sheetName: 'Something Else' });
    expect(() => parsePromptDeck(b64)).toThrow(PromptDeckError);
  });

  it('throws PromptDeckError when a required column is missing', () => {
    const badHeaders = HEADERS.filter((h) => h !== 'Category');
    const b64 = buildWorkbook([[1, 'q', '', '', '', '']], { headers: badHeaders });
    expect(() => parsePromptDeck(b64)).toThrow(PromptDeckError);
  });

  it('throws PromptDeckError on garbage input rather than returning an empty deck', () => {
    expect(() => parsePromptDeck('not-a-real-xlsx-file')).toThrow(PromptDeckError);
  });
});
