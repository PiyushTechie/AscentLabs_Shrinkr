import { randomBytes } from 'node:crypto';
import net from 'node:net';

const BASE62_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9_-]{3,20}$/;
const MAX_URL_LENGTH = 2048;
const RESERVED_CODES = new Set([
  'api',
  'health',
  'login',
  'signup',
  'logout',
  'favicon.ico',
  'styles.css',
  'app.js',
  'auth.js',
  'index.html',
  'login.html',
  'signup.html',
  'logo.png',
]);

function isPrivateOrLoopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1'
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const [a, b] = host.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
      return true;
    }
    if (host.startsWith('::ffff:')) {
      return isPrivateOrLoopbackHost(host.slice(7));
    }
  }

  return false;
}

/**
 * Validate and normalize an HTTP/HTTPS URL.
 * Blocks embedded credentials and private/loopback/metadata hosts.
 * @param {unknown} rawUrl
 * @returns {{ valid: true, url: string } | { valid: false, error: string }}
 */
export function validateUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'Please provide a URL to shorten.' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > MAX_URL_LENGTH) {
    return { valid: false, error: `URL must be ${MAX_URL_LENGTH} characters or fewer.` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL must start with http:// or https://.' };
    }
    if (!parsed.hostname) {
      return { valid: false, error: 'URL must include a valid hostname.' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, error: 'URLs cannot contain embedded credentials.' };
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return { valid: false, error: 'Private, loopback, or local network URLs are not allowed.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://example.com' };
  }
}

/**
 * Validate a user-supplied custom short code.
 * @param {unknown} rawCode
 * @returns {{ valid: true, code: string } | { valid: false, error: string }}
 */
export function validateCustomCode(rawCode) {
  if (typeof rawCode !== 'string' || !rawCode.trim()) {
    return { valid: false, error: 'Custom code cannot be empty.' };
  }

  const trimmed = rawCode.trim();
  if (!CUSTOM_CODE_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Custom code must be 3–20 characters (letters, numbers, - or _).',
    };
  }

  if (RESERVED_CODES.has(trimmed.toLowerCase())) {
    return { valid: false, error: `"${trimmed}" is a reserved path.` };
  }

  return { valid: true, code: trimmed };
}

/**
 * Generate a random Base62 short code.
 * @param {number} [length=6]
 * @returns {string}
 */
export function generateShortCode(length = 6) {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += BASE62_ALPHABET[bytes[i] % BASE62_ALPHABET.length];
  }
  return code;
}
