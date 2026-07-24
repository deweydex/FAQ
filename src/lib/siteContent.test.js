import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import { getSiteContent, saveSiteContent } from './siteContent.js';

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function b64(s) {
  return Buffer.from(s, 'utf-8').toString('base64');
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('getSiteContent', () => {
  it('returns the body and sha when the file exists', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { path: 'site-content/home-intro.md', sha: 'intro-sha', content: b64('Hello.') })
    );
    const result = await getSiteContent('homeIntro');
    expect(result).toEqual({ body: 'Hello.', sha: 'intro-sha' });
  });

  it('returns an empty body and null sha when the file does not exist yet', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(404, {}));
    const result = await getSiteContent('contact');
    expect(result).toEqual({ body: '', sha: null });
  });
});

describe('saveSiteContent', () => {
  it('creates the file (no sha) when it did not exist yet', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(201, { content: { sha: 'new-sha' } }));
    const sha = await saveSiteContent('homeIntro', 'Some intro text.', null);
    expect(sha).toBe('new-sha');
    const call = global.fetch.mock.calls[0];
    expect(call[0]).toContain(encodeURIComponent('site-content/home-intro.md'));
    expect(call[1].method).toBe('PUT');
    expect(JSON.parse(call[1].body).sha).toBeUndefined();
  });

  it('updates with the given sha when the file already exists', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { content: { sha: 'updated-sha' } }));
    const sha = await saveSiteContent('contact', 'New contact text.', 'old-sha');
    expect(sha).toBe('updated-sha');
    const call = global.fetch.mock.calls[0];
    expect(call[0]).toContain(encodeURIComponent('site-content/contact.md'));
    expect(JSON.parse(call[1].body).sha).toBe('old-sha');
  });
});
