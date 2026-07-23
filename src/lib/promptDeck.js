import * as XLSX from 'xlsx';
import { config } from '../config.js';
import { getFileBase64 } from './github.js';

const REPO = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;

// Parses faq-chart.xlsx into prompt objects. Reads the "FAQ Chart" sheet by
// name (never by position — "How to Use This" is skipped by name too) and
// its columns by header, so reordering columns in Excel doesn't break this.
// Thrown errors are meant to surface as a visible error state in the UI —
// never silently fall back to an empty deck. See writing-app-plan.md and
// DECISIONS.md for the confirmed real header names and row/category counts.

export class PromptDeckError extends Error {}

const REQUIRED_HEADERS = [
  '#',
  'Category',
  'Question / Topic',
  'Keywords / Tags',
  'References to Other Questions',
  'Explanation of Connections',
  'References to Outside Works / Authors',
];

function splitList(value) {
  return String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseSeeAlso(value) {
  return splitList(value)
    .map((token) => parseInt(token.replace('#', ''), 10))
    .filter((n) => !Number.isNaN(n));
}

/**
 * @param {string} contentBase64 raw base64 content, as returned by the
 *   GitHub contents API (see getFileBase64) — undecoded, since SheetJS
 *   reads base64 directly.
 * @returns {Array<{number, category, question, tags, seeAlso, connections, outsideWorks}>}
 */
export function parsePromptDeck(contentBase64) {
  let workbook;
  try {
    workbook = XLSX.read(contentBase64, { type: 'base64' });
  } catch {
    throw new PromptDeckError("Couldn't parse faq-chart.xlsx — the file may be corrupted.");
  }

  const sheet = workbook.Sheets['FAQ Chart'];
  if (!sheet) {
    throw new PromptDeckError(
      `faq-chart.xlsx has no "FAQ Chart" sheet (found: ${workbook.SheetNames.join(', ') || 'none'}).`
    );
  }

  const headerRow = XLSX.utils.sheet_to_json(sheet, { header: 1 })[0] || [];
  const missing = REQUIRED_HEADERS.filter((h) => !headerRow.includes(h));
  if (missing.length > 0) {
    throw new PromptDeckError(
      `The "FAQ Chart" sheet is missing expected column(s): ${missing.join(', ')}.`
    );
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  const prompts = rows
    .filter((row) => row['#'] !== '' && String(row['Question / Topic']).trim() !== '')
    .map((row) => ({
      number: Number(row['#']),
      category: String(row['Category'] || ''),
      question: String(row['Question / Topic']),
      tags: splitList(row['Keywords / Tags']),
      seeAlso: parseSeeAlso(row['References to Other Questions']),
      connections: String(row['Explanation of Connections'] || ''),
      outsideWorks: String(row['References to Outside Works / Authors'] || ''),
    }));

  if (prompts.length === 0) {
    throw new PromptDeckError('The "FAQ Chart" sheet has no usable rows.');
  }

  return prompts;
}

/** Fetches faq-chart.xlsx from the content repo and parses it. */
export async function fetchPromptDeck() {
  const file = await getFileBase64(REPO, config.PROMPT_DECK_PATH);
  if (!file) {
    throw new PromptDeckError(`${config.PROMPT_DECK_PATH} wasn't found in ${REPO}.`);
  }
  return parsePromptDeck(file.contentBase64);
}
