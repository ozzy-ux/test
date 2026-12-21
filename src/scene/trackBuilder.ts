import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BOOST_PADS,
  sampleTrackArray,
  sampleTrackAt,
  TRACK_DECK_THICKNESS,
  TRACK_WIDTH,
  TrackFrame,
  WORLD_SCALE,
  getTrackMetadata,
} from './trackMath';
import { ProceduralTextureSet } from './textures';
import { buildHexCrystalGeometry } from './heroMidPolyIsland';

export interface TrackBuildResult {
  group: THREE.Group;
  emissiveMaterials: Array<THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>;
  animatedCrystals: THREE.Object3D[];
  update: (time: number) => void;
  dispose: () => void;
}

function frameToMatrix(frame: TrackFrame, out = new THREE.Matrix4()): THREE.Matrix4 {
  const right = new THREE.Vector3(frame.binormal.x, frame.binormal.y, frame.binormal.z);
  const up = new THREE.Vector3(frame.normal.x, frame.normal.y, frame.normal.z);
  // In right-handed coords, right x up = -tangent (since right = tangent x worldUp)
  const back = new THREE.Vector3(-frame.tangent.x, -frame.tangent.y, -frame.tangent.z);
  out.makeBasis(right, up, back);
  out.setPosition(frame.position.x, frame.position.y, frame.position.z);
  return out;
}

const BOOST_PAD_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BOOST_PAD_FRAG = `
  uniform float uTime;
  uniform float uGlow;
  varying vec2 vUv;

  void main() {
    // Sleek anti-aliased mid-poly scrolling chevrons (no chunky pixel quantization)
    float distCenter = abs(vUv.x - 0.5) * 2.0; // 0 center .. 1 edges

    // 4 smooth forward-scrolling energy chevrons pointing along +v
    float scroll = fract(vUv.y * 3.5 - uTime * 2.8 + distCenter * 0.62);
    float chev = smoothstep(0.06, 0.16, scroll) * (1.0 - smoothstep(0.46, 0.58, scroll));
    float chevCore = smoothstep(0.18, 0.27, scroll) * (1.0 - smoothstep(0.36, 0.44, scroll));

    // Brushed gold & plasma edge rails
    float border = smoothstep(0.82, 0.89, distCenter) * (1.0 - smoothstep(0.95, 1.0, distCenter));
    float innerMask = 1.0 - smoothstep(0.92, 1.0, distCenter);

    // Smooth entry/exit fade
    float endFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.88, vUv.y);

    // Warm solar-gold & aqua sky-temple boost pad palette
    vec3 baseCol = vec3(0.18, 0.11, 0.05);
    vec3 goldCol = vec3(1.0, 0.78, 0.22);
    vec3 aquaCol = vec3(0.24, 0.92, 0.9);
    float pulse = 0.88 + 0.12 * sin(uTime * 6.5 - vUv.y * 10.0);

    vec3 col = mix(baseCol, goldCol, chev * 0.95);
    col = mix(col, aquaCol, chevCore * 0.72);
    col = mix(col, vec3(1.0, 0.98, 0.9), border * 0.92 + chevCore * 0.42);
    col *= pulse * uGlow;

    float alpha = (0.38 * innerMask + chev * 0.62 * innerMask + border * 0.88) * endFade;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.98));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds the 3.5 km mid-poly floating sky-temple race track:
 * - 1024px full PBR marble road (albedo, normal, roughness, metalness)
 * - Carved travertine retaining deck + bronze cornice trim strips
 * - Animated energy edge ribbons & sleek turned temple lanterns
 * - Monumental fluted start/finish citadel arch & curved pagoda grandstands
 * - Swept Gothic crystal tunnel arches with faceted glowing gems
 * - Sculpted hexagonal under-deck stabilizer pylons
 * - Framed corner chevron billboards & smooth anti-aliased boost pads
 */
export function buildRaceTrack(textures: ProceduralTextureSet): TrackBuildResult {
  const group = new THREE.Group();
  group.name = 'RaceTrack';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const emissiveMaterials: Array<THREE.MeshLambertMaterial | THREE.MeshStandardMaterial> = [];
  const animatedCrystals: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- Shared Mid-Poly Architectural PBR Material Palette ---
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dac2,
      roughness: 0.48,
      metalness: 0.06,
      envMapIntensity: 0.34,
    })
  );
  const travertineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc4ae8d,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.24,
    })
  );
  const darkStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f795c,
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 0.2,
    })
  );
  const terracottaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb6553a,
      roughness: 0.66,
      metalness: 0.05,
      envMapIntensity: 0.26,
    })
  );
  const terracottaDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f3e29,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.22,
    })
  );
  const bronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x624c38,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 0.72,
    })
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6b54c,
      roughness: 0.24,
      metalness: 0.9,
      envMapIntensity: 0.95,
    })
  );
  const goldCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.55,
      roughness: 0.14,
      metalness: 0.25,
      envMapIntensity: 0.9,
    })
  );
  emissiveMaterials.push(goldCrystalMat);

  const aquaCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.35,
      roughness: 0.12,
      metalness: 0.2,
      envMapIntensity: 1.0,
    })
  );
  emissiveMaterials.push(aquaCrystalMat);

  // Veined ashlar stone PBR material matching the 1024px road fidelity
  const archStoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.archStoneAlbedo,
      normalMap: textures.archStoneNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: textures.archStoneRoughness,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.34,
    })
  );

  // Scalloped terracotta ceramic roof-tile PBR material (for Citadel roofs & grandstand pagodas)
  const roofTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.roofTileAlbedo,
      normalMap: textures.roofTileNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: textures.roofTileRoughness,
      roughness: 1.0,
      metalness: 0.06,
      envMapIntensity: 0.36,
    })
  );

  // Warm-umber tinted veined stone PBR material for heavy under-deck anchor pylons & stabilizers
  const darkStonePbrMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b8669,
      map: textures.archStoneAlbedo,
      normalMap: textures.archStoneNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: textures.archStoneRoughness,
      roughness: 1.0,
      metalness: 0.05,
      envMapIntensity: 0.24,
    })
  );

  // Animated waving crimson-and-gold temple pennant cloth shader (pinned at top crossbar vUv.y = 1)
  const pennantTimeUniform = { value: 0 };
  const pennantMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: pennantTimeUniform,
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float hang = 1.0 - uv.y; // 0 pinned top -> 1 fluttering bottom tip
          float wave = sin(uTime * 3.8 - hang * 4.5 + p.x * 1.4) * 0.42 * hang;
          float ripple = cos(uTime * 6.2 - hang * 7.0) * 0.14 * hang * hang;
          p.z += wave + ripple;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          // Swallowtail notch cutout at bottom center
          float notch = smoothstep(0.0, 0.22, vUv.y + abs(vUv.x - 0.5) * 0.65);
          if (notch < 0.5) discard;
          // Rich crimson silk with gold border trim & centered diamond emblem
          float border = step(0.88, max(abs(vUv.x - 0.5) * 2.0, 0.0)) + step(0.93, vUv.y);
          float dCenter = abs(vUv.x - 0.5) * 1.9 + abs(vUv.y - 0.62) * 1.3;
          float emblem = smoothstep(0.32, 0.26, dCenter) * smoothstep(0.14, 0.18, dCenter);
          vec3 crimson = vec3(0.68, 0.14, 0.16) * (0.78 + 0.28 * vUv.y);
          vec3 gold = vec3(0.92, 0.72, 0.26);
          vec3 col = mix(crimson, gold, clamp(border + emblem, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide,
    })
  );

  // Reusable UV scaler so RoundedBoxGeometry/CylinderGeometry match ExtrudeGeometry stone & tile density
  const scaleUV = <T extends THREE.BufferGeometry>(g: T, sx: number, sy = sx): T => {
    const uv = g.getAttribute('uv');
    if (uv) {
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, uv.getX(k) * sx, uv.getY(k) * sy);
      }
      uv.needsUpdate = true;
    }
    return g;
  };

  // Shared gradient-shaded faceted crystal material for bracket-mounted tunnel & landmark clusters
  const tunnelCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.14,
      metalness: 0.26,
      envMapIntensity: 0.92,
    })
  );
  tunnelCrystalMat.userData.glowIntensity = { value: 0.62 };
  tunnelCrystalMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlowIntensity = tunnelCrystalMat.userData.glowIntensity;
    shader.fragmentShader =
      'uniform float uGlowIntensity;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uGlowIntensity;`
      );
  };
  emissiveMaterials.push(tunnelCrystalMat);

  const tunnelStart = 0.562;
  const tunnelEnd = 0.678;
  const isInTunnel = (t: number, pad = 0.01) => t >= tunnelStart - pad && t <= tunnelEnd + pad;

  const setShadows = (m: THREE.Mesh, cast = true, receive = true) => {
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  };

  const meta = getTrackMetadata();
  const SEGMENTS = 1080;
  const CROSS_SEGS = 8;
  const frames = sampleTrackArray(SEGMENTS);
  const halfW = TRACK_WIDTH * 0.5;
  const uvTileLength = 26; // meters per texture tile
  const totalV = meta.totalLengthMeters / uvTileLength;

  // --- 1. Top Road Surface Ribbon (1024px full PBR marble + metallic gold inlays) ---
  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUV: number[] = [];
  const roadIdx: number[] = [];
  const cols = CROSS_SEGS + 1;

  for (let i = 0; i <= SEGMENTS; i++) {
    const f = frames[i % SEGMENTS];
    const v = (i / SEGMENTS) * totalV;

    for (let c = 0; c <= CROSS_SEGS; c++) {
      const u = c / CROSS_SEGS;
      const offset = (u - 0.5) * TRACK_WIDTH;
      roadPos.push(
        f.position.x + f.binormal.x * offset,
        f.position.y + f.binormal.y * offset,
        f.position.z + f.binormal.z * offset
      );
      roadNorm.push(f.normal.x, f.normal.y, f.normal.z);
      roadUV.push(u, v);
    }

    if (i < SEGMENTS) {
      const rowA = i * cols;
      const rowB = (i + 1) * cols;
      for (let c = 0; c < CROSS_SEGS; c++) {
        roadIdx.push(rowA + c, rowA + c + 1, rowB + c, rowA + c + 1, rowB + c + 1, rowB + c);
      }
    }
  }

  const roadGeom = trackGeo(new THREE.BufferGeometry());
  roadGeom.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeom.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeom.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
  roadGeom.setIndex(roadIdx);

  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.roadAlbedo,
      normalMap: textures.roadNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.roadRoughness,
      roughness: 1.0, // Driven directly by roughnessMap (0.22 gold -> 0.42 marble -> 0.92 grout)
      metalnessMap: textures.roadMetalness,
      metalness: 1.0, // Driven directly by metalnessMap (0.03 stone -> 0.90 gold inlays)
      envMapIntensity: 0.48,
    })
  );

  const roadMesh = setShadows(new THREE.Mesh(roadGeom, roadMat), false, true);
  roadMesh.name = 'TrackRoadSurface';
  group.add(roadMesh);

  // --- 2. Carved Trapezoidal Deck Underside & Retaining Sides with Normal Map ---
  const underWTop = halfW;
  const underWBot = halfW - 3.6;
  const dropY = TRACK_DECK_THICKNESS;
  const sidePos: number[] = [];
  const sideUV: number[] = [];
  const sideIdx: number[] = [];

  const addQuadStrip = (
    samplePair: (f: TrackFrame) => [THREE.Vector3, THREE.Vector3],
    uScale: number,
    flipWinding: boolean
  ) => {
    const startVert = sidePos.length / 3;
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = frames[i % SEGMENTS];
      const [a, b] = samplePair(f);
      sidePos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      const v = (i / SEGMENTS) * (meta.totalLengthMeters / 18);
      sideUV.push(0, v, uScale, v);
      if (i < SEGMENTS) {
        const i0 = startVert + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        if (flipWinding) {
          sideIdx.push(i0, i2, i1, i1, i2, i3);
        } else {
          sideIdx.push(i0, i1, i2, i1, i3, i2);
        }
      }
    }
  };

  const makePt = (f: TrackFrame, right: number, up: number) =>
    new THREE.Vector3(
      f.position.x + f.binormal.x * right + f.normal.x * up,
      f.position.y + f.binormal.y * right + f.normal.y * up,
      f.position.z + f.binormal.z * right + f.normal.z * up
    );

  // Outer left cliff wall (flush with road edge at y = 0)
  addQuadStrip((f) => [makePt(f, -underWTop, 0.0), makePt(f, -underWBot, -dropY)], 0.5, true);
  // Flat belly
  addQuadStrip((f) => [makePt(f, -underWBot, -dropY), makePt(f, underWBot, -dropY)], 2.0, true);
  // Outer right cliff wall
  addQuadStrip((f) => [makePt(f, underWBot, -dropY), makePt(f, underWTop, 0.0)], 0.5, true);

  const deckGeom = trackGeo(new THREE.BufferGeometry());
  deckGeom.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
  deckGeom.setAttribute('uv', new THREE.Float32BufferAttribute(sideUV, 2));
  deckGeom.setIndex(sideIdx);
  deckGeom.computeVertexNormals();

  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.deckSideAlbedo,
      normalMap: textures.deckSideNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.82,
      metalness: 0.04,
      envMapIntensity: 0.24,
    })
  );
  const deckMesh = setShadows(new THREE.Mesh(deckGeom, deckMat), true, true);
  deckMesh.name = 'TrackDeckBody';
  group.add(deckMesh);

  // Continuous Brushed Bronze Outer Cornice Moldings along both upper deck shoulders
  const trimPos: number[] = [];
  const trimIdx: number[] = [];
  const addTrimStrip = (samplePair: (f: TrackFrame) => [THREE.Vector3, THREE.Vector3], flip: boolean) => {
    const startVert = trimPos.length / 3;
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = frames[i % SEGMENTS];
      const [a, b] = samplePair(f);
      trimPos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (i < SEGMENTS) {
        const i0 = startVert + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        if (flip) trimIdx.push(i0, i2, i1, i1, i2, i3);
        else trimIdx.push(i0, i1, i2, i1, i3, i2);
      }
    }
  };
  for (const side of [-1, 1]) {
    const innerEdge = side * (halfW - 0.05);
    const outerEdge = side * (halfW + 0.42);
    const lowOuter = side * (halfW + 0.28);
    if (side === 1) {
      addTrimStrip((f) => [makePt(f, innerEdge, 0.06), makePt(f, outerEdge, 0.06)], false);
      addTrimStrip((f) => [makePt(f, outerEdge, 0.06), makePt(f, lowOuter, -0.52)], false);
    } else {
      addTrimStrip((f) => [makePt(f, outerEdge, 0.06), makePt(f, innerEdge, 0.06)], false);
      addTrimStrip((f) => [makePt(f, lowOuter, -0.52), makePt(f, outerEdge, 0.06)], false);
    }
  }
  const trimGeom = trackGeo(new THREE.BufferGeometry());
  trimGeom.setAttribute('position', new THREE.Float32BufferAttribute(trimPos, 3));
  trimGeom.setIndex(trimIdx);
  trimGeom.computeVertexNormals();
  const trimMesh = setShadows(new THREE.Mesh(trimGeom, goldTrimMat), false, true);
  trimMesh.name = 'TrackGoldCorniceTrim';
  group.add(trimMesh);

  // --- 3. Continuous Animated Glowing Side Energy Guardrail Strips ---
  const railTimeUniform = { value: 0 };
  const cyanRailMat = trackMat(
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    })
  );
  cyanRailMat.userData.glowIntensity = { value: 0.9 };
  cyanRailMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlowIntensity = cyanRailMat.userData.glowIntensity;
    shader.uniforms.uTime = railTimeUniform;
    shader.vertexShader =
      'varying float vRailDist;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRailDist = uv.y;`
      );
    shader.fragmentShader =
      'uniform float uGlowIntensity;\nuniform float uTime;\nvarying float vRailDist;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float railWave = pow(0.5 + 0.5 * sin(vRailDist * 0.42 - uTime * 6.5), 4.0);
        float railPulse = 0.65 + 1.05 * railWave;
        totalEmissiveRadiance += diffuseColor.rgb * uGlowIntensity * railPulse;`
      );
  };
  emissiveMaterials.push(cyanRailMat);

  const railPosArr: number[] = [];
  const railColArr: number[] = [];
  const railUvArr: number[] = [];
  const railIdxArr: number[] = [];
  const railColGold = new THREE.Color(0xfbbf24);
  const railColCoral = new THREE.Color(0xf97316);

  for (const side of [-1, 1]) {
    const cx = side * (halfW + 0.28);
    const inX = cx - 0.055;
    const outX = cx + 0.055;
    const addColoredStrip = (samplePair: (f: TrackFrame) => [THREE.Vector3, THREE.Vector3], flip: boolean) => {
      const startVert = railPosArr.length / 3;
      for (let i = 0; i <= SEGMENTS; i++) {
        const f = frames[i % SEGMENTS];
        const [a, b] = samplePair(f);
        railPosArr.push(a.x, a.y, a.z, b.x, b.y, b.z);
        const col = Math.abs(f.curvature) > 0.014 / WORLD_SCALE ? railColCoral : railColGold;
        railColArr.push(col.r, col.g, col.b, col.r, col.g, col.b);
        const dist = (i / SEGMENTS) * meta.totalLengthMeters;
        railUvArr.push(0, dist, 1, dist);
        if (i < SEGMENTS) {
          const i0 = startVert + i * 2;
          const i1 = i0 + 1;
          const i2 = i0 + 2;
          const i3 = i0 + 3;
          if (flip) railIdxArr.push(i0, i2, i1, i1, i2, i3);
          else railIdxArr.push(i0, i1, i2, i1, i3, i2);
        }
      }
    };
    addColoredStrip((f) => [makePt(f, inX, 0.7), makePt(f, outX, 0.7)], false);
    addColoredStrip((f) => [makePt(f, inX, 0.7), makePt(f, inX, 0.6)], true);
    addColoredStrip((f) => [makePt(f, outX, 0.6), makePt(f, outX, 0.7)], true);
  }
  const railRibbonGeom = trackGeo(new THREE.BufferGeometry());
  railRibbonGeom.setAttribute('position', new THREE.Float32BufferAttribute(railPosArr, 3));
  railRibbonGeom.setAttribute('color', new THREE.Float32BufferAttribute(railColArr, 3));
  railRibbonGeom.setAttribute('uv', new THREE.Float32BufferAttribute(railUvArr, 2));
  railRibbonGeom.setIndex(railIdxArr);
  railRibbonGeom.computeVertexNormals();
  const railsMesh = new THREE.Mesh(railRibbonGeom, cyanRailMat);
  railsMesh.name = 'TrackGuardrailEnergy';
  group.add(railsMesh);

  // Physical stone curb with a bronze cap, so the edge reads as a real rail
  const curbPos: number[] = [];
  const curbUv: number[] = [];
  const curbIdx: number[] = [];
  const addCurbStrip = (samplePair: (f: TrackFrame) => [THREE.Vector3, THREE.Vector3], flip: boolean) => {
    const startVert = curbPos.length / 3;
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = frames[i % SEGMENTS];
      const [a, b] = samplePair(f);
      curbPos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      const v = (i / SEGMENTS) * (meta.totalLengthMeters / 8);
      curbUv.push(0, v, 1, v);
      if (i < SEGMENTS) {
        const i0 = startVert + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        if (flip) curbIdx.push(i0, i2, i1, i1, i2, i3);
        else curbIdx.push(i0, i1, i2, i1, i3, i2);
      }
    }
  };
  for (const side of [-1, 1]) {
    const inner = side * (halfW + 0.02);
    const outer = side * (halfW + 0.5);
    if (side === 1) {
      addCurbStrip((f) => [makePt(f, inner, 0.02), makePt(f, inner, 0.58)], true);
      addCurbStrip((f) => [makePt(f, inner, 0.58), makePt(f, outer, 0.58)], false);
      addCurbStrip((f) => [makePt(f, outer, 0.58), makePt(f, outer, 0.02)], false);
    } else {
      addCurbStrip((f) => [makePt(f, inner, 0.58), makePt(f, inner, 0.02)], true);
      addCurbStrip((f) => [makePt(f, outer, 0.58), makePt(f, inner, 0.58)], false);
      addCurbStrip((f) => [makePt(f, outer, 0.02), makePt(f, outer, 0.58)], false);
    }
  }
  const curbGeom = trackGeo(new THREE.BufferGeometry());
  curbGeom.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeom.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
  curbGeom.setIndex(curbIdx);
  curbGeom.computeVertexNormals();
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.deckSideAlbedo,
      normalMap: textures.deckSideNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.74,
      metalness: 0.05,
      envMapIntensity: 0.28,
    })
  );
  const curbMesh = setShadows(new THREE.Mesh(curbGeom, curbMat), true, true);
  curbMesh.name = 'TrackStoneCurb';
  group.add(curbMesh);

  const capPos: number[] = [];
  const capIdx: number[] = [];
  const addCapStrip = (samplePair: (f: TrackFrame) => [THREE.Vector3, THREE.Vector3]) => {
    const startVert = capPos.length / 3;
    for (let i = 0; i <= SEGMENTS; i++) {
      const f = frames[i % SEGMENTS];
      const [a, b] = samplePair(f);
      capPos.push(a.x, a.y, a.z, b.x, b.y, b.z);
      if (i < SEGMENTS) {
        const i0 = startVert + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        capIdx.push(i0, i1, i2, i1, i3, i2);
      }
    }
  };
  for (const side of [-1, 1]) {
    const inner = side * (halfW + 0.02);
    const outer = side * (halfW + 0.5);
    if (side === 1) addCapStrip((f) => [makePt(f, inner, 0.62), makePt(f, outer, 0.62)]);
    else addCapStrip((f) => [makePt(f, outer, 0.62), makePt(f, inner, 0.62)]);
  }
  const capGeom = trackGeo(new THREE.BufferGeometry());
  capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  capGeom.setIndex(capIdx);
  capGeom.computeVertexNormals();
  const capMesh = setShadows(new THREE.Mesh(capGeom, goldTrimMat), false, true);
  capMesh.name = 'TrackCurbCap';
  group.add(capMesh);

  // --- 4. Instanced Sculpted Underside Structural Ribs & Turned Temple Lanterns ---
  const ribProfile = new THREE.Shape();
  const ribHW = (TRACK_WIDTH - 4.8) * 0.5;
  ribProfile.moveTo(-ribHW, 0);
  ribProfile.lineTo(ribHW, 0);
  ribProfile.lineTo(ribHW - 1.2, -1.55);
  ribProfile.quadraticCurveTo(0, -2.35, -(ribHW - 1.2), -1.55);
  ribProfile.closePath();
  const ribGeom = trackGeo(
    new THREE.ExtrudeGeometry(ribProfile, {
      depth: 1.5,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.16,
      bevelSegments: 2,
    })
  );
  ribGeom.translate(0, 0, -0.75);

  // Turned classical temple lantern pedestal (LatheGeometry)
  const postProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.68, 0.0),
    new THREE.Vector2(0.62, 0.55),
    new THREE.Vector2(0.42, 0.95),
    new THREE.Vector2(0.32, 3.8),
    new THREE.Vector2(0.46, 4.15),
    new THREE.Vector2(0.58, 4.55),
    new THREE.Vector2(0.32, 4.65),
    new THREE.Vector2(0.0, 4.65),
  ];
  const lampPostGeom = trackGeo(new THREE.LatheGeometry(postProfile, 12));
  const lampCapGeom = trackGeo(new THREE.ConeGeometry(0.92, 0.85, 6));
  const lampCoreGeom = trackGeo(new THREE.OctahedronGeometry(0.62, 0));
  lampCoreGeom.scale(0.9, 1.35, 0.9);

  const ribStride = 12;
  const ribCount = Math.ceil(SEGMENTS / ribStride);
  const ribsMesh = new THREE.InstancedMesh(ribGeom, bronzeMat, ribCount);
  ribsMesh.castShadow = true;
  ribsMesh.receiveShadow = true;

  const lampStride = 26;
  const lampCount = Math.ceil(SEGMENTS / lampStride) * 2;
  const lampPostsMesh = new THREE.InstancedMesh(lampPostGeom, bronzeMat, lampCount);
  const lampCapsMesh = new THREE.InstancedMesh(lampCapGeom, goldTrimMat, lampCount);
  const lampHeadsMesh = new THREE.InstancedMesh(lampCoreGeom, goldCrystalMat, lampCount);
  lampPostsMesh.castShadow = true;
  lampPostsMesh.receiveShadow = true;

  const instMat4 = new THREE.Matrix4();
  const instScale = new THREE.Vector3(1, 1, 1);
  const instQuat = new THREE.Quaternion();
  const instPos = new THREE.Vector3();
  const rightV = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const fwdV = new THREE.Vector3();
  const basisM = new THREE.Matrix4();

  let ri = 0;
  let li = 0;
  for (let i = 0; i < SEGMENTS; i++) {
    const f = frames[i];
    rightV.set(f.binormal.x, f.binormal.y, f.binormal.z);
    upV.set(f.normal.x, f.normal.y, f.normal.z);
    fwdV.set(-f.tangent.x, -f.tangent.y, -f.tangent.z);
    basisM.makeBasis(rightV, upV, fwdV);
    instQuat.setFromRotationMatrix(basisM);

    if (i % ribStride === 0 && ri < ribCount) {
      instPos.set(
        f.position.x - f.normal.x * (TRACK_DECK_THICKNESS + 0.05),
        f.position.y - f.normal.y * (TRACK_DECK_THICKNESS + 0.05),
        f.position.z - f.normal.z * (TRACK_DECK_THICKNESS + 0.05)
      );
      instMat4.compose(instPos, instQuat, instScale);
      ribsMesh.setMatrixAt(ri++, instMat4);
    }

    if (i % lampStride === 0 && !isInTunnel(i / SEGMENTS, 0.012) && li + 1 < lampCount) {
      const tint = new THREE.Color(i % (lampStride * 2) === 0 ? 0xfbbf24 : 0xfde68a);
      for (const side of [-1, 1]) {
        const ox = side * (halfW + 0.55);
        instPos.set(
          f.position.x + f.binormal.x * ox - f.normal.x * 0.2,
          f.position.y + f.binormal.y * ox - f.normal.y * 0.2,
          f.position.z + f.binormal.z * ox - f.normal.z * 0.2
        );
        instMat4.compose(instPos, instQuat, instScale);
        lampPostsMesh.setMatrixAt(li, instMat4);

        instPos.set(
          f.position.x + f.binormal.x * ox + f.normal.x * 5.05,
          f.position.y + f.binormal.y * ox + f.normal.y * 5.05,
          f.position.z + f.binormal.z * ox + f.normal.z * 5.05
        );
        instMat4.compose(instPos, instQuat, instScale);
        lampHeadsMesh.setMatrixAt(li, instMat4);
        lampHeadsMesh.setColorAt(li, tint);

        instPos.set(
          f.position.x + f.binormal.x * ox + f.normal.x * 6.05,
          f.position.y + f.binormal.y * ox + f.normal.y * 6.05,
          f.position.z + f.binormal.z * ox + f.normal.z * 6.05
        );
        instMat4.compose(instPos, instQuat, instScale);
        lampCapsMesh.setMatrixAt(li, instMat4);
        li++;
      }
    }
  }
  ribsMesh.count = ri;
  lampPostsMesh.count = li;
  lampCapsMesh.count = li;
  lampHeadsMesh.count = li;
  ribsMesh.instanceMatrix.needsUpdate = true;
  lampPostsMesh.instanceMatrix.needsUpdate = true;
  lampCapsMesh.instanceMatrix.needsUpdate = true;
  lampHeadsMesh.instanceMatrix.needsUpdate = true;
  if (lampHeadsMesh.instanceColor) lampHeadsMesh.instanceColor.needsUpdate = true;
  ribsMesh.computeBoundingSphere();
  lampPostsMesh.computeBoundingSphere();
  lampCapsMesh.computeBoundingSphere();
  lampHeadsMesh.computeBoundingSphere();
  group.add(ribsMesh, lampPostsMesh, lampCapsMesh, lampHeadsMesh);

  // Soft contact darkening where lantern posts meet the deck
  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 64;
  contactCanvas.height = 64;
  const contactCtx = contactCanvas.getContext('2d');
  if (contactCtx) {
    const grad = contactCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(8, 10, 18, 0.55)');
    grad.addColorStop(0.55, 'rgba(8, 10, 18, 0.22)');
    grad.addColorStop(1, 'rgba(8, 10, 18, 0)');
    contactCtx.fillStyle = grad;
    contactCtx.fillRect(0, 0, 64, 64);
  }
  const contactTex = new THREE.CanvasTexture(contactCanvas);
  contactTex.colorSpace = THREE.SRGBColorSpace;
  const contactGeo = trackGeo(new THREE.PlaneGeometry(2.3, 2.3));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
  );
  const contactMesh = new THREE.InstancedMesh(contactGeo, contactMat, Math.max(1, li));
  contactMesh.name = 'TrackLanternContact';
  contactMesh.frustumCulled = false;
  let ci = 0;
  for (let i = 0; i < SEGMENTS && ci < li; i++) {
    if (i % lampStride !== 0 || isInTunnel(i / SEGMENTS, 0.012)) continue;
    const f = frames[i];
    rightV.set(f.binormal.x, f.binormal.y, f.binormal.z);
    upV.set(f.normal.x, f.normal.y, f.normal.z);
    fwdV.set(-f.tangent.x, -f.tangent.y, -f.tangent.z);
    basisM.makeBasis(rightV, upV, fwdV);
    instQuat.setFromRotationMatrix(basisM);
    for (const side of [-1, 1]) {
      if (ci >= li) break;
      const ox = side * (halfW + 0.55);
      instPos.set(
        f.position.x + f.binormal.x * ox + f.normal.x * 0.05,
        f.position.y + f.binormal.y * ox + f.normal.y * 0.05,
        f.position.z + f.binormal.z * ox + f.normal.z * 0.05
      );
      instMat4.compose(instPos, instQuat, instScale);
      contactMesh.setMatrixAt(ci++, instMat4);
    }
  }
  contactMesh.count = ci;
  contactMesh.instanceMatrix.needsUpdate = true;
  group.add(contactMesh);

  // --- 5. Start / Finish Line Road Decal (curved flush onto spline) ---
  const startFrame = sampleTrackAt(0.04);
  const startMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.startGridDecal,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const dSegL = 12;
  const dSegW = CROSS_SEGS;
  const decalPos: number[] = [];
  const decalUV: number[] = [];
  const decalIdx: number[] = [];
  const decalSpanT = 26 / meta.totalLengthMeters;
  for (let i = 0; i <= dSegL; i++) {
    const v = i / dSegL;
    const f = sampleTrackAt(0.04 + (v - 0.875) * decalSpanT);
    for (let c = 0; c <= dSegW; c++) {
      const u = c / dSegW;
      const ox = (u - 0.5) * TRACK_WIDTH;
      decalPos.push(
        f.position.x + f.binormal.x * ox + f.normal.x * 0.08,
        f.position.y + f.binormal.y * ox + f.normal.y * 0.08,
        f.position.z + f.binormal.z * ox + f.normal.z * 0.08
      );
      decalUV.push(u, v);
    }
    if (i < dSegL) {
      const rowA = i * (dSegW + 1);
      const rowB = (i + 1) * (dSegW + 1);
      for (let c = 0; c < dSegW; c++) {
        decalIdx.push(rowA + c, rowA + c + 1, rowB + c, rowA + c + 1, rowB + c + 1, rowB + c);
      }
    }
  }
  const decalGeom = trackGeo(new THREE.BufferGeometry());
  decalGeom.setAttribute('position', new THREE.Float32BufferAttribute(decalPos, 3));
  decalGeom.setAttribute('uv', new THREE.Float32BufferAttribute(decalUV, 2));
  decalGeom.setIndex(decalIdx);
  const decalMesh = new THREE.Mesh(decalGeom, startMat);
  decalMesh.renderOrder = 2;
  group.add(decalMesh);

  // --- 6. Monumental Mid-Poly Start / Finish Citadel Arch ---
  const archGroup = new THREE.Group();
  archGroup.name = 'StartFinishGate';

  const pillarPlinthGeo = trackGeo(scaleUV(new RoundedBoxGeometry(9.6, 5.2, 8.6, 3, 0.45), 11.0, 6.0));
  const pillarCollarGeo = trackGeo(scaleUV(new RoundedBoxGeometry(8.4, 1.35, 7.6, 2, 0.25), 2.0, 0.4));
  const pillarShaftGeo = trackGeo(scaleUV(new THREE.CylinderGeometry(2.7, 3.6, 20.5, 8), 16.0, 14.0));
  const pillarBandGeo = trackGeo(new THREE.CylinderGeometry(3.5, 3.5, 1.15, 8));
  const pillarCapGeo = trackGeo(scaleUV(new THREE.CylinderGeometry(4.1, 2.9, 2.2, 8), 10.0, 2.5));
  const pillarRoofGeo = trackGeo(scaleUV(new THREE.ConeGeometry(4.6, 4.2, 4), 2.5, 1.4));
  pillarRoofGeo.rotateY(Math.PI / 4);
  const finialCollarGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.85, 6));
  const finialCrystalGeo = trackGeo(buildHexCrystalGeometry(1.15, 4.8, 0xb45309, 0xfbbf24, 0xfef3c7));
  finialCrystalGeo.center();
  const anchorConeGeo = trackGeo(scaleUV(new THREE.CylinderGeometry(3.6, 0.9, 10.5, 8), 10.0, 8.0));
  const anchorCrystalGeo = trackGeo(buildHexCrystalGeometry(1.4, 5.4, 0x066f8f, 0x22d3ee, 0xd8fbff));
  anchorCrystalGeo.rotateX(Math.PI);
  anchorCrystalGeo.center();
  const buttressGeo = trackGeo(scaleUV(new RoundedBoxGeometry(2.4, 16.5, 3.2, 2, 0.35), 4.0, 12.0));
  const pennantBarGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 6));
  pennantBarGeo.rotateZ(Math.PI / 2);
  const pennantClothGeo = trackGeo(new THREE.PlaneGeometry(2.8, 7.6, 4, 10));
  pennantClothGeo.translate(0, -3.8, 0); // pin top edge at local y = 0

  for (const side of [-1, 1]) {
    const px = side * 16.0;
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, 0);

    const plinth = setShadows(new THREE.Mesh(pillarPlinthGeo, archStoneMat));
    plinth.position.y = 1.6;
    pGroup.add(plinth);

    const collar = setShadows(new THREE.Mesh(pillarCollarGeo, roofTileMat));
    collar.position.y = 4.6;
    pGroup.add(collar);

    const shaft = setShadows(new THREE.Mesh(pillarShaftGeo, archStoneMat));
    shaft.position.y = 15.2;
    pGroup.add(shaft);

    // Metallic brushed gold & bronze accent rings around each tower shaft
    [8.2, 14.5, 21.8].forEach((by, idx) => {
      const band = new THREE.Mesh(pillarBandGeo, idx === 1 ? bronzeMat : goldTrimMat);
      band.position.y = by;
      band.scale.setScalar(1.0 - idx * 0.08);
      pGroup.add(band);
    });

    const cap = setShadows(new THREE.Mesh(pillarCapGeo, archStoneMat));
    cap.position.y = 26.2;
    pGroup.add(cap);

    const roof = setShadows(new THREE.Mesh(pillarRoofGeo, roofTileMat));
    roof.position.y = 29.2;
    pGroup.add(roof);

    // Bronze collar cradling a glowing levitating solar-gold faceted finial crystal
    const fCollar = new THREE.Mesh(finialCollarGeo, bronzeMat);
    fCollar.position.y = 31.3;
    pGroup.add(fCollar);

    const finial = new THREE.Mesh(finialCrystalGeo, tunnelCrystalMat);
    finial.position.y = 34.2;
    pGroup.add(finial);
    animatedCrystals.push(finial);

    // Swept outer flying buttress wing + waving crimson-gold temple pennant banner
    const buttress = setShadows(new THREE.Mesh(buttressGeo, archStoneMat));
    buttress.position.set(side * 4.4, 9.2, 0);
    buttress.rotation.z = side * 0.24;
    pGroup.add(buttress);

    const pBar = new THREE.Mesh(pennantBarGeo, bronzeMat);
    pBar.position.set(side * 5.2, 17.5, 3.0);
    const pCloth = new THREE.Mesh(pennantClothGeo, pennantMat);
    pCloth.position.set(side * 5.2, 17.45, 3.0);
    pGroup.add(pBar, pCloth);

    // Tapered veined-stone underside stabilizer + faceted glowing aqua crystal anchor
    const anchor = setShadows(new THREE.Mesh(anchorConeGeo, darkStonePbrMat));
    anchor.position.y = -6.0;
    pGroup.add(anchor);

    const anchorCrys = new THREE.Mesh(anchorCrystalGeo, tunnelCrystalMat);
    anchorCrys.position.y = -13.0;
    pGroup.add(anchorCrys);
    animatedCrystals.push(anchorCrys);

    archGroup.add(pGroup);
  }

  // Sculpted Cambered Overhead Temple Bridge Span + Scalloped Ceramic Roof Cornice
  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(-17.8, 16.4);
  bridgeShape.quadraticCurveTo(0, 19.6, 17.8, 16.4);
  bridgeShape.lineTo(17.8, 20.6);
  bridgeShape.quadraticCurveTo(0, 23.2, -17.8, 20.6);
  bridgeShape.closePath();
  const bridgeGeo = trackGeo(
    new THREE.ExtrudeGeometry(bridgeShape, {
      depth: 5.2,
      bevelEnabled: true,
      bevelThickness: 0.45,
      bevelSize: 0.35,
      bevelSegments: 3,
      curveSegments: 20,
    })
  );
  bridgeGeo.translate(0, 0, -2.6);
  const bridgeMesh = setShadows(new THREE.Mesh(bridgeGeo, archStoneMat));
  archGroup.add(bridgeMesh);

  // Swept scalloped terracotta temple crown eaves above bridge
  const eavesGeo = trackGeo(scaleUV(new RoundedBoxGeometry(37.6, 1.35, 7.6, 3, 0.38), 5.5, 1.2));
  const eavesMesh = setShadows(new THREE.Mesh(eavesGeo, roofTileMat));
  eavesMesh.position.set(0, 22.1, 0);
  archGroup.add(eavesMesh);

  // Gold horizontal inlay trim rail beneath overhead span
  const goldRailGeo = trackGeo(new RoundedBoxGeometry(30.4, 0.65, 5.9, 2, 0.16));
  const goldRailMesh = new THREE.Mesh(goldRailGeo, goldTrimMat);
  goldRailMesh.position.set(0, 17.8, 0);
  archGroup.add(goldRailMesh);

  // Central ornamental spire & faceted solar-gold crystal core above Start/Finish Gate
  const crestBaseGeo = trackGeo(scaleUV(new RoundedBoxGeometry(7.2, 3.0, 5.4, 3, 0.4), 7.5, 3.5));
  const crestBase = setShadows(new THREE.Mesh(crestBaseGeo, archStoneMat));
  crestBase.position.set(0, 24.1, 0);
  archGroup.add(crestBase);
  const crestRoofGeo = trackGeo(scaleUV(new THREE.ConeGeometry(4.4, 3.4, 4), 2.5, 1.2));
  crestRoofGeo.rotateY(Math.PI / 4);
  const crestRoof = setShadows(new THREE.Mesh(crestRoofGeo, roofTileMat));
  crestRoof.position.set(0, 27.1, 0);
  archGroup.add(crestRoof);
  const crestCollar = new THREE.Mesh(finialCollarGeo, bronzeMat);
  crestCollar.scale.setScalar(1.2);
  crestCollar.position.set(0, 28.9, 0);
  archGroup.add(crestCollar);
  const crestCrystal = new THREE.Mesh(finialCrystalGeo, tunnelCrystalMat);
  crestCrystal.scale.setScalar(1.28);
  crestCrystal.position.set(0, 32.3, 0);
  archGroup.add(crestCrystal);
  animatedCrystals.push(crestCrystal);

  // High-res framed double-sided checkered Start/Finish banner
  const bannerFrameGeo = trackGeo(new RoundedBoxGeometry(TRACK_WIDTH + 5.0, 5.4, 0.75, 2, 0.18));
  const bannerGeom = trackGeo(new THREE.PlaneGeometry(TRACK_WIDTH + 3.6, 4.4));
  const bannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.finishBanner,
      roughness: 0.42,
      metalness: 0.2,
      emissive: 0xffffff,
      emissiveMap: textures.finishBanner,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    })
  );
  emissiveMaterials.push(bannerMat);

  for (const bz of [3.25, -3.25]) {
    const frame = setShadows(new THREE.Mesh(bannerFrameGeo, bronzeMat));
    frame.position.set(0, 14.9, bz);
    archGroup.add(frame);
    const banner = new THREE.Mesh(bannerGeom, bannerMat);
    banner.position.set(0, 14.9, bz + (bz > 0 ? 0.4 : -0.4));
    archGroup.add(banner);
  }

  archGroup.applyMatrix4(frameToMatrix(startFrame));
  group.add(archGroup);

  // --- 6b. Flanking Mid-Poly Spectator / Pit Grandstand Pavilions (PBR stone, ceramic tiles & lotus braziers) ---
  const standDeckGeo = trackGeo(scaleUV(new RoundedBoxGeometry(11.6, 2.2, 31.0, 3, 0.42), 14.0, 3.0));
  const standBridgeBracketGeo = trackGeo(scaleUV(new RoundedBoxGeometry(5.2, 2.4, 24.0, 2, 0.22), 6.0, 2.5));
  const standUnderGeo = trackGeo(scaleUV(new THREE.CylinderGeometry(7.2, 1.4, 11.5, 8), 14.0, 9.0));
  const standBenchGeo = trackGeo(scaleUV(new RoundedBoxGeometry(1.75, 1.15, 26.8, 2, 0.2), 12.0, 1.6));
  const standColGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.56, 11.2, 10));
  const standRoofGeo = trackGeo(scaleUV(new RoundedBoxGeometry(10.8, 1.15, 30.2, 3, 0.35), 2.2, 4.0));
  const standRidgeGeo = trackGeo(new RoundedBoxGeometry(1.3, 0.85, 31.4, 2, 0.16));
  const standCornerFinialGeo = trackGeo(new THREE.ConeGeometry(0.55, 1.5, 6));
  const brazierBowlGeo = trackGeo(new THREE.CylinderGeometry(0.95, 0.48, 0.85, 8));
  const brazierFlameGeo = trackGeo(buildHexCrystalGeometry(0.52, 1.55, 0xb45309, 0xfbbf24, 0xfef3c7));

  for (const side of [-1, 1]) {
    const sf = sampleTrackAt(side < 0 ? 0.024 : 0.056);
    const sGroup = new THREE.Group();

    const deck = setShadows(new THREE.Mesh(standDeckGeo, archStoneMat));
    deck.position.set(5.6, -0.5, 0);
    sGroup.add(deck);

    // Grounded stone bracket linking grandstand firmly back under the sloped raceway deck wall
    const bracket = setShadows(new THREE.Mesh(standBridgeBracketGeo, darkStonePbrMat));
    bracket.position.set(-1.6, -2.5, 0);
    bracket.rotation.z = 0.28;
    sGroup.add(bracket);

    const under = setShadows(new THREE.Mesh(standUnderGeo, darkStonePbrMat));
    under.position.set(5.8, -6.8, 0);
    under.scale.set(0.85, 1.0, 1.9);
    sGroup.add(under);

    const underGlow = new THREE.Mesh(anchorCrystalGeo, tunnelCrystalMat);
    underGlow.position.set(5.8, -13.6, 0);
    sGroup.add(underGlow);
    animatedCrystals.push(underGlow);

    // 4-tier veined-stone spectator bleacher steps
    for (let t = 0; t < 4; t++) {
      const bench = setShadows(new THREE.Mesh(standBenchGeo, t % 2 === 0 ? travertineMat : archStoneMat));
      bench.position.set(3.8 + t * 1.65, 1.1 + t * 1.1, 0);
      sGroup.add(bench);
    }

    // Sloped scalloped ceramic roof-tile pagoda canopy supported by bronze columns
    for (const pz of [-12.2, 0, 12.2]) {
      const col = setShadows(new THREE.Mesh(standColGeo, bronzeMat));
      col.position.set(9.4, 6.2, pz);
      sGroup.add(col);
    }
    const roof = setShadows(new THREE.Mesh(standRoofGeo, roofTileMat));
    roof.position.set(6.4, 12.0, 0);
    roof.rotation.z = -0.18;
    sGroup.add(roof);
    const roofTrim = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(1.1, 0.55, 30.6, 2, 0.14)),
      goldTrimMat
    );
    roofTrim.position.set(1.2, 11.1, 0);
    sGroup.add(roofTrim);
    const ridge = new THREE.Mesh(standRidgeGeo, bronzeMat);
    ridge.position.set(10.8, 12.9, 0);
    sGroup.add(ridge);
    for (const fz of [-15.2, 15.2]) {
      const fin = new THREE.Mesh(standCornerFinialGeo, goldTrimMat);
      fin.position.set(10.8, 13.7, fz);
      sGroup.add(fin);
    }

    // Front cast-bronze lotus bowls cradling glowing golden flame crystals
    for (const bz of [-11, -4, 4, 11]) {
      const bowl = new THREE.Mesh(brazierBowlGeo, bronzeMat);
      bowl.position.set(1.0, 0.95, bz);
      const flame = new THREE.Mesh(brazierFlameGeo, tunnelCrystalMat);
      flame.position.set(1.0, 1.25, bz);
      sGroup.add(bowl, flame);
    }

    // Waving flanking crimson-gold temple banners at grandstand ends
    for (const pz of [-14.2, 14.2]) {
      const pBar = new THREE.Mesh(pennantBarGeo, bronzeMat);
      pBar.position.set(1.2, 10.6, pz);
      pBar.rotation.y = Math.PI / 2;
      const pCloth = new THREE.Mesh(pennantClothGeo, pennantMat);
      pCloth.position.set(1.2, 10.55, pz);
      pCloth.scale.setScalar(0.68);
      pCloth.rotation.y = Math.PI / 2;
      sGroup.add(pBar, pCloth);
    }

    if (side < 0) sGroup.scale.x = -1;
    sGroup.applyMatrix4(frameToMatrix(sf));
    sGroup.position.addScaledVector(
      new THREE.Vector3(sf.binormal.x, sf.binormal.y, sf.binormal.z),
      side * (halfW + 1.4)
    );
    group.add(sGroup);
  }

  // --- 6d. Glowing Energy Suspension Tethers Linking Skybridge Overpass to Central Sanctum ---
  const tetherMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
    })
  );
  const tetherAnchors: Array<{ t: number; side: number; target: THREE.Vector3 }> = [
    { t: 0.725, side: -1, target: new THREE.Vector3(-48 * WORLD_SCALE, 86 * WORLD_SCALE, -54 * WORLD_SCALE) },
    { t: 0.745, side: -1, target: new THREE.Vector3(-44 * WORLD_SCALE, 78 * WORLD_SCALE, -48 * WORLD_SCALE) },
    { t: 0.768, side: -1, target: new THREE.Vector3(-42 * WORLD_SCALE, 70 * WORLD_SCALE, -45 * WORLD_SCALE) },
  ];
  for (const ta of tetherAnchors) {
    const f = sampleTrackAt(ta.t);
    const startPt = new THREE.Vector3(
      f.position.x + f.binormal.x * ta.side * (halfW + 1.0),
      f.position.y + f.binormal.y * ta.side * (halfW + 1.0) + 1.2,
      f.position.z + f.binormal.z * ta.side * (halfW + 1.0)
    );
    const midPt = startPt.clone().lerp(ta.target, 0.5);
    midPt.y -= 7;
    const curve = new THREE.QuadraticBezierCurve3(startPt, midPt, ta.target);
    const tubeGeom = trackGeo(new THREE.TubeGeometry(curve, 16, 0.36, 8, false));
    group.add(new THREE.Mesh(tubeGeom, tetherMat));
  }

  // --- 7. Cathedral-Scale Pointed Gothic Crystal Sky-Tunnel (t = 0.562 .. 0.678) ---
  // Exact engineering alignment:
  // - Road surface spans [-halfW .. +halfW] = [-11.0 .. +11.0]
  // - Retaining cliff wall tapers from (±11.0, y=0) down to (±7.4, y=-4.6)
  // - Arch springlines clear the ±11.34 guardrail completely (innerR = 11.45)
  // - Corbelled stone buttresses wrap underneath the deck back to ±7.4 at y = -4.6 (zero floating gap!)
  const innerSpan = halfW + 0.48; // 11.48m — clears road + gold cornice + glowing rail!
  const outerSpan = innerSpan + 2.55; // 14.03m
  const springY = 4.2;
  const vaultApexY = 19.6; // soaring pointed ogive apex
  const innerApexY = 16.9;

  // Pointed Gothic (ogive) arch curve using paired symmetric cubic Béziers
  const archShape = new THREE.Shape();
  const buildHalfOgive = (spanX: number, apexY: number, up: boolean) => {
    const segs = 16;
    const pts: Array<[number, number]> = [];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const omt = 1 - u;
      // Right half (x from spanX -> 0) sweeping cleanly upward into a crisp Gothic point
      const p0x = spanX;
      const p0y = springY;
      const p1x = spanX * 0.99;
      const p1y = springY + (apexY - springY) * 0.56;
      const p2x = spanX * 0.48;
      const p2y = springY + (apexY - springY) * 0.94;
      const p3x = 0;
      const p3y = apexY;
      const x = omt * omt * omt * p0x + 3 * omt * omt * u * p1x + 3 * omt * u * u * p2x + u * u * u * p3x;
      const y = omt * omt * omt * p0y + 3 * omt * omt * u * p1y + 3 * omt * u * u * p2y + u * u * u * p3y;
      pts.push([up ? x : -x, y]);
    }
    return pts;
  };

  // Outer silhouette: right base -> right ogive -> apex -> left ogive -> left base
  const outRight = buildHalfOgive(outerSpan, vaultApexY, true);
  const outLeft = buildHalfOgive(outerSpan, vaultApexY, false).reverse();
  const inLeft = buildHalfOgive(innerSpan, innerApexY, false);
  const inRight = buildHalfOgive(innerSpan, innerApexY, true).reverse();

  archShape.moveTo(outerSpan, 0.0);
  for (const [x, y] of outRight) archShape.lineTo(x, y);
  for (let k = 1; k < outLeft.length; k++) archShape.lineTo(outLeft[k][0], outLeft[k][1]);
  archShape.lineTo(-outerSpan, 0.0);
  archShape.lineTo(-innerSpan, 0.0);
  for (const [x, y] of inLeft) archShape.lineTo(x, y);
  for (let k = 1; k < inRight.length; k++) archShape.lineTo(inRight[k][0], inRight[k][1]);
  archShape.lineTo(innerSpan, 0.0);
  archShape.closePath();

  const ribArchGeo = trackGeo(
    new THREE.ExtrudeGeometry(archShape, {
      depth: 2.15,
      bevelEnabled: true,
      bevelThickness: 0.24,
      bevelSize: 0.18,
      bevelSegments: 2,
      curveSegments: 16,
    })
  );
  ribArchGeo.translate(0, 0, -1.075);

  // Inner brushed-gold trim rib tracing the pointed Gothic soffit edge
  const trimShape = new THREE.Shape();
  const trimOuter = innerSpan + 0.42;
  const trimInner = innerSpan - 0.05;
  const trimOutR = buildHalfOgive(trimOuter, innerApexY + 0.46, true);
  const trimOutL = buildHalfOgive(trimOuter, innerApexY + 0.46, false).reverse();
  const trimInL = buildHalfOgive(trimInner, innerApexY - 0.08, false);
  const trimInR = buildHalfOgive(trimInner, innerApexY - 0.08, true).reverse();
  trimShape.moveTo(trimOuter, 0.15);
  for (const [x, y] of trimOutR) trimShape.lineTo(x, y);
  for (let k = 1; k < trimOutL.length; k++) trimShape.lineTo(trimOutL[k][0], trimOutL[k][1]);
  trimShape.lineTo(-trimOuter, 0.15);
  trimShape.lineTo(-trimInner, 0.15);
  for (const [x, y] of trimInL) trimShape.lineTo(x, y);
  for (let k = 1; k < trimInR.length; k++) trimShape.lineTo(trimInR[k][0], trimInR[k][1]);
  trimShape.lineTo(trimInner, 0.15);
  trimShape.closePath();
  const ribGoldTrimGeo = trackGeo(
    new THREE.ExtrudeGeometry(trimShape, {
      depth: 2.48,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 1,
    })
  );
  ribGoldTrimGeo.translate(0, 0, -1.24);

  // Corbelled stone buttress bracket wrapping cleanly underneath the tapered deck wall (zero floating gap!)
  const makeCorbelGeo = (side: -1 | 1) => {
    const s = new THREE.Shape();
    // Local profile in XY extruded along Z (track direction)
    if (side === 1) {
      s.moveTo(halfW - 0.15, 0.0); // flush at upper retaining lip (10.85, 0)
      s.lineTo(halfW + 3.25, 0.0); // outer shoulder support shelf (14.25, 0)
      s.lineTo(halfW + 3.25, -0.85);
      s.quadraticCurveTo(halfW + 1.45, -2.95, underWBot - 0.25, -dropY + 0.05); // wraps back under deck belly!
      s.lineTo(underWBot - 0.25, -dropY + 0.05);
      s.lineTo(underWBot, -dropY + 0.05);
      s.lineTo(halfW, 0.0);
    } else {
      s.moveTo(-(halfW - 0.15), 0.0);
      s.lineTo(-underWBot, -dropY + 0.05);
      s.lineTo(-(underWBot - 0.25), -dropY + 0.05);
      s.quadraticCurveTo(-(halfW + 1.45), -2.95, -(halfW + 3.25), -0.85);
      s.lineTo(-(halfW + 3.25), 0.0);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 2.85,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.14,
      bevelSegments: 2,
    });
    g.translate(0, 0, -1.425);
    return trackGeo(g);
  };
  const corbelRightGeo = makeCorbelGeo(1);
  const corbelLeftGeo = makeCorbelGeo(-1);

  // Upper stepped plinth piers sitting cleanly outside ±11.25 (zero road intrusion)
  const scaleBoxUV = (g: THREE.BufferGeometry, factor: number) => {
    const uv = g.getAttribute('uv');
    if (uv) {
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(k, uv.getX(k) * factor, uv.getY(k) * factor);
      }
      uv.needsUpdate = true;
    }
    return g;
  };
  const pierMainGeo = trackGeo(scaleBoxUV(new RoundedBoxGeometry(2.85, 4.9, 3.1, 2, 0.24), 5.5));
  const pierCapGeo = trackGeo(new RoundedBoxGeometry(3.35, 0.72, 3.55, 2, 0.14));
  const tiePlateGeo = trackGeo(new RoundedBoxGeometry(0.45, 2.2, 3.25, 1, 0.08));
  const keystoneGeo = trackGeo(new RoundedBoxGeometry(3.1, 2.9, 3.05, 2, 0.22));
  const keystoneCollarGeo = trackGeo(new THREE.CylinderGeometry(1.1, 0.85, 0.9, 6));
  const socketCollarGeo = trackGeo(new THREE.CylinderGeometry(0.82, 0.62, 0.75, 6));
  const sconceArmGeo = trackGeo(new RoundedBoxGeometry(0.95, 0.32, 0.36, 1, 0.08));
  const sconceGlowGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 0));
  sconceGlowGeo.scale(0.85, 1.35, 0.85);

  // Harmonized sky-temple crystal cluster palettes (aqua-cyan, amethyst, solar-gold)
  const tunnelPalettes = [
    { base: 0x066f8f, mid: 0x22d3ee, tip: 0xd8fbff }, // aqua-cyan
    { base: 0x5b21b6, mid: 0xa855f7, tip: 0xf3e8ff }, // amethyst
    { base: 0xb45309, mid: 0xfbbf24, tip: 0xfef3c7 }, // solar-gold
  ];
  const primaryShardGeos = tunnelPalettes.map((p) =>
    trackGeo(buildHexCrystalGeometry(0.68, 3.35, p.base, p.mid, p.tip))
  );
  const sideShardGeos = tunnelPalettes.map((p) =>
    trackGeo(buildHexCrystalGeometry(0.38, 1.95, p.base, p.mid, p.tip))
  );
  const crownTopShardGeo = trackGeo(buildHexCrystalGeometry(0.95, 4.4, 0x066f8f, 0x22d3ee, 0xd8fbff));
  const crownBotShardGeo = trackGeo(buildHexCrystalGeometry(0.78, 3.1, 0x5b21b6, 0xc084fc, 0xf3e8ff));
  crownBotShardGeo.rotateX(Math.PI);

  // Helper to evaluate a point on the right/left ogive curves so mounted crystal clusters seat flush!
  const evalOgivePoint = (side: -1 | 1, u: number, spanX: number, apexY: number) => {
    const omt = 1 - u;
    const p0x = spanX;
    const p0y = springY;
    const p1x = spanX * 0.99;
    const p1y = springY + (apexY - springY) * 0.56;
    const p2x = spanX * 0.48;
    const p2y = springY + (apexY - springY) * 0.94;
    const p3x = 0;
    const p3y = apexY;
    const x = side * (omt * omt * omt * p0x + 3 * omt * omt * u * p1x + 3 * omt * u * u * p2x + u * u * u * p3x);
    const y = omt * omt * omt * p0y + 3 * omt * omt * u * p1y + 3 * omt * u * u * p2y + u * u * u * p3y;
    return { x, y };
  };

  const ribCountTunnel = 18;
  for (let i = 0; i < ribCountTunnel; i++) {
    const t = tunnelStart + (i / (ribCountTunnel - 1)) * (tunnelEnd - tunnelStart);
    const f = sampleTrackAt(t);
    const rGroup = new THREE.Group();

    const isPortal = i === 0 || i === ribCountTunnel - 1;
    const ribScaleZ = isPortal ? 1.48 : 1.0;

    // Pointed dressed-stone Gothic arch + brushed gold inner molding
    const archMesh = setShadows(new THREE.Mesh(ribArchGeo, archStoneMat));
    archMesh.scale.z = ribScaleZ;
    const goldTrimMesh = new THREE.Mesh(ribGoldTrimGeo, goldTrimMat);
    goldTrimMesh.scale.z = ribScaleZ;
    rGroup.add(archMesh, goldTrimMesh);

    // Corbelled deck-anchored buttress piers & bronze tie plates
    for (const s of [-1, 1] as const) {
      const corbel = setShadows(new THREE.Mesh(s === 1 ? corbelRightGeo : corbelLeftGeo, travertineMat));
      corbel.scale.z = ribScaleZ;
      rGroup.add(corbel);

      const pier = setShadows(new THREE.Mesh(pierMainGeo, archStoneMat));
      pier.position.set(s * (innerSpan + 1.28), 2.35, 0);
      pier.scale.z = ribScaleZ;
      rGroup.add(pier);

      const cap = setShadows(new THREE.Mesh(pierCapGeo, terracottaMat));
      cap.position.set(s * (innerSpan + 1.28), 4.88, 0);
      cap.scale.z = ribScaleZ;
      rGroup.add(cap);

      const tie = new THREE.Mesh(tiePlateGeo, bronzeMat);
      tie.position.set(s * (innerSpan + 0.08), 1.35, 0);
      rGroup.add(tie);

      // Warm bronze wall sconce lantern angled gently inward on every rib
      const sconceArm = new THREE.Mesh(sconceArmGeo, bronzeMat);
      sconceArm.position.set(s * (innerSpan - 0.35), 4.5, 0);
      const sconceLamp = new THREE.Mesh(sconceGlowGeo, goldCrystalMat);
      sconceLamp.position.set(s * (innerSpan - 0.68), 4.95, 0);
      rGroup.add(sconceArm, sconceLamp);
    }

    // Carved keystone boss + dual-direction aqua/amethyst finial crystals crowning the apex
    const boss = setShadows(new THREE.Mesh(keystoneGeo, travertineMat));
    boss.position.set(0, (vaultApexY + innerApexY) * 0.5 + 0.25, 0);
    boss.scale.z = ribScaleZ * 1.08;
    const bossCollarTop = new THREE.Mesh(keystoneCollarGeo, bronzeMat);
    bossCollarTop.position.set(0, vaultApexY + 0.55, 0);
    const bossCrownTop = new THREE.Mesh(crownTopShardGeo, tunnelCrystalMat);
    bossCrownTop.position.set(0, vaultApexY + 0.45, 0);
    const bossCrownBot = new THREE.Mesh(crownBotShardGeo, tunnelCrystalMat);
    bossCrownBot.position.set(0, innerApexY + 0.12, 0);
    rGroup.add(boss, bossCollarTop, bossCrownTop, bossCrownBot);

    // Bracket-mounted 3-prong faceted crystal clusters hugging inner pointed arch curves
    const mountUs = [0.24, 0.58];
    for (const s of [-1, 1] as const) {
      for (let mIdx = 0; mIdx < mountUs.length; mIdx++) {
        const u = mountUs[mIdx];
        const pt = evalOgivePoint(s, u, innerSpan, innerApexY);
        const angleInward = Math.atan2(-pt.x, (innerApexY * 0.52) - pt.y);

        const palIdx = (i + mIdx + (s === 1 ? 0 : 1)) % tunnelPalettes.length;
        const cluster = new THREE.Group();
        cluster.position.set(pt.x, pt.y, 0);
        cluster.rotation.z = -angleInward;

        const collar = new THREE.Mesh(socketCollarGeo, bronzeMat);
        collar.position.y = 0.05;
        const mainShard = new THREE.Mesh(primaryShardGeos[palIdx], tunnelCrystalMat);
        mainShard.position.y = 0.18;
        const flankA = new THREE.Mesh(sideShardGeos[palIdx], tunnelCrystalMat);
        flankA.position.set(0.32, 0.15, 0.18);
        flankA.rotation.z = -0.34;
        flankA.rotation.x = 0.18;
        const flankB = new THREE.Mesh(sideShardGeos[palIdx], tunnelCrystalMat);
        flankB.position.set(-0.32, 0.15, -0.18);
        flankB.rotation.z = 0.34;
        flankB.rotation.x = -0.18;
        cluster.add(collar, mainShard, flankA, flankB);
        rGroup.add(cluster);
      }
    }

    rGroup.applyMatrix4(frameToMatrix(f));
    group.add(rGroup);
  }

  // Continuous spline-aligned spine beams uniting all 18 ribs into a single cathedral sky-vault!
  const spineSamples = 56;
  const ridgePts: THREE.Vector3[] = [];
  const shoulderLeftPts: THREE.Vector3[] = [];
  const shoulderRightPts: THREE.Vector3[] = [];
  const glowLeftPts: THREE.Vector3[] = [];
  const glowRightPts: THREE.Vector3[] = [];

  for (let s = 0; s <= spineSamples; s++) {
    const t = tunnelStart + (s / spineSamples) * (tunnelEnd - tunnelStart);
    const f = sampleTrackAt(t);
    const pAt = (rx: number, ry: number) => makePt(f, rx, ry);

    ridgePts.push(pAt(0, (vaultApexY + innerApexY) * 0.5 + 0.6));
    const shR = evalOgivePoint(1, 0.34, outerSpan - 0.55, vaultApexY - 0.4);
    const shL = evalOgivePoint(-1, 0.34, outerSpan - 0.55, vaultApexY - 0.4);
    shoulderRightPts.push(pAt(shR.x, shR.y));
    shoulderLeftPts.push(pAt(shL.x, shL.y));

    const glR = evalOgivePoint(1, 0.46, innerSpan + 0.1, innerApexY + 0.1);
    const glL = evalOgivePoint(-1, 0.46, innerSpan + 0.1, innerApexY + 0.1);
    glowRightPts.push(pAt(glR.x, glR.y));
    glowLeftPts.push(pAt(glL.x, glL.y));
  }

  const addSpineTube = (pts: THREE.Vector3[], radius: number, mat: THREE.Material, radialSegs = 6, cast = true) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = trackGeo(new THREE.TubeGeometry(curve, spineSamples, radius, radialSegs, false));
    const mesh = setShadows(new THREE.Mesh(geo, mat), cast, true);
    group.add(mesh);
  };
  addSpineTube(ridgePts, 0.72, bronzeMat, 6, true);
  addSpineTube(shoulderRightPts, 0.52, goldTrimMat, 6, false);
  addSpineTube(shoulderLeftPts, 0.52, goldTrimMat, 6, false);
  addSpineTube(glowRightPts, 0.24, aquaCrystalMat, 6, false);
  addSpineTube(glowLeftPts, 0.24, aquaCrystalMat, 6, false);

  // --- 8. Sculpted Hexagonal Under-Deck Anchor Pylons (veined PBR stone & faceted hex crystals) ---
  const pylonBodyGeo = trackGeo(scaleUV(new THREE.CylinderGeometry(4.4, 1.25, 22.0, 6), 14.0, 16.0));
  const pylonCollarGeo = trackGeo(new THREE.CylinderGeometry(4.7, 4.2, 1.8, 6));
  const pylonRingGeo = trackGeo(new THREE.TorusGeometry(2.8, 0.34, 8, 12));
  pylonRingGeo.rotateX(Math.PI / 2);
  const pylonSpikeGeo = trackGeo(buildHexCrystalGeometry(1.55, 6.2, 0x066f8f, 0x22d3ee, 0xd8fbff));
  pylonSpikeGeo.rotateX(Math.PI);
  pylonSpikeGeo.center();

  const pylonTValues = [0.08, 0.16, 0.24, 0.32, 0.42, 0.5, 0.71, 0.78, 0.85, 0.92];
  for (const t of pylonTValues) {
    const f = sampleTrackAt(t);
    const pGroup = new THREE.Group();
    const body = setShadows(new THREE.Mesh(pylonBodyGeo, darkStonePbrMat), false, true);
    body.position.y = -11.0;
    const collar = new THREE.Mesh(pylonCollarGeo, bronzeMat);
    collar.position.y = -1.2;
    const ring = new THREE.Mesh(pylonRingGeo, goldTrimMat);
    ring.position.y = -13.5;
    const spike = new THREE.Mesh(pylonSpikeGeo, tunnelCrystalMat);
    spike.position.y = -25.4;
    pGroup.add(body, collar, ring, spike);
    pGroup.position.set(
      f.position.x - f.normal.x * (TRACK_DECK_THICKNESS + 0.15),
      f.position.y - f.normal.y * (TRACK_DECK_THICKNESS + 0.15),
      f.position.z - f.normal.z * (TRACK_DECK_THICKNESS + 0.15)
    );
    animatedCrystals.push(spike);
    group.add(pGroup);
  }

  // --- 9. Framed Hairpin Chevron Billboards (with sequential chasing pulse shader) ---
  const chevGeom = trackGeo(new THREE.BoxGeometry(5.6, 2.8, 0.45));
  const chevFrameGeo = trackGeo(new RoundedBoxGeometry(6.1, 3.25, 0.62, 2, 0.14));
  const chevPostGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 3.2, 8));
  const chevTimeUniform = { value: 0 };
  const chevMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.chevronSign,
      roughness: 0.35,
      metalness: 0.25,
      emissive: 0xffffff,
      emissiveMap: textures.chevronSign,
      emissiveIntensity: 0.45,
    })
  );
  chevMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = chevTimeUniform;
    shader.vertexShader =
      'attribute float aPhase;\nvarying float vChevPhase;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vChevPhase = aPhase;`
      );
    shader.fragmentShader =
      'uniform float uTime;\nvarying float vChevPhase;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float chase = pow(0.5 + 0.5 * sin(uTime * 7.2 - vChevPhase * 0.9), 3.0);
        totalEmissiveRadiance *= (0.45 + 1.65 * chase);`
      );
  };
  emissiveMaterials.push(chevMat);

  const chevGeoms: THREE.BufferGeometry[] = [];
  const chevFrameGeoms: THREE.BufferGeometry[] = [];
  const chevPos = new THREE.Vector3();
  const chevDummy = new THREE.Object3D();
  let chevSeq = 0;
  for (let i = 0; i < SEGMENTS; i += 8) {
    if (isInTunnel(i / SEGMENTS, 0.008)) continue;
    const f = frames[i];
    if (Math.abs(f.curvature) < 0.015 / WORLD_SCALE) continue;
    const outsideSign = f.curvature > 0 ? -1 : 1;
    chevPos.set(
      f.position.x + f.binormal.x * outsideSign * (underWTop + 2.2) + f.normal.x * 3.1,
      f.position.y + f.binormal.y * outsideSign * (underWTop + 2.2) + f.normal.y * 3.1,
      f.position.z + f.binormal.z * outsideSign * (underWTop + 2.2) + f.normal.z * 3.1
    );
    chevDummy.position.copy(chevPos);
    chevDummy.scale.set(outsideSign === -1 ? 1 : -1, 1, 1);
    chevDummy.up.set(f.normal.x, f.normal.y, f.normal.z);
    const lookTarget = chevPos
      .clone()
      .sub(new THREE.Vector3(f.tangent.x, f.tangent.y, f.tangent.z).multiplyScalar(10));
    chevDummy.lookAt(lookTarget);
    chevDummy.updateMatrix();

    const g = chevGeom.clone();
    g.applyMatrix4(chevDummy.matrix);
    if (outsideSign !== -1 && g.index) {
      const idx = g.index.array as Uint16Array | Uint32Array;
      for (let k = 0; k < idx.length; k += 3) {
        const tmp = idx[k + 1];
        idx[k + 1] = idx[k + 2];
        idx[k + 2] = tmp;
      }
      g.computeVertexNormals();
    }
    const vCount = g.getAttribute('position').count;
    const phases = new Float32Array(vCount);
    phases.fill(chevSeq++);
    g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    chevGeoms.push(g);

    // Metallic bronze housing + twin posts (convert to non-indexed so mergeGeometries succeeds)
    const fg = chevFrameGeo.index ? chevFrameGeo.toNonIndexed() : chevFrameGeo.clone();
    fg.translate(0, 0, -0.14);
    fg.applyMatrix4(chevDummy.matrix);
    if (outsideSign !== -1) {
      const posAttr = fg.getAttribute('position');
      for (let k = 0; k < posAttr.count; k += 3) {
        for (const attrName of ['position', 'normal'] as const) {
          const attr = fg.getAttribute(attrName);
          if (!attr) continue;
          const x1 = attr.getX(k + 1), y1 = attr.getY(k + 1), z1 = attr.getZ(k + 1);
          attr.setXYZ(k + 1, attr.getX(k + 2), attr.getY(k + 2), attr.getZ(k + 2));
          attr.setXYZ(k + 2, x1, y1, z1);
        }
      }
      fg.computeVertexNormals();
    }
    chevFrameGeoms.push(fg);

    for (const px of [-2.0, 2.0]) {
      const pg = chevPostGeo.index ? chevPostGeo.toNonIndexed() : chevPostGeo.clone();
      pg.translate(px, -2.2, -0.14);
      pg.applyMatrix4(chevDummy.matrix);
      chevFrameGeoms.push(pg);
    }
  }
  if (chevGeoms.length > 0) {
    const mergedChev = mergeGeometries(chevGeoms, false);
    chevGeoms.forEach((g) => g.dispose());
    if (mergedChev) {
      mergedChev.computeBoundingSphere();
      trackGeo(mergedChev);
      const chevBatch = new THREE.Mesh(mergedChev, chevMat);
      chevBatch.name = 'TrackChevronsBatch';
      group.add(chevBatch);
    }
  }
  if (chevFrameGeoms.length > 0) {
    const mergedFrames = mergeGeometries(chevFrameGeoms, false);
    chevFrameGeoms.forEach((g) => g.dispose());
    if (mergedFrames) {
      mergedFrames.computeBoundingSphere();
      trackGeo(mergedFrames);
      const frameBatch = setShadows(new THREE.Mesh(mergedFrames, bronzeMat), true, true);
      frameBatch.name = 'TrackChevronFramesBatch';
      group.add(frameBatch);
    }
  }

  // --- 10. Animated Scrolling Boost Pad Chevron Ribbons (shared with drivePhysics BOOST_PADS) ---
  const boostPadMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 1.35 },
      },
      vertexShader: BOOST_PAD_VERT,
      fragmentShader: BOOST_PAD_FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const padPos: number[] = [];
  const padUV: number[] = [];
  const padIdx: number[] = [];
  const pSegL = 10;
  const pSegW = 2;
  for (const pad of BOOST_PADS) {
    const spanT = pad.lengthMeters / meta.totalLengthMeters;
    const baseVert = padPos.length / 3;
    for (let i = 0; i <= pSegL; i++) {
      const v = i / pSegL;
      const f = sampleTrackAt(pad.t + (v - 0.5) * spanT);
      for (let c = 0; c <= pSegW; c++) {
        const u = c / pSegW;
        const ox = pad.lateralCenter + (u - 0.5) * pad.widthMeters;
        padPos.push(
          f.position.x + f.binormal.x * ox + f.normal.x * 0.11,
          f.position.y + f.binormal.y * ox + f.normal.y * 0.11,
          f.position.z + f.binormal.z * ox + f.normal.z * 0.11
        );
        padUV.push(u, v);
      }
      if (i < pSegL) {
        const rowA = baseVert + i * (pSegW + 1);
        const rowB = baseVert + (i + 1) * (pSegW + 1);
        for (let c = 0; c < pSegW; c++) {
          padIdx.push(rowA + c, rowA + c + 1, rowB + c, rowA + c + 1, rowB + c + 1, rowB + c);
        }
      }
    }
  }
  const boostPadsGeom = trackGeo(new THREE.BufferGeometry());
  boostPadsGeom.setAttribute('position', new THREE.Float32BufferAttribute(padPos, 3));
  boostPadsGeom.setAttribute('uv', new THREE.Float32BufferAttribute(padUV, 2));
  boostPadsGeom.setIndex(padIdx);
  boostPadsGeom.computeBoundingSphere();
  const boostPadsMesh = new THREE.Mesh(boostPadsGeom, boostPadMat);
  boostPadsMesh.name = 'TrackBoostPads';
  boostPadsMesh.renderOrder = 3;
  group.add(boostPadsMesh);

  // Store each animated crystal's rest Y so bobbing never drifts from local base height
  const crystalBaseY = animatedCrystals.map((c) => c.position.y);

  const update = (time: number) => {
    railTimeUniform.value = time;
    chevTimeUniform.value = time;
    pennantTimeUniform.value = time;
    boostPadMat.uniforms.uTime.value = time;
    for (let i = 0; i < animatedCrystals.length; i++) {
      animatedCrystals[i].position.y = crystalBaseY[i] + Math.sin(time * 1.45 + i * 0.9) * 0.45;
      animatedCrystals[i].rotation.y = time * 0.65 + i * 0.4;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    group,
    emissiveMaterials,
    animatedCrystals,
    update,
    dispose,
  };
}
