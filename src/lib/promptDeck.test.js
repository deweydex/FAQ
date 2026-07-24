import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import {
  parsePromptDeck,
  serializePromptDeck,
  addPrompt,
  updatePrompt,
  PromptDeckError,
} from './promptDeck.js';
import { ConflictError } from './github.js';

function jsonResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function fileResponse(content, sha) {
  const b64 = Buffer.from(content, 'utf-8').toString('base64');
  return jsonResponse(200, { path: 'faq-chart.jsonl', sha, content: b64 });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

const LINE1 = JSON.stringify({ number: 1, category: 'Practical', question: 'Can I submit late?', tags: ['late work', 'deadlines'] });
const LINE2 = JSON.stringify({ number: 2, category: 'Practical', question: 'What about extensions?', seeAlso: [1], connections: '1 covers the base case.' });

describe('parsePromptDeck', () => {
  it('parses one JSON object per line', () => {
    const prompts = parsePromptDeck([LINE1, LINE2].join('\n'));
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

  it('ignores blank lines', () => {
    const prompts = parsePromptDeck([LINE1, '', '  ', LINE2].join('\n'));
    expect(prompts).toHaveLength(2);
  });

  it('throws PromptDeckError with the offending line number on invalid JSON', () => {
    expect(() => parsePromptDeck([LINE1, 'not json'].join('\n'))).toThrow(/line 2/);
  });

  it('throws PromptDeckError when a required field is missing', () => {
    const bad = JSON.stringify({ number: 1, question: 'no category' });
    expect(() => parsePromptDeck(bad)).toThrow(PromptDeckError);
  });

  it('throws PromptDeckError on an empty file rather than returning an empty deck', () => {
    expect(() => parsePromptDeck('')).toThrow(PromptDeckError);
    expect(() => parsePromptDeck('   \n  ')).toThrow(PromptDeckError);
  });
});

describe('serializePromptDeck', () => {
  it('round-trips through parsePromptDeck', () => {
    const prompts = parsePromptDeck([LINE1, LINE2].join('\n'));
    const reparsed = parsePromptDeck(serializePromptDeck(prompts));
    expect(reparsed).toEqual(prompts);
  });

  it('sorts by number regardless of input order', () => {
    const prompts = parsePromptDeck([LINE2, LINE1].join('\n'));
    const text = serializePromptDeck(prompts);
    expect(text.split('\n')[0]).toContain('"number":1');
  });
});

describe('addPrompt', () => {
  it('numbers the new prompt one past the current max and appends it', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(fileResponse([LINE1, LINE2].join('\n'), 'deck-sha'))
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'new-deck-sha' } }));

    const created = await addPrompt({ category: 'New', question: 'A brand new prompt' });
    expect(created.number).toBe(3);
    expect(created.question).toBe('A brand new prompt');

    const putCall = global.fetch.mock.calls[1];
    const body = JSON.parse(putCall[1].body);
    const written = Buffer.from(body.content, 'base64').toString('utf-8');
    expect(written).toContain('"number":3');
    expect(body.sha).toBe('deck-sha');
  });

  it('rejects an empty question without writing anything', async () => {
    global.fetch = vi.fn();
    await expect(addPrompt({ category: 'X', question: '   ' })).rejects.toThrow(PromptDeckError);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('surfaces a ConflictError if the deck changed since it was read', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(fileResponse([LINE1].join('\n'), 'stale-sha'))
      .mockResolvedValueOnce(jsonResponse(409, { message: 'conflict' }))
      .mockResolvedValueOnce(fileResponse([LINE1, LINE2].join('\n'), 'current-sha'));

    await expect(addPrompt({ category: 'New', question: 'Q' })).rejects.toBeInstanceOf(ConflictError);
  });
});

describe('updatePrompt', () => {
  it('replaces the matching line, leaving number and other prompts untouched', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(fileResponse([LINE1, LINE2].join('\n'), 'deck-sha'))
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'new-deck-sha' } }));

    const updated = await updatePrompt(1, { question: 'Can I submit late, revised?' });
    expect(updated.number).toBe(1);
    expect(updated.question).toBe('Can I submit late, revised?');

    const putCall = global.fetch.mock.calls[1];
    const body = JSON.parse(putCall[1].body);
    const written = Buffer.from(body.content, 'base64').toString('utf-8');
    expect(written).toContain('Can I submit late, revised?');
    expect(written).toContain('What about extensions?'); // prompt #2 untouched
  });

  it('throws PromptDeckError for a prompt number that does not exist', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(fileResponse([LINE1].join('\n'), 'deck-sha'));
    await expect(updatePrompt(999, { question: 'x' })).rejects.toThrow(PromptDeckError);
  });
});
