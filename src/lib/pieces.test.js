import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import { duplicatePiece, createPiece } from './pieces.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('duplicatePiece', () => {
  it('creates a new file with a -2 slug, status forced to draft, fresh timestamps', async () => {
    const listing = [{ name: 'on-curves.md', path: 'content/on-curves.md', type: 'file' }];
    global.fetch = vi
      .fn()
      // listDir, to find existing slugs
      .mockResolvedValueOnce(jsonResponse(200, listing))
      // createFile
      .mockResolvedValueOnce(jsonResponse(201, { content: { sha: 'dup-sha' } }));

    const data = {
      title: 'On curves',
      status: 'published',
      tags: ['grading'],
      created: '2026-01-01T00:00:00Z',
      updated: '2026-01-02T00:00:00Z',
    };
    const copy = await duplicatePiece('content/on-curves.md', data, 'the body');

    expect(copy.path).toBe('content/on-curves-2.md');
    expect(copy.sha).toBe('dup-sha');
    expect(copy.data.status).toBe('draft');
    expect(copy.data.title).toBe('On curves');
    expect(copy.data.tags).toEqual(['grading']);
    expect(copy.body).toBe('the body');
    expect(copy.data.created).not.toBe('2026-01-01T00:00:00Z');
    expect(copy.data.updated).toBe(copy.data.created);

    const createCall = global.fetch.mock.calls[1];
    expect(createCall[0]).toContain(encodeURIComponent('content/on-curves-2.md'));
  });
});

describe('createPiece', () => {
  it('records promptNumber in frontmatter and uses the session commit message', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, [])) // listDir
      .mockResolvedValueOnce(jsonResponse(201, { content: { sha: 'new-sha' } })); // createFile

    const piece = await createPiece('On grading curves', { promptNumber: 24 });

    expect(piece.data.prompt).toBe(24);
    const createCall = global.fetch.mock.calls[1];
    const body = JSON.parse(createCall[1].body);
    expect(body.message).toBe('draft: On grading curves (session, prompt #24)');
  });

  it('omits prompt entirely when not started from one', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, []))
      .mockResolvedValueOnce(jsonResponse(201, { content: { sha: 'new-sha' } }));

    const piece = await createPiece('Just an idea');
    expect(piece.data.prompt).toBeUndefined();
  });
});
