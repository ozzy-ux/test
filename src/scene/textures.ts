import * as THREE from 'three';
import { createSeededRandom } from './seededRandom';

export interface ProceduralTextureSet {
  roadAlbedo: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadNormal: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  roadMetalness: THREE.CanvasTexture;
  deckSideAlbedo: THREE.CanvasTexture;
  deckSideNormal: THREE.CanvasTexture;
  archStoneAlbedo: THREE.CanvasTexture;
  archStoneNormal: THREE.CanvasTexture;
  archStoneRoughness: THREE.CanvasTexture;
  roofTileAlbedo: THREE.CanvasTexture;
  roofTileNormal: THREE.CanvasTexture;
  roofTileRoughness: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  chevronSign: THREE.CanvasTexture;
  startGridDecal: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false
): THREE.CanvasTexture {
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/**
 * Generates a tileable tangent-space normal map from a floating-point heightfield (0..1)
 * using a wrapped 3x3 Sobel filter so edges tile seamlessly across repeating road segments.
 */
function buildNormalCanvasFromHeight(
  height: Float32Array,
  w: number,
  h: number,
  strength: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return height[wy * w + wx];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      data[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Smooth value noise helper for natural marble veining without pixel stepping. */
function hash2(ix: number, iy: number): number {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function tileableNoise(x: number, y: number, period: number): number {
  const px = Math.floor(x);
  const py = Math.floor(y);
  const fx = x - px;
  const fy = y - py;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const x0 = ((px % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((py % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates high-resolution 1024x1024 PBR procedural textures for the marble sky-temple
 * racing road (albedo, normal, roughness, metalness, bump), carved travertine retaining walls,
 * checkered start banner, racing grid decal, and hairpin chevron signs.
 */
export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const rng = createSeededRandom(4023);

  // 1. 1024x1024 Honed Marble Sky-Temple Road PBR Set
  const rw = 1024;
  const rh = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = rw;
  albedoCanvas.height = rh;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(rw, rh);
  const aData = aImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = rw;
  roughCanvas.height = rh;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(rw, rh);
  const rData = rImg.data;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = rw;
  metalCanvas.height = rh;
  const mCtx = metalCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(rw, rh);
  const mData = mImg.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = rw;
  bumpCanvas.height = rh;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(rw, rh);
  const bData = bImg.data;

  const height = new Float32Array(rw * rh);

  const TILE_ROWS = 8; // 8 rows per 1024px -> 128px flagstone length
  const TILE_COLS = 8; // 8 cols per 1024px -> 128px flagstone width
  const rowH = rh / TILE_ROWS;
  const colW = rw / TILE_COLS;

  for (let y = 0; y < rh; y++) {
    const vNorm = y / rh; // 0..1
    const tileRow = Math.floor(y / rowH);
    const localTileY = y - tileRow * rowH;
    const rowOffset = (tileRow % 2) * (colW * 0.5);

    // Logical 0..64 coordinate for crisp layout matching original road proportions
    const ly = vNorm * 64;
    const chevPeriod = ly % 32;

    for (let x = 0; x < rw; x++) {
      const uNorm = x / rw;
      const lx = uNorm * 64;
      const idx = (y * rw + x) * 4;

      const shiftedX = (x + rowOffset) % rw;
      const tileCol = Math.floor(shiftedX / colW);
      const localTileX = shiftedX - tileCol * colW;

      // Per-slab deterministic subtle tone shift & micro-grain
      const slabHash = hash2(tileCol * 3.1 + 1.7, tileRow * 5.3 + 2.9);
      const blockTint = (slabHash - 0.5) * 14;
      const micro = (rng() - 0.5) * 4.5;

      // Multi-octave tileable veining for authentic polished travertine marble
      const n1 = tileableNoise(uNorm * 8, vNorm * 8, 8);
      const n2 = tileableNoise(uNorm * 16 + 3.1, vNorm * 16 + 1.4, 16);
      const n3 = tileableNoise(uNorm * 32, vNorm * 32, 32);
      const fbm = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
      const veinWave = Math.sin((uNorm * 6 + vNorm * 3) * Math.PI * 2 + fbm * 5.2);
      const vein = smoothstep(0.68, 0.99, Math.abs(veinWave)) * 0.6 + (fbm - 0.5) * 0.35;

      // Chamfered flagstone mortar seam (soft bevel instead of harsh 1px line!)
      const edgeDistX = Math.min(localTileX, colW - localTileX);
      const edgeDistY = Math.min(localTileY, rowH - localTileY);
      const minEdge = Math.min(edgeDistX, edgeDistY);
      const seamMask = 1 - smoothstep(1.8, 5.2, minEdge);
      const bevelSlope = smoothstep(1.8, 9.5, minEdge);

      // Base warm ivory-sandstone marble
      let r = 216 - vein * 22 + blockTint + micro;
      let g = 205 - vein * 21 + blockTint * 0.92 + micro;
      let b = 183 - vein * 19 + blockTint * 0.8 + micro;
      let rough = 0.42 + vein * 0.08 + (slabHash - 0.5) * 0.08; // Honed marble sheen
      let metal = 0.03;
      let hVal = 0.62 + bevelSlope * 0.14 - vein * 0.04 + (slabHash - 0.5) * 0.05;

      // Grout seam darkening & matte roughness
      if (seamMask > 0) {
        r = r * (1 - seamMask * 0.34);
        g = g * (1 - seamMask * 0.34);
        b = b * (1 - seamMask * 0.33);
        rough = rough * (1 - seamMask) + 0.92 * seamMask;
        hVal -= seamMask * 0.32;
      }

      // Subtle dark slate shoulder wear track along dual racing lines (grounding & speed sense)
      const tireDistL = Math.abs(lx - 17.5);
      const tireDistR = Math.abs(lx - 46.5);
      const wear = Math.max(
        1 - smoothstep(1.0, 5.5, tireDistL),
        1 - smoothstep(1.0, 5.5, tireDistR)
      );
      if (wear > 0) {
        r -= wear * 9;
        g -= wear * 8;
        b -= wear * 6;
        rough = Math.max(0.32, rough - wear * 0.08); // Slightly smoother rubber-polished line
      }

      // Inlaid Metallic Brushed Gold Center Dashes
      const centerDist = Math.abs(lx - 32);
      const dashLocal = ly % 16;
      const centerMask =
        (1 - smoothstep(0.65, 1.05, centerDist)) *
        smoothstep(0.0, 0.45, dashLocal) *
        (1 - smoothstep(8.6, 9.2, dashLocal));

      // Sleek Swept Gold Lane Chevrons
      const dLeft = Math.abs(lx - 16);
      const dRight = Math.abs(lx - 48);
      const chevMaskL =
        smoothstep(11.4, 11.9, chevPeriod) *
        (1 - smoothstep(18.0, 18.6, chevPeriod)) *
        (1 - smoothstep(0.42, 0.88, Math.abs(chevPeriod - 12.2 - dLeft * 0.95))) *
        (1 - smoothstep(4.6, 5.3, dLeft));
      const chevMaskR =
        smoothstep(11.4, 11.9, chevPeriod) *
        (1 - smoothstep(18.0, 18.6, chevPeriod)) *
        (1 - smoothstep(0.42, 0.88, Math.abs(chevPeriod - 12.2 - dRight * 0.95))) *
        (1 - smoothstep(4.6, 5.3, dRight));

      // Double Brushed Gold Inner Track Borders
      const innerBorderMask = Math.max(
        1 - smoothstep(0.45, 0.78, Math.abs(lx - 4.7)),
        1 - smoothstep(0.45, 0.78, Math.abs(lx - 59.3)),
        0.75 * (1 - smoothstep(0.28, 0.55, Math.abs(lx - 5.95))),
        0.75 * (1 - smoothstep(0.28, 0.55, Math.abs(lx - 58.05)))
      );

      const goldMask = Math.max(centerMask, chevMaskL, chevMaskR, innerBorderMask);
      if (goldMask > 0.01) {
        const brushed = 0.92 + 0.14 * n3;
        const gr = 224 * brushed;
        const gg = 178 * brushed;
        const gb = 72 * brushed;
        r = r * (1 - goldMask) + gr * goldMask;
        g = g * (1 - goldMask) + gg * goldMask;
        b = b * (1 - goldMask) + gb * goldMask;
        rough = rough * (1 - goldMask) + (0.22 + 0.06 * n2) * goldMask;
        metal = metal * (1 - goldMask) + 0.9 * goldMask;
        hVal += goldMask * 0.12;
      }

      // Sculpted Terracotta & Ivory Rumble Curbs along both road edges (lx < 4 || lx >= 60)
      const isCurb = lx < 4.05 || lx >= 59.95;
      if (isCurb) {
        const curbLocal = ly % 8;
        const stripe = Math.floor(ly / 8) % 2 === 0;
        const curbEdgeDist = Math.min(curbLocal, 8 - curbLocal);
        const curbSeam = 1 - smoothstep(0.12, 0.4, curbEdgeDist);
        const rumble = Math.sin((ly * 3.0) * Math.PI) * 0.5 + 0.5;
        const cr = stripe ? 178 : 232;
        const cg = stripe ? 78 : 220;
        const cb = stripe ? 52 : 196;
        const shade = 1 - curbSeam * 0.28 + (micro * 0.004);
        r = cr * shade;
        g = cg * shade;
        b = cb * shade;
        rough = (stripe ? 0.64 : 0.46) + curbSeam * 0.25;
        metal = 0.03;
        hVal = 0.84 + rumble * 0.1 - curbSeam * 0.24;
      }

      aData[idx] = clampByte(r);
      aData[idx + 1] = clampByte(g);
      aData[idx + 2] = clampByte(b);
      aData[idx + 3] = 255;

      const rv = clampByte(rough * 255);
      rData[idx] = rv;
      rData[idx + 1] = rv;
      rData[idx + 2] = rv;
      rData[idx + 3] = 255;

      const mv = clampByte(metal * 255);
      mData[idx] = mv;
      mData[idx + 1] = mv;
      mData[idx + 2] = mv;
      mData[idx + 3] = 255;

      const clampedH = Math.max(0, Math.min(1, hVal));
      height[y * rw + x] = clampedH;
      const bv = clampByte(clampedH * 255);
      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  const roadNormalCanvas = buildNormalCanvasFromHeight(height, rw, rh, 2.8);

  const roadAlbedo = configureTexture(new THREE.CanvasTexture(albedoCanvas), true, maxAniso);
  const roadRoughness = configureTexture(new THREE.CanvasTexture(roughCanvas), false, maxAniso);
  const roadMetalness = configureTexture(new THREE.CanvasTexture(metalCanvas), false, maxAniso);
  const roadBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAniso);
  const roadNormal = configureTexture(new THREE.CanvasTexture(roadNormalCanvas), false, maxAniso);

  // 2. 512x256 Carved Travertine Deck Retaining Wall / Underside Ashlar PBR Pair
  const sw = 512;
  const sh = 256;
  const sideRng = createSeededRandom(4021);
  const sCanvas = document.createElement('canvas');
  sCanvas.width = sw;
  sCanvas.height = sh;
  const sCtx = sCanvas.getContext('2d')!;
  const sImg = sCtx.createImageData(sw, sh);
  const sData = sImg.data;
  const sHeight = new Float32Array(sw * sh);

  for (let y = 0; y < sh; y++) {
    const vNorm = y / sh;
    const row = Math.floor(y / 64);
    const localY = y % 64;
    const offset = (row % 2) * 64;
    const topBand = vNorm < 0.14;
    const bottomShade = vNorm > 0.72 ? 0.8 : vNorm < 0.18 ? 1.08 : 0.96;

    for (let x = 0; x < sw; x++) {
      const uNorm = x / sw;
      const sx = (x + offset) % sw;
      const col = Math.floor(sx / 128);
      const localX = sx % 128;
      const edgeX = Math.min(localX, 128 - localX);
      const edgeY = Math.min(localY, 64 - localY);
      const seam = 1 - smoothstep(1.5, 4.8, Math.min(edgeX, edgeY));
      const bevel = smoothstep(1.5, 10, Math.min(edgeX, edgeY));
      const n = tileableNoise(uNorm * 12, vNorm * 6, 12);
      const grain = (sideRng() - 0.5) * 6;
      const tint = (hash2(col * 4.1, row * 2.7) - 0.5) * 16;

      let baseR = topBand ? 204 : 178;
      let baseG = topBand ? 182 : 154;
      let baseB = topBand ? 148 : 122;
      if (vNorm >= 0.14 && vNorm <= 0.21) {
        // Subtle terracotta architectural cornice band
        baseR = 166;
        baseG = 92;
        baseB = 66;
      }

      const shade = bottomShade * (1 - seam * 0.36) * (0.9 + n * 0.16);
      const idx = (y * sw + x) * 4;
      sData[idx] = clampByte((baseR + tint + grain) * shade);
      sData[idx + 1] = clampByte((baseG + tint * 0.9 + grain) * shade);
      sData[idx + 2] = clampByte((baseB + tint * 0.8 + grain) * shade);
      sData[idx + 3] = 255;

      sHeight[y * sw + x] = Math.max(0, Math.min(1, 0.5 + bevel * 0.25 - seam * 0.35 + (n - 0.5) * 0.12));
    }
  }
  sCtx.putImageData(sImg, 0, 0);
  const deckNormalCanvas = buildNormalCanvasFromHeight(sHeight, sw, sh, 2.4);
  const deckSideAlbedo = configureTexture(new THREE.CanvasTexture(sCanvas), true, maxAniso);
  const deckSideNormal = configureTexture(new THREE.CanvasTexture(deckNormalCanvas), false, maxAniso);

  // 3. 512x128 High-Res Start/Finish Checkered Banner with Metallic Gold Frame
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 128;
  const bnCtx = bCanvas.getContext('2d')!;
  const bnGrad = bnCtx.createLinearGradient(0, 0, 0, 128);
  bnGrad.addColorStop(0, '#2a1f16');
  bnGrad.addColorStop(1, '#1b140e');
  bnCtx.fillStyle = bnGrad;
  bnCtx.fillRect(0, 0, 512, 128);
  const goldGrad = bnCtx.createLinearGradient(0, 0, 512, 0);
  goldGrad.addColorStop(0, '#b88428');
  goldGrad.addColorStop(0.5, '#f6d272');
  goldGrad.addColorStop(1, '#b88428');
  bnCtx.fillStyle = goldGrad;
  bnCtx.fillRect(0, 0, 512, 14);
  bnCtx.fillRect(0, 114, 512, 14);
  bnCtx.fillStyle = '#ba583e';
  bnCtx.fillRect(0, 14, 512, 5);
  bnCtx.fillRect(0, 109, 512, 5);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 16; col++) {
      if ((row + col) % 2 === 0) {
        bnCtx.fillStyle = '#f5ede0';
        bnCtx.fillRect(col * 32, 19 + row * 30, 32, 30);
      } else {
        bnCtx.fillStyle = '#261d16';
        bnCtx.fillRect(col * 32, 19 + row * 30, 32, 30);
      }
    }
  }
  const finishBanner = configureTexture(new THREE.CanvasTexture(bCanvas), true, maxAniso, 1, 1, true);

  // 4. 256x128 Crisp Corner Chevron Billboard Sign
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 128;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#231a13';
  cCtx.fillRect(0, 0, 256, 128);
  cCtx.fillStyle = '#ba583e';
  cCtx.fillRect(0, 0, 256, 10);
  cCtx.fillRect(0, 118, 256, 10);
  cCtx.fillStyle = '#d4a644';
  cCtx.fillRect(0, 10, 256, 4);
  cCtx.fillRect(0, 114, 256, 4);
  cCtx.beginPath();
  cCtx.moveTo(82, 20);
  cCtx.lineTo(136, 20);
  cCtx.lineTo(186, 64);
  cCtx.lineTo(136, 108);
  cCtx.lineTo(82, 108);
  cCtx.lineTo(130, 64);
  cCtx.closePath();
  cCtx.fillStyle = '#f59e0b';
  cCtx.fill();
  cCtx.beginPath();
  cCtx.moveTo(118, 20);
  cCtx.lineTo(136, 20);
  cCtx.lineTo(186, 64);
  cCtx.lineTo(136, 108);
  cCtx.lineTo(118, 108);
  cCtx.lineTo(166, 64);
  cCtx.closePath();
  cCtx.fillStyle = '#fef3c7';
  cCtx.fill();
  const chevronSign = configureTexture(new THREE.CanvasTexture(cCanvas), true, maxAniso, 1, 1, true);

  // 5. 512x512 Start/Finish Line Grid Decal
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 512;
  gCanvas.height = 512;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.clearRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 13; col++) {
      const check = (row + col) % 2 === 0;
      gCtx.fillStyle = check ? 'rgba(246,238,222,0.96)' : 'rgba(38,29,22,0.92)';
      gCtx.fillRect(48 + col * 32, row * 32, 32, 32);
    }
  }
  const gGold = gCtx.createLinearGradient(48, 0, 464, 0);
  gGold.addColorStop(0, '#c08c2c');
  gGold.addColorStop(0.5, '#f6d57c');
  gGold.addColorStop(1, '#c08c2c');
  gCtx.fillStyle = gGold;
  gCtx.fillRect(48, 128, 416, 14);

  gCtx.strokeStyle = 'rgba(246,238,222,0.92)';
  gCtx.lineWidth = 7;
  const drawSlot = (sx: number, sy: number) => {
    gCtx.beginPath();
    gCtx.moveTo(sx, sy + 42);
    gCtx.lineTo(sx, sy);
    gCtx.lineTo(sx + 64, sy);
    gCtx.lineTo(sx + 64, sy + 42);
    gCtx.stroke();
  };
  for (let row = 0; row < 3; row++) {
    drawSlot(112, 194 + row * 94);
    drawSlot(336, 224 + row * 94);
  }
  const startGridDecal = configureTexture(new THREE.CanvasTexture(gCanvas), true, maxAniso, 1, 1, true);

  // 6. 512x512 Seamless Veined Architectural Stone PBR Set (for Crystal Cathedral Tunnel & Buttresses)
  const A = 512;
  const aAlbedoCanvas = document.createElement('canvas');
  aAlbedoCanvas.width = A;
  aAlbedoCanvas.height = A;
  const archCtx = aAlbedoCanvas.getContext('2d')!;
  const archImg = archCtx.createImageData(A, A);

  const aRoughCanvas = document.createElement('canvas');
  aRoughCanvas.width = A;
  aRoughCanvas.height = A;
  const aRCtx = aRoughCanvas.getContext('2d')!;
  const aRImg = aRCtx.createImageData(A, A);

  const aHeight = new Float32Array(A * A);
  const aRng = createSeededRandom(4409);

  // Precompute subtle per-block tonal shift across 4x8 staggered ashlar stone courses
  const rows = 8;
  const cols = 4;
  const blockTint = new Float32Array(rows * cols);
  for (let i = 0; i < blockTint.length; i++) {
    blockTint[i] = (aRng() - 0.5) * 20;
  }

  for (let y = 0; y < A; y++) {
    const v = y / A;
    const row = Math.floor(v * rows);
    const rowF = (v * rows) - row;
    const hOffset = (row % 2) * 0.5;
    for (let x = 0; x < A; x++) {
      const u = x / A;
      const colRaw = u * cols + hOffset;
      const col = Math.floor(colRaw) % cols;
      const colF = colRaw - Math.floor(colRaw);

      // Softly beveled mortar seams
      const seamY = Math.min(rowF, 1 - rowF) * (A / rows);
      const seamX = Math.min(colF, 1 - colF) * (A / cols);
      const seamMin = Math.min(seamX, seamY);
      const isMortar = seamMin < 2.2;
      const bevel = Math.min(1, seamMin / 7.5);

      // Layered mineral marble veining & fine limestone speckle
      const vein1 = Math.sin((u * 3.0 + v * 2.0) * Math.PI * 2 + Math.sin(v * Math.PI * 4) * 1.4);
      const vein2 = Math.cos((u * 5.0 - v * 4.0) * Math.PI * 2 + vein1 * 0.9);
      const veinMask = Math.pow(Math.max(0, 1 - Math.abs(vein1 * 0.6 + vein2 * 0.4)), 4.5);
      const grain = (Math.sin(x * 0.21 + y * 0.13) * Math.cos(x * 0.09 - y * 0.27) + (aRng() - 0.5) * 0.8) * 5.0;

      const tint = blockTint[row * cols + col];
      const idx = y * A + x;
      const pi = idx * 4;

      if (isMortar) {
        aHeight[idx] = 0.08 + bevel * 0.18;
        archImg.data[pi] = 148;
        archImg.data[pi + 1] = 132;
        archImg.data[pi + 2] = 112;
        archImg.data[pi + 3] = 255;
        aRImg.data[pi] = aRImg.data[pi + 1] = aRImg.data[pi + 2] = 236; // matte mortar ~0.92
        aRImg.data[pi + 3] = 255;
      } else {
        aHeight[idx] = 0.42 + bevel * 0.46 + (grain * 0.008) - veinMask * 0.06;
        const ao = 0.78 + 0.22 * bevel;
        const rBase = (232 + tint + grain - veinMask * 18) * ao;
        const gBase = (218 + tint * 0.92 + grain - veinMask * 22) * ao;
        const bBase = (194 + tint * 0.8 + grain - veinMask * 28) * ao;
        archImg.data[pi] = clampByte(rBase);
        archImg.data[pi + 1] = clampByte(gBase);
        archImg.data[pi + 2] = clampByte(bBase);
        archImg.data[pi + 3] = 255;

        // Roughness varies: satin dressed marble (0.42) -> slightly rougher edges/veins (0.76)
        const rough = clampByte((0.42 + (1 - bevel) * 0.28 + veinMask * 0.16 + (aRng() - 0.5) * 0.04) * 255);
        aRImg.data[pi] = aRImg.data[pi + 1] = aRImg.data[pi + 2] = rough;
        aRImg.data[pi + 3] = 255;
      }
    }
  }
  archCtx.putImageData(archImg, 0, 0);
  aRCtx.putImageData(aRImg, 0, 0);
  const aNormalCanvas = buildNormalCanvasFromHeight(aHeight, A, A, 3.2);

  // World-space UV scaling tuned for ExtrudeGeometry / RoundedBoxGeometry arches
  const archStoneAlbedo = configureTexture(new THREE.CanvasTexture(aAlbedoCanvas), true, maxAniso, 0.09, 0.09);
  const archStoneNormal = configureTexture(new THREE.CanvasTexture(aNormalCanvas), false, maxAniso, 0.09, 0.09);
  const archStoneRoughness = configureTexture(new THREE.CanvasTexture(aRoughCanvas), false, maxAniso, 0.09, 0.09);

  // 7. 512x512 Seamless Scalloped Terracotta Roof-Tile PBR Set (for Citadel Gate & Grandstand Pagodas)
  const T = 512;
  const rtAlbedoCanvas = document.createElement('canvas');
  rtAlbedoCanvas.width = T;
  rtAlbedoCanvas.height = T;
  const rtCtx = rtAlbedoCanvas.getContext('2d')!;
  const rtImg = rtCtx.createImageData(T, T);

  const rtRoughCanvas = document.createElement('canvas');
  rtRoughCanvas.width = T;
  rtRoughCanvas.height = T;
  const rtRCtx = rtRoughCanvas.getContext('2d')!;
  const rtRImg = rtRCtx.createImageData(T, T);

  const rtHeight = new Float32Array(T * T);
  const rtRng = createSeededRandom(8821);
  const tileRows = 10;
  const tileCols = 8;
  const tileHueVar = new Float32Array(tileRows * tileCols);
  for (let i = 0; i < tileHueVar.length; i++) {
    tileHueVar[i] = (rtRng() - 0.5) * 32;
  }

  for (let y = 0; y < T; y++) {
    const v = y / T;
    const row = Math.floor(v * tileRows);
    const vIn = v * tileRows - row; // 0 top -> 1 bottom edge lip
    const colShift = (row % 2) * 0.5;
    for (let x = 0; x < T; x++) {
      const u = x / T;
      const colRaw = u * tileCols + colShift;
      const col = Math.floor(colRaw) % tileCols;
      const uIn = colRaw - Math.floor(colRaw); // 0..1 across one barrel tile

      // Curved barrel cylinder arch profile
      const barrel = Math.sin(uIn * Math.PI);
      const ridgeCrest = Math.pow(barrel, 0.65);
      // Steep recessed shadow step at bottom overlap lip of each tile row
      const overlap = vIn < 0.14 ? vIn / 0.14 : 1.0;
      const lipEdge = Math.min(1, (1 - vIn) / 0.08);
      const microGrain = (Math.sin(x * 0.27 + y * 0.19) * 0.5 + (rtRng() - 0.5)) * 4.5;

      const idx = y * T + x;
      const pi = idx * 4;
      rtHeight[idx] = Math.min(1, ridgeCrest * 0.62 + vIn * 0.24) * (0.28 + 0.72 * overlap);

      const shade = 0.56 + 0.44 * overlap;
      const crestBoost = 0.8 + 0.28 * ridgeCrest;
      const hVar = tileHueVar[row * tileCols + col];
      const highlightRim = (1 - lipEdge) * 18;

      const r = (188 + hVar + microGrain + highlightRim) * shade * crestBoost;
      const g = (88 + hVar * 0.45 + microGrain * 0.6 + highlightRim * 0.4) * shade * crestBoost;
      const b = (56 + hVar * 0.25 + microGrain * 0.4) * shade * crestBoost;

      rtImg.data[pi] = clampByte(r);
      rtImg.data[pi + 1] = clampByte(g);
      rtImg.data[pi + 2] = clampByte(b);
      rtImg.data[pi + 3] = 255;

      // Glazed ceramic sheen along sunlit tile crests (0.42) vs matte overlap shadows (0.86)
      const rough = clampByte((0.44 + (1 - ridgeCrest) * 0.26 + (1 - overlap) * 0.18 + (rtRng() - 0.5) * 0.04) * 255);
      rtRImg.data[pi] = rtRImg.data[pi + 1] = rtRImg.data[pi + 2] = rough;
      rtRImg.data[pi + 3] = 255;
    }
  }
  rtCtx.putImageData(rtImg, 0, 0);
  rtRCtx.putImageData(rtRImg, 0, 0);
  const rtNormalCanvas = buildNormalCanvasFromHeight(rtHeight, T, T, 4.4);

  const roofTileAlbedo = configureTexture(new THREE.CanvasTexture(rtAlbedoCanvas), true, maxAniso, 1, 1);
  const roofTileNormal = configureTexture(new THREE.CanvasTexture(rtNormalCanvas), false, maxAniso, 1, 1);
  const roofTileRoughness = configureTexture(new THREE.CanvasTexture(rtRoughCanvas), false, maxAniso, 1, 1);

  return {
    roadAlbedo,
    roadBump,
    roadNormal,
    roadRoughness,
    roadMetalness,
    deckSideAlbedo,
    deckSideNormal,
    archStoneAlbedo,
    archStoneNormal,
    archStoneRoughness,
    roofTileAlbedo,
    roofTileNormal,
    roofTileRoughness,
    finishBanner,
    chevronSign,
    startGridDecal,
    dispose: () => {
      roadAlbedo.dispose();
      roadBump.dispose();
      roadNormal.dispose();
      roadRoughness.dispose();
      roadMetalness.dispose();
      deckSideAlbedo.dispose();
      deckSideNormal.dispose();
      archStoneAlbedo.dispose();
      archStoneNormal.dispose();
      archStoneRoughness.dispose();
      roofTileAlbedo.dispose();
      roofTileNormal.dispose();
      roofTileRoughness.dispose();
      finishBanner.dispose();
      chevronSign.dispose();
      startGridDecal.dispose();
    },
  };
}

export interface IslandSurfaceTextures {
  grassAlbedo: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Tileable grass and island-stone PBR sets. Albedo stays near white so island
 * vertex colors keep the large grass, dirt, and rock regions, while the maps
 * add the same kind of grain, strata, and roughness breakup as the road stone.
 */
export function createIslandSurfaceTextures(maxAnisotropy = 8): IslandSurfaceTextures {
  const size = 512;

  const grassAlbedoCanvas = document.createElement('canvas');
  grassAlbedoCanvas.width = size;
  grassAlbedoCanvas.height = size;
  const gCtx = grassAlbedoCanvas.getContext('2d')!;
  const gImg = gCtx.createImageData(size, size);

  const grassRoughCanvas = document.createElement('canvas');
  grassRoughCanvas.width = size;
  grassRoughCanvas.height = size;
  const gRCtx = grassRoughCanvas.getContext('2d')!;
  const gRImg = gRCtx.createImageData(size, size);
  const grassHeight = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const clump = tileableNoise(u * 7.0, v * 7.0, 7);
      const fine = tileableNoise(u * 28.0 + 3.1, v * 28.0 - 1.7, 28);
      const blade = tileableNoise(u * 46.0, v * 11.0 + 8.0, 46);
      const dry = smoothstep(0.58, 0.86, tileableNoise(u * 4.0 - 2.0, v * 4.0 + 5.0, 4));
      const shade = 0.78 + clump * 0.16 + fine * 0.08;
      const r = (196 + dry * 28 + blade * 10) * shade;
      const g = (214 + clump * 18 - dry * 22) * shade;
      const b = (168 + fine * 12 - dry * 18) * shade;
      const i = (y * size + x) * 4;
      gImg.data[i] = clampByte(r);
      gImg.data[i + 1] = clampByte(g);
      gImg.data[i + 2] = clampByte(b);
      gImg.data[i + 3] = 255;
      const rough = clampByte((0.78 + (1 - clump) * 0.14 + dry * 0.06) * 255);
      gRImg.data[i] = gRImg.data[i + 1] = gRImg.data[i + 2] = rough;
      gRImg.data[i + 3] = 255;
      grassHeight[y * size + x] = clump * 0.62 + fine * 0.24 + blade * 0.14;
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  gRCtx.putImageData(gRImg, 0, 0);
  const grassNormalCanvas = buildNormalCanvasFromHeight(grassHeight, size, size, 3.2);

  const rockAlbedoCanvas = document.createElement('canvas');
  rockAlbedoCanvas.width = size;
  rockAlbedoCanvas.height = size;
  const rCtx = rockAlbedoCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const rockRoughCanvas = document.createElement('canvas');
  rockRoughCanvas.width = size;
  rockRoughCanvas.height = size;
  const rRCtx = rockRoughCanvas.getContext('2d')!;
  const rRImg = rRCtx.createImageData(size, size);
  const rockHeight = new Float32Array(size * size);
  const rockRng = createSeededRandom(7711);
  const strataTint = new Float32Array(10);
  for (let i = 0; i < strataTint.length; i++) strataTint[i] = (rockRng() - 0.5) * 18;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = tileableNoise(u * 3.0 + 1.7, v * 3.0 - 0.8, 3);
      const grain = tileableNoise(u * 14.0, v * 14.0, 14);
      const broad = tileableNoise(u * 5.0 + warp, v * 4.0, 5);
      const crackNoise = tileableNoise(u * 6.0 + warp * 1.4, v * 2.2, 6);
      const crack = smoothstep(0.47, 0.5, Math.abs(crackNoise - 0.5));
      const bandWarp = v * 6.0 + warp * 0.85 + broad * 0.35;
      const bandF = bandWarp - Math.floor(bandWarp);
      const seam = Math.min(bandF, 1 - bandF);
      const ledge = smoothstep(0.0, 0.08, seam);
      const pit = tileableNoise(u * 28.0 + 4.0, v * 28.0, 28);
      const tone = 0.78 + grain * 0.1 + broad * 0.08 + ledge * 0.05 - crack * 0.12 - (1 - pit) * 0.03;
      const warm = strataTint[Math.floor(bandWarp) % strataTint.length];
      const i = (y * size + x) * 4;
      rImg.data[i] = clampByte((214 + warm) * tone);
      rImg.data[i + 1] = clampByte((198 + warm * 0.7) * tone);
      rImg.data[i + 2] = clampByte((172 + warm * 0.35) * tone);
      rImg.data[i + 3] = 255;
      const rough = clampByte((0.74 + crack * 0.12 + (1 - grain) * 0.06) * 255);
      rRImg.data[i] = rRImg.data[i + 1] = rRImg.data[i + 2] = rough;
      rRImg.data[i + 3] = 255;
      rockHeight[y * size + x] = ledge * 0.28 + grain * 0.22 + broad * 0.2 + pit * 0.08 - crack * 0.22;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  rRCtx.putImageData(rRImg, 0, 0);
  const rockNormalCanvas = buildNormalCanvasFromHeight(rockHeight, size, size, 4.6);

  const grassAlbedo = configureTexture(new THREE.CanvasTexture(grassAlbedoCanvas), true, maxAnisotropy);
  const grassNormal = configureTexture(new THREE.CanvasTexture(grassNormalCanvas), false, maxAnisotropy);
  const grassRoughness = configureTexture(new THREE.CanvasTexture(grassRoughCanvas), false, maxAnisotropy);
  const rockAlbedo = configureTexture(new THREE.CanvasTexture(rockAlbedoCanvas), true, maxAnisotropy);
  const rockNormal = configureTexture(new THREE.CanvasTexture(rockNormalCanvas), false, maxAnisotropy);
  const rockRoughness = configureTexture(new THREE.CanvasTexture(rockRoughCanvas), false, maxAnisotropy);

  return {
    grassAlbedo,
    grassNormal,
    grassRoughness,
    rockAlbedo,
    rockNormal,
    rockRoughness,
    dispose: () => {
      grassAlbedo.dispose();
      grassNormal.dispose();
      grassRoughness.dispose();
      rockAlbedo.dispose();
      rockNormal.dispose();
      rockRoughness.dispose();
    },
  };
}
