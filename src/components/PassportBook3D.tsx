import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface PassportBook3DProps {
  isOpening: boolean;
  side?: 'front' | 'back';
  holderName?: string;
  onBookClick: () => void;
  onOpenAnimationComplete?: () => void;
  onDragProgressChange?: (progress: number) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRoundedBookShape(width: number, height: number, outerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const r = outerRadius;
  const y0 = -height / 2;
  const y1 = height / 2;

  shape.moveTo(0, y0);
  shape.lineTo(width - r, y0);
  shape.quadraticCurveTo(width, y0, width, y0 + r);
  shape.lineTo(width, y1 - r);
  shape.quadraticCurveTo(width, y1, width - r, y1);
  shape.lineTo(0, y1);
  shape.closePath();
  return shape;
}

/**
 * Generates high-relief tactile Voronoi-like pebble-grain leather height & albedo grain canvas
 * matching the signature textured royal-indigo pebble leather of the 2026 Wrapped Passport.
 */
function createPebbleLeatherBase(w: number, h: number): {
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

  // Rich deep royal-indigo leather crevice base (exact match to Reference Images 1 & 9)
  const baseGrad = aCtx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#22357a');
  baseGrad.addColorStop(0.5, '#1b2c69');
  baseGrad.addColorStop(1, '#142254');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#2a2a2a';
  bCtx.fillRect(0, 0, w, h);

  // Tightly packed organic pebble leather cells (subtle sheen, deep stitched crevices)
  const cell = 13;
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

      // Subtle dark crease outline
      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.rotate(angle);
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx + 1.1, ry + 1.1, 0, 0, Math.PI * 2);
      aCtx.fillStyle = 'rgba(8, 14, 38, 0.36)';
      aCtx.fill();

      // Natural velvety pebble dome (subtle contrast so it reads as real tumbled leather)
      const domeGrad = aCtx.createRadialGradient(-rx * 0.25, -ry * 0.25, rx * 0.08, 0, 0, Math.max(rx, ry));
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

      // Matching bump dome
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

/**
 * Checks whether a normalized (u, v) in [0..1] x [0..1] falls inside the user's exact Geometric "G" Logo
 * (matching Purple_Gradient_Geometric_G_Logo_f73af2af.png proportions).
 */
function isInsideGeometricG(u: number, v: number): boolean {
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

function createFrontCoverPbrMaps(
  maxAnisotropy: number,
  holderName: string,
): {
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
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
  const vignette = ctx.createRadialGradient(w * 0.56, h * 0.45, w * 0.25, w * 0.52, h * 0.5, h * 0.66);
  vignette.addColorStop(0, 'rgba(120, 155, 255, 0.08)');
  vignette.addColorStop(0.68, 'rgba(12, 22, 62, 0.1)');
  vignette.addColorStop(1, 'rgba(8, 15, 42, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  // Left vertical pressed spine hinge groove (exact feature on Image 1!)
  const hingeGrad = ctx.createLinearGradient(0, 0, 112, 0);
  hingeGrad.addColorStop(0, 'rgba(10, 18, 52, 0.58)');
  hingeGrad.addColorStop(0.45, 'rgba(18, 30, 78, 0.16)');
  hingeGrad.addColorStop(0.64, 'rgba(130, 158, 245, 0.24)');
  hingeGrad.addColorStop(0.74, 'rgba(6, 12, 36, 0.68)');
  hingeGrad.addColorStop(0.84, 'rgba(120, 150, 240, 0.18)');
  hingeGrad.addColorStop(1, 'rgba(10, 18, 52, 0)');
  ctx.fillStyle = hingeGrad;
  ctx.fillRect(0, 0, 112, h);

  // Subtle dark recess in bump along spine hinge groove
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

  // Cool Silver-Iridescent Foil Gradient (matching Image 1's silver/periwinkle foil!)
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
    // Deep pressed deboss shadow under foil
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(7, 13, 38, 0.62)';
    ctx.fillText(text, x + 1.5, y + 3);
    // Foil face
    ctx.globalAlpha = alpha;
    ctx.fillStyle = foilGrad;
    ctx.fillText(text, x, y);
    ctx.restore();

    // Foil specular mask
    fCtx.save();
    fCtx.font = font;
    fCtx.textAlign = align;
    fCtx.textBaseline = 'middle';
    fCtx.fillStyle = '#ffffff';
    fCtx.fillText(text, x, y);
    fCtx.restore();

    // Subtle emboss depression on bump map
    bCtx.save();
    bCtx.font = font;
    bCtx.textAlign = align;
    bCtx.textBaseline = 'middle';
    bCtx.fillStyle = '#e8e8e8';
    bCtx.fillText(text, x, y);
    bCtx.restore();
  };

  // Exact Image 1 Top Header Row: Left Brand · Center Stacked Title · Right Year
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

  // Stacked Bold Center Title: REWARD / PASSPORT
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

  // Center Hero Emblem: Halftone Dot-Matrix Iridescent Silver Geometric "G" Logo!
  // Matches the exact dotted silver metallic emblem style of Image 1, shaped as user's Geometric G!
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

      // Deboss dark shadow
      ctx.beginPath();
      ctx.arc(px + 1.5, py + 2.5, dotR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(7, 13, 38, 0.58)';
      ctx.fill();

      // Metallic silver-iridescent dot
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fillStyle = dotIridescentGrad;
      ctx.fill();

      // Crisp micro-specular highlight on top-left of each dot
      ctx.beginPath();
      ctx.arc(px - dotR * 0.25, py - dotR * 0.25, dotR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      // Foil metallic mask dot
      fCtx.beginPath();
      fCtx.arc(px, py, dotR, 0, Math.PI * 2);
      fCtx.fillStyle = '#ffffff';
      fCtx.fill();

      // Bump dot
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
    const nameFoilGrad = ctx.createLinearGradient(cx - measured / 2, cy - 28, cx + measured / 2, cy + 28);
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

    // Deep crisp deboss shadow + bright readable silver-white foil face
    drawChars(ctx, 'rgba(6, 12, 36, 0.82)', 2, 4, 1);
    drawChars(ctx, nameFoilGrad, 0, 0, 0.98);
    drawChars(fCtx, '#ffffff', 0, 0, 1);
    drawChars(bCtx, '#f0f0f0', 0, 0, 1);
  };

  drawTrackedHolderName(displayHolder, centerX, h - 134);

  // Roughness Map: tactile matte pebble leather (0.80) vs smooth metallic foil (0.22)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#CCCCCC';
  rCtx.fillRect(0, 0, w, h);
  rCtx.globalCompositeOperation = 'difference';
  rCtx.globalAlpha = 0.72;
  rCtx.drawImage(foilCanvas, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const metalnessMap = new THREE.CanvasTexture(foilCanvas);
  metalnessMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, metalnessMap, roughnessMap, bumpMap };
}

/**
 * Exact Image 9 Back Cover: Pebble-grain royal blue leather + blind-debossed Geometric G + colophon
 */
function createBackCoverTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 640;
  const h = 880;
  const { albedoCanvas: canvas } = createPebbleLeatherBase(w, h);
  const ctx = canvas.getContext('2d')!;

  // Right-side vertical spine crease (mirror of front cover, matching Image 9!)
  const hingeGrad = ctx.createLinearGradient(w - 72, 0, w, 0);
  hingeGrad.addColorStop(0, 'rgba(10, 18, 52, 0)');
  hingeGrad.addColorStop(0.28, 'rgba(6, 12, 36, 0.65)');
  hingeGrad.addColorStop(0.42, 'rgba(130, 158, 245, 0.2)');
  hingeGrad.addColorStop(1, 'rgba(10, 18, 52, 0.55)');
  ctx.fillStyle = hingeGrad;
  ctx.fillRect(w - 72, 0, 72, h);

  // Centered blind-debossed Geometric G silhouette
  const s = 128;
  const gx = (w - 40) / 2 - s / 2;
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

  // Bottom colophon matching "AI STUDIO BUILDER PASSPORT" in Image 9
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 238, 255, 0.78)';
  ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GIGBOUNTY  REWARD  PASSPORT', (w - 30) / 2, h - 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPageEdgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ece5d6';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 512; i += 4) {
    const shade = i % 12 === 0 ? '#bfb49f' : i % 8 === 0 ? '#d9d0be' : '#f3eee3';
    ctx.fillStyle = shade;
    ctx.fillRect(0, i, 512, 1.8);
    ctx.fillStyle = i % 8 === 0 ? 'rgba(95, 84, 66, 0.26)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(i, 0, 1.8, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 36, 256, 256, 205);
  grad.addColorStop(0, 'rgba(4, 24, 14, 0.72)');
  grad.addColorStop(0.5, 'rgba(4, 24, 14, 0.36)');
  grad.addColorStop(0.78, 'rgba(4, 24, 14, 0.1)');
  grad.addColorStop(1, 'rgba(4, 24, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function PassportBook3D({
  isOpening,
  side = 'front',
  holderName = 'GIGBOUNTY REWARDS',
  onBookClick,
  onOpenAnimationComplete,
  onDragProgressChange,
}: PassportBook3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const isOpeningRef = useRef(isOpening);
  const onBookClickRef = useRef(onBookClick);
  const onOpenDoneRef = useRef(onOpenAnimationComplete);
  const onDragProgressRef = useRef(onDragProgressChange);
  const triggerRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isOpeningRef.current = isOpening;
    triggerRenderRef.current?.();
  }, [isOpening]);

  useEffect(() => {
    onBookClickRef.current = onBookClick;
    onOpenDoneRef.current = onOpenAnimationComplete;
    onDragProgressRef.current = onDragProgressChange;
  }, [onBookClick, onOpenAnimationComplete, onDragProgressChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Overhead flat-lay studio camera matching Image 1 with full drag-to-rotate headroom
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
    camera.position.set(0.08, 0.25, 9.6);
    camera.lookAt(0, 0, 0);

    // Balanced daylight studio lighting matching sunlit cutting-mat photography
    const hemiLight = new THREE.HemisphereLight(0xeef4ff, 0x16442a, 0.56);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7e6, 1.45);
    keyLight.position.set(3.8, 5.5, 6.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbcd4ff, 0.65);
    rimLight.position.set(-4.8, 2.8, 2.2);
    scene.add(rimLight);

    // Physical Passport Dimensions (matching exact aspect ratio of Image 1)
    const bookW = 3.04;
    const bookH = 4.18;
    const coverT = 0.068;
    const pagesT = 0.28;
    const totalT = coverT * 2 + pagesT;
    const cornerR = 0.2;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const frontPbr = createFrontCoverPbrMaps(maxAniso, holderName);
    const backCoverTex = createBackCoverTexture(maxAniso);
    const pageEdgeTex = createPageEdgeTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    const leatherMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x22367c,
      roughness: 0.78,
      metalness: 0.05,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.035,
      clearcoat: 0.04,
      clearcoatRoughness: 0.65,
    });

    const frontFaceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: frontPbr.map,
      metalnessMap: frontPbr.metalnessMap,
      roughnessMap: frontPbr.roughnessMap,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.042,
      metalness: 0.88,
      roughness: 0.92,
      envMapIntensity: 1.12,
      clearcoat: 0.06,
      clearcoatRoughness: 0.52,
    });

    const backFaceMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: backCoverTex,
      bumpMap: frontPbr.bumpMap,
      bumpScale: 0.036,
      roughness: 0.82,
      metalness: 0.04,
    });

    const pastedownMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a2c6b,
      roughness: 0.88,
      metalness: 0.02,
    });

    const paperTopMaterial = new THREE.MeshStandardMaterial({
      color: 0xf4f0e7,
      roughness: 0.9,
      metalness: 0.0,
    });

    const paperEdgeMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pageEdgeTex,
      roughness: 0.84,
      metalness: 0.02,
    });

    const bookRoot = new THREE.Group();
    scene.add(bookRoot);

    const bookPivot = new THREE.Group();
    bookPivot.position.set(-bookW / 2, 0, 0);
    bookRoot.add(bookPivot);

    // Grounded soft desk shadow directly beneath book
    const shadowPlaneGeo = new THREE.PlaneGeometry(4.6, 5.5);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.set(bookW / 2 + 0.12, -0.14, -totalT / 2 - 0.16);
    bookPivot.add(shadowPlane);

    const coverShape = createRoundedBookShape(bookW, bookH, cornerR);
    const artworkPlaneGeo = new THREE.ShapeGeometry(coverShape, 18);
    const posAttr = artworkPlaneGeo.attributes.position;
    const uvArray = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvArray[i * 2] = posAttr.getX(i) / bookW;
      uvArray[i * 2 + 1] = (posAttr.getY(i) + bookH / 2) / bookH;
    }
    artworkPlaneGeo.setAttribute('uv', new THREE.BufferAttribute(uvArray, 2));

    // Back leather cover slab + Image 9 back cover artwork inside spine-anchored Back Hinge Group
    const coverGeo = new THREE.ExtrudeGeometry(coverShape, {
      depth: coverT,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 4,
      curveSegments: 18,
    });
    const backHinge = new THREE.Group();
    backHinge.position.set(0, 0, -pagesT / 2);
    bookPivot.add(backHinge);

    const backCoverMesh = new THREE.Mesh(coverGeo, leatherMaterial);
    backCoverMesh.position.set(0, 0, -coverT);
    backHinge.add(backCoverMesh);

    backFaceMaterial.polygonOffset = true;
    backFaceMaterial.polygonOffsetFactor = -1;
    backFaceMaterial.polygonOffsetUnits = -1;
    const backArtworkPlate = new THREE.Mesh(artworkPlaneGeo, backFaceMaterial);
    backArtworkPlate.rotation.y = Math.PI;
    backArtworkPlate.position.set(bookW, 0, -coverT - 0.02);
    backHinge.add(backArtworkPlate);

    const backInsideLining = new THREE.Mesh(artworkPlaneGeo, pastedownMaterial);
    backInsideLining.position.set(0, 0, 0.018);
    backHinge.add(backInsideLining);

    // Inset ivory pages block
    const pagesShape = createRoundedBookShape(bookW - 0.09, bookH - 0.12, cornerR - 0.04);
    const pagesGeo = new THREE.ExtrudeGeometry(pagesShape, {
      depth: pagesT,
      bevelEnabled: false,
      curveSegments: 16,
    });
    const pagesMesh = new THREE.Mesh(pagesGeo, [paperTopMaterial, paperEdgeMaterial]);
    pagesMesh.position.set(0.02, 0, -pagesT / 2);
    bookPivot.add(pagesMesh);

    // Smooth curved pebble leather spine wrapping left edge
    const spineRadius = totalT / 2 + 0.018;
    const spineGeo = new THREE.CylinderGeometry(
      spineRadius,
      spineRadius,
      bookH + 0.025,
      24,
      1,
      false,
      Math.PI,
      Math.PI,
    );
    const spineMesh = new THREE.Mesh(spineGeo, leatherMaterial);
    spineMesh.position.set(0.01, 0, 0);
    bookPivot.add(spineMesh);

    // Inner flutter paper leaf during opening animation
    const firstLeafPivot = new THREE.Group();
    firstLeafPivot.position.set(0.03, 0, pagesT / 2 + 0.005);
    bookPivot.add(firstLeafPivot);

    const firstLeafGeo = new THREE.ShapeGeometry(pagesShape, 12);
    const firstLeafMat = new THREE.MeshStandardMaterial({
      color: 0xf4f0e7,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const firstLeafMesh = new THREE.Mesh(firstLeafGeo, firstLeafMat);
    firstLeafPivot.add(firstLeafMesh);

    // Front Cover Hinge Group
    const frontHinge = new THREE.Group();
    frontHinge.position.set(0, 0, pagesT / 2);
    bookPivot.add(frontHinge);

    const frontCoverSlab = new THREE.Mesh(coverGeo, leatherMaterial);
    frontHinge.add(frontCoverSlab);

    frontFaceMaterial.polygonOffset = true;
    frontFaceMaterial.polygonOffsetFactor = -1;
    frontFaceMaterial.polygonOffsetUnits = -1;
    const frontArtworkPlate = new THREE.Mesh(artworkPlaneGeo, frontFaceMaterial);
    frontArtworkPlate.position.set(0, 0, coverT + 0.02);
    frontHinge.add(frontArtworkPlate);

    const insideLining = new THREE.Mesh(artworkPlaneGeo, pastedownMaterial);
    insideLining.rotation.y = Math.PI;
    insideLining.position.set(bookW, 0, -0.02);
    frontHinge.add(insideLining);

    // Grounded flat-lay book: NO full-book 360 spinning! Dragging left (front) or right (back)
    // physically hinges the hard cover open in lockstep with the user's cursor arrow.
    const isBack = side === 'back';
    let pointerHoverX = 0;
    let pointerHoverY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMovedDist = 0;
    let dragOpenTarget = 0;

    const restRotX = -0.025;
    const baseRotY = isBack ? Math.PI : 0;
    const restRotY = baseRotY + (isBack ? 0.025 : -0.025);
    let currentRotX = restRotX;
    let currentRotY = restRotY;
    let currentPosY = -0.18;
    let openProgress = 0;
    let notifiedOpenComplete = false;
    let lastReportedDrag = 0;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      currentPosY = 0;
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function stepAndRender() {
      if (disposed) return;
      renderDirty = false;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const opening = isOpeningRef.current;

      // Subtle foil glint on hover only — book stays firmly grounded, never spins around
      const hoverScale = isDragging || opening ? 0 : 1;
      const targetRotX = restRotX + pointerHoverY * 0.035 * hoverScale;
      const targetRotY = restRotY + pointerHoverX * 0.045 * hoverScale;
      const targetPosY = 0;

      const dampFactor = 1 - Math.exp(-9.0 * dt);
      currentRotX += (targetRotX - currentRotX) * dampFactor;
      currentRotY += (targetRotY - currentRotY) * dampFactor;
      currentPosY += (targetPosY - currentPosY) * dampFactor;

      if (opening) {
        openProgress = Math.min(1, openProgress + dt * (reducedMotion ? 6 : 2.3));
      } else if (isDragging) {
        // Track cursor arrow smoothly 1:1 while user pulls the cover open
        const dragDamp = 1 - Math.exp(-18.0 * dt);
        openProgress += (dragOpenTarget - openProgress) * dragDamp;
        notifiedOpenComplete = false;
      } else {
        // Spring gently shut if released before commit threshold
        openProgress = Math.max(0, openProgress - dt * 3.8);
        notifiedOpenComplete = false;
      }

      if (Math.abs(openProgress - lastReportedDrag) > 0.02) {
        lastReportedDrag = openProgress;
        onDragProgressRef.current?.(openProgress);
      }

      const easedOpen = isDragging
        ? openProgress
        : 1 - Math.pow(1 - openProgress, 3);
      const leafEased = Math.max(0, (openProgress - 0.16) / 0.84);
      const smoothLeaf = leafEased * leafEased * (3 - 2 * leafEased);

      if (!isBack) {
        frontHinge.rotation.y = -easedOpen * Math.PI * 0.92;
        backHinge.rotation.y = 0;
        firstLeafPivot.rotation.y = -smoothLeaf * Math.PI * 0.18;
        bookRoot.position.x = easedOpen * 1.48;
      } else {
        frontHinge.rotation.y = 0;
        backHinge.rotation.y = easedOpen * Math.PI * 0.92;
        firstLeafPivot.rotation.y = 0;
        bookRoot.position.x = -easedOpen * 1.48;
      }

      bookRoot.position.y = currentPosY;
      bookRoot.rotation.x = currentRotX;
      bookRoot.rotation.y = currentRotY;

      camera.position.z = 9.6 + easedOpen * 0.4;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      if (opening && openProgress >= 1 && !notifiedOpenComplete) {
        notifiedOpenComplete = true;
        onOpenDoneRef.current?.();
      }

      const stillSettling =
        isDragging ||
        Math.abs(targetRotX - currentRotX) > 0.0015 ||
        Math.abs(targetRotY - currentRotY) > 0.0015 ||
        Math.abs(targetPosY - currentPosY) > 0.002 ||
        (opening && openProgress < 1) ||
        (!opening && openProgress > 0.001);

      const done = () => {
        renderBusy = false;
        if (disposed) return;
        if (renderDirty || stillSettling) {
          requestRender();
        }
      };

      if (isSoftwareGl) afterDraw(done);
      else done();
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(stepAndRender);
    }

    triggerRenderRef.current = requestRender;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    const handlePointerDown = (e: PointerEvent) => {
      if (isOpeningRef.current) return;
      isDragging = true;
      dragMovedDist = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragOpenTarget = 0;
      renderer.domElement.style.cursor = 'grabbing';
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      requestRender();
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (isDragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        dragMovedDist = Math.max(dragMovedDist, Math.hypot(dx, dy));
        const dragSpan = Math.min(300, Math.max(190, rect.width * 0.42));
        // Front cover opens as you pull LEFT (dx < 0); Back cover reopens as you pull RIGHT (dx > 0)
        const rawProgress = isBack ? dx / dragSpan : -dx / dragSpan;
        dragOpenTarget = THREE.MathUtils.clamp(rawProgress, 0, 0.94);
      } else {
        pointerHoverX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerHoverY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      }
      requestRender();
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const committedDrag = dragOpenTarget >= 0.22;
      const simpleClick = dragMovedDist < 8;
      if ((committedDrag || simpleClick) && !isOpeningRef.current) {
        onBookClickRef.current();
      } else {
        dragOpenTarget = 0;
      }
      requestRender();
    };

    const handlePointerLeave = () => {
      if (!isDragging) {
        pointerHoverX = 0;
        pointerHoverY = 0;
        requestRender();
      }
    };

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };

    const handleContextRestored = () => {
      setWebglFailed(false);
      requestRender();
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      triggerRenderRef.current = null;
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      coverGeo.dispose();
      pagesGeo.dispose();
      spineGeo.dispose();
      firstLeafGeo.dispose();
      artworkPlaneGeo.dispose();
      shadowPlaneGeo.dispose();

      leatherMaterial.dispose();
      frontFaceMaterial.dispose();
      backFaceMaterial.dispose();
      pastedownMaterial.dispose();
      paperTopMaterial.dispose();
      paperEdgeMaterial.dispose();
      firstLeafMat.dispose();
      shadowPlaneMat.dispose();

      frontPbr.map.dispose();
      frontPbr.metalnessMap.dispose();
      frontPbr.roughnessMap.dispose();
      frontPbr.bumpMap.dispose();
      backCoverTex.dispose();
      pageEdgeTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [holderName, side]);

  if (webglFailed) {
    return (
      <div
        onClick={onBookClick}
        className="relative mx-auto w-[310px] sm:w-[360px] aspect-[3/4.1] rounded-r-2xl rounded-l-sm bg-[#23377e] p-7 flex flex-col items-center justify-between text-[#dde4f8] cursor-pointer select-none shadow-2xl"
        data-testid="passport-cover-fallback"
      >
        {side === 'back' ? (
          <>
            <div />
            <div className="w-24 h-24 flex items-center justify-center opacity-75">
              <svg viewBox="0 0 100 100" className="w-full h-full" fill="#111d4d">
                <path d="M16 14 H84 V32 H35 V68 H65 V56 H49 V40 H84 V86 H16 Z" />
              </svg>
            </div>
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase">
              GIGBOUNTY REWARD PASSPORT
            </div>
          </>
        ) : (
          <>
            <div className="w-full flex items-start justify-between text-[11px] font-bold tracking-widest">
              <span>GIGBOUNTY</span>
              <span className="font-mono">2026</span>
            </div>
            <div className="text-center font-sans text-3xl font-extrabold leading-none tracking-tight">
              <div>REWARD</div>
              <div>PASSPORT</div>
            </div>
            <div className="w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="w-full h-full" fill="#dce3f8">
                <path d="M16 14 H84 V32 H35 V68 H65 V56 H49 V40 H84 V86 H16 Z" />
              </svg>
            </div>
            <div className="text-base sm:text-lg font-extrabold tracking-[0.18em] uppercase text-center leading-tight">
              {holderName}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid={side === 'back' ? 'passport-3d-back-canvas' : 'passport-3d-canvas'}
      className="relative z-10 w-full max-w-[740px] h-[440px] sm:h-[520px] lg:h-[545px] mx-auto"
      aria-label={
        side === 'back'
          ? 'GigBounty 2026 Reward Passport Back Cover — drag right or click to reopen last page'
          : 'Interactive 3D GigBounty 2026 Reward Passport Cover — drag left or click to open'
      }
    />
  );
}
