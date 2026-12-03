import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLinksRouter } from './routes/links.js';
import { LinkStore } from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Create and configure the Express application.
 * @param {LinkStore} store
 */
export function createApp(store) {
  const app = express();

  app.set('trust proxy', true);
  app.use(express.json());
  app.use('/vendor/gsap', express.static(path.join(ROOT_DIR, 'node_modules', 'gsap', 'dist')));
  app.use(express.static(path.join(ROOT_DIR, 'public')));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', createLinksRouter(store));

  // Redirect short code to original URL and increment click count
  app.get('/:code', async (req, res, next) => {
    try {
      const { code } = req.params;
      const record = store.getByCode(code);
      if (!record) {
        return res.status(404).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>404 — SHRINKR</title>
  <link rel="icon" type="image/png" href="/logo.png" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <main class="container not-found">
    <div class="card">
      <img src="/logo.png" alt="SHRINKR." class="brand-logo" style="margin: 0 auto 1.25rem;" />
      <h1>404 — Link Not Found</h1>
      <p>No shortened URL exists for <code>/${code.replace(/[<>&"']/g, '')}</code>.</p>
      <a class="btn-shimmer" style="display:inline-flex;align-items:center;text-decoration:none;margin-top:0.5rem;" href="/">Back to SHRINKR</a>
    </div>
  </main>
</body>
</html>`);
      }

      await store.incrementClick(code);
      return res.redirect(302, record.originalUrl);
    } catch (err) {
      return next(err);
    }
  });

  // Fallback JSON error handler
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  const PORT = Number(process.env.PORT) || 3000;
  const DATA_FILE = process.env.DATA_FILE || path.join(ROOT_DIR, 'data', 'links.json');

  const store = new LinkStore(DATA_FILE);
  await store.init();

  const app = createApp(store);
  app.listen(PORT, () => {
    console.log(`SHRINKR running at http://localhost:${PORT}`);
  });
}
