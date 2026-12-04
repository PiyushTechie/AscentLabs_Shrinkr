import { Router } from 'express';
import { clearSessionCookie, setSessionCookie, signSessionToken } from '../auth.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Create authentication routes for signup, login, logout, and current user.
 */
export function createAuthRouter(userStore, sessionSecret) {
  const router = Router();
  const failedLogins = new Map();

  router.get('/me', (req, res) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    return res.json({ user: req.user });
  });

  router.post('/signup', async (req, res, next) => {
    try {
      const { name, email, password } = req.body ?? {};

      if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
        return res.status(400).json({ error: 'Name must be 2–60 characters.' });
      }
      if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be 8–128 characters.' });
      }
      if (
        !/[A-Z]/.test(password) ||
        !/[a-z]/.test(password) ||
        !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)
      ) {
        return res.status(400).json({
          error: 'Password must include uppercase, lowercase, and a number or symbol.',
        });
      }

      const user = await userStore.createUser({ name, email, password });
      const token = signSessionToken(user.id, sessionSecret);
      setSessionCookie(res, req, token);

      return res.status(201).json({ user });
    } catch (err) {
      if (err.code === 'DUPLICATE_EMAIL') {
        return res.status(409).json({ error: err.message });
      }
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body ?? {};

      if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Please enter your password.' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const attempt = failedLogins.get(normalizedEmail);
      if (attempt && attempt.lockUntil > Date.now()) {
        const retrySec = Math.ceil((attempt.lockUntil - Date.now()) / 1000);
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({
          error: 'Too many failed login attempts. Please try again later.',
        });
      }

      const user = await userStore.authenticate({ email: normalizedEmail, password });
      if (!user) {
        const isExpiredLock = attempt && attempt.lockUntil > 0 && attempt.lockUntil <= Date.now();
        const count = (isExpiredLock ? 0 : attempt?.count ?? 0) + 1;
        failedLogins.set(normalizedEmail, {
          count,
          lockUntil: count >= MAX_FAILED_LOGINS ? Date.now() + LOCKOUT_WINDOW_MS : 0,
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      failedLogins.delete(normalizedEmail);
      const token = signSessionToken(user.id, sessionSecret);
      setSessionCookie(res, req, token);

      return res.json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    return res.status(204).send();
  });

  return router;
}
