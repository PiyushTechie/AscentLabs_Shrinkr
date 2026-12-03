import { randomBytes } from 'node:crypto';

const BASE62_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9_-]{3,20}$/;
const RESERVED_CODES = new Set([
  'api',
  'health',
  'favicon.ico',
  'styles.css',
  'app.js',
  'index.html',
]);

/**
 * Validate and normalize an HTTP/HTTPS URL.
 * @param {unknown} rawUrl
 * @returns {{ valid: true, url: string } | { valid: false, error: string }}
 */
export function validateUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'Please provide a URL to shorten.' };
  }

  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'URL must start with http:// or https://.' };
    }
    if (!parsed.hostname) {
      return { valid: false, error: 'URL must include a valid hostname.' };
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
