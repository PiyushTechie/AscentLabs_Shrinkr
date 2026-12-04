import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { generateShortCode, validateCustomCode, validateUrl } from '../utils.js';

const EXPIRY_PRESETS_MS = {
  '1h': 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

function resolveExpiresAt(expiresIn, expiresInSeconds) {
  if (typeof expiresInSeconds === 'number' && Number.isFinite(expiresInSeconds) && expiresInSeconds > 0) {
    return { valid: true, expiresAt: new Date(Date.now() + expiresInSeconds * 1000) };
  }
  if (!expiresIn || expiresIn === 'never') {
    return { valid: true, expiresAt: null };
  }
  const ms = EXPIRY_PRESETS_MS[expiresIn];
  if (!ms) {
    return { valid: false, error: 'Invalid expiration option. Use never, 1h, 24h, 7d, or 30d.' };
  }
  return { valid: true, expiresAt: new Date(Date.now() + ms) };
}

/**
 * Create API router for shortening, listing, and deleting user-owned links.
 * @param {import('../store.js').LinkStore} store
 */
export function createLinksRouter(store) {
  const router = Router();

  const buildShortUrl = (req, code) => {
    const base = process.env.BASE_URL?.replace(/\/+$/, '');
    return base ? `${base}/${code}` : `${req.protocol}://${req.get('host')}/${code}`;
  };

  router.get('/links', requireAuth, async (req, res, next) => {
    try {
      const links = (await store.getAllByOwner(req.user.id)).map((link) => ({
        ...link,
        shortUrl: buildShortUrl(req, link.code),
      }));
      res.json({ links });
    } catch (err) {
      next(err);
    }
  });

  router.post('/shorten', requireAuth, async (req, res, next) => {
    try {
      const { url, customCode, expiresIn, expiresInSeconds } = req.body ?? {};

      const urlCheck = validateUrl(url);
      if (!urlCheck.valid) {
        return res.status(400).json({ error: urlCheck.error });
      }

      const expiryCheck = resolveExpiresAt(expiresIn, expiresInSeconds);
      if (!expiryCheck.valid) {
        return res.status(400).json({ error: expiryCheck.error });
      }

      let code;
      if (typeof customCode === 'string' && customCode.trim() !== '') {
        const codeCheck = validateCustomCode(customCode);
        if (!codeCheck.valid) {
          return res.status(400).json({ error: codeCheck.error });
        }
        if (await store.getByCode(codeCheck.code)) {
          return res.status(409).json({
            error: `Custom code "${codeCheck.code}" is already taken.`,
          });
        }
        code = codeCheck.code;
      } else {
        for (let attempt = 0; attempt < 10; attempt++) {
          const candidate = generateShortCode(6);
          if (!(await store.getByCode(candidate))) {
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
        ownerId: req.user.id,
        expiresAt: expiryCheck.expiresAt,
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

  router.delete('/links/:code', requireAuth, async (req, res, next) => {
    try {
      const status = await store.remove(req.params.code, req.user.id);
      if (status === 'NOT_FOUND') {
        return res.status(404).json({ error: 'Short link not found.' });
      }
      if (status === 'FORBIDDEN') {
        return res.status(403).json({ error: 'You do not have permission to delete this link.' });
      }
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
