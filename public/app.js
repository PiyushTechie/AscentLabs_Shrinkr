import { mountTruchetWeave } from './truchet-weave.js';
import { mountStrokeText } from './stroke-text.js';
import { mountDotLogoFooter } from './dot-logo-footer.js';

const form = document.getElementById('shorten-form');
const urlInput = document.getElementById('url-input');
const customCodeInput = document.getElementById('custom-code-input');
const submitBtn = document.getElementById('submit-btn');
const pasteBtn = document.getElementById('paste-btn');
const quickCreateBtn = document.getElementById('quick-create-btn');
const heroCtaBtn = document.getElementById('hero-cta-btn');
const heroSection = document.getElementById('hero-section');
const truchetCanvas = document.getElementById('truchet-canvas');
const strokeLine1 = document.getElementById('stroke-line-1');
const strokeLine2 = document.getElementById('stroke-line-2');
const strokeLine3 = document.getElementById('stroke-line-3');
const backToTopBtn = document.getElementById('back-to-top-btn');
const notchButtons = document.querySelectorAll('.notch-btn');
const dotFooterCanvas = document.getElementById('dot-footer-canvas');
const urlShell = document.getElementById('url-shell');
const aliasShell = document.getElementById('alias-shell');
const urlHint = document.getElementById('url-hint');
const aliasHint = document.getElementById('alias-hint');
const formError = document.getElementById('form-error');
const resultBanner = document.getElementById('result-banner');
const resultLink = document.getElementById('result-link');
const copyResultBtn = document.getElementById('copy-result-btn');
const openResultBtn = document.getElementById('open-result-btn');
const linksList = document.getElementById('links-list');
const linksEmpty = document.getElementById('links-empty');
const emptyTitle = document.getElementById('empty-title');
const emptyDesc = document.getElementById('empty-desc');
const refreshBtn = document.getElementById('refresh-btn');
const searchInput = document.getElementById('search-input');
const originPrefix = document.getElementById('origin-prefix');
const toastEl = document.getElementById('toast');
const faqTriggers = document.querySelectorAll('.faq-trigger');
const hiwStage = document.getElementById('hiw-stage');
const hiwConnectorPath = document.getElementById('hiw-connector-path');

function updateHiwConnector() {
  if (!hiwStage || !hiwConnectorPath) return;
  const cards = hiwStage.querySelectorAll('.hiw-pin-card');
  if (cards.length < 3) return;

  const stageRect = hiwStage.getBoundingClientRect();
  const centers = Array.from(cards).map((card) => {
    const r = card.getBoundingClientRect();
    return {
      x: r.left - stageRect.left + r.width / 2,
      y: r.top - stageRect.top + r.height / 2,
    };
  });

  const [p1, p2, p3] = centers;
  const c1x = (p1.x + p2.x) / 2 + 30;
  const c1y = (p1.y + p2.y) / 2 - 20;
  const c2x = (p2.x + p3.x) / 2 + 20;
  const c2y = (p2.y + p3.y) / 2 + 25;

  hiwConnectorPath.setAttribute(
    'd',
    `M ${p1.x} ${p1.y} Q ${c1x} ${c1y} ${p2.x} ${p2.y} Q ${c2x} ${c2y} ${p3.x} ${p3.y}`
  );
}

if (hiwStage) {
  const hiwRo = new ResizeObserver(updateHiwConnector);
  hiwRo.observe(hiwStage);
  window.addEventListener('resize', updateHiwConnector);
  requestAnimationFrame(updateHiwConnector);
}

for (const trigger of faqTriggers) {
  trigger.addEventListener('click', () => {
    const expanded = trigger.getAttribute('aria-expanded') === 'true';
    for (const other of faqTriggers) {
      other.setAttribute('aria-expanded', 'false');
      if (other.nextElementSibling) other.nextElementSibling.hidden = true;
    }
    if (!expanded) {
      trigger.setAttribute('aria-expanded', 'true');
      if (trigger.nextElementSibling) trigger.nextElementSibling.hidden = false;
    }
  });
}

// ReactBits-style BlurText word splitter for hero headline
function initBlurText() {
  const targets = document.querySelectorAll('[data-blur-text]');
  for (const el of targets) {
    let wordIndex = 0;
    const nodes = Array.from(el.childNodes);
    el.innerHTML = '';

    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const parts = node.textContent.split(/(\s+)/);
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            el.append(document.createTextNode(part));
          } else {
            const span = document.createElement('span');
            span.className = 'blur-word';
            span.style.setProperty('--word-index', String(wordIndex++));
            span.textContent = part;
            el.append(span);
          }
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const clone = node.cloneNode(false);
        const words = node.textContent.trim().split(/\s+/);
        words.forEach((word, i) => {
          const span = document.createElement('span');
          span.className = 'blur-word';
          span.style.setProperty('--word-index', String(wordIndex++));
          span.textContent = word;
          clone.append(span);
          if (i < words.length - 1) clone.append(document.createTextNode(' '));
        });
        el.append(clone);
      }
    }
  }
}

// Pure Scroll Reveal via IntersectionObserver
const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-revealed');
        revealObserver.unobserve(entry.target);
      }
    }
  },
  { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
);

function observeReveals(root = document) {
  const items = root.querySelectorAll('[data-reveal]:not(.is-revealed)');
  for (const item of items) {
    revealObserver.observe(item);
  }
}

initBlurText();
observeReveals();

if (strokeLine1) {
  mountStrokeText(strokeLine1, {
    text: 'Short links',
    strokeColor: '#0055FF',
    fillColor: '#09090B',
    strokeWidth: 1.5,
    drawDuration: 1.3,
    fillDelay: 0.15,
    stagger: 0.045,
    fontSize: 74,
    fontWeight: 800,
    letterSpacing: -2.5,
    wipeFrom: 'left',
    hoverRedraw: true,
  });
}

if (strokeLine2) {
  mountStrokeText(strokeLine2, {
    text: 'with',
    strokeColor: '#0055FF',
    fillColor: '#71717A',
    strokeWidth: 1.3,
    drawDuration: 1.0,
    fillDelay: 0.15,
    stagger: 0.045,
    fontSize: 44,
    fontWeight: 600,
    letterSpacing: -1,
    wipeFrom: 'left',
    hoverRedraw: true,
  });
}

if (strokeLine3) {
  mountStrokeText(strokeLine3, {
    text: 'superpowers.',
    strokeColor: '#0055FF',
    fillColor: '#09090B',
    strokeWidth: 1.5,
    drawDuration: 1.5,
    fillDelay: 0.2,
    stagger: 0.05,
    fontSize: 74,
    fontWeight: 800,
    letterSpacing: -2.5,
    wipeFrom: 'left',
    hoverRedraw: true,
  });
}

if (truchetCanvas && heroSection) {
  mountTruchetWeave(truchetCanvas, heroSection, { tileSize: 28 });
}

if (dotFooterCanvas) {
  mountDotLogoFooter(dotFooterCanvas, { logoSrc: '/logo.png' });
}

if (heroCtaBtn) {
  heroCtaBtn.addEventListener('click', focusUrlInput);
}

originPrefix.textContent = `${window.location.host}/`;

let allLinks = [];
let toastTimer;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2000);
}

function showError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearError() {
  formError.textContent = '';
  formError.hidden = true;
}

function formatRelativeTime(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      const prev = button.textContent;
      button.textContent = 'Copied!';
      setTimeout(() => {
        button.textContent = prev;
      }, 1500);
    }
    showToast('Copied to clipboard');
  } catch {
    showError('Could not copy to clipboard.');
  }
}

function focusUrlInput() {
  urlInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => urlInput.focus(), 180);
}

function renderLinks(links) {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = query
    ? links.filter(
        (item) =>
          item.code.toLowerCase().includes(query) ||
          item.originalUrl.toLowerCase().includes(query)
      )
    : links;

  linksList.innerHTML = '';
  if (!filtered.length) {
    if (query && links.length > 0) {
      emptyTitle.textContent = 'No matching links';
      emptyDesc.textContent = `No links matched "${searchInput.value.trim()}".`;
    } else {
      emptyTitle.textContent = 'No links created yet';
      emptyDesc.textContent = 'Paste a destination URL above to generate your first short link.';
    }
    linksEmpty.hidden = false;
    return;
  }
  linksEmpty.hidden = true;

  let rowIndex = 0;
  for (const item of filtered) {
    const li = document.createElement('li');
    li.className = 'link-item';
    li.setAttribute('data-reveal', '');
    li.style.setProperty('--reveal-delay', `${Math.min(rowIndex * 45, 270)}ms`);
    rowIndex += 1;

    const main = document.createElement('div');
    main.className = 'link-main';

    const top = document.createElement('div');
    top.className = 'link-top';

    const shortA = document.createElement('a');
    shortA.className = 'link-short';
    shortA.href = item.shortUrl;
    shortA.target = '_blank';
    shortA.rel = 'noopener noreferrer';
    shortA.textContent = item.shortUrl;
    shortA.addEventListener('click', () => {
      setTimeout(loadLinks, 500);
    });

    const timeSpan = document.createElement('span');
    timeSpan.className = 'link-time';
    timeSpan.textContent = formatRelativeTime(item.createdAt);

    top.append(shortA, timeSpan);

    const origP = document.createElement('p');
    origP.className = 'link-original';
    origP.title = item.originalUrl;
    origP.textContent = item.originalUrl;

    main.append(top, origP);

    const actions = document.createElement('div');
    actions.className = 'link-actions';

    const clicksBadge = document.createElement('span');
    clicksBadge.className = 'click-badge';
    clicksBadge.textContent = `${item.clicks} ${item.clicks === 1 ? 'click' : 'clicks'}`;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-pill-accent';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => copyText(item.shortUrl, copyBtn));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-pill-danger';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', async () => {
      await fetch(`/api/links/${encodeURIComponent(item.code)}`, { method: 'DELETE' });
      showToast('Link deleted');
      await loadLinks();
    });

    actions.append(clicksBadge, copyBtn, deleteBtn);
    li.append(main, actions);
    linksList.append(li);
  }
  observeReveals(linksList);
}

async function loadLinks() {
  try {
    const res = await fetch('/api/links');
    if (!res.ok) return;
    const data = await res.json();
    allLinks = data.links ?? [];
    renderLinks(allLinks);
  } catch {
    // Ignore transient network errors during background refresh
  }
}

const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9_-]{3,20}$/;
const RESERVED_CODES = new Set([
  'api',
  'health',
  'favicon.ico',
  'styles.css',
  'app.js',
  'index.html',
  'logo.png',
]);

function validateUrlField({ showEmptyError = false } = {}) {
  const raw = urlInput.value.trim();
  if (!raw) {
    urlShell.classList.remove('is-invalid', 'is-valid');
    urlHint.textContent = showEmptyError ? 'URL is required' : '';
    urlHint.classList.toggle('is-error', showEmptyError);
    if (showEmptyError) urlShell.classList.add('is-invalid');
    return showEmptyError
      ? { valid: false, error: 'Please enter a destination URL.' }
      : { valid: true };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      urlShell.classList.add('is-invalid');
      urlShell.classList.remove('is-valid');
      urlHint.textContent = 'Must start with http:// or https://';
      urlHint.classList.add('is-error');
      return { valid: false, error: 'URL must start with http:// or https://.' };
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      urlShell.classList.add('is-invalid');
      urlShell.classList.remove('is-valid');
      urlHint.textContent = 'Enter a valid domain';
      urlHint.classList.add('is-error');
      return { valid: false, error: 'URL must include a valid domain name.' };
    }
    urlShell.classList.remove('is-invalid');
    urlShell.classList.add('is-valid');
    urlHint.textContent = 'Valid URL';
    urlHint.classList.remove('is-error');
    return { valid: true };
  } catch {
    urlShell.classList.add('is-invalid');
    urlShell.classList.remove('is-valid');
    urlHint.textContent = 'Invalid URL format';
    urlHint.classList.add('is-error');
    return { valid: false, error: 'Invalid URL format. Example: https://example.com' };
  }
}

function validateAliasField() {
  const raw = customCodeInput.value.trim();
  if (!raw) {
    aliasShell.classList.remove('is-invalid', 'is-valid');
    aliasHint.textContent = '';
    aliasHint.classList.remove('is-error');
    return { valid: true };
  }

  if (!CUSTOM_CODE_REGEX.test(raw)) {
    aliasShell.classList.add('is-invalid');
    aliasShell.classList.remove('is-valid');
    aliasHint.textContent = '3–20 chars: A-Z, 0-9, - or _';
    aliasHint.classList.add('is-error');
    return {
      valid: false,
      error: 'Custom alias must be 3–20 characters (letters, numbers, - or _).',
    };
  }

  if (RESERVED_CODES.has(raw.toLowerCase())) {
    aliasShell.classList.add('is-invalid');
    aliasShell.classList.remove('is-valid');
    aliasHint.textContent = `"${raw}" is reserved`;
    aliasHint.classList.add('is-error');
    return { valid: false, error: `"${raw}" is a reserved path.` };
  }

  const taken = allLinks.some((item) => item.code.toLowerCase() === raw.toLowerCase());
  if (taken) {
    aliasShell.classList.add('is-invalid');
    aliasShell.classList.remove('is-valid');
    aliasHint.textContent = 'Alias already taken';
    aliasHint.classList.add('is-error');
    return { valid: false, error: `Custom alias "${raw}" is already taken.` };
  }

  aliasShell.classList.remove('is-invalid');
  aliasShell.classList.add('is-valid');
  aliasHint.textContent = `${raw.length}/20 available`;
  aliasHint.classList.remove('is-error');
  return { valid: true };
}

for (const link of notchButtons) {
  link.addEventListener('click', () => {
    for (const item of notchButtons) item.classList.remove('is-active');
    link.classList.add('is-active');
  });
}

urlInput.addEventListener('input', () => {
  clearError();
  validateUrlField();
});

urlInput.addEventListener('blur', () => {
  if (urlInput.value.trim()) validateUrlField();
});

customCodeInput.addEventListener('input', () => {
  clearError();
  validateAliasField();
});

quickCreateBtn.addEventListener('click', focusUrlInput);

document.addEventListener('keydown', (e) => {
  if (
    e.key === '/' &&
    !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
  ) {
    e.preventDefault();
    focusUrlInput();
  }
});

backToTopBtn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

pasteBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      urlInput.value = text.trim();
      urlInput.focus();
      clearError();
      validateUrlField();
      showToast('Pasted URL from clipboard');
    }
  } catch {
    showError('Clipboard permission denied. Paste manually with Ctrl+V.');
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const urlCheck = validateUrlField({ showEmptyError: true });
  if (!urlCheck.valid) {
    showError(urlCheck.error);
    urlInput.focus();
    return;
  }

  const aliasCheck = validateAliasField();
  if (!aliasCheck.valid) {
    showError(aliasCheck.error);
    customCodeInput.focus();
    return;
  }

  submitBtn.disabled = true;

  try {
    const payload = {
      url: urlInput.value.trim(),
      customCode: customCodeInput.value.trim() || undefined,
    };

    const res = await fetch('/api/shorten', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      showError(data.error || 'Failed to shorten URL.');
      return;
    }

    resultLink.href = data.shortUrl;
    resultLink.textContent = data.shortUrl;
    openResultBtn.href = data.shortUrl;
    resultBanner.hidden = false;

    urlInput.value = '';
    customCodeInput.value = '';
    urlShell.classList.remove('is-invalid', 'is-valid');
    aliasShell.classList.remove('is-invalid', 'is-valid');
    urlHint.textContent = '';
    aliasHint.textContent = '';
    showToast('Short link created');
    await loadLinks();
  } catch {
    showError('Network error. Please make sure the server is running.');
  } finally {
    submitBtn.disabled = false;
  }
});

copyResultBtn.addEventListener('click', () => {
  if (resultLink.textContent) {
    copyText(resultLink.textContent, copyResultBtn);
  }
});

searchInput.addEventListener('input', () => renderLinks(allLinks));
refreshBtn.addEventListener('click', () => {
  loadLinks();
  showToast('Click counts refreshed');
});
window.addEventListener('focus', loadLinks);

loadLinks();
