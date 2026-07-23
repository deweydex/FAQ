import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./storage.js', () => ({
  getToken: vi.fn(() => 'fake-token'),
  setTokenExpiry: vi.fn(),
}));

import { getFile, listDir, createFile, updateFile, deleteFile, listCommits, ConflictError, GitHubError } from './github.js';
import * as storage from './storage.js';

function jsonResponse(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('getFile', () => {
  it('decodes base64 content and returns sha/path', async () => {
    const decoded = 'hello world';
    const b64 = Buffer.from(decoded, 'utf-8').toString('base64');
    global.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { path: 'content/x.md', sha: 'abc123', content: b64 })
    );

    const file = await getFile('owner/repo', 'content/x.md');
    expect(file.content).toBe(decoded);
    expect(file.sha).toBe('abc123');
  });

  it('returns null on 404', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(404, {}));
    const file = await getFile('owner/repo', 'content/missing.md');
    expect(file).toBeNull();
  });

  it('captures the token expiration header when present', async () => {
    global.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { path: 'x', sha: '1', content: '' }, {
        'github-authentication-token-expiration': '2027-03-14 00:00:00 UTC',
      })
    );
    await getFile('owner/repo', 'x');
    expect(storage.setTokenExpiry).toHaveBeenCalledWith('2027-03-14 00:00:00 UTC');
  });
});

describe('listDir', () => {
  it('returns [] when the directory does not exist yet', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(404, {}));
    const entries = await listDir('owner/repo', 'content');
    expect(entries).toEqual([]);
  });

  it('returns the array of entries on success', async () => {
    const list = [{ name: 'a.md', path: 'content/a.md', sha: '1', type: 'file' }];
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, list));
    const entries = await listDir('owner/repo', 'content');
    expect(entries).toEqual(list);
  });
});

describe('createFile', () => {
  it('throws a GitHubError on 422 (file already exists)', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(422, { message: 'sha wasn\'t supplied' }));
    await expect(createFile('owner/repo', 'content/x.md', 'body', 'msg')).rejects.toThrow(GitHubError);
  });

  it('resolves with the API result on success', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(201, { content: { sha: 'new-sha' } }));
    const result = await createFile('owner/repo', 'content/x.md', 'body', 'msg');
    expect(result.content.sha).toBe('new-sha');
  });
});

describe('updateFile', () => {
  it('throws ConflictError with the remote copy on 409', async () => {
    const remoteContent = Buffer.from('remote body', 'utf-8').toString('base64');
    global.fetch = vi
      .fn()
      // first call: the update itself, conflicting
      .mockResolvedValueOnce(jsonResponse(409, { message: 'conflict' }))
      // second call: getFile() fetching the current remote copy
      .mockResolvedValueOnce(jsonResponse(200, { path: 'content/x.md', sha: 'remote-sha', content: remoteContent }));

    await expect(updateFile('owner/repo', 'content/x.md', 'my body', 'msg', 'stale-sha')).rejects.toSatisfy((err) => {
      expect(err).toBeInstanceOf(ConflictError);
      expect(err.remote.sha).toBe('remote-sha');
      expect(err.remote.content).toBe('remote body');
      return true;
    });
  });

  it('succeeds when the sha matches', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { content: { sha: 'updated-sha' } }));
    const result = await updateFile('owner/repo', 'content/x.md', 'body', 'msg', 'current-sha');
    expect(result.content.sha).toBe('updated-sha');
  });
});

describe('listCommits', () => {
  it('maps commits to sha/message/date/url, newest first as returned', async () => {
    const commits = [
      {
        sha: 'aaa111',
        commit: { message: 'draft: update piece', author: { date: '2026-07-20T10:00:00Z' } },
        html_url: 'https://github.com/owner/repo/commit/aaa111',
      },
      {
        sha: 'bbb222',
        commit: { message: 'draft: new piece "x"', committer: { date: '2026-07-18T09:00:00Z' } },
        html_url: 'https://github.com/owner/repo/commit/bbb222',
      },
    ];
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, commits));
    const result = await listCommits('owner/repo', 'content/x.md');
    expect(result).toEqual([
      { sha: 'aaa111', message: 'draft: update piece', date: '2026-07-20T10:00:00Z', url: 'https://github.com/owner/repo/commit/aaa111' },
      { sha: 'bbb222', message: 'draft: new piece "x"', date: '2026-07-18T09:00:00Z', url: 'https://github.com/owner/repo/commit/bbb222' },
    ]);
  });

  it('returns [] on 404 rather than throwing', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(404, {}));
    expect(await listCommits('owner/repo', 'content/x.md')).toEqual([]);
  });
});

describe('deleteFile', () => {
  it('throws ConflictError on 409', async () => {
    const remoteContent = Buffer.from('remote body', 'utf-8').toString('base64');
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(409, {}))
      .mockResolvedValueOnce(jsonResponse(200, { path: 'content/x.md', sha: 'remote-sha', content: remoteContent }));

    await expect(deleteFile('owner/repo', 'content/x.md', 'stale-sha', 'msg')).rejects.toBeInstanceOf(ConflictError);
  });

  it('returns true on success', async () => {
    global.fetch = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    const result = await deleteFile('owner/repo', 'content/x.md', 'sha', 'msg');
    expect(result).toBe(true);
  });
});
