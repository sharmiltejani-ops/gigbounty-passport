/**
 * Single source of truth for GigBounty 2026 Reward Passport Front & Back pebble-leather cover artwork.
 * Shared by BOTH PassportBook3D (WebGL closed covers) and OpenPassportBook (3D drag-to-close cover leaf)
 * so closing Spread 1 or Spread 4 shows the EXACT same authentic pebble-leather cover — never an extra mockup.
 */

export function isInsideGeometricG(u: number, v: number): boolean {
  const t = 0.24; // stroke thickness of the bold geometric G
  // Left vertical bar
  if (u >= 0 && u <= t && v >= 0 && v <= 1) return true;
  // Top horizontal bar
  if (v >= 0 && v <= t && u >= 0 && u <= 1) return true;
  // Bottom horizontal bar
  if (v >= 1 - t && v <= 1 && u >= 0 && u <= 1) return true;
  // Right lower vertical bar
  if (u >= 1 - t && u <= 1 && v >= 0.44 && v <= 1) return true;
  // Inner horizontal crossbar of G
  if (v >= 0.44 && v <= 0.44 + t && u >= 0.47 && u <= 1) return true;
  return false;
}

/**
 * Generates high-relief tactile Voronoi-like pebble-grain leather albedo & bump canvases
 * matching the signature textured royal-indigo pebble leather of the 2026 Wrapped Passport.
 */
export function createPebbleLeatherBase(
  w: number,
  h: number,
): {
  albedoCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
} {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const baseGrad = aCtx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#22357a');
  baseGrad.addColorStop(0.5, '#1b2c69');
  baseGrad.addColorStop(1, '#142254');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#2a2a2a';
  bCtx.fillRect(0, 0, w, h);

  const cell = Math.max(8, Math.round((13 * w) / 1024));
  const cols = Math.ceil(w / cell) + 2;
  const rows = Math.ceil(h / cell) + 2;

  let seed = 202604;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = -1; row < rows; row++) {
    for (let col = -1; col < cols; col++) {
      const cx = (col + 0.14 + rand() * 0.72) * cell;
      const cy = (row + 0.14 + rand() * 0.72) * cell;
      const rx = cell * (0.42 + rand() * 0.24);
      const ry = cell * (0.36 + rand() * 0.24);
      const angle = rand() * Math.PI;
      const tone = rand();

      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.rotate(angle);
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx + 1.1, ry + 1.1, 0, 0, Math.PI * 2);
      aCtx.fillStyle = 'rgba(8, 14, 38, 0.36)';
      aCtx.fill();

      const domeGrad = aCtx.createRadialGradient(
        -rx * 0.25,
        -ry * 0.25,
        rx * 0.08,
        0,
        0,
        Math.max(rx, ry),
      );
      if (tone > 0.5) {
        domeGrad.addColorStop(0, '#3e54a4');
        domeGrad.addColorStop(0.55, '#2b3f8a');
        domeGrad.addColorStop(1, '#1a2a64');
      } else {
        domeGrad.addColorStop(0, '#374c9a');
        domeGrad.addColorStop(0.55, '#263880');
        domeGrad.addColorStop(1, '#17255a');
      }
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fillStyle = domeGrad;
      aCtx.fill();
      aCtx.restore();

      bCtx.save();
      bCtx.translate(cx, cy);
      bCtx.rotate(angle);
      const bGrad = bCtx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
      const peak = Math.floor(170 + tone * 75);
      bGrad.addColorStop(0, `rgb(${peak},${peak},${peak})`);
      bGrad.addColorStop(0.72, 'rgb(112,112,112)');
      bGrad.addColorStop(1, 'rgb(30,30,30)');
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fillStyle = bGrad;
      bCtx.fill();
      bCtx.restore();
    }
  }

  return { albedoCanvas, bumpCanvas };
}

export function createFrontCoverCanvases(holderName: string): {
  albedoCanvas: HTMLCanvasElement;
  foilCanvas: HTMLCanvasElement;
  roughCanvas: HTMLCanvasElement;
  bumpCanvas: HTMLCanvasElement;
} {
  const w = 1024;
  const h = 1408;

  const { albedoCanvas: canvas, bumpCanvas } = createPebbleLeatherBase(w, h);
  const ctx = canvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  const foilCanvas = document.createElement('canvas');
  foilCanvas.width = w;
  foilCanvas.height = h;
  const fCtx = foilCanvas.getContext('2d')!;
  fCtx.fillStyle = '#000000';
  fCtx.fillRect(0, 0, w, h);

  // Authentic bookbinding edge burnishing & subtle diagonal sunlight warmth
  const vignette = ctx.createRadialGradient(
    w * 0.56,
    h * 0.45,
    w * 0.25,
    w * 0.52,
    h * 0.5,
    h * 0.66,
  );
  vignette.addColorStop(0, 'rgba(120, 155, 255, 0.08)');
  vignette.addColorStop(0.68, 'rgba(12, 22, 62, 0.1)');
  vignette.addColorStop(1, 'rgba(8, 15, 42, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Left vertical pressed spine hinge groove
  const hingeGrad = ctx.createLinearGradient(0, 0, 112, 0);
  hingeGrad.addColorStop(0, 'rgba(10, 18, 52, 0.58)');
  hingeGrad.addColorStop(0.45, 'rgba(18, 30, 78, 0.16)');
  hingeGrad.addColorStop(0.64, 'rgba(130, 158, 245, 0.24)');
  hingeGrad.addColorStop(0.74, 'rgba(6, 12, 36, 0.68)');
  hingeGrad.addColorStop(0.84, 'rgba(120, 150, 240, 0.18)');
  hingeGrad.addColorStop(1, 'rgba(10, 18, 52, 0)');
  ctx.fillStyle = hingeGrad;
  ctx.fillRect(0, 0, 112, h);

  bCtx.fillStyle = '#181818';
  bCtx.fillRect(72, 0, 12, h);

  // Subtle stitched perimeter border hugging the leather cover
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 198, 245, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.roundRect(96, 30, w - 126, h - 60, 44);
  ctx.stroke();
  ctx.restore();

  // Cool Silver-Iridescent Foil Gradient
  const foilGrad = ctx.createLinearGradient(220, 120, 840, 1120);
  foilGrad.addColorStop(0, '#eef2ff');
  foilGrad.addColorStop(0.35, '#cfd8f3');
  foilGrad.addColorStop(0.65, '#e8ecfb');
  foilGrad.addColorStop(1, '#aebcde');

  const dotIridescentGrad = ctx.createLinearGradient(280, 460, 790, 980);
  dotIridescentGrad.addColorStop(0, '#b5c2f2');
  dotIridescentGrad.addColorStop(0.32, '#e2e9ff');
  dotIridescentGrad.addColorStop(0.55, '#c6e5f5');
  dotIridescentGrad.addColorStop(0.82, '#c8d2f2');
  dotIridescentGrad.addColorStop(1, '#a9b7de');

  const centerX = w * 0.535;

  const stampFoilText = (
    text: string,
    x: number,
    y: number,
    font: string,
    align: CanvasTextAlign = 'center',
    alpha = 0.94,
  ) => {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(7, 13, 38, 0.62)';
    ctx.fillText(text, x + 1.5, y + 3);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = foilGrad;
    ctx.fillText(text, x, y);
    ctx.restore();

    fCtx.save();
    fCtx.font = font;
    fCtx.textAlign = align;
    fCtx.textBaseline = 'middle';
    fCtx.fillStyle = '#ffffff';
    fCtx.fillText(text, x, y);
    fCtx.restore();

    bCtx.save();
    bCtx.font = font;
    bCtx.textAlign = align;
    bCtx.textBaseline = 'middle';
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillText(text, x, y);
    bCtx.restore();
  };

  stampFoilText(
    'GIGBOUNTY',
    132,
    118,
    '700 22px "Plus Jakarta Sans", system-ui, sans-serif',
    'left',
    0.88,
  );
  stampFoilText(
    '2026',
    w - 64,
    118,
    '600 22px "JetBrains Mono", monospace',
    'right',
    0.84,
  );

  stampFoilText(
    'REWARD',
    centerX,
    144,
    '800 76px "Plus Jakarta Sans", system-ui, sans-serif',
    'center',
    0.96,
  );
  stampFoilText(
    'PASSPORT',
    centerX,
    220,
    '800 76px "Plus Jakarta Sans", system-ui, sans-serif',
    'center',
    0.96,
  );

  // Center Hero Emblem: Halftone Dot-Matrix Iridescent Silver Geometric "G" Logo
  const gridN = 23;
  const emblemSize = 480;
  const startX = centerX - emblemSize / 2;
  const startY = 472;
  const step = emblemSize / (gridN - 1);
  const dotR = step * 0.37;

  for (let row = 0; row < gridN; row++) {
    for (let col = 0; col < gridN; col++) {
      const u = col / (gridN - 1);
      const v = row / (gridN - 1);
      if (!isInsideGeometricG(u, v)) continue;

      const px = startX + col * step;
      const py = startY + row * step;

      ctx.beginPath();
      ctx.arc(px + 1.5, py + 2.5, dotR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(7, 13, 38, 0.58)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fillStyle = dotIridescentGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px - dotR * 0.25, py - dotR * 0.25, dotR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      fCtx.beginPath();
      fCtx.arc(px, py, dotR, 0, Math.PI * 2);
      fCtx.fillStyle = '#ffffff';
      fCtx.fill();

      bCtx.beginPath();
      bCtx.arc(px, py, dotR, 0, Math.PI * 2);
      bCtx.fillStyle = '#f0f0f0';
      bCtx.fill();
    }
  }

  // Bottom Center Holder Name — large, crisp, tracked silver-foil lettering
  const displayHolder = (holderName || 'GIGBOUNTY REWARDS')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, 30);

  const drawTrackedHolderName = (text: string, cx: number, cy: number) => {
    const maxAllowedWidth = 760;
    let fontSize = 48;
    let tracking = 5.5;

    const measureTracked = (size: number, track: number) => {
      ctx.font = `800 ${size}px "Plus Jakarta Sans", system-ui, sans-serif`;
      let total = 0;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        total += ctx.measureText(ch).width + (ch === ' ' ? size * 0.2 : 0);
        if (i < text.length - 1) total += track;
      }
      return total;
    };

    let measured = measureTracked(fontSize, tracking);
    while (measured > maxAllowedWidth && fontSize > 32) {
      fontSize -= 2;
      tracking = Math.max(2.5, tracking - 0.35);
      measured = measureTracked(fontSize, tracking);
    }

    const fontSpec = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const nameFoilGrad = ctx.createLinearGradient(
      cx - measured / 2,
      cy - 28,
      cx + measured / 2,
      cy + 28,
    );
    nameFoilGrad.addColorStop(0, '#f4f7ff');
    nameFoilGrad.addColorStop(0.5, '#ffffff');
    nameFoilGrad.addColorStop(1, '#dce5fc');

    const drawChars = (
      targetCtx: CanvasRenderingContext2D,
      fillStyle: string | CanvasGradient,
      offsetX: number,
      offsetY: number,
      alpha: number,
    ) => {
      targetCtx.save();
      targetCtx.font = fontSpec;
      targetCtx.textAlign = 'left';
      targetCtx.textBaseline = 'middle';
      targetCtx.globalAlpha = alpha;
      targetCtx.fillStyle = fillStyle;
      let cursorX = cx - measured / 2 + offsetX;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        targetCtx.fillText(ch, cursorX, cy + offsetY);
        cursorX += targetCtx.measureText(ch).width + (ch === ' ' ? fontSize * 0.2 : 0) + tracking;
      }
      targetCtx.restore();
    };

    drawChars(ctx, 'rgba(6, 12, 36, 0.82)', 2, 4, 1);
    drawChars(ctx, nameFoilGrad, 0, 0, 0.98);
    drawChars(fCtx, '#ffffff', 0, 0, 1);
    drawChars(bCtx, '#f0f0f0', 0, 0, 1);
  };

  drawTrackedHolderName(displayHolder, centerX, h - 134);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#CCCCCC';
  rCtx.fillRect(0, 0, w, h);
  rCtx.globalCompositeOperation = 'difference';
  rCtx.globalAlpha = 0.72;
  rCtx.drawImage(foilCanvas, 0, 0);

  return { albedoCanvas: canvas, foilCanvas, roughCanvas, bumpCanvas };
}

/**
 * Exact Back Cover: Pebble-grain royal blue leather + stitched border + right spine crease + blind-debossed Geometric G + colophon
 */
export function createBackCoverCanvas(): HTMLCanvasElement {
  const w = 768;
  const h = 1056;
  const { albedoCanvas: canvas } = createPebbleLeatherBase(w, h);
  const ctx = canvas.getContext('2d')!;

  // Subtle burnishing vignette matching Front Cover
  const vignette = ctx.createRadialGradient(
    w * 0.44,
    h * 0.45,
    w * 0.22,
    w * 0.48,
    h * 0.5,
    h * 0.66,
  );
  vignette.addColorStop(0, 'rgba(120, 155, 255, 0.08)');
  vignette.addColorStop(0.68, 'rgba(12, 22, 62, 0.1)');
  vignette.addColorStop(1, 'rgba(8, 15, 42, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Right-side vertical spine crease (mirror of front cover)
  const hingeGrad = ctx.createLinearGradient(w - 86, 0, w, 0);
  hingeGrad.addColorStop(0, 'rgba(10, 18, 52, 0)');
  hingeGrad.addColorStop(0.26, 'rgba(6, 12, 36, 0.68)');
  hingeGrad.addColorStop(0.4, 'rgba(130, 158, 245, 0.22)');
  hingeGrad.addColorStop(1, 'rgba(10, 18, 52, 0.58)');
  ctx.fillStyle = hingeGrad;
  ctx.fillRect(w - 86, 0, 86, h);

  // Subtle stitched perimeter border hugging the leather back cover
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 198, 245, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 96, h - 48, 34);
  ctx.stroke();
  ctx.restore();

  // Centered blind-debossed Geometric G silhouette
  const s = 152;
  const gx = (w - 48) / 2 - s / 2;
  const gy = h / 2 - s / 2;
  ctx.save();
  ctx.translate(gx, gy);
  ctx.fillStyle = '#111d4d';
  ctx.beginPath();
  ctx.rect(0, 0, s * 0.24, s);
  ctx.rect(0, 0, s, s * 0.24);
  ctx.rect(0, s * 0.76, s, s * 0.24);
  ctx.rect(s * 0.76, s * 0.44, s * 0.24, s * 0.56);
  ctx.rect(s * 0.47, s * 0.44, s * 0.53, s * 0.24);
  ctx.fill();
  ctx.restore();

  // Bottom colophon
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 238, 255, 0.78)';
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GIGBOUNTY  REWARD  PASSPORT', (w - 36) / 2, h - 74);

  return canvas;
}

const frontCoverDataUrlCache = new Map<string, string>();
let backCoverDataUrlCache: string | null = null;

export function getFrontCoverDataUrl(holderName: string): string {
  if (typeof document === 'undefined') return '';
  const key = (holderName || 'GIGBOUNTY REWARDS').trim().toUpperCase();
  const cached = frontCoverDataUrlCache.get(key);
  if (cached) return cached;
  const { albedoCanvas } = createFrontCoverCanvases(holderName);
  const url = albedoCanvas.toDataURL('image/png');
  frontCoverDataUrlCache.set(key, url);
  return url;
}

export function getBackCoverDataUrl(): string {
  if (typeof document === 'undefined') return '';
  if (backCoverDataUrlCache) return backCoverDataUrlCache;
  const canvas = createBackCoverCanvas();
  backCoverDataUrlCache = canvas.toDataURL('image/png');
  return backCoverDataUrlCache;
}
