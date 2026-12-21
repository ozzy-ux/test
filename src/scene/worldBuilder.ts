import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSeededRandom, range } from './seededRandom';
import { sampleTrackArray, sampleTrackAt, minClearanceFromTrack, TrackFrame, WORLD_SCALE } from './trackMath';
import { LIGHTING_MOODS, LightingMood } from './skyAndLighting';
import {
  buildHeroMidPolyIsland,
  createMidPolyIslandResources,
  HeroMidPolyIslandResult,
} from './heroMidPolyIsland';
import {
  buildMidPolyAqueduct,
  buildMidPolyCloud,
  buildMidPolyCloudSea,
  buildMidPolyCrystalSpire,
  buildMidPolySanctum,
} from './midPolySkyProps';

export interface ScenicAnchors {
  sanctumPos: THREE.Vector3;
  waterfallCamPos: THREE.Vector3;
  waterfallTarget: THREE.Vector3;
  overpassCamPos: THREE.Vector3;
  overpassTarget: THREE.Vector3;
  archCamPos: THREE.Vector3;
  archTarget: THREE.Vector3;
}

export interface WorldBuildResult {
  group: THREE.Group;
  anchors: ScenicAnchors;
  applyMood: (mood: LightingMood) => void;
  update: (time: number) => void;
  dispose: () => void;
}

const CRYSTAL_PALETTES = [
  { name: 'cyan', base: 0x066f8f, mid: 0x22d3ee, tip: 0xd8fbff },
  { name: 'amethyst', base: 0x5b21b6, mid: 0xa855f7, tip: 0xf3e8ff },
  { name: 'coral', base: 0xbe123c, mid: 0xf43f5e, tip: 0xffe4e6 },
  { name: 'amber', base: 0xb45309, mid: 0xf59e0b, tip: 0xfef3c7 },
  { name: 'emerald', base: 0x047857, mid: 0x10b981, tip: 0xd1fae5 },
] as const;

interface IslandSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  depth: number;
  voxelSize: number;
  seed: number;
  hasWaterfall?: boolean;
  waterfallAngle?: number;
  waterfallDrop?: number;
  waterfallWidth?: number;
  hasRuins?: boolean;
  hasGiantCrystal?: boolean;
  crystalPaletteIdx?: number;
  treeCount?: number;
  tier: 'hero' | 'mid' | 'horizon';
}

/**
 * Normalizes a geometry into a non-indexed, matrix-baked buffer with consistent attributes
 * so Three.js `mergeGeometries` never drops chunks due to mixed indexed/non-indexed or UV differences.
 */
function normalizeForMerge(
  src: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
  keepColor: boolean
): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.applyMatrix4(worldMatrix);
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  if (g.getAttribute('uv')) {
    g.deleteAttribute('uv');
  }
  const vCount = g.getAttribute('position').count;
  if (keepColor && !g.getAttribute('color')) {
    const white = new Float32Array(vCount * 3);
    white.fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(white, 3));
  } else if (!keepColor && g.getAttribute('color')) {
    g.deleteAttribute('color');
  }
  // Ensure no extraneous attributes break merge compatibility
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
      g.deleteAttribute(attr);
    }
  }
  return g;
}

/**
 * Builds the complete cohesive stylized mid-poly floating sky archipelago around the 3.5 km race track.
 */
export function buildWorldEnvironment(options?: { isMobile?: boolean }): WorldBuildResult {
  const isMobile = Boolean(options?.isMobile);
  const S = WORLD_SCALE;
  const VS = 1.42;
  const group = new THREE.Group();
  group.name = 'MidPolySkyWorld';
  const rng = createSeededRandom(2026);
  const disposables = { geoms: [] as THREE.BufferGeometry[] };
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const trackSamples: TrackFrame[] = sampleTrackArray(320);

  // Shared PBR material & base geometry pool for all 46 islands, Sanctum, aqueducts, and spires
  const islandRes = createMidPolyIslandResources();

  const cloudMat = trackMat(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      color: 0xeed4e0,
    })
  );
  const seaMat = trackMat(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      color: 0xe6d2e0,
    })
  );

  // --- 1. Six Hero Floating Islands (carefully framed vistas around the 3.5 km circuit!) ---
  const heroSpecs: IslandSpec[] = [
    // Central towering Crystal Sanctum Island (dramatic centerpiece inside the circuit loop)
    {
      x: -55 * S,
      y: 78 * S,
      z: -62 * S,
      radius: 13,
      depth: 18,
      voxelSize: 2.6 * VS,
      seed: 101,
      hasWaterfall: true,
      waterfallAngle: Math.PI * 0.25,
      waterfallDrop: 175 * S,
      waterfallWidth: 16 * VS,
      hasRuins: true,
      hasGiantCrystal: true,
      crystalPaletteIdx: 1, // amethyst spire
      treeCount: 10,
      tier: 'hero',
    },
    // East Twin Waterfall Island (framed directly by the Waterfall camera preset!)
    {
      x: 188 * S,
      y: 68 * S,
      z: -18 * S,
      radius: 12,
      depth: 15,
      voxelSize: 2.5 * VS,
      seed: 202,
      hasWaterfall: true,
      waterfallAngle: Math.PI * 1.05,
      waterfallDrop: 175 * S,
      waterfallWidth: 15 * VS,
      hasRuins: true,
      hasGiantCrystal: true,
      crystalPaletteIdx: 0, // electric cyan
      treeCount: 11,
      tier: 'hero',
    },
    // Southeast Foreground Cascade Island (beside start straight)
    {
      x: 165 * S,
      y: 62 * S,
      z: 196 * S,
      radius: 11,
      depth: 14,
      voxelSize: 2.4 * VS,
      seed: 303,
      hasWaterfall: true,
      waterfallAngle: -Math.PI * 0.65,
      waterfallDrop: 160 * S,
      waterfallWidth: 13 * VS,
      hasRuins: true,
      hasGiantCrystal: true,
      crystalPaletteIdx: 2, // coral rose
      treeCount: 8,
      tier: 'hero',
    },
    // North Ridge Crystal Cliff Island (towering beside the Crystal Tunnel)
    {
      x: -115 * S,
      y: 96 * S,
      z: -305 * S,
      radius: 14,
      depth: 20,
      voxelSize: 2.7 * VS,
      seed: 404,
      hasWaterfall: true,
      waterfallAngle: Math.PI * 0.45,
      waterfallDrop: 195 * S,
      waterfallWidth: 17 * VS,
      hasGiantCrystal: true,
      crystalPaletteIdx: 4, // jade emerald
      treeCount: 11,
      tier: 'hero',
    },
    // West Sunset Island (framing the banked final slingshot)
    {
      x: -332 * S,
      y: 66 * S,
      z: 68 * S,
      radius: 12,
      depth: 16,
      voxelSize: 2.5 * VS,
      seed: 505,
      hasWaterfall: true,
      waterfallAngle: -Math.PI * 0.15,
      waterfallDrop: 165 * S,
      waterfallWidth: 14 * VS,
      hasRuins: true,
      hasGiantCrystal: true,
      crystalPaletteIdx: 3, // solar amber
      treeCount: 10,
      tier: 'hero',
    },
    // South Lower Basin Catch Island (below start straight waterfall)
    {
      x: 92 * S,
      y: -52 * S,
      z: 158 * S,
      radius: 12,
      depth: 13,
      voxelSize: 2.5 * VS,
      seed: 606,
      hasWaterfall: true,
      waterfallAngle: Math.PI * 0.52,
      waterfallDrop: 95 * S,
      waterfallWidth: 13 * VS,
      hasGiantCrystal: true,
      crystalPaletteIdx: 0, // electric cyan
      treeCount: 7,
      tier: 'hero',
    },
  ];

  const waterfallLips: Array<{ pos: THREE.Vector3; width: number; drop: number }> = [];
  const allIslands: HeroMidPolyIslandResult[] = [];
  const skipSet = new Set<THREE.Object3D>();

  const registerIsland = (spec: IslandSpec) => {
    const pal = CRYSTAL_PALETTES[spec.crystalPaletteIdx ?? 0];
    const built = buildHeroMidPolyIsland(
      {
        x: spec.x,
        y: spec.y,
        z: spec.z,
        radiusWorld: spec.radius * spec.voxelSize,
        depthWorld: spec.depth * spec.voxelSize,
        hasWaterfall: spec.hasWaterfall ?? false,
        waterfallAngle: spec.waterfallAngle ?? Math.PI * 1.05,
        waterfallDrop: spec.waterfallDrop ?? 130 * S,
        waterfallWidth: spec.waterfallWidth ?? 12 * VS,
        hasRuins: spec.hasRuins ?? false,
        hasGiantCrystal: spec.hasGiantCrystal ?? true,
        treeCount: spec.treeCount,
        tier: spec.tier,
        crystalPalette: { base: pal.base, mid: pal.mid, tip: pal.tip },
        seed: spec.seed,
      },
      islandRes
    );
    group.add(built.group);
    allIslands.push(built);
    for (const node of built.animatedNodes) {
      node.traverse((c) => skipSet.add(c));
    }
    if (built.waterfallLipWorld) {
      waterfallLips.push({
        pos: built.waterfallLipWorld,
        width: built.waterfallWidth,
        drop: built.waterfallDrop,
      });
    }
  };

  for (const spec of heroSpecs) {
    registerIsland(spec);
  }

  // --- 2. Mid-Ground Trackside Floating Islands (procedural with track clearance check!) ---
  const midTargetCount = 20;
  let midPlaced = 0;
  let attempts = 0;
  while (midPlaced < midTargetCount && attempts < 280) {
    attempts++;
    const angle = rng() * Math.PI * 2;
    const rad = range(rng, 100 * S, 345 * S);
    const ix = Math.cos(angle) * rad;
    const iz = Math.sin(angle) * rad - 25 * S;
    const iy = range(rng, -55 * S, 88 * S);
    const voxelSize = range(rng, 1.9, 2.5) * VS;
    const iRadius = Math.round(range(rng, 6, 9));
    const worldRadius = iRadius * voxelSize;

    const clearance = minClearanceFromTrack(ix, iy, iz, trackSamples);
    if (clearance < worldRadius + 30) continue;

    const tooCloseHero = heroSpecs.some(
      (h) =>
        Math.hypot(h.x - ix, h.z - iz) < h.radius * h.voxelSize + worldRadius + 24 * S &&
        Math.abs(h.y - iy) < 55 * S
    );
    if (tooCloseHero) continue;

    const wfAngle = Math.atan2(-iz, -ix) + range(rng, -0.5, 0.5);
    const lipX = ix + Math.cos(wfAngle) * iRadius * 0.76 * voxelSize;
    const lipZ = iz + Math.sin(wfAngle) * iRadius * 0.76 * voxelSize;
    let wfClear = true;
    for (let k = 0; k < trackSamples.length; k++) {
      const tp = trackSamples[k].position;
      if (tp.y < iy + 6 && Math.hypot(lipX - tp.x, lipZ - tp.z) < 30) {
        wfClear = false;
        break;
      }
    }
    const hasWf = midPlaced < 7 && wfClear;
    registerIsland({
      x: ix,
      y: iy,
      z: iz,
      radius: iRadius,
      depth: Math.round(range(rng, 8, 13)),
      voxelSize,
      seed: 700 + midPlaced * 37,
      hasWaterfall: hasWf,
      waterfallAngle: wfAngle,
      waterfallDrop: range(rng, 90, 140) * S,
      waterfallWidth: range(rng, 7, 10) * VS,
      hasGiantCrystal: midPlaced % 2 === 0,
      crystalPaletteIdx: midPlaced % CRYSTAL_PALETTES.length,
      treeCount: Math.round(range(rng, 2, 5)),
      tier: 'mid',
    });
    midPlaced++;
  }

  // --- 3. Distant Horizon Archipelago (epic atmospheric depth!) ---
  const horizonCount = 20;
  for (let i = 0; i < horizonCount; i++) {
    const angle = (i / horizonCount) * Math.PI * 2 + range(rng, -0.14, 0.14);
    const dist = range(rng, 440 * S, 740 * S);
    const ix = Math.cos(angle) * dist;
    const iz = Math.sin(angle) * dist - 25 * S;
    const iy = range(rng, -70 * S, 115 * S);
    registerIsland({
      x: ix,
      y: iy,
      z: iz,
      radius: Math.round(range(rng, 8, 13)),
      depth: Math.round(range(rng, 10, 16)),
      voxelSize: range(rng, 3.6, 5.2) * VS,
      seed: 1500 + i * 53,
      hasWaterfall: i % 4 === 0,
      waterfallAngle: angle + Math.PI,
      waterfallDrop: range(rng, 130, 210) * S,
      waterfallWidth: 16 * VS,
      hasGiantCrystal: i % 3 === 0,
      crystalPaletteIdx: i % CRYSTAL_PALETTES.length,
      treeCount: 3,
      tier: 'horizon',
    });
  }

  // --- 4. Free-Floating Faceted Crystal Spires Scattered Through the Sky ---
  const animatedSpires: Array<{ obj: THREE.Object3D; baseY: number; phase: number; speed: number; spin: number }> = [];
  let spireCount = 0;
  let spireAttempts = 0;
  while (spireCount < 38 && spireAttempts < 420) {
    spireAttempts++;
    const angle = rng() * Math.PI * 2;
    const rad = range(rng, 55 * S, 390 * S);
    const sx = Math.cos(angle) * rad;
    const sz = Math.sin(angle) * rad - 25 * S;
    const sy = range(rng, -38 * S, 112 * S);

    const clearance = minClearanceFromTrack(sx, sy, sz, trackSamples);
    if (clearance < 34) continue;

    const pal = CRYSTAL_PALETTES[spireCount % CRYSTAL_PALETTES.length];
    const sc = range(rng, 1.35, 2.25) * VS;
    const spire = buildMidPolyCrystalSpire(
      { base: pal.base, mid: pal.mid, tip: pal.tip },
      sc,
      3000 + spireCount * 19,
      islandRes,
      trackGeo
    );
    spire.position.set(sx, sy, sz);
    spire.rotation.y = rng() * Math.PI * 2;
    group.add(spire);
    animatedSpires.push({
      obj: spire,
      baseY: sy,
      phase: rng() * Math.PI * 2,
      speed: range(rng, 0.5, 1.1),
      spin: range(rng, -0.18, 0.18),
    });
    spireCount++;
  }

  // --- 4b. Sculpted Central Crystal Sanctum Citadel & Counter-Rotating Astrolabe Halos ---
  const sanctum = buildMidPolySanctum(
    new THREE.Vector3(-55 * S, 78 * S + 4.8, -62 * S),
    VS * 1.12,
    islandRes,
    trackGeo,
    trackMat
  );
  group.add(sanctum.group);
  for (const node of sanctum.animatedNodes) {
    node.traverse((c) => skipSet.add(c));
  }
  const haloRingA = sanctum.haloRingA;
  const haloRingB = sanctum.haloRingB;
  const sanctumObelisk = sanctum.obelisk;
  const sanctumObeliskBaseY = sanctumObelisk.position.y;

  // --- 4c. Ancient Ruined Curved Floating Stone Aqueduct Bridges ---
  const aqueductPairs: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-115 * S, 92 * S, -305 * S), new THREE.Vector3(-255 * S, 86 * S, -240 * S)],
    [new THREE.Vector3(165 * S, 58 * S, 196 * S), new THREE.Vector3(92 * S, 48 * S, 178 * S)],
  ];
  for (const [pA, pB] of aqueductPairs) {
    const aq = buildMidPolyAqueduct(pA, pB, S, islandRes, trackGeo, trackMat);
    group.add(aq);
  }

  // --- 4d. Localized Colored Point Lights (desktop only) ---
  const ptDefs: Array<{ x: number; y: number; z: number; color: number; intensity: number; dist: number }> = [
    { x: -55 * S, y: 122 * S, z: -62 * S, color: 0xfbbf24, intensity: 1600 * S * S, dist: 230 * S },
    { x: 176 * S, y: 36 * S, z: -8 * S, color: 0x22d3ee, intensity: 420 * S * S, dist: 120 * S },
    { x: -102 * S, y: 68 * S, z: -210 * S, color: 0xf59e0b, intensity: 1050 * S * S, dist: 180 * S },
  ];
  const pointLights: THREE.PointLight[] = [];
  if (!isMobile) {
    for (const pd of ptDefs) {
      const pl = new THREE.PointLight(pd.color, pd.intensity, pd.dist, 2);
      pl.position.set(pd.x, pd.y, pd.z);
      group.add(pl);
      pointLights.push(pl);
    }
  }

  // --- 5. Silky Rolling Mid-Poly Cloud Sea Horizon + Fluffy Multi-Lobe Sky Clouds ---
  const seaMesh = buildMidPolyCloudSea(1680 * S, seaMat, trackGeo);
  seaMesh.position.set(0, -168 * S, -20 * S);
  group.add(seaMesh);
  skipSet.add(seaMesh);

  const cloudEntries: Array<{ obj: THREE.Object3D; speed: number }> = [];
  for (let i = 0; i < 42; i++) {
    const isLowerSea = i < 24;
    const angle = rng() * Math.PI * 2;
    const dist = isLowerSea ? range(rng, 25 * S, 680 * S) : range(rng, 320 * S, 760 * S);
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist - 20 * S;
    const cy = isLowerSea ? range(rng, -118 * S, -76 * S) : range(rng, 60 * S, 160 * S);
    const cw = range(rng, isLowerSea ? 72 : 34, isLowerSea ? 125 : 58) * VS;
    const cd = range(rng, isLowerSea ? 46 : 22, isLowerSea ? 80 : 38) * VS;
    const ch = range(rng, isLowerSea ? 22 : 12, isLowerSea ? 36 : 22) * VS;

    const cloud = buildMidPolyCloud(cw, cd, ch, 5000 + i * 29, cloudMat, trackGeo);
    cloud.position.set(cx, cy, cz);
    cloud.rotation.y = rng() * Math.PI * 2;
    cloud.traverse((c) => skipSet.add(c));
    group.add(cloud);
    cloudEntries.push({ obj: cloud, speed: range(rng, 1.0, 2.8) });
  }

  // --- 5b. Subtle Feathered Volumetric Diagonal Sunbeams ---
  const beamMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffe1c4) },
        uOpacity: { value: 0.085 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float xFade = pow(sin(vUv.x * 3.14159265), 2.0);
          float yFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          gl_FragColor = vec4(uColor, xFade * yFade * uOpacity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const beamDefs = [
    { x: -30 * S, y: 115 * S, z: -85 * S, w: 68 * S, h: 320 * S },
    { x: 145 * S, y: 95 * S, z: -45 * S, w: 56 * S, h: 290 * S },
    { x: 40 * S, y: 125 * S, z: 95 * S, w: 52 * S, h: 280 * S },
  ];
  for (const bd of beamDefs) {
    const bg = trackGeo(new THREE.PlaneGeometry(bd.w, bd.h));
    const bm = new THREE.Mesh(bg, beamMat);
    bm.position.set(bd.x, bd.y, bd.z);
    bm.rotation.set(0.18, 0.55, -0.42);
    bm.renderOrder = 1;
    skipSet.add(bm);
    group.add(bm);
  }

  // --- 6. Smooth Waterfall Splash Streaks & Billowy Rounded Base Mist Puffs ---
  const splashPerFall = 16;
  const splashCount = waterfallLips.length * splashPerFall;
  const splashGeom = trackGeo(new THREE.OctahedronGeometry(1.15, 0));
  splashGeom.scale(0.65, 1.85, 0.65);
  const splashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6fcff,
      transparent: true,
      opacity: 0.78,
    })
  );
  const splashMesh = new THREE.InstancedMesh(splashGeom, splashMat, Math.max(1, splashCount));
  splashMesh.frustumCulled = false;

  const mistPerFall = 6;
  const mistCount = waterfallLips.length * mistPerFall;
  const mistGeom = trackGeo(new THREE.IcosahedronGeometry(5.6, 1));
  mistGeom.scale(1.25, 0.68, 1.25);
  const mistMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdff9ff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  const mistMesh = new THREE.InstancedMesh(mistGeom, mistMat, Math.max(1, mistCount));
  mistMesh.frustumCulled = false;

  interface SplashParticle {
    lip: THREE.Vector3;
    width: number;
    drop: number;
    lateral: number;
    phase: number;
    speed: number;
    outward: number;
    scale: number;
  }
  const splashParticles: SplashParticle[] = [];
  const mistData: Array<{ base: THREE.Vector3; ox: number; oz: number; phase: number; scale: number }> = [];
  for (const wf of waterfallLips) {
    for (let k = 0; k < splashPerFall; k++) {
      splashParticles.push({
        lip: wf.pos,
        width: wf.width,
        drop: wf.drop,
        lateral: range(rng, -0.46, 0.46) * wf.width,
        phase: rng(),
        speed: range(rng, 0.24, 0.46),
        outward: range(rng, -2.5, 2.5),
        scale: range(rng, 0.65, 1.45),
      });
    }
    const baseY = Math.max(-135 * S, wf.pos.y - wf.drop + 4);
    for (let m = 0; m < mistPerFall; m++) {
      const a = (m / mistPerFall) * Math.PI * 2;
      mistData.push({
        base: new THREE.Vector3(wf.pos.x, baseY, wf.pos.z),
        ox: Math.cos(a) * wf.width * 0.45,
        oz: Math.sin(a) * wf.width * 0.45,
        phase: rng() * Math.PI * 2,
        scale: range(rng, 0.85, 1.55),
      });
    }
  }
  if (splashCount > 0) {
    group.add(splashMesh, mistMesh);
  }

  // --- 6b. Graceful Swept-Wing Sky-Birds ---
  const birdCount = 24;
  const wingGeo = trackGeo(new THREE.ConeGeometry(1.1, 3.2, 3));
  wingGeo.rotateZ(-Math.PI / 2); // point tip outward along +X
  wingGeo.scale(1.0, 0.16, 0.72);
  wingGeo.translate(1.3, 0, 0);
  const birdMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const birdMesh = new THREE.InstancedMesh(wingGeo, birdMat, birdCount * 2);
  birdMesh.frustumCulled = false;
  const birds = Array.from({ length: birdCount }, (_, i) => ({
    cx: (i < 12 ? -55 : 165) * S,
    cy: (i < 12 ? range(rng, 118, 168) : range(rng, 72, 128)) * S,
    cz: (i < 12 ? -62 : -22) * S,
    radius: range(rng, 42, 92) * S,
    speed: range(rng, 0.22, 0.38) * (i % 2 === 0 ? 1 : -1),
    phase: rng() * Math.PI * 2,
    flapSpeed: range(rng, 5.5, 8.2),
  }));
  group.add(birdMesh);

  // --- 7. Faceted Crystal Firefly Motes + Warm Hexagonal Sky Lanterns ---
  const moteCount = 220;
  const moteGeom = trackGeo(new THREE.OctahedronGeometry(0.72, 0));
  const moteMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const moteMesh = new THREE.InstancedMesh(moteGeom, moteMat, moteCount);
  moteMesh.frustumCulled = false;

  const lanternCount = 44;
  const lanternGeom = trackGeo(new THREE.CylinderGeometry(0.72, 0.48, 1.55, 6));
  const lanternMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffdca0 }));
  const lanternMesh = new THREE.InstancedMesh(lanternGeom, lanternMat, lanternCount);
  lanternMesh.frustumCulled = false;
  const camAvoid = [
    new THREE.Vector3(148 * S, 52 * S, 54 * S),
    new THREE.Vector3(78 * S, 38 * S, 62 * S),
  ];
  const lanterns: Array<{ x: number; baseY: number; z: number; speed: number; phase: number }> = [];
  for (let tries = 0; tries < 240 && lanterns.length < lanternCount; tries++) {
    const a = rng() * Math.PI * 2;
    const r = range(rng, 55 * S, 290 * S);
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r - 15 * S;
    const ly = range(rng, 32 * S, 140 * S);
    let tooClose = false;
    for (const cp of camAvoid) {
      if (Math.hypot(lx - cp.x, ly - cp.y, lz - cp.z) < 58 * S) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    lanterns.push({
      x: lx,
      baseY: ly,
      z: lz,
      speed: range(rng, 0.4, 0.85),
      phase: rng() * Math.PI * 2,
    });
  }
  lanternMesh.count = lanterns.length;
  group.add(lanternMesh);

  interface MoteData {
    cx: number;
    cy: number;
    cz: number;
    radius: number;
    speed: number;
    phase: number;
    scale: number;
  }
  const motes: MoteData[] = [];
  const moteColor = new THREE.Color();
  for (let i = 0; i < moteCount; i++) {
    const pal = CRYSTAL_PALETTES[i % CRYSTAL_PALETTES.length];
    moteColor.setHex(pal.mid);
    moteMesh.setColorAt(i, moteColor);
    const a = rng() * Math.PI * 2;
    const r = range(rng, 45 * S, 360 * S);
    motes.push({
      cx: Math.cos(a) * r,
      cy: range(rng, -25 * S, 115 * S),
      cz: Math.sin(a) * r - 25 * S,
      radius: range(rng, 8, 24),
      speed: range(rng, 0.35, 0.9),
      phase: rng() * Math.PI * 2,
      scale: range(rng, 0.65, 1.45),
    });
  }
  if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
  group.add(moteMesh);

  // Reusable math scratch objects (zero per-frame GC!)
  const _mat4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _euler = new THREE.Euler();

  const update = (time: number) => {
    islandRes.update(time);
    for (let i = 0; i < allIslands.length; i++) {
      allIslands[i].update(time);
    }

    // Rotate Central Crystal Sanctum double astrolabe halos & float/spin obelisk
    haloRingA.rotation.y = time * 0.24;
    haloRingB.rotation.y = -time * 0.18;
    haloRingB.rotation.x = Math.sin(time * 0.2) * 0.18;
    sanctumObelisk.position.y = sanctumObeliskBaseY + Math.sin(time * 0.95) * 1.9;
    sanctumObelisk.rotation.y = time * 0.32;

    for (let i = 0; i < animatedSpires.length; i++) {
      const s = animatedSpires[i];
      s.obj.position.y = s.baseY + Math.sin(time * s.speed + s.phase) * 2.2;
      s.obj.rotation.y += s.spin * 0.008;
    }

    for (let i = 0; i < cloudEntries.length; i++) {
      const c = cloudEntries[i];
      c.obj.position.x = Math.sin(time * 0.045 * c.speed + i * 2.1) * 28;
    }

    if (splashParticles.length > 0) {
      for (let i = 0; i < splashParticles.length; i++) {
        const p = splashParticles[i];
        const t = (p.phase + time * p.speed) % 1;
        _pos.set(
          p.lip.x + p.lateral + Math.sin(time * 2 + i) * 0.7,
          p.lip.y - t * p.drop,
          p.lip.z + p.outward + t * 2.5
        );
        const s = p.scale * (1 - t * 0.45);
        _scale.set(s, s, s);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        splashMesh.setMatrixAt(i, _mat4);
      }
      splashMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < mistData.length; i++) {
        const md = mistData[i];
        const bob = Math.sin(time * 1.1 + md.phase);
        _pos.set(md.base.x + md.ox, md.base.y + bob * 2.8, md.base.z + md.oz);
        const s = md.scale * (0.9 + 0.16 * bob);
        _scale.set(s, s * 0.8, s);
        _quat.identity();
        _mat4.compose(_pos, _quat, _scale);
        mistMesh.setMatrixAt(i, _mat4);
      }
      mistMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const angle = b.phase + time * b.speed;
      const bx = b.cx + Math.cos(angle) * b.radius;
      const bz = b.cz + Math.sin(angle) * b.radius;
      const by = b.cy + Math.sin(time * 1.2 + b.phase) * 4;
      const heading = angle + (b.speed > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
      const flap = Math.sin(time * b.flapSpeed + b.phase) * 0.58;

      for (let w = 0; w < 2; w++) {
        const side = w === 0 ? -1 : 1;
        _euler.set(0, -heading + (side === -1 ? Math.PI : 0), flap, 'YXZ');
        _quat.setFromEuler(_euler);
        _pos.set(bx, by, bz);
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        birdMesh.setMatrixAt(i * 2 + w, _mat4);
      }
    }
    birdMesh.instanceMatrix.needsUpdate = true;

    _quat.identity();
    for (let i = 0; i < lanterns.length; i++) {
      const ln = lanterns[i];
      const swayX = Math.sin(time * 0.6 + ln.phase) * 3.0;
      const swayY = Math.sin(time * ln.speed + ln.phase) * 5.0;
      _pos.set(ln.x + swayX, ln.baseY + swayY, ln.z);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      lanternMesh.setMatrixAt(i, _mat4);
    }
    lanternMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      _pos.set(
        m.cx + Math.cos(time * m.speed + m.phase) * m.radius,
        m.cy + Math.sin(time * m.speed * 1.4 + m.phase) * 4.5,
        m.cz + Math.sin(time * m.speed + m.phase) * m.radius
      );
      const pulse = 0.7 + 0.35 * Math.sin(time * 2.5 + m.phase);
      const s = m.scale * pulse;
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      moteMesh.setMatrixAt(i, _mat4);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
  };

  const applyMood = (mood: LightingMood) => {
    const cfg = LIGHTING_MOODS[mood];
    cloudMat.color.setHex(cfg.cloudTint);
    seaMat.color.setHex(cfg.cloudTint).multiplyScalar(mood === 'daybreak' ? 0.9 : mood === 'starlight' ? 0.62 : 0.86);
    beamMat.uniforms.uColor.value.setHex(
      mood === 'daybreak' ? 0xfff0d0 : mood === 'starlight' ? 0x4cc9ff : 0xffccb0
    );
    beamMat.uniforms.uOpacity.value = mood === 'daybreak' ? 0.065 : mood === 'starlight' ? 0.075 : 0.095;
    lanternMat.color.setHex(mood === 'daybreak' ? 0xffe0a8 : 0xffca68);
    birdMat.color.setHex(mood === 'starlight' ? 0xc2e6ff : 0xffffff);
    const ptMul = mood === 'daybreak' ? 0.45 : mood === 'starlight' ? 1.35 : 1.0;
    for (let i = 0; i < pointLights.length; i++) {
      pointLights[i].intensity = ptDefs[i].intensity * ptMul;
    }
    islandRes.applyMood(mood);
    for (let i = 0; i < allIslands.length; i++) {
      allIslands[i].applyMood(mood);
    }
  };

  // --- 8. Spatial-Quadrant Static Mesh Batching (keeps draw calls low across all 46 mid-poly islands!) ---
  for (const s of animatedSpires) {
    s.obj.traverse((child) => skipSet.add(child));
  }
  group.updateMatrixWorld(true);

  const _centerTmp = new THREE.Vector3();
  const _boxTmp = new THREE.Box3();

  const batchStaticByMat = (
    name: string,
    mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial,
    quadrantSplit: boolean
  ) => {
    const keepColor = Boolean(mat.vertexColors);
    const buckets: Array<{ geoms: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }> = quadrantSplit
      ? [
          { geoms: [], meshes: [] },
          { geoms: [], meshes: [] },
          { geoms: [], meshes: [] },
          { geoms: [], meshes: [] },
        ]
      : [{ geoms: [], meshes: [] }];

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (skipSet.has(obj) || obj.material !== mat) return;
      const g = normalizeForMerge(obj.geometry, obj.matrixWorld, keepColor);
      let bIdx = 0;
      if (quadrantSplit) {
        g.computeBoundingBox();
        if (g.boundingBox) {
          _boxTmp.copy(g.boundingBox);
          _boxTmp.getCenter(_centerTmp);
          bIdx = (_centerTmp.x >= 0 ? 1 : 0) + (_centerTmp.z >= 0 ? 2 : 0);
        }
      }
      buckets[bIdx].geoms.push(g);
      buckets[bIdx].meshes.push(obj);
    });

    for (let q = 0; q < buckets.length; q++) {
      const bucket = buckets[q];
      if (bucket.geoms.length === 0) continue;
      if (bucket.geoms.length === 1) {
        bucket.geoms[0].dispose();
        continue;
      }
      const merged = mergeGeometries(bucket.geoms, false);
      bucket.geoms.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      trackGeo(merged);
      for (const m of bucket.meshes) {
        m.parent?.remove(m);
      }
      const batchMesh = new THREE.Mesh(merged, mat);
      batchMesh.name = quadrantSplit ? `${name}_Q${q}` : name;
      // Preserve crisp shadow reception/casting on static hero world geometry
      if (mat === islandRes.terrainMat || mat === islandRes.foliageMat || mat === islandRes.marbleMat || mat === islandRes.travertineMat || mat === islandRes.barkMat) {
        batchMesh.castShadow = true;
        batchMesh.receiveShadow = true;
      }
      group.add(batchMesh);
    }
  };

  batchStaticByMat('WorldTerrainBatch', islandRes.terrainMat, true);
  batchStaticByMat('WorldFoliageBatch', islandRes.foliageMat, true);
  batchStaticByMat('WorldCrystalBatch', islandRes.crystalMat, true);
  batchStaticByMat('WorldTravertineBatch', islandRes.travertineMat, true);
  batchStaticByMat('WorldMarbleBatch', islandRes.marbleMat, true);
  batchStaticByMat('WorldBronzeBatch', islandRes.bronzeMat, false);
  batchStaticByMat('WorldBarkBatch', islandRes.barkMat, true);
  batchStaticByMat('WorldDrapeBatch', islandRes.drapeMat, true);
  for (let i = 0; i < islandRes.tuftMats.length; i++) {
    batchStaticByMat(`WorldTuftBatch_${i}`, islandRes.tuftMats[i], false);
  }

  // Batch 42 multi-lobe clouds into 3 gentle drift bands (200+ lobes -> 3 draw calls!)
  const cloudBands: Array<{ geoms: THREE.BufferGeometry[]; objs: THREE.Object3D[]; speed: number }> = [
    { geoms: [], objs: [], speed: 1.15 },
    { geoms: [], objs: [], speed: 1.8 },
    { geoms: [], objs: [], speed: 2.55 },
  ];
  cloudEntries.forEach((entry, idx) => {
    const band = cloudBands[idx % 3];
    band.objs.push(entry.obj);
    entry.obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      band.geoms.push(normalizeForMerge(child.geometry, child.matrixWorld, true));
    });
  });
  cloudEntries.length = 0;
  for (let b = 0; b < cloudBands.length; b++) {
    const band = cloudBands[b];
    if (band.geoms.length === 0) continue;
    const merged = mergeGeometries(band.geoms, false);
    band.geoms.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    trackGeo(merged);
    for (const o of band.objs) o.parent?.remove(o);
    const mesh = new THREE.Mesh(merged, cloudMat);
    mesh.name = `CloudBand_${b}`;
    group.add(mesh);
    cloudEntries.push({ obj: mesh, speed: band.speed });
  }

  // Batch 38 floating crystal spires into 3 gentle levitation groups (150+ meshes -> 9 draw calls!)
  const spireBands: Array<{
    travGeoms: THREE.BufferGeometry[];
    bronzeGeoms: THREE.BufferGeometry[];
    crysGeoms: THREE.BufferGeometry[];
    objs: THREE.Object3D[];
    phase: number;
    speed: number;
  }> = [
    { travGeoms: [], bronzeGeoms: [], crysGeoms: [], objs: [], phase: 0.0, speed: 0.65 },
    { travGeoms: [], bronzeGeoms: [], crysGeoms: [], objs: [], phase: 2.1, speed: 0.85 },
    { travGeoms: [], bronzeGeoms: [], crysGeoms: [], objs: [], phase: 4.2, speed: 1.05 },
  ];
  animatedSpires.forEach((s, idx) => {
    const band = spireBands[idx % 3];
    band.objs.push(s.obj);
    s.obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const isCrys = child.material === islandRes.crystalMat;
      const g = normalizeForMerge(child.geometry, child.matrixWorld, isCrys);
      if (isCrys) band.crysGeoms.push(g);
      else if (child.material === islandRes.bronzeMat) band.bronzeGeoms.push(g);
      else band.travGeoms.push(g);
    });
  });
  animatedSpires.length = 0;
  for (let b = 0; b < spireBands.length; b++) {
    const band = spireBands[b];
    for (const o of band.objs) o.parent?.remove(o);
    const bGroup = new THREE.Group();
    bGroup.name = `FloatingSpiresBand_${b}`;
    const addBandMesh = (geoms: THREE.BufferGeometry[], mat: THREE.Material) => {
      if (geoms.length === 0) return;
      const m = mergeGeometries(geoms, false);
      geoms.forEach((g) => g.dispose());
      if (!m) return;
      m.computeBoundingSphere();
      trackGeo(m);
      bGroup.add(new THREE.Mesh(m, mat));
    };
    addBandMesh(band.travGeoms, islandRes.travertineMat);
    addBandMesh(band.bronzeGeoms, islandRes.bronzeMat);
    addBandMesh(band.crysGeoms, islandRes.crystalMat);
    group.add(bGroup);
    animatedSpires.push({ obj: bGroup, baseY: 0, phase: band.phase, speed: band.speed, spin: 0 });
  }

  // Run one initial tick so instanced matrices are placed before first render
  update(0);

  const archEntry = sampleTrackAt(0.551);
  const archMid = sampleTrackAt(0.586);

  const anchors: ScenicAnchors = {
    sanctumPos: new THREE.Vector3(-55 * S, 78 * S, -62 * S),
    waterfallCamPos: new THREE.Vector3(78 * S, 38 * S, 62 * S),
    waterfallTarget: new THREE.Vector3(176 * S, 22 * S, -20 * S),
    overpassCamPos: new THREE.Vector3(148 * S, 52 * S, 54 * S),
    overpassTarget: new THREE.Vector3(22 * S, 20 * S, -18 * S),
    archCamPos: new THREE.Vector3(
      archEntry.position.x + archEntry.normal.x * 7.2,
      archEntry.position.y + archEntry.normal.y * 7.2,
      archEntry.position.z + archEntry.normal.z * 7.2
    ),
    archTarget: new THREE.Vector3(
      archMid.position.x + archMid.normal.x * 7.6,
      archMid.position.y + archMid.normal.y * 7.6,
      archMid.position.z + archMid.normal.z * 7.6
    ),
  };

  return {
    group,
    anchors,
    applyMood,
    update,
    dispose: () => {
      allIslands.forEach((h) => h.dispose());
      islandRes.dispose();
      disposables.geoms.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
