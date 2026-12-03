// Halden-style animated halftone dot-matrix logo footer on HTML5 Canvas
// Batches dots into two path fills and pauses when scrolled off-screen.

export function mountDotLogoFooter(canvas, { logoSrc = '/logo.png' } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d', { willReadFrequently: true });

  const logoImg = new Image();
  let imgReady = false;
  let dots = [];
  let width = 0;
  let height = 0;
  let disposed = false;
  let isVisible = false;
  let raf = 0;
  let cachedRect = { left: 0, top: 0 };

  const ptr = { x: -9999, y: -9999, active: false };

  function buildDots() {
    const rect = canvas.getBoundingClientRect();
    cachedRect = rect;
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    offscreen.width = Math.round(width);
    offscreen.height = Math.round(height);
    offCtx.clearRect(0, 0, offscreen.width, offscreen.height);

    if (imgReady && logoImg.naturalWidth > 0) {
      const padX = Math.max(16, width * 0.04);
      const maxW = width - padX * 2;
      const maxH = height * 0.86;
      const aspect = logoImg.naturalWidth / logoImg.naturalHeight;

      let drawW = maxW;
      let drawH = drawW / aspect;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * aspect;
      }

      const dx = (width - drawW) / 2;
      const dy = height - drawH - height * 0.04;
      offCtx.drawImage(logoImg, dx, dy, drawW, drawH);
    } else {
      const fontSize = Math.min(width * 0.21, height * 0.82);
      offCtx.fillStyle = '#09090b';
      offCtx.font = `800 ${fontSize}px "Rubik", sans-serif`;
      offCtx.textAlign = 'center';
      offCtx.textBaseline = 'bottom';
      offCtx.fillText('SHRINKR.', width / 2, height * 0.96);
    }

    const imgData = offCtx.getImageData(0, 0, offscreen.width, offscreen.height).data;
    const step = width < 560 ? 7 : 9;
    const maxRadius = step * 0.42;
    const nextDots = [];

    for (let y = Math.floor(step / 2); y < offscreen.height; y += step) {
      for (let x = Math.floor(step / 2); x < offscreen.width; x += step) {
        const idx = (y * offscreen.width + x) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const a = imgData[idx + 3];

        if (a < 30) continue;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const darkness = (1 - lum) * (a / 255);
        if (darkness < 0.14) continue;

        nextDots.push({
          x,
          y,
          baseR: maxRadius * Math.min(1, 0.35 + darkness * 0.72),
          phase: x * 0.018 + y * 0.025,
        });
      }
    }

    dots = nextDots;
    render(0);
  }

  function render(timeSec) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);

    const radiusInfluence = 110;
    const r2Limit = radiusInfluence * radiusInfluence;
    const cobaltDots = [];

    // Batch 1: Carbon Black dots
    ctx.beginPath();
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const wave = reduced ? 0 : Math.sin(timeSec * 2.1 - d.phase) * 0.14;
      let r = d.baseR * (1 + wave);

      if (ptr.active && !reduced) {
        const dx = d.x - ptr.x;
        const dy = d.y - ptr.y;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < r2Limit) {
          const factor = 1 - Math.sqrt(dist2) / radiusInfluence;
          r *= 1 + factor * 0.48;
          if (factor > 0.35) {
            cobaltDots.push(d.x, d.y, r);
            continue;
          }
        }
      }

      if (r <= 0.2) continue;
      ctx.moveTo(d.x + r, d.y);
      ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = '#09090B';
    ctx.fill();

    // Batch 2: Cobalt dots under pointer
    if (cobaltDots.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < cobaltDots.length; i += 3) {
        const x = cobaltDots[i];
        const y = cobaltDots[i + 1];
        const r = cobaltDots[i + 2];
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = '#0055FF';
      ctx.fill();
    }
  }

  const loop = (now) => {
    if (disposed || !isVisible || document.hidden) {
      raf = 0;
      return;
    }
    render(now / 1000);
    raf = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (reduced || disposed || !isVisible || document.hidden || raf) return;
    raf = requestAnimationFrame(loop);
  };

  const onPointerEnter = () => {
    cachedRect = canvas.getBoundingClientRect();
  };

  const onPointerMove = (e) => {
    ptr.x = e.clientX - cachedRect.left;
    ptr.y = e.clientY - cachedRect.top;
    ptr.active = true;
  };

  const onPointerLeave = () => {
    ptr.active = false;
  };

  const onVis = () => {
    if (!document.hidden) startLoop();
  };

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? false;
      if (isVisible) {
        startLoop();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    { threshold: 0 }
  );
  io.observe(canvas);

  logoImg.onload = () => {
    imgReady = true;
    buildDots();
  };
  logoImg.src = logoSrc;

  const ro = new ResizeObserver(buildDots);
  ro.observe(canvas);
  buildDots();

  if (!reduced) {
    canvas.addEventListener('pointerenter', onPointerEnter, { passive: true });
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
  }
  document.addEventListener('visibilitychange', onVis);

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    io.disconnect();
    ro.disconnect();
    canvas.removeEventListener('pointerenter', onPointerEnter);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onVis);
  };
}
