import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/server.js';
import { LinkStore } from '../src/store.js';
import { UserStore } from '../src/userStore.js';

/**
 * Lightweight in-memory MongoDB Collection shim for isolated integration tests.
 */
function createInMemoryCollection(uniqueField) {
  const docs = [];

  function matches(doc, query) {
    return Object.entries(query).every(([k, v]) => {
      if (v && typeof v === 'object' && typeof v.equals === 'function') {
        return doc[k]?.toString() === v.toString();
      }
      return doc[k] === v;
    });
  }

  return {
    async findOne(query) {
      return docs.find((d) => matches(d, query)) ?? null;
    },
    async insertOne(doc) {
      if (uniqueField && docs.some((d) => d[uniqueField] === doc[uniqueField])) {
        const err = new Error('Duplicate key');
        err.code = 11000;
        throw err;
      }
      docs.push({ ...doc });
      return { insertedId: doc._id };
    },
    find(query) {
      let filtered = docs.filter((d) => matches(d, query));
      return {
        sort(spec) {
          const [[field, dir]] = Object.entries(spec);
          filtered = [...filtered].sort((a, b) => {
            const av = a[field] instanceof Date ? a[field].getTime() : a[field];
            const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
            return dir < 0 ? bv - av : av - bv;
          });
          return this;
        },
        async toArray() {
          return filtered;
        },
      };
    },
    async findOneAndUpdate(query, update) {
      const doc = docs.find((d) => matches(d, query));
      if (!doc) return null;
      if (update.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          doc[k] = (doc[k] ?? 0) + delta;
        }
      }
      if (update.$set) {
        Object.assign(doc, update.$set);
      }
      return { ...doc };
    },
    async deleteOne(query) {
      const idx = docs.findIndex((d) => matches(d, query));
      if (idx === -1) return { deletedCount: 0 };
      docs.splice(idx, 1);
      return { deletedCount: 1 };
    },
  };
}

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  return setCookie.split(';')[0];
}

describe('SHRINKR Auth, MongoDB Stores, Expiry & Redirects', () => {
  let server;
  let baseUrl;
  let userACookie;
  let userBCookie;
  let linksCol;

  before(async () => {
    linksCol = createInMemoryCollection('code');
    const usersCol = createInMemoryCollection('email');
    const store = new LinkStore(linksCol);
    const userStore = new UserStore(usersCol);

    const app = createApp(store, userStore, 'test-secret-key-at-least-32-chars-long');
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
  });

  it('requires authentication to shorten or list links', async () => {
    const listRes = await fetch(`${baseUrl}/api/links`);
    assert.equal(listRes.status, 401);

    const shortenRes = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    assert.equal(shortenRes.status, 401);
  });

  it('signs up and logs in users with signed HttpOnly cookies', async () => {
    const signupA = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(signupA.status, 201);
    userACookie = extractCookie(signupA);

    const weakPw = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weak User',
        email: 'weak@example.com',
        password: 'weakpassword',
      }),
    });
    assert.equal(weakPw.status, 400);

    const dupEmail = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Alice 2',
        email: 'alice@example.com',
        password: 'Password123!',
      }),
    });
    assert.equal(dupEmail.status, 409);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'wrong-password' }),
    });
    assert.equal(badLogin.status, 401);

    const signupB = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'Password456!',
      }),
    });
    assert.equal(signupB.status, 201);
    userBCookie = extractCookie(signupB);
  });

  it('shortens a valid URL with a generated code and isolates per user', async () => {
    const res = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ url: 'https://example.com/very/long/path?a=1&b=2' }),
    });

    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.code.length, 6);
    assert.equal(data.originalUrl, 'https://example.com/very/long/path?a=1&b=2');
    assert.equal(data.clicks, 0);
    assert.equal(data.expiresAt, null);
    assert.equal(data.shortUrl, `${baseUrl}/${data.code}`);

    const listA = await fetch(`${baseUrl}/api/links`, { headers: { Cookie: userACookie } });
    const dataA = await listA.json();
    assert.equal(dataA.links.length, 1);

    const listB = await fetch(`${baseUrl}/api/links`, { headers: { Cookie: userBCookie } });
    const dataB = await listB.json();
    assert.equal(dataB.links.length, 0);
  });

  it('supports custom short codes and rejects duplicates', async () => {
    const first = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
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
      headers: {
        'Content-Type': 'application/json',
        Cookie: userBCookie,
      },
      body: JSON.stringify({
        url: 'https://expressjs.com/',
        customCode: 'node-home',
      }),
    });
    assert.equal(duplicate.status, 409);
  });

  it('supports link expiration and returns 410 Gone for expired links', async () => {
    const res = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({
        url: 'https://example.com/temp',
        customCode: 'temp-link',
        expiresIn: '1h',
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.ok(data.expiresAt);

    // Force expiration in the past
    const doc = await linksCol.findOne({ code: 'temp-link' });
    await linksCol.findOneAndUpdate(
      { code: doc.code },
      { $set: { expiresAt: new Date(Date.now() - 5000) } }
    );

    const expiredRes = await fetch(`${baseUrl}/temp-link`, { redirect: 'manual' });
    assert.equal(expiredRes.status, 410);
  });

  it('rejects invalid URLs and reserved or malformed custom codes', async () => {
    const badUrl = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ url: 'not-a-valid-url' }),
    });
    assert.equal(badUrl.status, 400);

    const badCode = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
      body: JSON.stringify({ url: 'https://example.com', customCode: 'login' }),
    });
    assert.equal(badCode.status, 400);
  });

  it('redirects short links publicly with 302 and increments click count', async () => {
    const createRes = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
      },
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

    const listRes = await fetch(`${baseUrl}/api/links`, {
      headers: { Cookie: userACookie },
    });
    assert.equal(listRes.status, 200);
    const { links } = await listRes.json();
    const mdn = links.find((l) => l.code === 'mdn-docs');
    assert.ok(mdn);
    assert.equal(mdn.clicks, 1);
    assert.ok(mdn.lastClickedAt);
  });

  it('prevents cross-user deletion and deletes owned links cleanly', async () => {
    const forbidden = await fetch(`${baseUrl}/api/links/mdn-docs`, {
      method: 'DELETE',
      headers: { Cookie: userBCookie },
    });
    assert.equal(forbidden.status, 403);

    const missing = await fetch(`${baseUrl}/does-not-exist`, { redirect: 'manual' });
    assert.equal(missing.status, 404);

    const del = await fetch(`${baseUrl}/api/links/mdn-docs`, {
      method: 'DELETE',
      headers: { Cookie: userACookie },
    });
    assert.equal(del.status, 204);

    const afterDelete = await fetch(`${baseUrl}/mdn-docs`, { redirect: 'manual' });
    assert.equal(afterDelete.status, 404);
  });

  it('blocks private/loopback/credential URLs, cross-origin CSRF, and brute-force logins', async () => {
    // 1. Security headers & hidden X-Powered-By
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(healthRes.headers.get('content-security-policy'));

    // 2. Private, loopback, metadata & credential URLs blocked
    for (const unsafeUrl of [
      'http://localhost:3000/secret',
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data/',
      'https://user:pass@example.com/',
    ]) {
      const res = await fetch(`${baseUrl}/api/shorten`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userACookie,
        },
        body: JSON.stringify({ url: unsafeUrl }),
      });
      assert.equal(res.status, 400, `Expected 400 for ${unsafeUrl}`);
    }

    // 3. Cross-origin CSRF blocked
    const csrfRes = await fetch(`${baseUrl}/api/shorten`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: userACookie,
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ url: 'https://example.com' }),
    });
    assert.equal(csrfRes.status, 403);

    // 4. Login brute-force lockout after 5 failed attempts
    for (let i = 0; i < 5; i++) {
      const fail = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'lockout@example.com', password: 'wrong-password' }),
      });
      assert.equal(fail.status, 401);
    }
    const locked = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'lockout@example.com', password: 'wrong-password' }),
    });
    assert.equal(locked.status, 429);
    assert.ok(locked.headers.get('retry-after'));
  });
});
