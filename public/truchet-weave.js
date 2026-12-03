// TruchetWeave — ambient Truchet arc weave driven by a 3-term harmonic field
// and pointer-reactive gaussian domain-wall bias.

const ALPHA_BUCKETS = 5;
const MIN_ALPHA = 0.06;
const FADE_SCALE = 1.2;
const FADE_POW = 1.6;
const ANGLE_A = 0.42;
const ANGLE_B = 1.93;
const BIAS_RADIUS = 5.5;
const BIAS_PEAK = 1.35;
const BIAS_TAU = 0.5;
const BIAS_CUT2 = BIAS_RADIUS * 4 * (BIAS_RADIUS * 4);
const LINE_WIDTH = 1.25;
const DT_MAX = 1 / 30;

const COS_A = Math.cos(ANGLE_A);
const SIN_A = Math.sin(ANGLE_A);
const SIN_B = Math.sin(ANGLE_B);
const COS_B = Math.cos(ANGLE_B);
const HALF_PI = Math.PI / 2;

function field(cx, cy, t) {
  const u = cx * COS_A + cy * SIN_A;
  const v = -cx * SIN_B + cy * COS_B;
  return (
    Math.sin(u * 0.26 + 0.11 * t) +
    0.7 * Math.sin(v * 0.19 - 0.09 * t) +
    0.45 * Math.sin((u + v) * 0.11 + 0.05 * t)
  );
}

/**
 * Mount the TruchetWeave canvas animation inside a host section.
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} [pointerHost]
 * @param {{ tileSize?: number }} [options]
 */
export function mountTruchetWeave(canvas, pointerHost = canvas, { tileSize = 28 } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TILE = Math.max(8, tileSize);
  const R = TILE / 2;

  let fg = 'currentColor';
  let cols = 0;
  let rows = 0;
  let sized = false;
  let disposed = false;
  let isVisible = true;
  let cachedRect = { left: 0, top: 0 };

  const bucketLists = Array.from({ length: ALPHA_BUCKETS }, () => []);

  const readTokens = () => {
    fg = getComputedStyle(canvas).color;
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    cachedRect = rect;
    const { width, height } = rect;
    if (width < 4 || height < 4) {
      sized = false;
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.max(2, Math.ceil(width / TILE));
    rows = Math.max(2, Math.ceil(height / TILE));
    sized = true;
  };

  const draw = (t, px, py, strength) => {
    if (!sized) return;
    ctx.clearRect(0, 0, cols * TILE + TILE, rows * TILE + TILE);

    for (let b = 0; b < ALPHA_BUCKETS; b++) bucketLists[b].length = 0;

    const sigma2 = 2 * BIAS_RADIUS * BIAS_RADIUS;
    const biased = strength > 0.01;

    let i = 0;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++, i++) {
        const cx = gx + 0.5;
        const cy = gy + 0.5;
        let f = field(cx, cy, t);
        if (biased) {
          const dx = cx - px;
          const dy = cy - py;
          const d2 = dx * dx + dy * dy;
          if (d2 < BIAS_CUT2) {
            f += BIAS_PEAK * strength * Math.exp(-d2 / sigma2);
          }
        }
        const a = Math.pow(Math.min(1, Math.abs(f) / FADE_SCALE), FADE_POW);
        if (a < MIN_ALPHA) continue;
        const b = Math.min(ALPHA_BUCKETS - 1, Math.floor(a * ALPHA_BUCKETS));
        bucketLists[b].push(f > 0 ? i : -i - 1);
      }
    }

    ctx.strokeStyle = fg;
    ctx.lineWidth = LINE_WIDTH;
    ctx.lineCap = 'butt';
    for (let b = 0; b < ALPHA_BUCKETS; b++) {
      const list = bucketLists[b];
      if (list.length === 0) continue;
      ctx.beginPath();
      for (let k = 0; k < list.length; k++) {
        const packed = list[k];
        const bit = packed >= 0;
        const idx = bit ? packed : -packed - 1;
        const gx = idx % cols;
        const gy = (idx - gx) / cols;
        const x = gx * TILE;
        const y = gy * TILE;
        if (bit) {
          ctx.moveTo(x + R, y);
          ctx.arc(x, y, R, 0, HALF_PI);
          ctx.moveTo(x + TILE - R, y + TILE);
          ctx.arc(x + TILE, y + TILE, R, Math.PI, Math.PI + HALF_PI);
        } else {
          ctx.moveTo(x + TILE, y + R);
          ctx.arc(x + TILE, y, R, HALF_PI, Math.PI);
          ctx.moveTo(x, y + TILE - R);
          ctx.arc(x, y + TILE, R, -HALF_PI, 0);
        }
      }
      ctx.globalAlpha = 0.1 + (b / (ALPHA_BUCKETS - 1)) * 0.62;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  let raf = 0;
  let last = 0;
  let t = 0;
  const ptr = { x: -1e5, y: -1e5, has: false, strength: 0 };

  const loop = (now) => {
    if (disposed || !isVisible || document.hidden) {
      raf = 0;
      return;
    }
    const dt = last ? Math.min(DT_MAX, (now - last) / 1000) : 1 / 60;
    last = now;
    t += dt;
    const target = ptr.has ? 1 : 0;
    ptr.strength += (target - ptr.strength) * Math.min(1, dt / BIAS_TAU);
    draw(t, ptr.x, ptr.y, ptr.strength);
    raf = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (reduced || disposed || !isVisible || document.hidden || raf) return;
    last = 0;
    raf = requestAnimationFrame(loop);
  };

  const onPointerMove = (e) => {
    ptr.x = (e.clientX - cachedRect.left) / TILE;
    ptr.y = (e.clientY - cachedRect.top) / TILE;
    ptr.has = true;
  };

  const onPointerEnter = () => {
    cachedRect = canvas.getBoundingClientRect();
  };

  const onPointerLeave = () => {
    ptr.has = false;
  };

  const onVis = () => {
    if (!document.hidden) startLoop();
  };

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) {
        startLoop();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    { threshold: 0 }
  );
  io.observe(pointerHost);

  const ro = new ResizeObserver(() => {
    resize();
    if (reduced) draw(0, -1e5, -1e5, 0);
  });
  ro.observe(canvas);

  readTokens();
  resize();
  if (reduced) {
    draw(0, -1e5, -1e5, 0);
  } else {
    pointerHost.addEventListener('pointerenter', onPointerEnter, { passive: true });
    pointerHost.addEventListener('pointermove', onPointerMove, { passive: true });
    pointerHost.addEventListener('pointerleave', onPointerLeave, { passive: true });
    startLoop();
  }
  document.addEventListener('visibilitychange', onVis);

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    pointerHost.removeEventListener('pointerenter', onPointerEnter);
    pointerHost.removeEventListener('pointermove', onPointerMove);
    pointerHost.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onVis);
  };
}
