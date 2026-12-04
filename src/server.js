import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachUser, loadSessionSecret, verifySameOrigin } from './auth.js';
import { connectMongo } from './db.js';
import { createAuthRouter } from './routes/auth.js';
import { createLinksRouter } from './routes/links.js';
import { LinkStore } from './store.js';
import { UserStore } from './userStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please slow down.' });
    }

    entry.count += 1;
    return next();
  };
}

function renderStatusPage({ title, heading, message }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <link rel="icon" type="image/png" href="/logo.png" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <main class="container not-found">
    <div class="card">
      <img src="/logo.png" alt="SHRINKR." class="brand-logo" style="margin: 0 auto 1.25rem;" />
      <h1>${heading}</h1>
      <p>${message}</p>
      <a class="btn-circle-pill" style="margin-top:0.75rem;text-decoration:none;" href="/">
        <span class="btn-cp-bg" aria-hidden="true"></span>
        <span class="btn-cp-label">Back to SHRINKR</span>
        <span class="btn-cp-circle" aria-hidden="true">&rarr;</span>
      </a>
    </div>
  </main>
</body>
</html>`;
}

/**
 * Create and configure the Express application.
 * @param {LinkStore} store
 * @param {UserStore} userStore
 * @param {string} sessionSecret
 */
export function createApp(store, userStore, sessionSecret) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' https://images.unsplash.com data:",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
    );
    next();
  });

  app.use(express.json({ limit: '16kb' }));
  app.use('/vendor/gsap', express.static(path.join(ROOT_DIR, 'node_modules', 'gsap', 'dist')));
  app.use(express.static(path.join(ROOT_DIR, 'public')));
  app.use('/api', verifySameOrigin);
  app.use(attachUser(userStore, sessionSecret));

  app.get('/login', (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'public', 'login.html'));
  });

  app.get('/signup', (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'public', 'signup.html'));
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', database: 'mongodb' });
  });

  const authLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
  const shortenLimiter = createRateLimiter({ windowMs: 60_000, max: 60 });

  app.use('/api/auth', authLimiter, createAuthRouter(userStore, sessionSecret));
  app.use('/api/shorten', shortenLimiter);
  app.use('/api', createLinksRouter(store));

  // Redirect short code to original URL and increment click count
  app.get('/:code', async (req, res, next) => {
    try {
      const { code } = req.params;
      const record = await store.getByCode(code);
      if (!record) {
        return res.status(404).sendFile(path.join(ROOT_DIR, 'public', '404.html'));
      }

      if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
        return res.status(410).send(
          renderStatusPage({
            title: '410 — Link Expired — SHRINKR',
            heading: '410 — Link Expired',
            message: `The shortened URL <code>/${code.replace(/[<>&"']/g, '')}</code> has expired.`,
          })
        );
      }

      await store.incrementClick(code);
      res.setHeader('Referrer-Policy', 'no-referrer');
      return res.redirect(302, record.originalUrl);
    } catch (err) {
      return next(err);
    }
  });

  // Catch-all 404 for unknown multi-segment routes
  app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    return res.status(404).sendFile(path.join(ROOT_DIR, 'public', '404.html'));
  });

  // Fallback error handler (JSON for /api/*, 500.html for browser routes)
  app.use((err, req, res, _next) => {
    console.error(err);
    if (req.path.startsWith('/api/')) {
      return res.status(500).json({ error: 'Internal server error' });
    }
    return res.status(500).sendFile(path.join(ROOT_DIR, 'public', '500.html'));
  });

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  try {
    process.loadEnvFile?.();
  } catch {
    // .env is optional if env vars are provided directly
  }

  const PORT = Number(process.env.PORT) || 3000;
  const MONGODB_URI = process.env.MONGODB_URI;
  const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || 'shrinkr';
  const SECRET_FILE = path.join(ROOT_DIR, 'data', '.secret');

  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
    console.warn('Warning: Set SESSION_SECRET (32+ chars) in production so sessions persist across restarts.');
  }

  const [{ client, usersCol, linksCol }, sessionSecret] = await Promise.all([
    connectMongo(MONGODB_URI, MONGODB_DB_NAME),
    loadSessionSecret(SECRET_FILE),
  ]);

  const store = new LinkStore(linksCol);
  const userStore = new UserStore(usersCol);

  const app = createApp(store, userStore, sessionSecret);
  const server = app.listen(PORT, () => {
    console.log(`SHRINKR running at http://localhost:${PORT} (MongoDB: ${MONGODB_DB_NAME})`);
  });

  const shutdown = async () => {
    server.close();
    await client.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
