import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/server.js';
import { LinkStore } from '../src/store.js';

describe('SHRINKR API & Redirects', () => {
  let tmpDir;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = await mkdtemp(path.join(os.tmpdir(), 'shrinkr-test-'));
    const store = new LinkStore(path.join(tmpDir, 'links.json'));
    await store.init();

    const app = createApp(store);
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(tmpDir, { recursive: true, force: true });
  });

  it('shortens a valid URL with a generated code', async () => {
    const res = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/very/long/path?a=1&b=2' }),
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.code.length, 6);
    assert.equal(data.originalUrl, 'https://example.com/very/long/path?a=1&b=2');
    assert.equal(data.clicks, 0);
    assert.equal(data.shortUrl, `${baseUrl}/${data.code}`);
  });

  it('supports custom short codes and rejects duplicates', async () => {
    const first = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://nodejs.org/en',
        customCode: 'node-home',
      }),
    });
    assert.equal(first.status, 201);
    const firstData = await first.json();
    assert.equal(firstData.code, 'node-home');

    const duplicate = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://expressjs.com/',
        customCode: 'node-home',
      }),
    });
    assert.equal(duplicate.status, 409);
  });

  it('rejects invalid URLs and reserved or malformed custom codes', async () => {
    const badUrl = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'not-a-valid-url' }),
    });
    assert.equal(badUrl.status, 400);

    const badCode = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com', customCode: 'api' }),
    });
    assert.equal(badCode.status, 400);
  });

  it('redirects short links with 302 and increments click count', async () => {
    const createRes = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://developer.mozilla.org/',
        customCode: 'mdn-docs',
      }),
    });
    assert.equal(createRes.status, 201);

    const redirectRes = await fetch(`${baseUrl}/mdn-docs`, {
      redirect: 'manual',
    });
    assert.equal(redirectRes.status, 302);
    assert.equal(redirectRes.headers.get('location'), 'https://developer.mozilla.org/');

    const listRes = await fetch(`${baseUrl}/api/links`);
    assert.equal(listRes.status, 200);
    const { links } = await listRes.json();
    const mdn = links.find((l) => l.code === 'mdn-docs');
    assert.ok(mdn);
    assert.equal(mdn.clicks, 1);
    assert.ok(mdn.lastClickedAt);
  });

  it('returns 404 for unknown codes and deletes links cleanly', async () => {
    const missing = await fetch(`${baseUrl}/does-not-exist`, { redirect: 'manual' });
    assert.equal(missing.status, 404);

    const del = await fetch(`${baseUrl}/api/links/mdn-docs`, { method: 'DELETE' });
    assert.equal(del.status, 204);

    const afterDelete = await fetch(`${baseUrl}/mdn-docs`, { redirect: 'manual' });
    assert.equal(afterDelete.status, 404);
  });
});
