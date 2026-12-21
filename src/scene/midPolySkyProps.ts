import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createSeededRandom, fbm2D, range } from './seededRandom';
import { buildHexCrystalGeometry, CrystalPalette, MidPolyIslandResources } from './heroMidPolyIsland';

/**
 * Builds the iconic Central Crystal Sanctum Citadel:
 * - Stepped fluted marble & terracotta ziggurat pedestal with bronze trim rings
 * - Warm glowing inlaid beacon slits along the pedestal corners
 * - Hovering faceted solar-gold & aqua-tip obelisk crystal
 * - Two counter-rotating beveled bronze/gold astrolabe halo rings studded with gems
 */
export function buildMidPolySanctum(
  pos: THREE.Vector3,
  scaleFactor: number,
  res: MidPolyIslandResources,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): {
  group: THREE.Group;
  haloRingA: THREE.Group;
  haloRingB: THREE.Group;
  obelisk: THREE.Mesh;
  animatedNodes: THREE.Object3D[];
} {
  const sanctumGroup = new THREE.Group();
  sanctumGroup.name = 'MidPolyCrystalSanctum';
  sanctumGroup.position.copy(pos);
  sanctumGroup.scale.setScalar(scaleFactor);

  const animatedNodes: THREE.Object3D[] = [];

  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb95a40,
      roughness: 0.72,
      metalness: 0.05,
      envMapIntensity: 0.25,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdba448,
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 0.85,
    })
  );

  // Broad octagonal travertine foundation terrace with deep anchored plinth skirt
  const baseGeo = trackGeo(new THREE.CylinderGeometry(11.5, 14.4, 8.6, 8));
  const base = new THREE.Mesh(baseGeo, res.travertineMat);
  base.position.y = -2.9;
  base.castShadow = true;
  base.receiveShadow = true;
  sanctumGroup.add(base);

  // Stepped marble & terracotta ziggurat tiers
  const tierDefs = [
    { rTop: 9.2, rBot: 10.6, h: 4.5, y: 3.4, mat: res.marbleMat },
    { rTop: 8.6, rBot: 9.5, h: 1.5, y: 6.3, mat: terracottaMat },
    { rTop: 6.9, rBot: 8.1, h: 5.5, y: 9.8, mat: res.marbleMat },
    { rTop: 6.4, rBot: 7.2, h: 1.3, y: 13.1, mat: res.bronzeMat },
    { rTop: 4.8, rBot: 5.9, h: 5.8, y: 16.6, mat: res.marbleMat },
    { rTop: 5.2, rBot: 4.9, h: 1.1, y: 20.0, mat: goldMat },
  ];
  for (const td of tierDefs) {
    const g = trackGeo(new THREE.CylinderGeometry(td.rTop, td.rBot, td.h, 8));
    const m = new THREE.Mesh(g, td.mat);
    m.position.y = td.y;
    m.castShadow = true;
    m.receiveShadow = true;
    sanctumGroup.add(m);
  }

  // Eight flanking fluted marble pilasters around lower sanctum ring
  const pilasterGeo = trackGeo(new THREE.CylinderGeometry(0.95, 1.15, 12.5, 10));
  const capGeo = trackGeo(new RoundedBoxGeometry(2.6, 1.1, 2.6, 2, 0.18));
  const sconceGeo = trackGeo(buildHexCrystalGeometry(0.65, 2.2, 0xb45309, 0xfbbf24, 0xfef9c3));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rad = 8.9;
    const px = Math.cos(a) * rad;
    const pz = Math.sin(a) * rad;
    const pil = new THREE.Mesh(pilasterGeo, res.marbleMat);
    pil.position.set(px, 7.6, pz);
    sanctumGroup.add(pil);

    const cap = new THREE.Mesh(capGeo, res.travertineMat);
    cap.position.set(px, 14.1, pz);
    cap.rotation.y = -a;
    sanctumGroup.add(cap);

    const sconce = new THREE.Mesh(sconceGeo, res.crystalMat);
    sconce.position.set(px, 14.7, pz);
    sanctumGroup.add(sconce);
  }

  // Radiant bronze & gold crown dish cradling the floating obelisk
  const dishGeo = trackGeo(new THREE.TorusGeometry(4.2, 0.52, 8, 24));
  dishGeo.rotateX(Math.PI / 2);
  const dish = new THREE.Mesh(dishGeo, goldMat);
  dish.position.y = 21.8;
  sanctumGroup.add(dish);

  // Soaring multifaceted hovering solar-gold & aqua-tip crystal obelisk
  const obUpperGeo = trackGeo(buildHexCrystalGeometry(4.6, 26, 0xd97706, 0xfbbf24, 0xa5f3fc));
  const obLowerGeo = trackGeo(buildHexCrystalGeometry(4.6, 13, 0xd97706, 0xf59e0b, 0xfef08a));
  obLowerGeo.rotateX(Math.PI);
  const obelisk = new THREE.Mesh(obUpperGeo, res.crystalMat);
  obelisk.position.y = 46;
  const obBottom = new THREE.Mesh(obLowerGeo, res.crystalMat);
  obelisk.add(obBottom);
  animatedNodes.push(obelisk, obBottom);
  sanctumGroup.add(obelisk);

  // Counter-rotating beveled bronze/gold astrolabe halo rings with gem studs
  const buildAstrolabeRing = (radius: number, tube: number, gemCount: number, gemColor: CrystalPalette, rimMat: THREE.Material) => {
    const ringGroup = new THREE.Group();
    const torusGeo = trackGeo(new THREE.TorusGeometry(radius, tube, 10, 48));
    torusGeo.rotateX(Math.PI / 2);
    const torus = new THREE.Mesh(torusGeo, rimMat);
    ringGroup.add(torus);
    animatedNodes.push(torus);

    const innerBandGeo = trackGeo(new THREE.TorusGeometry(radius - tube * 1.9, tube * 0.42, 8, 40));
    innerBandGeo.rotateX(Math.PI / 2);
    const innerBand = new THREE.Mesh(innerBandGeo, res.bronzeMat);
    ringGroup.add(innerBand);
    animatedNodes.push(innerBand);

    const studGeo = trackGeo(buildHexCrystalGeometry(tube * 1.15, tube * 4.2, gemColor.base, gemColor.mid, gemColor.tip));
    studGeo.center();
    for (let i = 0; i < gemCount; i++) {
      const a = (i / gemCount) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, res.crystalMat);
      stud.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
      stud.rotation.z = Math.PI / 2;
      stud.rotation.y = -a;
      ringGroup.add(stud);
      animatedNodes.push(stud);
    }
    return ringGroup;
  };

  const haloRingA = buildAstrolabeRing(20.5, 0.92, 8, { base: 0xb45309, mid: 0xfbbf24, tip: 0xfef9c3 }, goldMat);
  haloRingA.position.y = 48;
  haloRingA.rotation.x = 0.28;

  const haloRingB = buildAstrolabeRing(26.5, 0.72, 12, { base: 0x0891b2, mid: 0x22d3ee, tip: 0xe0faff }, res.marbleMat);
  haloRingB.position.y = 48;
  haloRingB.rotation.z = -0.34;

  sanctumGroup.add(haloRingA, haloRingB);

  return { group: sanctumGroup, haloRingA, haloRingB, obelisk, animatedNodes };
}

/**
 * Builds an ancient ruined curved floating stone aqueduct bridge between two islands
 * with beveled masonry arches, terracotta keystone trims, and broken tapered piers.
 */
export function buildMidPolyAqueduct(
  pA: THREE.Vector3,
  pB: THREE.Vector3,
  worldScale: number,
  res: MidPolyIslandResources,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.Group {
  const group = new THREE.Group();
  const dir = pB.clone().sub(pA);
  const dist = dir.length();
  group.position.copy(pA);
  group.rotation.y = Math.atan2(-dir.z, dir.x);

  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xba583e,
      roughness: 0.75,
      metalness: 0.04,
      envMapIntensity: 0.24,
    })
  );

  const segCount = 18;
  const segLen = dist / segCount;
  const deckW = 4.6 * worldScale;
  const deckGeo = trackGeo(new RoundedBoxGeometry(segLen * 1.04, 1.55 * worldScale, deckW, 2, 0.2 * worldScale));
  const railGeo = trackGeo(new RoundedBoxGeometry(segLen * 1.02, 1.15 * worldScale, 0.65 * worldScale, 1, 0.12 * worldScale));
  const pierGeo = trackGeo(new THREE.CylinderGeometry(0.95 * worldScale, 1.35 * worldScale, 13 * worldScale, 8));

  for (let i = 0; i < segCount; i++) {
    const f = (i + 0.5) / segCount;
    // Intentional ancient ruined gap in the center span
    if (f > 0.43 && f < 0.57) continue;

    const lx = f * dist;
    const archY = Math.sin(f * Math.PI) * 8.5 * worldScale;
    const slope = Math.cos(f * Math.PI) * Math.PI * (8.5 * worldScale) / dist;

    const seg = new THREE.Mesh(deckGeo, i % 4 === 0 ? terracottaMat : res.travertineMat);
    seg.position.set(lx, archY, 0);
    seg.rotation.z = Math.atan(slope);
    group.add(seg);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, res.marbleMat);
      rail.position.set(lx, archY + 1.2 * worldScale, side * (deckW * 0.44));
      rail.rotation.z = Math.atan(slope);
      group.add(rail);
    }

    if (i % 3 === 1) {
      const pier = new THREE.Mesh(pierGeo, res.travertineMat);
      pier.position.set(lx, archY - 7.1 * worldScale, 0);
      group.add(pier);
    }
  }

  return group;
}

/**
 * Builds a sleek stylized mid-poly free-floating crystal spire:
 * sculpted faceted rock root cradling a 3-prong hexagonal glowing crystal cluster.
 */
export function buildMidPolyCrystalSpire(
  pal: CrystalPalette,
  scale: number,
  seed: number,
  res: MidPolyIslandResources,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const rng = createSeededRandom(seed);
  const g = new THREE.Group();

  // Faceted inverted rock root
  const root = new THREE.Mesh(res.geoms.rockGeo, res.travertineMat);
  root.scale.set(2.4 * scale, 3.2 * scale, 2.2 * scale);
  root.position.y = -1.6 * scale;
  root.rotation.set(range(rng, -0.3, 0.3), range(rng, 0, Math.PI), range(rng, -0.3, 0.3));
  g.add(root);

  // Bronze collar band gripping crystal base
  const collar = new THREE.Mesh(res.geoms.collarGeo, res.bronzeMat);
  collar.scale.set(2.2 * scale, 0.85 * scale, 2.1 * scale);
  collar.position.y = -0.1 * scale;
  g.add(collar);

  // Main towering faceted crystal prism + 2 angled flanking shards + bottom pendant crystal
  const mainGeo = trackGeo(buildHexCrystalGeometry(1.75 * scale, 8.8 * scale, pal.base, pal.mid, pal.tip));
  const main = new THREE.Mesh(mainGeo, res.crystalMat);
  main.position.y = -0.4 * scale;
  main.rotation.z = range(rng, -0.08, 0.08);
  g.add(main);

  const sideGeo = trackGeo(buildHexCrystalGeometry(0.95 * scale, 4.9 * scale, pal.base, pal.mid, pal.tip));
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(sideGeo, res.crystalMat);
    sh.position.set(s * 1.1 * scale, -0.2 * scale, range(rng, -0.4, 0.4) * scale);
    sh.rotation.z = -s * range(rng, 0.28, 0.46);
    sh.rotation.x = range(rng, -0.18, 0.18);
    g.add(sh);
  }

  const dropGeo = trackGeo(buildHexCrystalGeometry(0.85 * scale, 4.2 * scale, pal.base, pal.mid, pal.tip));
  dropGeo.rotateX(Math.PI);
  const drop = new THREE.Mesh(dropGeo, res.crystalMat);
  drop.position.y = -4.2 * scale;
  g.add(drop);

  return g;
}

/**
 * Builds a fluffy multi-lobe stylized mid-poly cloud puff with warm-top / cool-bottom vertex shading.
 */
export function buildMidPolyCloud(
  width: number,
  depth: number,
  height: number,
  seed: number,
  cloudMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const rng = createSeededRandom(seed);
  const g = new THREE.Group();
  const lobeCount = 5 + Math.floor(rng() * 3);
  const cTop = new THREE.Color(0xffffff);
  const cBot = new THREE.Color(0xcbd5f0);
  const _c = new THREE.Color();

  for (let i = 0; i < lobeCount; i++) {
    const t = i / (lobeCount - 1) - 0.5;
    const rad = range(rng, 0.65, 1.05) * height * (1 - Math.abs(t) * 0.5);
    const geo = new THREE.IcosahedronGeometry(rad, 1);
    const pAttr = geo.getAttribute('position');
    const cols = new Float32Array(pAttr.count * 3);
    for (let k = 0; k < pAttr.count; k++) {
      const yN = Math.max(0, Math.min(1, (pAttr.getY(k) / rad) * 0.5 + 0.5));
      _c.copy(cBot).lerp(cTop, Math.pow(yN, 0.72));
      cols[k * 3] = _c.r;
      cols[k * 3 + 1] = _c.g;
      cols[k * 3 + 2] = _c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    trackGeo(geo);

    const lobe = new THREE.Mesh(geo, cloudMat);
    lobe.position.set(
      t * width * 0.78 + range(rng, -0.1, 0.1) * width,
      range(rng, -0.12, 0.25) * height,
      range(rng, -0.22, 0.22) * depth
    );
    lobe.scale.set(1.25, 0.68, 1.08);
    g.add(lobe);
  }
  return g;
}

/**
 * Builds a silky rolling mid-poly cloud sea floor beneath the floating archipelago,
 * replacing the harsh stepped voxel horizon grid with smooth billowy waves.
 */
export function buildMidPolyCloudSea(
  spanMeters: number,
  seaMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Mesh {
  const segs = 64;
  const geo = trackGeo(new THREE.PlaneGeometry(spanMeters * 2, spanMeters * 2, segs, segs));
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  const cTrough = new THREE.Color(0xb4c4e2);
  const cMid = new THREE.Color(0xdee6f7);
  const cCrest = new THREE.Color(0xf8faff);
  const _c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const n = fbm2D(x * 0.0028, z * 0.0028, 3, 9101);
    const swell = Math.sin(x * 0.004) * Math.cos(z * 0.0036) * 14;
    const h = n * 95 + swell;
    pos.setY(i, h);

    if (n < 0.45) {
      _c.copy(cTrough).lerp(cMid, n / 0.45);
    } else {
      _c.copy(cMid).lerp(cCrest, Math.min(1, (n - 0.45) / 0.42));
    }
    cols[i * 3] = _c.r;
    cols[i * 3 + 1] = _c.g;
    cols[i * 3 + 2] = _c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, seaMat);
  mesh.name = 'CloudSeaFloor';
  return mesh;
}
