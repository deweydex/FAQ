import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import { duplicatePiece } from './pieces.js';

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
