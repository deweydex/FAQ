import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import { publishPiece, unpublishPiece } from './publish.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

const CSV = [
  '#,Category,Question / Topic,Keywords / Tags,References to Other Questions,Explanation of Connections,References to Outside Works / Authors',
  '24,Assessment,On curves,grading,#121,,',
].join('\n');

function b64(s) {
  return Buffer.from(s, 'utf-8').toString('base64');
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('publishPiece', () => {
  it('writes posts/<slug>.md to the public repo and flips private status + published_path', async () => {
    const piece = {
      path: 'content/on-curves.md',
      sha: 'private-sha',
      data: { title: 'On curves', status: 'draft', prompt: 24, tags: ['grading'], created: 'c', updated: 'u' },
      body: 'the body',
    };

    global.fetch = vi
      .fn()
      // fetchPromptDeck -> getFile(writing-content, faq-chart.csv)
      .mockResolvedValueOnce(jsonResponse(200, { path: 'faq-chart.csv', sha: 'csv-sha', content: b64(CSV) }))
      // getFile(FAQ, posts/on-curves.md) -> doesn't exist yet
      .mockResolvedValueOnce(jsonResponse(404, {}))
      // createFile(FAQ, posts/on-curves.md)
      .mockResolvedValueOnce(jsonResponse(201, { content: { sha: 'public-sha' } }))
      // savePiece -> updateFile(writing-content, content/on-curves.md)
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'private-sha-2' } }));

    const updated = await publishPiece(piece);

    expect(updated.data.status).toBe('published');
    expect(updated.data.published_path).toBe('on-curves');

    const createCall = global.fetch.mock.calls[2];
    expect(createCall[0]).toContain(encodeURIComponent('posts/on-curves.md'));
    const publicBody = JSON.parse(createCall[1].body);
    const publicContent = Buffer.from(publicBody.content, 'base64').toString('utf-8');
    expect(publicContent).toContain('category: Assessment');
    expect(publicContent).toContain('seeAlso: [121]');
    expect(publicContent).toContain('the body');
  });

  it('reuses published_path on a re-publish rather than deriving a new slug', async () => {
    const piece = {
      path: 'content/on-curves.md',
      sha: 'private-sha',
      data: { title: 'A new title', status: 'published', published_path: 'on-curves', tags: [], created: 'c', updated: 'u' },
      body: 'body',
    };

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { path: 'posts/on-curves.md', sha: 'existing-public-sha', content: b64('x') }))
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'public-sha-2' } }))
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'private-sha-2' } }));

    const updated = await publishPiece(piece);
    expect(updated.data.published_path).toBe('on-curves');

    const updateCall = global.fetch.mock.calls[1];
    expect(updateCall[0]).toContain(encodeURIComponent('posts/on-curves.md'));
    expect(JSON.parse(updateCall[1].body).sha).toBe('existing-public-sha');
  });
});

describe('unpublishPiece', () => {
  it('deletes the public copy and flips status back to draft, keeping published_path', async () => {
    const piece = {
      path: 'content/on-curves.md',
      sha: 'private-sha',
      data: { title: 'On curves', status: 'published', published_path: 'on-curves', tags: [], created: 'c', updated: 'u' },
      body: 'body',
    };

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { path: 'posts/on-curves.md', sha: 'public-sha', content: b64('x') }))
      .mockResolvedValueOnce(jsonResponse(200, {})) // deleteFile
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'private-sha-2' } })); // savePiece

    const updated = await unpublishPiece(piece);
    expect(updated.data.status).toBe('draft');
    expect(updated.data.published_path).toBe('on-curves');

    const deleteCall = global.fetch.mock.calls[1];
    expect(deleteCall[1].method).toBe('DELETE');
  });

  it('still flips status back to draft even if the public copy is already gone', async () => {
    const piece = {
      path: 'content/on-curves.md',
      sha: 'private-sha',
      data: { title: 'On curves', status: 'published', published_path: 'on-curves', tags: [], created: 'c', updated: 'u' },
      body: 'body',
    };

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(404, {})) // getFile: already gone
      .mockResolvedValueOnce(jsonResponse(200, { content: { sha: 'private-sha-2' } })); // savePiece

    const updated = await unpublishPiece(piece);
    expect(updated.data.status).toBe('draft');
    expect(global.fetch).toHaveBeenCalledTimes(2); // no DELETE call attempted
  });
});
