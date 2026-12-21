import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createSeededRandom, fbm2D, pick, range } from './seededRandom';
import { LIGHTING_MOODS, LightingMood } from './skyAndLighting';
import { createIslandSurfaceTextures, IslandSurfaceTextures } from './textures';

export interface CrystalPalette {
  base: number;
  mid: number;
  tip: number;
}

export interface HeroMidPolyIslandConfig {
  x: number;
  y: number;
  z: number;
  radiusWorld: number;
  depthWorld: number;
  waterfallAngle?: number;
  waterfallDrop?: number;
  waterfallWidth?: number;
  hasWaterfall?: boolean;
  hasRuins?: boolean;
  hasGiantCrystal?: boolean;
  treeCount?: number;
  tier?: 'hero' | 'mid' | 'horizon';
  crystalPalette?: CrystalPalette;
  seed: number;
}

export interface MidPolyIslandResources {
  terrainMat: THREE.MeshStandardMaterial;
  foliageMat: THREE.MeshStandardMaterial;
  marbleMat: THREE.MeshStandardMaterial;
  travertineMat: THREE.MeshStandardMaterial;
  bronzeMat: THREE.MeshStandardMaterial;
  barkMat: THREE.MeshStandardMaterial;
  drapeMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  poolMat: THREE.ShaderMaterial;
  waterfallShaderMat: THREE.ShaderMaterial;
  foamMat: THREE.ShaderMaterial;
  satTetherMat: THREE.MeshBasicMaterial;
  contactShadowMat: THREE.MeshBasicMaterial;
  tuftMats: THREE.MeshStandardMaterial[];
  crystalGlowUniform: { value: number };
  geoms: {
    satRockGeo: THREE.BufferGeometry;
    collarGeo: THREE.BufferGeometry;
    rockGeo: THREE.BufferGeometry;
    shelfRockGeo: THREE.BufferGeometry;
    relicGeo: THREE.BufferGeometry;
    trunkGeo: THREE.BufferGeometry;
    blossomTrunkGeo: THREE.BufferGeometry;
    pineCanopyGeo: THREE.BufferGeometry;
    leafCanopyGeo: THREE.BufferGeometry;
    blossomCanopyGeo: THREE.BufferGeometry;
    contactShadowGeo: THREE.BufferGeometry;
  };
  applyMood: (mood: LightingMood) => void;
  update: (time: number) => void;
  dispose: () => void;
}

export interface HeroMidPolyIslandResult {
  group: THREE.Group;
  waterfallLipWorld: THREE.Vector3 | null;
  waterfallWidth: number;
  waterfallDrop: number;
  animatedNodes: THREE.Object3D[];
  applyMood: (mood: LightingMood) => void;
  update: (time: number) => void;
  dispose: () => void;
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const DEFAULT_CYAN_PALETTE: CrystalPalette = {
  base: 0x066f8f,
  mid: 0x22d3ee,
  tip: 0xd8fbff,
};

const SMOOTH_FALL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SMOOTH_FALL_FRAG = `
  uniform float uTime;
  uniform float uGlow;
  uniform vec3 uDeep;
  uniform vec3 uBright;
  uniform vec3 uFoam;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // Silky dual-speed vertical rushing streaks
    float s1 = vnoise(vec2(vUv.x * 11.0, vUv.y * 5.0 + uTime * 2.1));
    float s2 = vnoise(vec2(vUv.x * 22.0 + 3.7, vUv.y * 10.0 + uTime * 3.2));
    float streak = smoothstep(0.28, 0.85, s1 * 0.65 + s2 * 0.35);

    // Aerated horizontal foam waves descending through the plunge
    float wave = smoothstep(0.62, 0.94, vnoise(vec2(vUv.x * 8.0, vUv.y * 14.0 + uTime * 2.8)));

    // Crisp curved foam crest at spill lip, broken mid-fall, and impact foam at the plunge
    float topFoam = smoothstep(0.78, 0.98, vUv.y);
    float lipHighlight = smoothstep(0.9, 0.99, vUv.y);
    float sideFade = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
    float impactFoam = smoothstep(0.22, 0.02, vUv.y);
    float midBand = smoothstep(0.16, 0.34, vUv.y) * smoothstep(0.86, 0.6, vUv.y);
    float strandGap = smoothstep(0.28, 0.62, abs(sin(vUv.x * 7.0 + vnoise(vec2(vUv.x * 2.4, uTime * 0.35)) * 1.6)));
    float broken = mix(1.0, strandGap, midBand * 0.92);

    float pulse = 0.9 + 0.1 * sin(vUv.y * 9.0 + uTime * 2.2);
    vec3 col = mix(uDeep, uBright, streak * 0.78 + 0.15);
    col = mix(col, uFoam, topFoam * 0.82 + wave * 0.38 + lipHighlight * 0.5 + impactFoam * 0.7);
    col *= pulse * uGlow;

    float alpha = (0.78 + streak * 0.18 + topFoam * 0.16 + impactFoam * 0.12) * sideFade * broken;
    alpha *= mix(0.82, 1.0, smoothstep(0.0, 0.06, vUv.y));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FOAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FOAM_FRAG = `
  uniform float uTime;
  uniform float uGlow;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    float n = vnoise(vec2(vUv.x * 10.0, vUv.y * 6.0 - uTime * 1.8));
    float edge = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float side = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    vec3 col = mix(vec3(0.72, 0.9, 0.96), vec3(0.95, 0.99, 1.0), n) * uGlow;
    float alpha = (0.42 + n * 0.5) * edge * side;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const POOL_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const POOL_FRAG = `
  uniform float uTime;
  uniform float uGlow;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float dist = length(p);
    float ring1 = sin(dist * 16.0 - uTime * 2.6) * 0.5 + 0.5;
    float ring2 = sin((p.x * 5.0 + p.y * 4.0) + uTime * 1.4) * 0.5 + 0.5;
    float shimmer = smoothstep(0.55, 0.96, ring1 * 0.55 + ring2 * 0.45);
    float edgeFoam = smoothstep(0.76, 0.98, dist);

    vec3 deep = vec3(0.03, 0.42, 0.64);
    vec3 bright = vec3(0.16, 0.84, 0.94);
    vec3 foam = vec3(0.86, 0.98, 1.0);

    vec3 col = mix(deep, bright, 0.38 + shimmer * 0.52);
    col = mix(col, foam, edgeFoam * 0.7 + shimmer * 0.2);
    col *= uGlow;

    float alpha = 1.0 - smoothstep(0.95, 1.0, dist);
    gl_FragColor = vec4(col, alpha * 0.92);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds a sharp faceted hexagonal crystal prism geometry with a pointed pyramidal tip
 * and smooth vertical vertex-color gradient (base -> mid -> luminous tip).
 */
export function buildHexCrystalGeometry(
  radiusBase: number,
  height: number,
  baseHex: number,
  midHex: number,
  tipHex: number
): THREE.BufferGeometry {
  const sides = 6;
  const bodyH = height * 0.72;
  const radiusMid = radiusBase * 0.82;

  const positions: number[] = [];
  const colors: number[] = [];
  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(midHex);
  const cTip = new THREE.Color(tipHex);

  const pushTri = (
    a: [number, number, number],
    ca: THREE.Color,
    b: [number, number, number],
    cb: THREE.Color,
    c: [number, number, number],
    cc: THREE.Color
  ) => {
    positions.push(...a, ...b, ...c);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const b0: [number, number, number] = [Math.cos(a0) * radiusBase, 0, Math.sin(a0) * radiusBase];
    const b1: [number, number, number] = [Math.cos(a1) * radiusBase, 0, Math.sin(a1) * radiusBase];
    const m0: [number, number, number] = [Math.cos(a0) * radiusMid, bodyH, Math.sin(a0) * radiusMid];
    const m1: [number, number, number] = [Math.cos(a1) * radiusMid, bodyH, Math.sin(a1) * radiusMid];
    const tip: [number, number, number] = [0, height, 0];

    // Outward-facing hexagonal prism side quad
    pushTri(b0, cBase, m0, cMid, b1, cBase);
    pushTri(b1, cBase, m0, cMid, m1, cMid);
    // Pointed pyramidal facet termination
    pushTri(m0, cMid, tip, cTip, m1, cMid);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals(); // Unshared triangles yield razor-crisp crystal facets!
  return g;
}

/**
 * Shared PBR material & base geometry pool reused across all hero, mid, and horizon islands
 * so the entire archipelago shares shader programs and batches into minimal draw calls.
 */
function paintCanopyGeometry(geo: THREE.BufferGeometry, baseHex: number, tipHex: number): THREE.BufferGeometry {
  const base = new THREE.Color(baseHex);
  const tip = new THREE.Color(tipHex);
  const pos = geo.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
  }
  const span = Math.max(0.001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - minY) / span;
    tmp.copy(base).lerp(tip, 0.25 + t * 0.75);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function applyIslandTerrainShading(mat: THREE.MeshStandardMaterial, maps: IslandSurfaceTextures) {
  mat.customProgramCacheKey = () => 'island-terrain-triplanar-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassAlbedo = { value: maps.grassAlbedo };
    shader.uniforms.uGrassNormal = { value: maps.grassNormal };
    shader.uniforms.uGrassRough = { value: maps.grassRoughness };
    shader.uniforms.uRockAlbedo = { value: maps.rockAlbedo };
    shader.uniforms.uRockNormal = { value: maps.rockNormal };
    shader.uniforms.uRockRough = { value: maps.rockRoughness };
    shader.uniforms.uGrassScale = { value: 0.048 };
    shader.uniforms.uRockScale = { value: 0.032 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vIslandPos;
        varying vec3 vIslandNrm;`
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        vIslandNrm = normalize(mat3(modelMatrix) * objectNormal);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vIslandPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uGrassAlbedo;
        uniform sampler2D uGrassNormal;
        uniform sampler2D uGrassRough;
        uniform sampler2D uRockAlbedo;
        uniform sampler2D uRockNormal;
        uniform sampler2D uRockRough;
        uniform float uGrassScale;
        uniform float uRockScale;
        varying vec3 vIslandPos;
        varying vec3 vIslandNrm;
        vec3 islandWeights(vec3 n) {
          vec3 w = pow(abs(n), vec3(4.0));
          return w / max(1e-4, w.x + w.y + w.z);
        }
        vec4 islandTriplanar(sampler2D tex, vec3 p, vec3 w, float scale) {
          vec4 cx = texture2D(tex, p.zy * scale);
          vec4 cy = texture2D(tex, p.xz * scale);
          vec4 cz = texture2D(tex, p.xy * scale);
          return cx * w.x + cy * w.y + cz * w.z;
        }
        vec3 islandTriNormal(sampler2D tex, vec3 p, vec3 w, float scale) {
          vec3 nx = texture2D(tex, p.zy * scale).xyz * 2.0 - 1.0;
          vec3 ny = texture2D(tex, p.xz * scale).xyz * 2.0 - 1.0;
          vec3 nz = texture2D(tex, p.xy * scale).xyz * 2.0 - 1.0;
          nx = vec3(nx.z, nx.y, nx.x);
          ny = vec3(ny.x, ny.z, ny.y);
          nz = vec3(nz.x, nz.y, nz.z);
          return normalize(nx * w.x + ny * w.y + nz * w.z);
        }
        float islandGrassAmount(vec3 vertexCol) {
          float up = smoothstep(0.22, 0.62, normalize(vIslandNrm).y);
          float green = smoothstep(0.02, 0.12, vertexCol.g - vertexCol.r);
          return up * green;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec3 w = islandWeights(normalize(vIslandNrm));
          #ifdef USE_COLOR
            float grassAmt = islandGrassAmount(vColor.rgb);
          #else
            float grassAmt = 0.0;
          #endif
          vec3 grassCol = islandTriplanar(uGrassAlbedo, vIslandPos, w, uGrassScale).rgb;
          vec3 rockCol = islandTriplanar(uRockAlbedo, vIslandPos, w, uRockScale).rgb;
          diffuseColor.rgb *= mix(rockCol, grassCol, grassAmt);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          vec3 w = islandWeights(normalize(vIslandNrm));
          #ifdef USE_COLOR
            float grassAmt = islandGrassAmount(vColor.rgb);
          #else
            float grassAmt = 0.0;
          #endif
          float grassR = islandTriplanar(uGrassRough, vIslandPos, w, uGrassScale).g;
          float rockR = islandTriplanar(uRockRough, vIslandPos, w, uRockScale).g;
          roughnessFactor = clamp(roughnessFactor * mix(rockR, grassR, grassAmt), 0.35, 1.0);
        }`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 w = islandWeights(normalize(vIslandNrm));
          #ifdef USE_COLOR
            float grassAmt = islandGrassAmount(vColor.rgb);
          #else
            float grassAmt = 0.0;
          #endif
          vec3 nGrass = islandTriNormal(uGrassNormal, vIslandPos, w, uGrassScale);
          vec3 nRock = islandTriNormal(uRockNormal, vIslandPos, w, uRockScale);
          vec3 nDet = normalize(mix(nRock, nGrass, grassAmt));
          vec3 worldN = normalize(mix(normalize(vIslandNrm), nDet, 0.28));
          normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
        }`
      );
  };
}

export function createMidPolyIslandResources(): MidPolyIslandResources {
  const surfaceMaps = createIslandSurfaceTextures();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: false,
    roughness: 0.9,
    metalness: 0.03,
    envMapIntensity: 0.24,
  });
  applyIslandTerrainShading(terrainMat, surfaceMaps);
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: false,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xe7dac0,
    roughness: 0.48,
    metalness: 0.06,
    envMapIntensity: 0.36,
  });
  const travertineMat = new THREE.MeshStandardMaterial({
    color: 0xbba482,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.24,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x624b36,
    roughness: 0.36,
    metalness: 0.78,
    envMapIntensity: 0.72,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4030,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
    envMapIntensity: 0.16,
  });
  const drapeMat = new THREE.MeshStandardMaterial({
    color: 0x5c9142,
    flatShading: true,
    roughness: 0.85,
    envMapIntensity: 0.2,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.16,
    metalness: 0.28,
    envMapIntensity: 0.88,
  });
  const crystalGlowUniform = { value: 0.62 };
  crystalMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlowIntensity = crystalGlowUniform;
    shader.fragmentShader =
      'uniform float uGlowIntensity;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uGlowIntensity;`
      );
  };

  const poolMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.85 },
    },
    vertexShader: POOL_VERT,
    fragmentShader: POOL_FRAG,
    transparent: true,
    depthWrite: false,
  });

  const waterfallShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.85 },
      uDeep: { value: new THREE.Color(0x0284c7) },
      uBright: { value: new THREE.Color(0x38e8ff) },
      uFoam: { value: new THREE.Color(0xe6fbff) },
    },
    vertexShader: SMOOTH_FALL_VERT,
    fragmentShader: SMOOTH_FALL_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const foamMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.9 },
    },
    vertexShader: FOAM_VERT,
    fragmentShader: FOAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const satTetherMat = new THREE.MeshBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.3,
  });

  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 64;
  contactCanvas.height = 64;
  const contactCtx = contactCanvas.getContext('2d');
  if (contactCtx) {
    const grad = contactCtx.createRadialGradient(32, 32, 5, 32, 32, 30);
    grad.addColorStop(0, 'rgba(10, 14, 12, 0.5)');
    grad.addColorStop(0.6, 'rgba(10, 14, 12, 0.2)');
    grad.addColorStop(1, 'rgba(10, 14, 12, 0)');
    contactCtx.fillStyle = grad;
    contactCtx.fillRect(0, 0, 64, 64);
  }
  const contactTex = new THREE.CanvasTexture(contactCanvas);
  contactTex.colorSpace = THREE.SRGBColorSpace;
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const contactShadowGeo = new THREE.PlaneGeometry(1, 1);
  contactShadowGeo.rotateX(-Math.PI / 2);

  const petalColors = [0x6da14c, 0x5c9142, 0xf8b9ac, 0xfde68a];
  const tuftMats = petalColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        flatShading: true,
        roughness: 0.86,
      })
  );

  const satRockGeo = new THREE.DodecahedronGeometry(1, 0);
  const collarGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  {
    const rockCount = rockGeo.getAttribute('position').count;
    const rockCols = new Float32Array(rockCount * 3);
    rockCols.fill(1);
    rockGeo.setAttribute('color', new THREE.BufferAttribute(rockCols, 3));
  }
  const shelfRockGeo = rockGeo.clone();
  {
    const shelfCount = shelfRockGeo.getAttribute('position').count;
    const shelfCols = new Float32Array(shelfCount * 3);
    const shelfCol = new THREE.Color(0x8d765c);
    for (let i = 0; i < shelfCount; i++) {
      shelfCols[i * 3] = shelfCol.r;
      shelfCols[i * 3 + 1] = shelfCol.g;
      shelfCols[i * 3 + 2] = shelfCol.b;
    }
    shelfRockGeo.setAttribute('color', new THREE.BufferAttribute(shelfCols, 3));
  }
  const relicGeo = new THREE.OctahedronGeometry(1.15, 0);
  relicGeo.scale(0.85, 1.5, 0.85);

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.58, 4.4, 7);
  const blossomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 2.2, 0.2),
    new THREE.Vector3(-0.15, 4.4, -0.1),
  ]);
  const blossomTrunkGeo = new THREE.TubeGeometry(blossomCurve, 7, 0.38, 6, false);
  const pineCanopyGeo = paintCanopyGeometry(new THREE.SphereGeometry(1, 7, 5), 0x2f6138, 0x6eae58);
  pineCanopyGeo.scale(1.0, 0.78, 1.0);
  const leafCanopyGeo = paintCanopyGeometry(new THREE.SphereGeometry(1, 7, 5), 0x3d7340, 0x78b45c);
  const blossomCanopyGeo = paintCanopyGeometry(new THREE.SphereGeometry(1, 7, 5), 0xe8836f, 0xfcd5c8);

  const allMaterials: THREE.Material[] = [
    terrainMat,
    foliageMat,
    marbleMat,
    travertineMat,
    bronzeMat,
    barkMat,
    drapeMat,
    crystalMat,
    poolMat,
    waterfallShaderMat,
    foamMat,
    satTetherMat,
    contactShadowMat,
    ...tuftMats,
  ];
  const allGeoms: THREE.BufferGeometry[] = [
    satRockGeo,
    collarGeo,
    rockGeo,
    shelfRockGeo,
    relicGeo,
    trunkGeo,
    blossomTrunkGeo,
    pineCanopyGeo,
    leafCanopyGeo,
    blossomCanopyGeo,
    contactShadowGeo,
  ];

  const applyMood = (mood: LightingMood) => {
    const m = LIGHTING_MOODS[mood];
    crystalGlowUniform.value = m.crystalEmissive;
    waterfallShaderMat.uniforms.uGlow.value = m.waterfallGlow;
    foamMat.uniforms.uGlow.value = m.waterfallGlow;
    poolMat.uniforms.uGlow.value = m.waterfallGlow * 0.9;
    satTetherMat.opacity = mood === 'daybreak' ? 0.18 : mood === 'starlight' ? 0.42 : 0.3;
  };

  const update = (time: number) => {
    waterfallShaderMat.uniforms.uTime.value = time;
    foamMat.uniforms.uTime.value = time;
    poolMat.uniforms.uTime.value = time;
  };

  const dispose = () => {
    allGeoms.forEach((g) => g.dispose());
    allMaterials.forEach((m) => m.dispose());
    contactTex.dispose();
    surfaceMaps.dispose();
  };

  return {
    terrainMat,
    foliageMat,
    marbleMat,
    travertineMat,
    bronzeMat,
    barkMat,
    drapeMat,
    crystalMat,
    poolMat,
    waterfallShaderMat,
    foamMat,
    satTetherMat,
    contactShadowMat,
    tuftMats,
    crystalGlowUniform,
    geoms: {
      satRockGeo,
      collarGeo,
      rockGeo,
      shelfRockGeo,
      relicGeo,
      trunkGeo,
      blossomTrunkGeo,
      pineCanopyGeo,
      leafCanopyGeo,
      blossomCanopyGeo,
      contactShadowGeo,
    },
    applyMood,
    update,
    dispose,
  };
}

function islandOutlineRadius(theta: number, baseR: number, seed: number): number {
  const lobe1 = Math.sin(theta * 3.0 + seed * 0.7) * 0.14;
  const lobe2 = Math.cos(theta * 5.0 - seed * 1.3) * 0.08;
  const n = fbm2D(Math.cos(theta) * 1.4 + seed * 0.11, Math.sin(theta) * 1.4 + seed * 0.17, 2) - 0.5;
  return baseR * (1.0 + lobe1 + lobe2 + n * 0.22);
}

function plateauHeightAt(
  lx: number,
  lz: number,
  baseR: number,
  fallAngle: number,
  hasWaterfall: boolean,
  hasCrystalKnoll: boolean,
  seed: number
): number {
  const r = Math.hypot(lx, lz);
  const fbm = fbm2D(lx * 0.045 + seed * 0.17, lz * 0.045 - seed * 0.23, 3) - 0.5;
  const fine = fbm2D(lx * 0.12 - seed * 0.31, lz * 0.12 + seed * 0.19, 2) - 0.5;
  let h = fbm * 5.8 + fine * 1.7;

  if (hasCrystalKnoll) {
    const backX = -Math.cos(fallAngle) * baseR * 0.34;
    const backZ = -Math.sin(fallAngle) * baseR * 0.34;
    const backDist = Math.hypot(lx - backX, lz - backZ);
    h += Math.exp(-(backDist * backDist) / (baseR * baseR * 0.2)) * (baseR * 0.19);
  }

  if (hasWaterfall) {
    const fallDirX = Math.cos(fallAngle);
    const fallDirZ = Math.sin(fallAngle);
    const poolCX = fallDirX * baseR * 0.38;
    const poolCZ = fallDirZ * baseR * 0.38;
    const poolDist = Math.hypot(lx - poolCX, lz - poolCZ);
    if (poolDist < baseR * 0.42) {
      const basin = Math.cos((poolDist / (baseR * 0.42)) * (Math.PI * 0.5));
      h -= basin * (baseR * 0.085);
    }

    const alongFall = lx * fallDirX + lz * fallDirZ;
    const acrossFall = Math.abs(-lx * fallDirZ + lz * fallDirX);
    if (alongFall > baseR * 0.4 && acrossFall < baseR * 0.28) {
      const ch = 1 - acrossFall / (baseR * 0.28);
      h -= ch * (baseR * 0.055);
    }
  }

  const edgeT = Math.min(1, r / (baseR * 1.05));
  h -= Math.pow(edgeT, 3) * 1.2;
  return h;
}

/**
 * Builds a stylized mid-poly floating island (supports 'hero', 'mid', and 'horizon' LOD tiers,
 * all 5 crystal palettes, optional spring pool + silky waterfall, optional ruined sky-temple shrine).
 */
export function buildHeroMidPolyIsland(
  cfg: HeroMidPolyIslandConfig,
  shared?: MidPolyIslandResources
): HeroMidPolyIslandResult {
  const ownsResources = !shared;
  const res = shared ?? createMidPolyIslandResources();
  const rng = createSeededRandom(cfg.seed * 733 + 19);

  const tier = cfg.tier ?? 'hero';
  const hasWaterfall = cfg.hasWaterfall ?? true;
  const waterfallAngle = cfg.waterfallAngle ?? Math.PI * 1.05;
  const waterfallDrop = cfg.waterfallDrop ?? 150;
  const waterfallWidth = cfg.waterfallWidth ?? cfg.radiusWorld * 0.42;
  const hasGiantCrystal = cfg.hasGiantCrystal ?? true;
  const hasRuins = cfg.hasRuins ?? false;
  const palette = cfg.crystalPalette ?? DEFAULT_CYAN_PALETTE;
  const treeTarget = cfg.treeCount ?? (tier === 'hero' ? 10 : tier === 'mid' ? 4 : 2);

  const group = new THREE.Group();
  group.name = `MidPolyIsland_${tier}_${cfg.seed}`;
  group.position.set(cfg.x, cfg.y, cfg.z);

  const localGeoms: THREE.BufferGeometry[] = [];
  const localMats: THREE.Material[] = [];
  const animatedNodes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    localGeoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMats.push(m);
    return m;
  };
  const setShadows = (m: THREE.Mesh, cast = true, receive = true) => {
    m.castShadow = tier === 'hero' && cast;
    m.receiveShadow = tier === 'hero' && receive;
    return m;
  };

  // --- 1. Sculpted Multi-Strata Floating Rock Island Body ---
  const R = cfg.radiusWorld;
  const D = cfg.depthWorld;
  const RAD_SEGS = tier === 'hero' ? 36 : tier === 'mid' ? 20 : 12;
  const DEPTH_RINGS = tier === 'hero' ? 14 : tier === 'mid' ? 8 : 5;
  const TOP_RINGS = tier === 'hero' ? 7 : tier === 'mid' ? 4 : 2;

  const posArr: number[] = [];
  const colArr: number[] = [];

  const cGrassSun = new THREE.Color(tier === 'horizon' ? 0x5c8b4e : 0x6da14c);
  const cGrassDeep = new THREE.Color(0x4b7838);
  const cMossLip = new THREE.Color(0x4f7d3a);
  const cDirt = new THREE.Color(0x9b6b49);
  const cRockLight = new THREE.Color(0xd2bc98);
  const cRockMid = new THREE.Color(0xb39874);
  const cRockDark = new THREE.Color(0x8d765c);
  const cRockDeep = new THREE.Color(0x746352);
  const cWetStone = new THREE.Color(0x8f8674);
  const _tmpCol = new THREE.Color();

  const spireGrid: Array<Array<THREE.Vector3>> = [];
  const spireColors: Array<Array<THREE.Color>> = [];

  for (let ri = 0; ri <= DEPTH_RINGS; ri++) {
    const v = ri / DEPTH_RINGS;
    const ring: THREE.Vector3[] = [];
    const cRing: THREE.Color[] = [];

    let profileScale: number;
    if (v < 0.1) {
      profileScale = 1.0 + v * 0.45;
    } else if (v < 0.34) {
      profileScale = 1.04 - (v - 0.1) * 0.95;
    } else {
      const t = (v - 0.34) / 0.66;
      const ledge = Math.sin(t * Math.PI * 5.0) * 0.055 * (1 - t);
      profileScale = Math.max(0.03, 0.81 * Math.pow(1 - t, 1.38) + ledge);
    }

    for (let si = 0; si < RAD_SEGS; si++) {
      const theta = (si / RAD_SEGS) * Math.PI * 2;
      const baseRad = islandOutlineRadius(theta, R, cfg.seed);
      const ribNoise =
        fbm2D(Math.cos(theta) * 2.6 + v * 1.9 + cfg.seed * 0.07, Math.sin(theta) * 2.6 + v * 1.4, 3) - 0.5;
      const crag = v === DEPTH_RINGS ? 0 : ribNoise * baseRad * (0.28 * (1 - v * 0.35));
      const rLocal = Math.max(0.2, baseRad * profileScale + crag);

      const lx = Math.cos(theta) * rLocal;
      const lz = Math.sin(theta) * rLocal;
      const rimH = plateauHeightAt(
        Math.cos(theta) * baseRad,
        Math.sin(theta) * baseRad,
        R,
        waterfallAngle,
        hasWaterfall,
        hasGiantCrystal,
        cfg.seed
      );
      const yWave = v > 0.04 && v < 0.98 ? ribNoise * D * 0.08 : 0;
      const ly = rimH - Math.pow(v, 1.08) * D + yWave;
      ring.push(new THREE.Vector3(lx, ly, lz));

      const strata = Math.sin(v * 34.0 + ribNoise * 5.0) * 0.5 + 0.5;
      const mossStreak = smoothstep01(0.42, 0.78, ribNoise + 0.5) * (1 - v);
      if (v < 0.07) {
        _tmpCol.copy(cMossLip).lerp(cGrassDeep, v * 5);
      } else if (v < 0.15) {
        _tmpCol.copy(cDirt).lerp(cRockMid, (v - 0.07) / 0.08);
      } else if (v < 0.48) {
        _tmpCol.copy(cRockMid).lerp(cRockLight, 0.28 + strata * 0.62);
        _tmpCol.lerp(cMossLip, mossStreak * 0.28);
      } else if (v < 0.78) {
        _tmpCol.copy(cRockDark).lerp(cRockMid, strata * 0.55);
        _tmpCol.lerp(cRockLight, strata * 0.18);
      } else {
        _tmpCol.copy(cRockDeep).lerp(cRockDark, strata * 0.45);
      }
      const ao = 0.78 + (ribNoise + 0.5) * 0.28;
      _tmpCol.multiplyScalar(Math.min(1.1, Math.max(0.68, ao)));
      cRing.push(_tmpCol.clone());
    }
    spireGrid.push(ring);
    spireColors.push(cRing);
  }

  const pushTriV = (
    a: THREE.Vector3,
    ca: THREE.Color,
    b: THREE.Vector3,
    cb: THREE.Color,
    c: THREE.Vector3,
    cc: THREE.Color
  ) => {
    posArr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colArr.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  for (let ri = 0; ri < DEPTH_RINGS; ri++) {
    for (let si = 0; si < RAD_SEGS; si++) {
      const sn = (si + 1) % RAD_SEGS;
      pushTriV(
        spireGrid[ri][si],
        spireColors[ri][si],
        spireGrid[ri][sn],
        spireColors[ri][sn],
        spireGrid[ri + 1][si],
        spireColors[ri + 1][si]
      );
      pushTriV(
        spireGrid[ri][sn],
        spireColors[ri][sn],
        spireGrid[ri + 1][sn],
        spireColors[ri + 1][sn],
        spireGrid[ri + 1][si],
        spireColors[ri + 1][si]
      );
    }
  }

  const topGrid: Array<Array<THREE.Vector3>> = [];
  const topColors: Array<Array<THREE.Color>> = [];
  const centerY = plateauHeightAt(0, 0, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
  const centerPt = new THREE.Vector3(0, centerY, 0);
  const centerCol = cGrassSun.clone().lerp(cGrassDeep, 0.25);

  const poolCX = Math.cos(waterfallAngle) * R * 0.38;
  const poolCZ = Math.sin(waterfallAngle) * R * 0.38;

  for (let ri = 1; ri <= TOP_RINGS; ri++) {
    const t = ri / TOP_RINGS;
    const ring: THREE.Vector3[] = [];
    const cRing: THREE.Color[] = [];
    for (let si = 0; si < RAD_SEGS; si++) {
      if (ri === TOP_RINGS) {
        ring.push(spireGrid[0][si].clone());
      } else {
        const theta = (si / RAD_SEGS) * Math.PI * 2;
        const baseRad = islandOutlineRadius(theta, R, cfg.seed) * t;
        const lx = Math.cos(theta) * baseRad;
        const lz = Math.sin(theta) * baseRad;
        const ly = plateauHeightAt(lx, lz, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
        ring.push(new THREE.Vector3(lx, ly, lz));
      }
      const p = ring[ring.length - 1];
      const nearPool = hasWaterfall && Math.hypot(p.x - poolCX, p.z - poolCZ) < R * 0.44;
      const hx =
        plateauHeightAt(p.x + 1.4, p.z, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed) -
        plateauHeightAt(p.x - 1.4, p.z, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
      const hz =
        plateauHeightAt(p.x, p.z + 1.4, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed) -
        plateauHeightAt(p.x, p.z - 1.4, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
      const slope = Math.hypot(hx, hz) / 2.8;
      const dirtPatch = fbm2D(p.x * 0.07 + cfg.seed * 0.2, p.z * 0.07 - 1.7, 2);
      const rim = Math.hypot(p.x, p.z) / Math.max(1, R);
      if (nearPool && p.y < -0.5) {
        _tmpCol.copy(cWetStone).lerp(cMossLip, 0.35);
      } else if (slope > 0.42 || dirtPatch > 0.68) {
        _tmpCol.copy(cDirt).lerp(cRockMid, Math.min(1, (slope - 0.28) * 1.4));
        _tmpCol.lerp(cGrassDeep, dirtPatch > 0.68 && slope < 0.42 ? 0.22 : 0.08);
      } else if (rim > 0.78) {
        const tint = fbm2D(p.x * 0.09 + 4.1, p.z * 0.09 + 2.3, 2);
        _tmpCol.copy(cMossLip).lerp(cGrassSun, 0.25 + tint * 0.4);
      } else {
        const tint = fbm2D(p.x * 0.09 + 4.1, p.z * 0.09 + 2.3, 2);
        _tmpCol.copy(cGrassDeep).lerp(cGrassSun, 0.28 + tint * 0.72);
        if (dirtPatch > 0.58) _tmpCol.lerp(cDirt, (dirtPatch - 0.58) * 1.1);
      }
      cRing.push(_tmpCol.clone());
    }
    topGrid.push(ring);
    topColors.push(cRing);
  }

  for (let si = 0; si < RAD_SEGS; si++) {
    const sn = (si + 1) % RAD_SEGS;
    pushTriV(centerPt, centerCol, topGrid[0][sn], topColors[0][sn], topGrid[0][si], topColors[0][si]);
  }
  for (let ri = 0; ri < TOP_RINGS - 1; ri++) {
    for (let si = 0; si < RAD_SEGS; si++) {
      const sn = (si + 1) % RAD_SEGS;
      pushTriV(
        topGrid[ri][si],
        topColors[ri][si],
        topGrid[ri][sn],
        topColors[ri][sn],
        topGrid[ri + 1][si],
        topColors[ri + 1][si]
      );
      pushTriV(
        topGrid[ri][sn],
        topColors[ri][sn],
        topGrid[ri + 1][sn],
        topColors[ri + 1][sn],
        topGrid[ri + 1][si],
        topColors[ri + 1][si]
      );
    }
  }

  const islandGeo = trackGeo(new THREE.BufferGeometry());
  islandGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  islandGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  islandGeo.computeVertexNormals();
  const islandMesh = setShadows(new THREE.Mesh(islandGeo, res.terrainMat), true, true);
  islandMesh.name = 'IslandRockBody';
  group.add(islandMesh);

  // Broken stone shelves so close cameras read strata instead of a blank underside
  if (tier !== 'horizon') {
    const shelfCount = tier === 'hero' ? 5 : 2;
    for (let i = 0; i < shelfCount; i++) {
      const theta = (i / shelfCount) * Math.PI * 2 + range(rng, -0.18, 0.18);
      const ring = Math.min(DEPTH_RINGS - 2, 3 + Math.floor(rng() * (DEPTH_RINGS * 0.45)));
      const si = Math.floor(((theta / (Math.PI * 2)) * RAD_SEGS + RAD_SEGS) % RAD_SEGS);
      const anchor = spireGrid[ring][si];
      const shelf = setShadows(new THREE.Mesh(res.geoms.shelfRockGeo, res.terrainMat));
      const sc = range(rng, R * 0.07, R * 0.13);
      shelf.scale.set(sc * range(rng, 0.9, 1.25), sc * range(rng, 0.55, 0.8), sc * range(rng, 0.75, 1.05));
      shelf.position.copy(anchor).multiplyScalar(1.04);
      shelf.rotation.set(range(rng, -0.4, 0.4), theta, range(rng, -0.3, 0.3));
      group.add(shelf);
    }
  }

  // Hanging sculpted turf-moss drapery wedges along rim
  const drapeCount = tier === 'hero' ? 20 : tier === 'mid' ? 10 : 0;
  for (let i = 0; i < drapeCount; i++) {
    const theta = (i / drapeCount) * Math.PI * 2 + range(rng, -0.09, 0.09);
    if (hasWaterfall) {
      const dAngle = Math.abs(Math.atan2(Math.sin(theta - waterfallAngle), Math.cos(theta - waterfallAngle)));
      if (dAngle < 0.34) continue;
    }
    const rad = islandOutlineRadius(theta, R, cfg.seed) * 1.02;
    const lx = Math.cos(theta) * rad;
    const lz = Math.sin(theta) * rad;
    const ly = plateauHeightAt(lx, lz, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
    const d = new THREE.Mesh(res.geoms.leafCanopyGeo, res.foliageMat);
    const s = range(rng, 0.9, 1.7) * (R / 42);
    d.position.set(lx, ly - 0.8 * (R / 40), lz);
    d.scale.set(s * 1.35, s * 0.72, s * 1.15);
    d.rotation.set(range(rng, -0.3, 0.2), theta, range(rng, -0.25, 0.25));
    group.add(d);
  }

  // --- 2. Giant Inverted Anchor Crystal Beneath Lowest Tip ---
  const animatedObjects: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number; phase: number; spin?: number }> = [];
  const anchorCrysGeo = trackGeo(
    buildHexCrystalGeometry(R * 0.14, D * (tier === 'horizon' ? 0.32 : 0.42), palette.base, palette.mid, palette.tip)
  );
  anchorCrysGeo.rotateX(Math.PI);
  const anchorCrys = new THREE.Mesh(anchorCrysGeo, res.crystalMat);
  anchorCrys.position.set(0, -D * 0.94, 0);
  group.add(anchorCrys);
  if (tier === 'hero') {
    animatedNodes.push(anchorCrys);
    animatedObjects.push({ obj: anchorCrys, baseY: anchorCrys.position.y, amp: 0.75, speed: 1.1, phase: cfg.seed * 0.3 });
  }

  if (tier === 'hero') {
    const miniUnderGeo = trackGeo(
      buildHexCrystalGeometry(R * 0.05, D * 0.18, palette.base, palette.mid, palette.tip)
    );
    miniUnderGeo.rotateX(Math.PI);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const rad = R * range(rng, 0.25, 0.48);
      const mc = new THREE.Mesh(miniUnderGeo, res.crystalMat);
      mc.position.set(Math.cos(a) * rad, -D * range(rng, 0.56, 0.78), Math.sin(a) * rad);
      mc.rotation.z = range(rng, -0.35, 0.35);
      mc.rotation.x = Math.PI + range(rng, -0.25, 0.25);
      group.add(mc);
    }
  }

  // --- 3. Sculpted Floating Satellite Mini-Rocks + Energy Filaments ---
  const satCount = tier === 'hero' ? 5 : tier === 'mid' ? 2 : 0;
  if (satCount > 0) {
    const satCrysGeo = trackGeo(buildHexCrystalGeometry(0.45, 2.2, palette.base, palette.mid, palette.tip));
    for (let i = 0; i < satCount; i++) {
      const a = (i / satCount) * Math.PI * 2 + 0.45 + (cfg.seed % 5) * 0.3;
      const dist = R * range(rng, 1.25, 1.58);
      const sy = -D * range(rng, 0.18, 0.62);
      const sx = Math.cos(a) * dist;
      const sz = Math.sin(a) * dist;
      const satG = new THREE.Group();
      satG.position.set(sx, sy, sz);

      const sc = range(rng, R * 0.12, R * 0.2);
      const rock = setShadows(new THREE.Mesh(res.geoms.satRockGeo, res.travertineMat));
      rock.scale.set(sc, sc * 0.8, sc * 0.9);
      rock.rotation.set(range(rng, 0, 2), range(rng, 0, 2), range(rng, 0, 2));
      satG.add(rock);

      const grassCap = new THREE.Mesh(res.geoms.satRockGeo, res.drapeMat);
      grassCap.position.y = sc * 0.48;
      grassCap.scale.set(sc * 0.92, sc * 0.36, sc * 0.84);
      satG.add(grassCap);

      const miniGem = new THREE.Mesh(satCrysGeo, res.crystalMat);
      miniGem.position.set(0, sc * 0.55, 0);
      miniGem.scale.setScalar(sc * 0.35);
      miniGem.rotation.z = range(rng, -0.3, 0.3);
      satG.add(miniGem);

      group.add(satG);
      if (tier === 'hero') {
        animatedNodes.push(satG);
        animatedObjects.push({
          obj: satG,
          baseY: sy,
          amp: range(rng, 1.1, 2.3),
          speed: range(rng, 0.7, 1.15),
          phase: i * 1.3 + cfg.seed * 0.2,
        });
      }

      if (tier === 'hero') {
        const startP = new THREE.Vector3(Math.cos(a) * R * 0.45, sy + 1.5, Math.sin(a) * R * 0.45);
        const endP = new THREE.Vector3(sx, sy, sz);
        const midP = startP.clone().lerp(endP, 0.5);
        midP.y -= 2.5;
        const tCurve = new THREE.QuadraticBezierCurve3(startP, midP, endP);
        const tGeo = trackGeo(new THREE.TubeGeometry(tCurve, 8, 0.16, 5, false));
        const tether = new THREE.Mesh(tGeo, res.satTetherMat);
        animatedNodes.push(tether);
        group.add(tether);
      }
    }
  }

  // --- 4. Hero Giant Faceted Crystal Spire Cluster on Elevated Ridge ---
  const backDirX = -Math.cos(waterfallAngle);
  const backDirZ = -Math.sin(waterfallAngle);
  const crystalCenterX = backDirX * R * 0.34;
  const crystalCenterZ = backDirZ * R * 0.34;

  if (hasGiantCrystal) {
    const crystalBaseY = plateauHeightAt(
      crystalCenterX,
      crystalCenterZ,
      R,
      waterfallAngle,
      hasWaterfall,
      true,
      cfg.seed
    );
    const clusterGroup = new THREE.Group();
    clusterGroup.position.set(crystalCenterX, crystalBaseY - 0.6, crystalCenterZ);

    if (tier !== 'horizon') {
      const collarCount = tier === 'hero' ? 6 : 4;
      for (let i = 0; i < collarCount; i++) {
        const a = (i / collarCount) * Math.PI * 2;
        const boulder = setShadows(new THREE.Mesh(res.geoms.collarGeo, i % 2 === 0 ? res.travertineMat : res.bronzeMat));
        boulder.position.set(Math.cos(a) * R * 0.16, 0.8 * (R / 40), Math.sin(a) * R * 0.16);
        const cs = R * 0.24;
        boulder.scale.set(cs * 0.68, cs * range(rng, 0.45, 0.72), cs * 0.68);
        boulder.rotation.set(range(rng, 0, 1), a, range(rng, 0, 1));
        clusterGroup.add(boulder);
      }
    }

    const fullSpireSpecs = [
      { r: R * 0.145, h: R * 0.92, ox: 0, oz: 0, rx: 0.04, rz: -0.05 },
      { r: R * 0.105, h: R * 0.66, ox: R * 0.13, oz: R * 0.05, rx: 0.12, rz: -0.34 },
      { r: R * 0.095, h: R * 0.58, ox: -R * 0.13, oz: R * 0.06, rx: 0.14, rz: 0.36 },
      { r: R * 0.088, h: R * 0.52, ox: R * 0.04, oz: -R * 0.14, rx: -0.32, rz: -0.1 },
      { r: R * 0.082, h: R * 0.46, ox: -R * 0.06, oz: R * 0.15, rx: 0.38, rz: 0.14 },
      { r: R * 0.065, h: R * 0.36, ox: R * 0.18, oz: -R * 0.09, rx: -0.22, rz: -0.52 },
      { r: R * 0.06, h: R * 0.33, ox: -R * 0.17, oz: -R * 0.1, rx: -0.26, rz: 0.48 },
    ];
    const spireSpecs =
      tier === 'hero' ? fullSpireSpecs : tier === 'mid' ? fullSpireSpecs.slice(0, 4) : fullSpireSpecs.slice(0, 3);

    for (const sp of spireSpecs) {
      const cg = trackGeo(buildHexCrystalGeometry(sp.r, sp.h, palette.base, palette.mid, palette.tip));
      const cm = setShadows(new THREE.Mesh(cg, res.crystalMat), true, false);
      cm.position.set(sp.ox, 0.2, sp.oz);
      cm.rotation.set(sp.rx, range(rng, 0, Math.PI), sp.rz);
      clusterGroup.add(cm);
    }
    group.add(clusterGroup);
  }

  // --- 5. Shimmering Spring Basin Pool & Silky Multi-Streak Waterfall ---
  let lipWorld: THREE.Vector3 | null = null;
  if (hasWaterfall) {
    const fallDirX = Math.cos(waterfallAngle);
    const fallDirZ = Math.sin(waterfallAngle);
    const poolY = plateauHeightAt(poolCX, poolCZ, R, waterfallAngle, true, hasGiantCrystal, cfg.seed) + 1.15 * (R / 42);

    if (tier !== 'horizon') {
      const poolGeo = trackGeo(new THREE.CircleGeometry(R * 0.38, tier === 'hero' ? 28 : 16));
      poolGeo.rotateX(-Math.PI / 2);
      const poolMesh = new THREE.Mesh(poolGeo, res.poolMat);
      poolMesh.position.set(poolCX, poolY, poolCZ);
      animatedNodes.push(poolMesh);
      group.add(poolMesh);
    }

    if (tier === 'hero') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const da = Math.abs(Math.atan2(Math.sin(a - waterfallAngle), Math.cos(a - waterfallAngle)));
        if (da < 0.42) continue;
        const rx = poolCX + Math.cos(a) * R * 0.36;
        const rz = poolCZ + Math.sin(a) * R * 0.36;
        const ry = plateauHeightAt(rx, rz, R, waterfallAngle, true, hasGiantCrystal, cfg.seed);
        const b = setShadows(new THREE.Mesh(res.geoms.rockGeo, res.travertineMat));
        const sc = range(rng, R * 0.055, R * 0.095);
        b.scale.set(sc * 1.25, sc * 0.7, sc);
        b.position.set(rx, ry + sc * 0.25, rz);
        b.rotation.set(range(rng, 0, 1), range(rng, 0, 6), range(rng, 0, 1));
        group.add(b);
      }
    }

    const lipDist = islandOutlineRadius(waterfallAngle, R, cfg.seed) * 0.96;
    const lipX = fallDirX * lipDist;
    const lipZ = fallDirZ * lipDist;
    const lipY = poolY - 0.15;
    const halfWF = waterfallWidth * 0.5;
    const strandCount = tier === 'hero' ? 3 : tier === 'mid' ? 2 : 1;
    const W_SEGS = tier === 'hero' ? 6 : 4;
    const V_SEGS = tier === 'hero' ? 28 : 14;
    const thickness = Math.max(1.6, waterfallWidth * 0.11);

    const fallSample = (u: number, v: number) => {
      const fallProgress = 1 - v;
      const outDist =
        fallProgress < 0.18
          ? Math.sin((fallProgress / 0.18) * (Math.PI * 0.5)) * (R * 0.18)
          : R * 0.18 + (fallProgress - 0.18) * (R * 0.1);
      const yOffset = -Math.pow(fallProgress, 1.38) * waterfallDrop;
      const across = (u - 0.5) * halfWF * 2 * (1 + fallProgress * 0.16);
      const bow = Math.sin(u * Math.PI) * 1.4;
      return { x: across, y: yOffset, z: outDist + bow, fallProgress };
    };

    const strandU = (strand: number, localU: number, fallProgress: number) => {
      if (strandCount === 1) return localU;
      const gap = 0.04 + 0.16 * Math.sin(Math.min(1, fallProgress / 0.82) * Math.PI);
      const usable = 1 - gap * (strandCount - 1);
      const width = usable / strandCount;
      return strand * (width + gap) + localU * width;
    };

    const fallGroup = new THREE.Group();
    fallGroup.position.set(lipX, lipY, lipZ);
    fallGroup.rotation.y = Math.atan2(fallDirX, fallDirZ);
    group.add(fallGroup);

    for (let strand = 0; strand < strandCount; strand++) {
      const wfPos: number[] = [];
      const wfUV: number[] = [];
      const wfIdx: number[] = [];
      const row = W_SEGS + 1;
      for (let iv = 0; iv <= V_SEGS; iv++) {
        const v = iv / V_SEGS;
        for (let iu = 0; iu <= W_SEGS; iu++) {
          const localU = iu / W_SEGS;
          const u = strandU(strand, localU, 1 - v);
          const p = fallSample(u, v);
          const thick = thickness * (0.72 + 0.28 * Math.sin(localU * Math.PI));
          const frontZ = p.z + thick * 0.45;
          wfPos.push(p.x, p.y, frontZ, p.x, p.y, frontZ - thick);
          wfUV.push(localU, v, localU, v);
        }
      }
      for (let iv = 0; iv < V_SEGS; iv++) {
        for (let iu = 0; iu < W_SEGS; iu++) {
          const a = (iv * row + iu) * 2;
          const b = a + 2;
          const c = ((iv + 1) * row + iu) * 2;
          const d = c + 2;
          wfIdx.push(a, b, c, b, d, c);
          wfIdx.push(a + 1, c + 1, b + 1, b + 1, c + 1, d + 1);
        }
      }
      for (let iv = 0; iv < V_SEGS; iv++) {
        const left = iv * row * 2;
        const leftN = (iv + 1) * row * 2;
        const right = (iv * row + W_SEGS) * 2;
        const rightN = ((iv + 1) * row + W_SEGS) * 2;
        wfIdx.push(left, leftN, left + 1, left + 1, leftN, leftN + 1);
        wfIdx.push(right, right + 1, rightN, right + 1, rightN + 1, rightN);
      }
      const wfGeo = trackGeo(new THREE.BufferGeometry());
      wfGeo.setAttribute('position', new THREE.Float32BufferAttribute(wfPos, 3));
      wfGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wfUV, 2));
      wfGeo.setIndex(wfIdx);
      wfGeo.computeVertexNormals();
      const wfMesh = new THREE.Mesh(wfGeo, res.waterfallShaderMat);
      wfMesh.renderOrder = 2;
      animatedNodes.push(wfMesh);
      fallGroup.add(wfMesh);
    }

    const lipFoamGeo = trackGeo(new THREE.PlaneGeometry(waterfallWidth * 1.18, Math.max(3.2, R * 0.08), 8, 2));
    const lipFoam = new THREE.Mesh(lipFoamGeo, res.foamMat);
    lipFoam.rotation.x = -Math.PI * 0.42;
    lipFoam.position.set(0, 0.35, R * 0.03);
    lipFoam.renderOrder = 3;
    animatedNodes.push(lipFoam);
    fallGroup.add(lipFoam);

    const plunge = fallSample(0.5, 0);
    const splashRadius = waterfallWidth * (tier === 'horizon' ? 0.58 : 0.86);
    const splashGeo = trackGeo(new THREE.CircleGeometry(splashRadius, tier === 'hero' ? 28 : 16));
    splashGeo.rotateX(-Math.PI / 2);
    const splashPool = new THREE.Mesh(splashGeo, res.poolMat);
    splashPool.position.set(plunge.x, plunge.y - 0.6, plunge.z + thickness * 0.45);
    splashPool.renderOrder = 2;
    animatedNodes.push(splashPool);
    fallGroup.add(splashPool);

    const foamRingGeo = trackGeo(
      new THREE.RingGeometry(splashRadius * 0.62, splashRadius * 1.08, tier === 'hero' ? 28 : 16)
    );
    foamRingGeo.rotateX(-Math.PI / 2);
    const foamRing = new THREE.Mesh(foamRingGeo, res.foamMat);
    foamRing.position.set(plunge.x, plunge.y - 0.35, plunge.z + thickness * 0.45);
    foamRing.renderOrder = 3;
    animatedNodes.push(foamRing);
    fallGroup.add(foamRing);

    lipWorld = new THREE.Vector3(
      cfg.x + lipX + fallDirX * R * 0.14,
      cfg.y + lipY - 1.5,
      cfg.z + lipZ + fallDirZ * R * 0.14
    );
  }

  // --- 6. Classical Weathered Sky-Temple Shrine Overlooking the Waterfall ---
  const shrineSideAngle = waterfallAngle + 0.62;
  const shrineX = Math.cos(shrineSideAngle) * R * 0.56;
  const shrineZ = Math.sin(shrineSideAngle) * R * 0.56;
  let relic: THREE.Mesh | null = null;
  let relicMat: THREE.MeshStandardMaterial | null = null;

  if (hasRuins && tier === 'hero') {
    const shrineY = plateauHeightAt(shrineX, shrineZ, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
    const shrineGroup = new THREE.Group();
    shrineGroup.position.set(shrineX, shrineY - 0.6, shrineZ);
    shrineGroup.rotation.y = -shrineSideAngle + Math.PI / 2;

    const podiumGeo = trackGeo(new RoundedBoxGeometry(R * 0.36, 1.8, R * 0.26, 2, 0.25));
    const podium = setShadows(new THREE.Mesh(podiumGeo, res.travertineMat));
    podium.position.y = 0.6;
    shrineGroup.add(podium);

    const stepGeo = trackGeo(new RoundedBoxGeometry(R * 0.22, 0.7, R * 0.14, 2, 0.12));
    const step = setShadows(new THREE.Mesh(stepGeo, res.marbleMat));
    step.position.set(0, 0.2, R * 0.14);
    shrineGroup.add(step);

    const colGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.82, R * 0.34, 10));
    const capGeo = trackGeo(new RoundedBoxGeometry(2.1, 0.85, 2.1, 2, 0.16));
    [-R * 0.11, R * 0.11].forEach((cx, idx) => {
      const hScale = idx === 0 ? 1.0 : 0.78;
      const col = setShadows(new THREE.Mesh(colGeo, res.marbleMat));
      col.position.set(cx, 1.5 + R * 0.17 * hScale, 0);
      col.scale.y = hScale;
      shrineGroup.add(col);
      if (idx === 0) {
        const cap = setShadows(new THREE.Mesh(capGeo, res.travertineMat));
        cap.position.set(cx, 1.5 + R * 0.35, 0);
        shrineGroup.add(cap);
      }
    });

    const lintelGeo = trackGeo(new RoundedBoxGeometry(R * 0.28, 1.15, 2.2, 2, 0.2));
    const lintel = setShadows(new THREE.Mesh(lintelGeo, res.marbleMat));
    lintel.position.set(-R * 0.02, 1.5 + R * 0.37, 0);
    lintel.rotation.z = -0.16;
    shrineGroup.add(lintel);

    relicMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: palette.tip,
        emissive: palette.mid,
        emissiveIntensity: 1.35,
        roughness: 0.1,
        metalness: 0.3,
      })
    );
    relic = new THREE.Mesh(res.geoms.relicGeo, relicMat);
    relic.position.set(0, 1.5 + R * 0.19, 0);
    shrineGroup.add(relic);
    animatedNodes.push(relic);
    animatedObjects.push({ obj: relic, baseY: relic.position.y, amp: 0.6, speed: 1.9, phase: 2.1, spin: 1.1 });
    group.add(shrineGroup);
  }

  // --- 7. Shared mid-poly tree kit: trunk, layered canopy, pine / broadleaf / blossom silhouettes ---
  const addCanopy = (
    tree: THREE.Group,
    geo: THREE.BufferGeometry,
    scale: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number
  ) => {
    const lobe = setShadows(new THREE.Mesh(geo, res.foliageMat));
    lobe.position.set(x * scale, y * scale, z * scale);
    lobe.scale.set(sx * scale, sy * scale, sz * scale);
    lobe.rotation.set(range(rng, -0.25, 0.25), range(rng, 0, Math.PI * 2), range(rng, -0.2, 0.2));
    tree.add(lobe);
  };

  const buildPineTree = (scale: number) => {
    const t = new THREE.Group();
    const trunk = setShadows(new THREE.Mesh(res.geoms.trunkGeo, res.barkMat));
    trunk.position.y = 2.0 * scale;
    trunk.scale.setScalar(scale);
    t.add(trunk);

    const tiers = tier === 'hero' ? 5 : tier === 'mid' ? 4 : 3;
    for (let ti = 0; ti < tiers; ti++) {
      const f = ti / Math.max(1, tiers - 1);
      const rad = 2.85 - f * 1.35;
      addCanopy(
        t,
        res.geoms.pineCanopyGeo,
        scale,
        range(rng, -0.1, 0.1),
        3.2 + ti * (tier === 'horizon' ? 1.35 : 1.05),
        range(rng, -0.1, 0.1),
        rad,
        1.35 - f * 0.1,
        rad * range(rng, 0.94, 1.06)
      );
    }
    return t;
  };

  const buildBroadleafTree = (scale: number) => {
    const t = new THREE.Group();
    const trunk = setShadows(new THREE.Mesh(res.geoms.trunkGeo, res.barkMat));
    trunk.position.y = 2.15 * scale;
    trunk.scale.set(scale * 1.05, scale * 1.08, scale * 1.05);
    t.add(trunk);

    const lobes: Array<[number, number, number, number]> =
      tier === 'hero'
        ? [
            [0, 5.15, 0, 2.55],
            [-1.55, 4.75, 0.75, 1.9],
            [1.5, 4.9, -0.7, 1.95],
            [0.2, 6.05, 0.3, 1.7],
            [-0.45, 5.05, -1.3, 1.65],
          ]
        : [
            [0, 5.0, 0, 2.25],
            [-1.2, 4.65, 0.55, 1.65],
            [1.15, 4.75, -0.45, 1.7],
          ];
    for (const [ox, oy, oz, rad] of lobes) {
      addCanopy(t, res.geoms.leafCanopyGeo, scale, ox, oy, oz, rad, rad * 0.86, rad * 0.98);
    }
    return t;
  };

  const buildBlossomTree = (scale: number) => {
    const t = new THREE.Group();
    const trunk = setShadows(new THREE.Mesh(res.geoms.blossomTrunkGeo, res.barkMat));
    trunk.scale.setScalar(scale);
    t.add(trunk);

    const lobes: Array<[number, number, number, number]> =
      tier === 'hero'
        ? [
            [0, 5.25, 0, 2.2],
            [-1.65, 4.65, 0.85, 1.65],
            [1.55, 4.85, -0.75, 1.75],
            [0.35, 6.2, 0.4, 1.5],
            [-0.75, 5.15, -1.45, 1.4],
          ]
        : [
            [0, 5.1, 0, 1.95],
            [-1.3, 4.6, 0.7, 1.45],
            [1.25, 4.75, -0.6, 1.5],
          ];
    for (const [ox, oy, oz, rad] of lobes) {
      addCanopy(t, res.geoms.blossomCanopyGeo, scale, ox, oy, oz, rad * 1.08, rad * 0.74, rad);
    }
    return t;
  };

  let placedTrees = 0;
  const maxTreeAttempts = treeTarget * 9 + 12;
  for (let attempt = 0; attempt < maxTreeAttempts && placedTrees < treeTarget; attempt++) {
    const a = rng() * Math.PI * 2;
    const rad = range(rng, R * 0.28, R * 0.78);
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    if (hasWaterfall && Math.hypot(tx - poolCX, tz - poolCZ) < R * 0.42) continue;
    if (hasGiantCrystal && Math.hypot(tx - crystalCenterX, tz - crystalCenterZ) < R * 0.32) continue;
    if (hasRuins && tier === 'hero' && Math.hypot(tx - shrineX, tz - shrineZ) < R * 0.3) continue;
    const ty = plateauHeightAt(tx, tz, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
    const variant = placedTrees % 3;
    const baseTreeScale = R / 42;
    const sc = range(rng, 0.95, 1.55) * baseTreeScale;
    const tree =
      tier !== 'horizon' && variant === 1
        ? buildBlossomTree(sc)
        : tier !== 'horizon' && variant === 2
          ? buildBroadleafTree(sc)
          : buildPineTree(sc);
    tree.position.set(tx, ty - 0.35, tz);
    tree.rotation.y = rng() * Math.PI * 2;
    group.add(tree);
    const contact = new THREE.Mesh(res.geoms.contactShadowGeo, res.contactShadowMat);
    const contactScale = 3.4 * sc;
    contact.position.set(tx, ty + 0.05, tz);
    contact.scale.set(contactScale, 1, contactScale * 0.86);
    contact.renderOrder = 1;
    group.add(contact);
    placedTrees++;
  }

  // Meadow grass tufts & fallen blossom petals on hero islands
  if (tier === 'hero') {
    for (let i = 0; i < 24; i++) {
      const a = rng() * Math.PI * 2;
      const rad = range(rng, R * 0.12, R * 0.84);
      const gx = Math.cos(a) * rad;
      const gz = Math.sin(a) * rad;
      if (hasWaterfall && Math.hypot(gx - poolCX, gz - poolCZ) < R * 0.35) continue;
      const gy = plateauHeightAt(gx, gz, R, waterfallAngle, hasWaterfall, hasGiantCrystal, cfg.seed);
      const mat = pick(rng, res.tuftMats);
      const tuft = new THREE.Mesh(res.geoms.leafCanopyGeo, mat);
      const sc = range(rng, 0.55, 1.15) * (R / 42);
      tuft.position.set(gx, gy + 0.25 * sc, gz);
      tuft.scale.set(sc * 1.1, sc * 0.55, sc);
      tuft.rotation.set(range(rng, -0.2, 0.2), rng() * 6, range(rng, -0.2, 0.2));
      group.add(tuft);
    }
  }

  const applyMood = (mood: LightingMood) => {
    if (ownsResources) res.applyMood(mood);
    if (relicMat) {
      relicMat.emissiveIntensity = mood === 'daybreak' ? 0.85 : mood === 'starlight' ? 1.85 : 1.35;
    }
  };

  const update = (time: number) => {
    if (ownsResources) res.update(time);
    for (let i = 0; i < animatedObjects.length; i++) {
      const item = animatedObjects[i];
      item.obj.position.y = item.baseY + Math.sin(time * item.speed + item.phase) * item.amp;
      if (item.spin) {
        item.obj.rotation.y = time * item.spin;
      }
    }
  };

  const dispose = () => {
    localGeoms.forEach((g) => g.dispose());
    localMats.forEach((m) => m.dispose());
    if (ownsResources) res.dispose();
  };

  return {
    group,
    waterfallLipWorld: lipWorld,
    waterfallWidth,
    waterfallDrop,
    animatedNodes,
    applyMood,
    update,
    dispose,
  };
}
