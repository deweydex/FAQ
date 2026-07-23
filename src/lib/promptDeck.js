import { config } from '../config.js';
import { getFile } from './github.js';

const REPO = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;

// Parses faq-chart.csv into prompt objects, reading columns by header (never
// by position) so reordering columns in the spreadsheet later doesn't break
// this. Originally an .xlsx read via SheetJS per the plan; switched to CSV
// on Josh's call — see DECISIONS.md for why. Thrown errors are meant to
// surface as a visible error state in the UI — never silently fall back to
// an empty deck.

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

/**
 * Minimal RFC 4180 CSV parser: comma-separated, double-quote quoting,
 * a doubled quote ("") escapes a literal quote, and quoted fields may
 * contain commas or newlines. This is the shape Excel/Sheets/Numbers all
 * produce on "Save/Export as CSV" — not a general-purpose parser, the same
 * "small hand-rolled reader for a fixed, known shape" call frontmatter.js
 * already made over pulling in a library.
 * @returns {string[][]} rows of raw string cells, header row included
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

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
 * @param {string} csvText the decoded (UTF-8) contents of faq-chart.csv
 * @returns {Array<{number, category, question, tags, seeAlso, connections, outsideWorks}>}
 */
export function parsePromptDeck(csvText) {
  const rows = parseCsv(csvText);
  if (rows.length === 0) {
    throw new PromptDeckError('faq-chart.csv is empty.');
  }

  const [headerRow, ...dataRows] = rows;
  const missing = REQUIRED_HEADERS.filter((h) => !headerRow.includes(h));
  if (missing.length > 0) {
    throw new PromptDeckError(`faq-chart.csv is missing expected column(s): ${missing.join(', ')}.`);
  }

  const col = Object.fromEntries(REQUIRED_HEADERS.map((h) => [h, headerRow.indexOf(h)]));

  const prompts = dataRows
    .filter((cells) => cells.length > 1 && cells[col['#']] !== '' && cells[col['Question / Topic']]?.trim())
    .map((cells) => ({
      number: Number(cells[col['#']]),
      category: cells[col['Category']] || '',
      question: cells[col['Question / Topic']],
      tags: splitList(cells[col['Keywords / Tags']]),
      seeAlso: parseSeeAlso(cells[col['References to Other Questions']]),
      connections: cells[col['Explanation of Connections']] || '',
      outsideWorks: cells[col['References to Outside Works / Authors']] || '',
    }));

  if (prompts.length === 0) {
    throw new PromptDeckError('faq-chart.csv has no usable rows.');
  }

  return prompts;
}

/** Fetches faq-chart.csv from the content repo and parses it. */
export async function fetchPromptDeck() {
  const file = await getFile(REPO, config.PROMPT_DECK_PATH);
  if (!file) {
    throw new PromptDeckError(`${config.PROMPT_DECK_PATH} wasn't found in ${REPO}.`);
  }
  return parsePromptDeck(file.content);
}
