// Vanilla JS + GSAP port of React Bits <StrokeText />

const SVG_NS = 'http://www.w3.org/2000/svg';

function getWipeFrames(box, wipeFrom) {
  const end = { x: box.x, y: box.y, width: box.width, height: box.height };
  if (wipeFrom === 'right') return { start: { ...end, x: box.x + box.width, width: 0 }, end };
  if (wipeFrom === 'top') return { start: { ...end, height: 0 }, end };
  if (wipeFrom === 'bottom') return { start: { ...end, y: box.y + box.height, height: 0 }, end };
  return { start: { ...end, width: 0 }, end };
}

/**
 * Mount a GSAP-powered SVG StrokeText animation into a host element.
 * @param {HTMLElement} host
 * @param {Object} options
 */
export function mountStrokeText(host, options = {}) {
  const gsap = window.gsap;
  if (!host || !gsap) return () => {};

  const {
    text = 'Draw Attention',
    strokeColor = '#0055FF',
    fillColor = '#09090B',
    strokeWidth = 1.6,
    drawDuration = 1.4,
    fillDelay = 0.15,
    stagger = 0.045,
    ease = 'power2.out',
    wipeFrom = 'left',
    fontSize = 84,
    fontWeight = 800,
    letterSpacing = -3,
    hoverRedraw = true,
  } = options;

  const uid = `st-${Math.random().toString(36).slice(2, 9)}`;
  const wipeId = `stroke-text-wipe-${uid}`;
  const chars = Array.from(String(text));
  const dash = Math.max(fontSize * 7, 200);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'stroke-text-svg');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.visibility = 'hidden';

  const defs = document.createElementNS(SVG_NS, 'defs');
  const clipPath = document.createElementNS(SVG_NS, 'clipPath');
  clipPath.setAttribute('id', wipeId);
  clipPath.setAttribute('clipPathUnits', 'userSpaceOnUse');
  const wipeRect = document.createElementNS(SVG_NS, 'rect');
  clipPath.append(wipeRect);
  defs.append(clipPath);
  svg.append(defs);

  const applyFontStyle = (el) => {
    el.style.fontFamily = 'inherit';
    el.style.fontSize = `${fontSize}px`;
    el.style.fontWeight = String(fontWeight);
    el.style.letterSpacing = `${letterSpacing}px`;
  };

  const outlineText = document.createElementNS(SVG_NS, 'text');
  outlineText.setAttribute('x', '0');
  outlineText.setAttribute('y', '0');
  outlineText.setAttribute('fill', 'none');
  outlineText.setAttribute('stroke', strokeColor);
  outlineText.setAttribute('stroke-width', String(strokeWidth));
  outlineText.setAttribute('stroke-linejoin', 'round');
  outlineText.setAttribute('stroke-linecap', 'round');
  applyFontStyle(outlineText);

  const fillText = document.createElementNS(SVG_NS, 'text');
  fillText.setAttribute('x', '0');
  fillText.setAttribute('y', '0');
  fillText.setAttribute('fill', fillColor);
  fillText.setAttribute('stroke', 'none');
  fillText.setAttribute('clip-path', `url(#${wipeId})`);
  applyFontStyle(fillText);

  const strokes = [];
  const fills = [];

  for (const ch of chars) {
    const sSpan = document.createElementNS(SVG_NS, 'tspan');
    sSpan.textContent = ch;
    outlineText.append(sSpan);
    strokes.push(sSpan);

    const fSpan = document.createElementNS(SVG_NS, 'tspan');
    fSpan.textContent = ch;
    fillText.append(fSpan);
    fills.push(fSpan);
  }

  svg.append(outlineText, fillText);
  host.innerHTML = '';
  host.setAttribute('role', 'img');
  host.setAttribute('aria-label', text);
  host.append(svg);

  let timeline = null;
  let redraw = null;
  let lastBox = null;

  const playAnimation = (box) => {
    const frames = getWipeFrames(box, wipeFrom);
    const fillDuration = Math.max(0.4, drawDuration * 0.5);
    const targets = [...strokes, ...fills, wipeRect];

    gsap.killTweensOf(targets);
    timeline?.kill();
    redraw?.kill();

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      gsap.set(strokes, { strokeDasharray: dash, strokeDashoffset: 0, strokeOpacity: 1 });
      gsap.set(fills, { opacity: 1 });
      gsap.set(wipeRect, { attr: frames.end });
      return;
    }

    gsap.set(strokes, { strokeDasharray: dash, strokeDashoffset: dash, strokeOpacity: 1 });
    gsap.set(fills, { opacity: 1 });
    gsap.set(wipeRect, { attr: frames.start });

    timeline = gsap.timeline({ defaults: { overwrite: 'auto' } });
    timeline.to(strokes, { strokeDashoffset: 0, duration: drawDuration, ease, stagger }, 0);
    timeline.to(
      wipeRect,
      { attr: frames.end, duration: fillDuration, ease: 'power2.inOut' },
      drawDuration + fillDelay
    );
  };

  const measureAndRun = () => {
    let bbox;
    try {
      bbox = outlineText.getBBox();
    } catch {
      return;
    }
    if (!bbox || !bbox.width) return;

    const pad = Math.max(Number(strokeWidth) || 1, fontSize * 0.1);
    const next = {
      x: bbox.x - pad,
      y: bbox.y - pad,
      width: bbox.width + pad * 2,
      height: bbox.height + pad * 2,
    };

    const unchanged =
      lastBox &&
      Math.abs(lastBox.x - next.x) < 0.5 &&
      Math.abs(lastBox.width - next.width) < 0.5 &&
      Math.abs(lastBox.y - next.y) < 0.5 &&
      Math.abs(lastBox.height - next.height) < 0.5;

    if (unchanged) return;
    lastBox = next;

    svg.setAttribute('viewBox', `${next.x} ${next.y} ${next.width} ${next.height}`);
    svg.style.maxWidth = `${next.width}px`;
    svg.style.visibility = 'visible';

    playAnimation(next);
  };

  const onEnter = () => {
    if (!hoverRedraw || !timeline || timeline.progress() < 1 || redraw?.isActive()) return;
    redraw = gsap
      .timeline()
      .to(strokes, { strokeOpacity: 0, duration: 0.2, ease: 'power1.out' })
      .set(strokes, { strokeDashoffset: dash, strokeOpacity: 1 })
      .to(strokes, { strokeDashoffset: 0, duration: drawDuration * 0.8, ease, stagger });
  };

  host.addEventListener('pointerenter', onEnter);
  const ro = new ResizeObserver(measureAndRun);
  ro.observe(host);

  measureAndRun();
  document.fonts?.ready?.then(measureAndRun).catch(() => {});

  return () => {
    host.removeEventListener('pointerenter', onEnter);
    ro.disconnect();
    timeline?.kill();
    redraw?.kill();
    gsap.killTweensOf([...strokes, ...fills, wipeRect]);
  };
}
