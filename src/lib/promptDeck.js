import { config } from '../config.js';
import { getFile, updateFile } from './github.js';

const REPO = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;

// Parses faq-chart.jsonl: one JSON object per line, one line per prompt.
// Originally .xlsx (SheetJS), then .csv (Josh's call — see DECISIONS.md),
// now JSONL (also Josh's call, once in-app add/edit of prompts was wanted):
// a single-line append or in-place line replacement needs no whole-file
// re-escaping the way a CSV row or a single big JSON array would, and each
// prompt is addressable by its own keys rather than column position — the
// "dictionary-like" shape asked for. Still fully git-diffable: one line
// changes, one line shows in the diff. Thrown errors are meant to surface
// as a visible error state in the UI — never silently fall back to an
// empty deck.

export class PromptDeckError extends Error {}

const REQUIRED_FIELDS = ['number', 'category', 'question'];

function parseLine(line, lineNumber) {
  let obj;
  try {
    obj = JSON.parse(line);
  } catch {
    throw new PromptDeckError(`${config.PROMPT_DECK_PATH} line ${lineNumber} isn't valid JSON.`);
  }
  const missing = REQUIRED_FIELDS.filter((f) => obj[f] === undefined || obj[f] === null || obj[f] === '');
  if (missing.length > 0) {
    throw new PromptDeckError(
      `${config.PROMPT_DECK_PATH} line ${lineNumber} is missing ${missing.join(', ')}.`
    );
  }
  return {
    number: Number(obj.number),
    category: String(obj.category),
    question: String(obj.question),
    tags: Array.isArray(obj.tags) ? obj.tags.map(String) : [],
    seeAlso: Array.isArray(obj.seeAlso) ? obj.seeAlso.map(Number).filter((n) => !Number.isNaN(n)) : [],
    connections: obj.connections ? String(obj.connections) : '',
    outsideWorks: obj.outsideWorks ? String(obj.outsideWorks) : '',
  };
}

/**
 * @param {string} jsonlText the decoded (UTF-8) contents of faq-chart.jsonl
 * @returns {Array<{number, category, question, tags, seeAlso, connections, outsideWorks}>}
 */
export function parsePromptDeck(jsonlText) {
  const lines = jsonlText.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) {
    throw new PromptDeckError(`${config.PROMPT_DECK_PATH} is empty.`);
  }
  return lines.map((line, i) => parseLine(line, i + 1));
}

/** Inverse of parsePromptDeck — sorted by number so the file reads like an
 * ordered dictionary as prompts are added out of order over time, and each
 * line carries exactly the fields parsePromptDeck round-trips. */
export function serializePromptDeck(prompts) {
  const lines = [...prompts]
    .sort((a, b) => a.number - b.number)
    .map((p) =>
      JSON.stringify({
        number: p.number,
        category: p.category,
        question: p.question,
        tags: p.tags || [],
        seeAlso: p.seeAlso || [],
        connections: p.connections || '',
        outsideWorks: p.outsideWorks || '',
      })
    );
  return `${lines.join('\n')}\n`;
}

/** Fetches faq-chart.jsonl from the content repo and parses it. */
export async function fetchPromptDeck() {
  const file = await getFile(REPO, config.PROMPT_DECK_PATH);
  if (!file) {
    throw new PromptDeckError(`${config.PROMPT_DECK_PATH} wasn't found in ${REPO}.`);
  }
  return parsePromptDeck(file.content);
}

function nextPromptNumber(prompts) {
  return prompts.reduce((max, p) => Math.max(max, p.number), 0) + 1;
}

/**
 * Appends a new prompt to the deck — the "none of these, let's make a new
 * prompt" escape valve from Session's picking screen. Numbers itself (max
 * existing + 1) so the caller never has to know or guess the next id.
 */
export async function addPrompt({ category, question, tags = [], seeAlso = [], connections = '', outsideWorks = '' }) {
  if (!question || !question.trim()) {
    throw new PromptDeckError('A prompt needs a question.');
  }
  const file = await getFile(REPO, config.PROMPT_DECK_PATH);
  if (!file) throw new PromptDeckError(`${config.PROMPT_DECK_PATH} wasn't found in ${REPO}.`);
  const prompts = parsePromptDeck(file.content);
  const newPrompt = {
    number: nextPromptNumber(prompts),
    category: category || '',
    question: question.trim(),
    tags,
    seeAlso,
    connections,
    outsideWorks,
  };
  const text = serializePromptDeck([...prompts, newPrompt]);
  await updateFile(REPO, config.PROMPT_DECK_PATH, text, `prompt deck: add #${newPrompt.number} "${newPrompt.question}"`, file.sha);
  return newPrompt;
}

/** Edits an existing prompt in place — number is immutable (it's how
 * pieces and see-also references point at a prompt), everything else in
 * `patch` overwrites the current value. */
export async function updatePrompt(number, patch) {
  const file = await getFile(REPO, config.PROMPT_DECK_PATH);
  if (!file) throw new PromptDeckError(`${config.PROMPT_DECK_PATH} wasn't found in ${REPO}.`);
  const prompts = parsePromptDeck(file.content);
  const idx = prompts.findIndex((p) => p.number === number);
  if (idx === -1) throw new PromptDeckError(`Prompt #${number} wasn't found in the deck.`);
  const updated = { ...prompts[idx], ...patch, number };
  if (!updated.question || !updated.question.trim()) {
    throw new PromptDeckError('A prompt needs a question.');
  }
  const next = [...prompts];
  next[idx] = updated;
  const text = serializePromptDeck(next);
  await updateFile(REPO, config.PROMPT_DECK_PATH, text, `prompt deck: edit #${number} "${updated.question}"`, file.sha);
  return updated;
}
