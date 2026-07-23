// Parses and serializes the frontmatter schema from writing-app-plan.md:
//
//   ---
//   title: "On why I don't grade on a curve"
//   status: draft          # draft | published
//   prompt: 24              # row # in faq-chart.xlsx, if started from a prompt
//   tags: [grading curve, fairness]
//   created: 2026-07-23T10:14:00Z
//   updated: 2026-07-23T10:52:00Z
//   ---
//
// This is a small hand-rolled reader/writer for that fixed shape, not a
// general YAML parser. The schema has five known keys plus room for future
// ones (e.g. a published path added in Phase 4), and full YAML brings edge
// cases (block scalars, anchors, nested maps) this app never needs. See
// DECISIONS.md for the tradeoff against pulling in gray-matter + js-yaml.

const DELIM = '---';

function stripQuotes(raw) {
  const s = raw.trim();
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    return s.slice(1, -1).replace(/\\"/g, '"');
  }
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function parseScalar(raw) {
  const s = raw.trim();
  if (s === '') return '';
  if (/^-?\d+$/.test(s)) return parseInt(s, 10);
  if (/^-?\d+\.\d+$/.test(s)) return parseFloat(s);
  return stripQuotes(s);
}

function parseArray(raw) {
  const inner = raw.trim().replace(/^\[/, '').replace(/\]$/, '');
  if (inner.trim() === '') return [];
  return inner.split(',').map((item) => stripQuotes(item.trim()));
}

function stripComment(line) {
  // Only strip a trailing " # comment" when it isn't inside quotes or brackets.
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '[' && !inSingle && !inDouble) depth += 1;
    else if (ch === ']' && !inSingle && !inDouble) depth -= 1;
    else if (ch === '#' && !inSingle && !inDouble && depth === 0) {
      return line.slice(0, i);
    }
  }
  return line;
}

/**
 * @param {string} raw full file contents
 * @returns {{ data: Record<string, any>, body: string }}
 */
export function parseFrontmatter(raw) {
  const text = raw.replace(/\r\n/g, '\n');
  const lines = text.split('\n');

  if (lines[0]?.trim() !== DELIM) {
    // No frontmatter block: treat the whole file as body with empty data.
    return { data: {}, body: text };
  }

  let end = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === DELIM) {
      end = i;
      break;
    }
  }
  if (end === -1) {
    // Unterminated block — be defensive rather than throwing on a bad file.
    return { data: {}, body: text };
  }

  const data = {};
  for (const rawLine of lines.slice(1, end)) {
    const line = stripComment(rawLine);
    if (line.trim() === '') continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    if (value.startsWith('[')) {
      data[key] = parseArray(value);
    } else {
      data[key] = parseScalar(value);
    }
  }

  const body = lines.slice(end + 1).join('\n').replace(/^\n+/, '');
  return { data, body };
}

function needsQuoting(str) {
  return /[:#\[\]{}"'|>*&!%@`\n]/.test(str) || str.trim() !== str || str === '';
}

function quoteScalar(str) {
  if (!needsQuoting(str)) return str;
  return `"${String(str).replace(/"/g, '\\"')}"`;
}

function serializeArray(arr) {
  const items = (arr || []).map((item) => {
    const s = String(item);
    return /[,\[\]"']/.test(s) ? quoteScalar(s) : s;
  });
  return `[${items.join(', ')}]`;
}

// Keys in the order the plan's example shows them. Anything else in `data`
// (e.g. a `published_path` added later) is appended after, in insertion order.
const KEY_ORDER = ['title', 'status', 'prompt', 'tags', 'created', 'updated'];

/**
 * @param {Record<string, any>} data
 * @param {string} body
 * @returns {string} full file contents
 */
export function stringifyFrontmatter(data, body) {
  const keys = [...KEY_ORDER.filter((k) => data[k] !== undefined), ...Object.keys(data).filter((k) => !KEY_ORDER.includes(k))];

  const lines = keys.map((key) => {
    const value = data[key];
    if (Array.isArray(value)) return `${key}: ${serializeArray(value)}`;
    if (typeof value === 'number') return `${key}: ${value}`;
    return `${key}: ${quoteScalar(String(value))}`;
  });

  const trimmedBody = (body || '').replace(/^\n+/, '');
  return `${DELIM}\n${lines.join('\n')}\n${DELIM}\n${trimmedBody}`;
}
