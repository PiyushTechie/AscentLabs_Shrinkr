import { Router } from 'express';
import { generateShortCode, validateCustomCode, validateUrl } from '../utils.js';

/**
 * Create API router for shortening, listing, and deleting links.
 * @param {import('../store.js').LinkStore} store
 */
export function createLinksRouter(store) {
  const router = Router();

  const buildShortUrl = (req, code) => `${req.protocol}://${req.get('host')}/${code}`;

  router.get('/links', (req, res) => {
    const links = store.getAll().map((link) => ({
      ...link,
      shortUrl: buildShortUrl(req, link.code),
    }));
    res.json({ links });
  });

  router.post('/shorten', async (req, res, next) => {
    try {
      const { url, customCode } = req.body ?? {};

      const urlCheck = validateUrl(url);
      if (!urlCheck.valid) {
        return res.status(400).json({ error: urlCheck.error });
      }

      let code;
      if (typeof customCode === 'string' && customCode.trim() !== '') {
        const codeCheck = validateCustomCode(customCode);
        if (!codeCheck.valid) {
          return res.status(400).json({ error: codeCheck.error });
        }
        if (store.getByCode(codeCheck.code)) {
          return res.status(409).json({
            error: `Custom code "${codeCheck.code}" is already taken.`,
          });
        }
        code = codeCheck.code;
      } else {
        // Retry on rare collision
        for (let attempt = 0; attempt < 10; attempt++) {
          const candidate = generateShortCode(6);
          if (!store.getByCode(candidate)) {
            code = candidate;
            break;
          }
        }
        if (!code) {
          return res.status(500).json({ error: 'Failed to generate a unique short code.' });
        }
      }

      const record = await store.create({
        code,
        originalUrl: urlCheck.url,
      });

      return res.status(201).json({
        ...record,
        shortUrl: buildShortUrl(req, record.code),
      });
    } catch (err) {
      if (err.code === 'DUPLICATE_CODE') {
        return res.status(409).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.delete('/links/:code', async (req, res, next) => {
    try {
      const removed = await store.remove(req.params.code);
      if (!removed) {
        return res.status(404).json({ error: 'Short link not found.' });
      }
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
