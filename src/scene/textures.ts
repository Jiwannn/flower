import * as THREE from 'three';

export interface BotanicalTextures {
  petalBump: THREE.CanvasTexture;
  leafMap: THREE.CanvasTexture;
  leafBump: THREE.CanvasTexture;
  leafAlpha: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export interface PetalTextureOptions {
  baseColor: string;
  midColor: string;
  tipColor: string;
  rimColor?: string;
  stripeColor?: string;
  speckleColor?: string;
  size?: number;
  skipGrain?: boolean;
}

const petalTextureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates (and caches) a multi-tonal botanical petal texture with nectar throat,
 * organic watercolor washes, branching veins, optional central flame, picotee rim,
 * and botanical freckles.
 */
export function createPetalAlbedoTexture(
  baseOrOpts: string | PetalTextureOptions,
  midColorArg?: string,
  tipColorArg?: string,
  speckleColorArg?: string
): THREE.CanvasTexture {
  const opts: PetalTextureOptions =
    typeof baseOrOpts === 'string'
      ? {
          baseColor: baseOrOpts,
          midColor: midColorArg ?? baseOrOpts,
          tipColor: tipColorArg ?? midColorArg ?? baseOrOpts,
          speckleColor: speckleColorArg,
        }
      : baseOrOpts;

  const size = opts.size ?? 512;
  const cacheKey = `${size}|${opts.baseColor}|${opts.midColor}|${opts.tipColor}|${opts.rimColor ?? ''}|${opts.stripeColor ?? ''}|${opts.speckleColor ?? ''}`;
  const cached = petalTextureCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // 1. Rich multi-stop longitudinal gradient (v=0 base claw -> v=1 petal tip)
  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0.0, opts.baseColor);
  grad.addColorStop(0.22, opts.midColor);
  grad.addColorStop(0.76, opts.tipColor);
  grad.addColorStop(1.0, opts.rimColor ?? opts.tipColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 2. Picotee / sunlit edge tint around upper curved border
  if (opts.rimColor) {
    const rimGrad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.72,
      size * 0.22,
      size * 0.5,
      size * 0.52,
      size * 0.56
    );
    rimGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    rimGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
    rimGrad.addColorStop(1, opts.rimColor);
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();
  }

  // 3. Organic watercolor pigment variation washes so petals aren't flat
  ctx.save();
  for (let w = 0; w < 10; w++) {
    const cx = size * (0.2 + ((w * 37) % 60) / 100);
    const cy = size * (0.15 + ((w * 53) % 70) / 100);
    const rad = size * (0.18 + ((w * 19) % 22) / 100);
    const wash = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    wash.addColorStop(0, w % 2 === 0 ? opts.midColor : opts.baseColor);
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.restore();

  // 4. Optional central flame / nectar stripe (lilies, striped roses)
  if (opts.stripeColor) {
    const stripe = ctx.createRadialGradient(
      size * 0.5,
      size * 0.78,
      6,
      size * 0.5,
      size * 0.55,
      size * 0.44
    );
    stripe.addColorStop(0, opts.stripeColor);
    stripe.addColorStop(0.65, opts.stripeColor);
    stripe.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.scale(0.55, 1.0);
    ctx.fillStyle = stripe;
    ctx.fillRect(size * 0.42, 0, size, size);
    ctx.restore();
  }

  // 5. Luminous nectar throat glow near claw
  const radial = ctx.createRadialGradient(size * 0.5, size * 0.98, 6, size * 0.5, size * 0.76, size * 0.45);
  radial.addColorStop(0, 'rgba(255, 242, 195, 0.38)');
  radial.addColorStop(0.55, 'rgba(255, 255, 255, 0.08)');
  radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, size, size);

  // 6. Visible primary & secondary vascular botanical veins
  ctx.save();
  for (let i = -18; i <= 18; i++) {
    const t = i / 18;
    ctx.beginPath();
    const startX = size * 0.5 + t * 20;
    const startY = size * 0.99;
    const cp1X = size * 0.5 + t * size * 0.24;
    const cp1Y = size * 0.6;
    const endX = size * 0.5 + t * size * 0.49;
    const endY = size * 0.03;

    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(cp1X, cp1Y, endX, endY);
    ctx.lineWidth = i === 0 ? 2.6 : Math.abs(i) % 3 === 0 ? 1.6 : 0.95;
    ctx.strokeStyle =
      Math.abs(i) % 2 === 0 ? 'rgba(255, 248, 240, 0.18)' : 'rgba(65, 10, 28, 0.14)';
    ctx.stroke();
  }
  ctx.restore();

  // 7. Botanical speckles / freckles
  if (opts.speckleColor) {
    ctx.save();
    ctx.fillStyle = opts.speckleColor;
    for (let i = 0; i < 85; i++) {
      const rx = (Math.sin(i * 78.233) * 0.5 + 0.5) * 0.46 - 0.23;
      const ry = (Math.sin(i * 45.164) * 0.5 + 0.5) * 0.46 + 0.36;
      const x = size * (0.5 + rx * (1 - ry * 0.35));
      const y = size * ry;
      const r = 1.8 + ((i * 13) % 4);
      ctx.globalAlpha = 0.55 + ((i * 7) % 5) * 0.08;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 1.45, rx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 8. Fine velvety cellular micro-grain (optional so mobile startup stays instant)
  if (size >= 512 && !opts.skipGrain) {
    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 9 - 4.5;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  petalTextureCache.set(cacheKey, texture);
  return texture;
}

function createPetalBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = -12; i <= 12; i++) {
    const t = i / 12;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + t * 10, size);
    ctx.quadraticCurveTo(
      size * 0.5 + t * size * 0.22,
      size * 0.6,
      size * 0.5 + t * size * 0.46,
      0
    );
    ctx.lineWidth = i === 0 ? 3 : 1.6;
    ctx.strokeStyle = 'rgba(215, 215, 215, 0.38)';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createLeafTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  alpha: THREE.CanvasTexture;
} {
  const size = 256;

  // Color map
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const grad = cCtx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, '#1e4221');
  grad.addColorStop(0.5, '#336634');
  grad.addColorStop(0.88, '#548c44');
  grad.addColorStop(1, '#759c4d');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  // Subtle reddish-bronze edge blush like fresh rose leaves
  const leafEdge = cCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.25, size * 0.5, size * 0.5, size * 0.56);
  leafEdge.addColorStop(0, 'rgba(0,0,0,0)');
  leafEdge.addColorStop(0.75, 'rgba(0,0,0,0)');
  leafEdge.addColorStop(1, 'rgba(130, 52, 58, 0.35)');
  cCtx.fillStyle = leafEdge;
  cCtx.fillRect(0, 0, size, size);

  // Midrib and lateral veins
  cCtx.strokeStyle = 'rgba(130, 178, 108, 0.42)';
  cCtx.lineWidth = 2.6;
  cCtx.beginPath();
  cCtx.moveTo(size * 0.5, size);
  cCtx.lineTo(size * 0.5, 10);
  cCtx.stroke();

  cCtx.lineWidth = 1.3;
  for (let i = 1; i <= 7; i++) {
    const y = size * (1 - i / 8.5);
    const span = Math.sin((i / 8) * Math.PI) * size * 0.36;
    for (const dir of [-1, 1]) {
      cCtx.beginPath();
      cCtx.moveTo(size * 0.5, y);
      cCtx.quadraticCurveTo(size * 0.5 + dir * span * 0.55, y - 10, size * 0.5 + dir * span, y - 24);
      cCtx.stroke();
    }
  }

  // Bump map
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);
  bCtx.strokeStyle = '#c8c8c8';
  bCtx.lineWidth = 3;
  bCtx.beginPath();
  bCtx.moveTo(size * 0.5, size);
  bCtx.lineTo(size * 0.5, 10);
  bCtx.stroke();
  bCtx.lineWidth = 1.5;
  for (let i = 1; i <= 7; i++) {
    const y = size * (1 - i / 8.5);
    const span = Math.sin((i / 8) * Math.PI) * size * 0.36;
    for (const dir of [-1, 1]) {
      bCtx.beginPath();
      bCtx.moveTo(size * 0.5, y);
      bCtx.quadraticCurveTo(size * 0.5 + dir * span * 0.55, y - 10, size * 0.5 + dir * span, y - 24);
      bCtx.stroke();
    }
  }

  // Alpha silhouette with subtle serrated margin
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#ffffff';
  aCtx.beginPath();
  aCtx.moveTo(size * 0.5, size * 0.96);

  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = size * (0.96 - t * 0.9);
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.44;
    const serration = i > 2 && i < steps - 1 ? (i % 2 === 0 ? 0.025 : -0.008) : 0;
    const x = size * (0.5 + env + serration);
    aCtx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const y = size * (0.96 - t * 0.9);
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.44;
    const serration = i > 2 && i < steps - 1 ? (i % 2 === 0 ? 0.025 : -0.008) : 0;
    const x = size * (0.5 - env - serration);
    aCtx.lineTo(x, y);
  }
  aCtx.closePath();
  aCtx.fill();

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bCanvas);
  const alpha = new THREE.CanvasTexture(aCanvas);
  return { map, bump, alpha };
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 245, 225, 1)');
  grad.addColorStop(0.25, 'rgba(255, 220, 175, 0.7)');
  grad.addColorStop(0.65, 'rgba(255, 180, 145, 0.16)');
  grad.addColorStop(1, 'rgba(255, 180, 145, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBotanicalTextures(): BotanicalTextures {
  const petalBump = createPetalBumpTexture();
  const { map: leafMap, bump: leafBump, alpha: leafAlpha } = createLeafTextures();
  const glowSprite = createGlowSpriteTexture();

  return {
    petalBump,
    leafMap,
    leafBump,
    leafAlpha,
    glowSprite,
    dispose: () => {
      petalBump.dispose();
      leafMap.dispose();
      leafBump.dispose();
      leafAlpha.dispose();
      glowSprite.dispose();
      for (const tex of petalTextureCache.values()) {
        tex.dispose();
      }
      petalTextureCache.clear();
    },
  };
}

/**
 * Generates a warm studio/garden environment map via PMREMGenerator so
 * petals, leaves, and glass vase receive soft realistic reflections.
 */
export function createWarmStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#12090f');

  // HDR studio light strips & softboxes for crisp curved-glass specular reflections
  const panels: Array<{
    pos: [number, number, number];
    rot?: [number, number, number];
    scale: [number, number, number];
    rgb: [number, number, number];
  }> = [
    { pos: [0, 8.5, 2], scale: [10, 0.3, 8], rgb: [1.8, 1.65, 1.5] }, // overhead softbox
    { pos: [-7.5, 3.2, 4.5], rot: [0, 0.55, 0], scale: [0.3, 8.5, 1.6], rgb: [2.6, 2.35, 2.25] }, // crisp left glass strip
    { pos: [7.5, 3.6, 3.2], rot: [0, -0.45, 0], scale: [0.3, 8.5, 1.1], rgb: [2.4, 2.2, 1.95] }, // crisp right glass strip
    { pos: [5.5, 4.0, -6.5], rot: [0, 0.65, 0], scale: [0.3, 7.5, 2.4], rgb: [2.1, 1.7, 1.8] }, // warm rose rim strip
    { pos: [-5.5, 2.5, -5.5], scale: [0.3, 6.0, 4.0], rgb: [1.2, 0.85, 0.95] }, // soft plum fill
    { pos: [0, -6, 0], scale: [14, 0.4, 14], rgb: [0.22, 0.11, 0.16] }, // floor bounce
  ];

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tempMats: THREE.MeshBasicMaterial[] = [];
  for (const p of panels) {
    const color = new THREE.Color().setRGB(p.rgb[0], p.rgb[1], p.rgb[2]);
    const mat = new THREE.MeshBasicMaterial({ color });
    tempMats.push(mat);
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.position.set(...p.pos);
    if (p.rot) mesh.rotation.set(...p.rot);
    mesh.scale.set(...p.scale);
    envScene.add(mesh);
  }

  const renderTarget = pmrem.fromScene(envScene, 0.025);
  boxGeo.dispose();
  for (const m of tempMats) m.dispose();
  pmrem.dispose();
  return renderTarget.texture;
}

/**
 * Generates an ivory parchment calligraphy gift-tag texture hung from the vase ribbon.
 */
export function createKeepsakeTagTexture(
  recipientName: string,
  subtitle: string,
  dateLabel: string
): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fffaf2');
  bg.addColorStop(1, '#f4e5d4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine gold border
  ctx.strokeStyle = '#c49a6c';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Eyelet hole mark
  ctx.beginPath();
  ctx.arc(w / 2, 42, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#d4b082';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9a6868';
  ctx.font = '600 18px Georgia, serif';
  ctx.fillText(subtitle.toUpperCase(), w / 2, 92);

  ctx.fillStyle = '#381c26';
  ctx.font = 'italic 600 54px Georgia, serif';
  ctx.fillText(recipientName, w / 2, 174);

  ctx.fillStyle = '#8b4657';
  ctx.font = '24px Georgia, serif';
  ctx.fillText(`♥  ${dateLabel}  ♥`, w / 2, 246);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
