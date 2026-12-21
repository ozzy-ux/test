import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AnimalDef } from './voxelCharacters';

export interface MidPolyDriverRig {
  driverRoot: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  earL: THREE.Group;
  earR: THREE.Group;
  tailMesh: THREE.Object3D;
  tailTip: THREE.Object3D;
  scarfSegments: THREE.Mesh[];
  eyeMeshes: THREE.Mesh[];
  browMeshes: THREE.Mesh[];
}

interface DriverBuildApi {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  setShadows: (mesh: THREE.Mesh, cast?: boolean, receive?: boolean) => THREE.Mesh;
  paintAccentMat: THREE.Material;
  goldMat: THREE.Material;
  glassVisorMat: THREE.Material;
}

interface DriverStyle {
  fur: number;
  accent: number;
  dark: number;
  scarf: number;
  innerEar: number;
  blush: number;
}

const DRIVER_STYLES: Record<string, DriverStyle> = {
  fox: {
    fur: 0xf46820,
    accent: 0xfff2e0,
    dark: 0x2f2328,
    scarf: 0x0ea5e9,
    innerEar: 0xf6b89e,
    blush: 0xff8a9d,
  },
  penguin: {
    fur: 0x1f2f6b,
    accent: 0xf5f7ff,
    dark: 0x12182c,
    scarf: 0xff9f1c,
    innerEar: 0xf5f7ff,
    blush: 0xffb4c4,
  },
  duck: {
    fur: 0xffd23f,
    accent: 0xfff4c2,
    dark: 0x3a2a12,
    scarf: 0xff7a1a,
    innerEar: 0xffe08a,
    blush: 0xff9a6a,
  },
  elephant: {
    fur: 0x8c7cf0,
    accent: 0xff8fc7,
    dark: 0x3b3270,
    scarf: 0xfff8e8,
    innerEar: 0xff8fc7,
    blush: 0xff9ec8,
  },
  frog: {
    fur: 0x4cc94c,
    accent: 0xc8f27a,
    dark: 0x1e6b2e,
    scarf: 0xf4f7c8,
    innerEar: 0xc8f27a,
    blush: 0xff8fa3,
  },
  pig: {
    fur: 0xff8db4,
    accent: 0xffd0e0,
    dark: 0x8e3b5a,
    scarf: 0xe5578a,
    innerEar: 0xffb0c8,
    blush: 0xff6f9a,
  },
  turtle: {
    fur: 0xa3d94a,
    accent: 0xf3e39a,
    dark: 0x0b7a70,
    scarf: 0x14b8a6,
    innerEar: 0xc8ee7a,
    blush: 0xe8b86a,
  },
  lion: {
    fur: 0xf2a93b,
    accent: 0xffe7b8,
    dark: 0xc2410c,
    scarf: 0xc2410c,
    innerEar: 0xf6c98a,
    blush: 0xe0894a,
  },
  rabbit: {
    fur: 0xf8f4ec,
    accent: 0xffffff,
    dark: 0x5a463c,
    scarf: 0xff9ec0,
    innerEar: 0xff9ec0,
    blush: 0xff9ec0,
  },
  bear: {
    fur: 0x7a4a2e,
    accent: 0xd9a066,
    dark: 0x22191f,
    scarf: 0xd9a066,
    innerEar: 0xc48958,
    blush: 0xc47a62,
  },
};

function furMat(api: DriverBuildApi, color: number, roughness = 0.74): THREE.MeshStandardMaterial {
  return api.trackMat(
    new THREE.MeshStandardMaterial({
      color,
      metalness: 0.0,
      roughness,
      envMapIntensity: 0.52,
    })
  );
}

function glossMat(api: DriverBuildApi, color: number): THREE.MeshPhysicalMaterial {
  return api.trackMat(
    new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.08,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
}

/**
 * Shared seated mid-poly driver with animal-specific heads and signature parts.
 * Footprint, eye layout, and animation pivots stay aligned with the fox hero rig.
 */
export function buildMidPolyDriver(
  def: AnimalDef,
  inner: THREE.Group,
  api: DriverBuildApi
): MidPolyDriverRig {
  const style = DRIVER_STYLES[def.id] ?? DRIVER_STYLES.fox;
  const fur = furMat(api, style.fur);
  const accent = furMat(api, style.accent, 0.76);
  const dark = furMat(api, style.dark, 0.68);
  const scarfMat = furMat(api, style.scarf, 0.78);
  scarfMat.side = THREE.DoubleSide;
  const innerEarMat = furMat(api, style.innerEar, 0.82);
  const blushMat = api.trackMat(
    new THREE.MeshStandardMaterial({
      color: style.blush,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.68,
    })
  );
  const noseGlossMat = glossMat(api, 0x161318);
  const eyeWhiteMat = api.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const strapLeatherMat = furMat(api, 0x5c3422, 0.62);
  const beakMat = furMat(api, def.id === 'duck' ? 0xff7a1a : 0xff9f1c, 0.42);
  const tuskMat = furMat(api, 0xfff8e8, 0.38);
  const shellMat = furMat(api, 0x14b8a6, 0.48);
  const maneMat = furMat(api, 0xc2410c, 0.8);

  const driverRoot = new THREE.Group();
  driverRoot.name = `MidPolyDriver_${def.id}`;
  driverRoot.position.set(0, 2.6, -0.2);
  inner.add(driverRoot);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 2.0, -0.1);
  driverRoot.add(bodyGroup);

  const torsoGeo = api.trackGeo(new THREE.CapsuleGeometry(2.85, 3.0, 10, 18));
  const torso = api.setShadows(new THREE.Mesh(torsoGeo, fur));
  torso.position.set(0, 2.8, 0);
  torso.scale.set(def.id === 'penguin' ? 1.0 : 1.06, 0.96, def.id === 'turtle' ? 0.82 : 0.92);
  bodyGroup.add(torso);

  const chestGeo = api.trackGeo(new THREE.SphereGeometry(2.35, 16, 12));
  const chest = api.setShadows(new THREE.Mesh(chestGeo, accent));
  chest.position.set(0, 2.8, 1.3);
  chest.scale.set(0.88, 1.12, 0.62);
  bodyGroup.add(chest);

  if (def.id === 'turtle') {
    const shellGeo = api.trackGeo(new THREE.SphereGeometry(4.85, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.72));
    const shell = api.setShadows(new THREE.Mesh(shellGeo, shellMat));
    shell.position.set(0, 4.55, -2.35);
    shell.rotation.x = 0.42;
    shell.scale.set(1.18, 1.05, 1.12);
    bodyGroup.add(shell);
    const rimGeo = api.trackGeo(new THREE.TorusGeometry(4.15, 0.34, 8, 20));
    const rim = api.setShadows(new THREE.Mesh(rimGeo, dark));
    rim.position.set(0, 3.15, -1.85);
    rim.rotation.x = 1.05;
    bodyGroup.add(rim);
    const plateGeo = api.trackGeo(new THREE.SphereGeometry(0.72, 10, 8));
    for (const [px, py] of [[0, 6.55], [-1.7, 5.7], [1.7, 5.7], [-1.15, 4.55], [1.15, 4.55]] as const) {
      const plate = api.setShadows(new THREE.Mesh(plateGeo, dark));
      plate.position.set(px, py, -4.15);
      plate.scale.set(1.15, 0.85, 0.45);
      bodyGroup.add(plate);
    }
  }

  const scarfCollarGeo = api.trackGeo(new THREE.TorusGeometry(2.25, 0.62, 10, 18));
  const scarfCollar = api.setShadows(new THREE.Mesh(scarfCollarGeo, scarfMat));
  scarfCollar.position.set(0, 5.55, 0.05);
  scarfCollar.rotation.x = Math.PI / 2 + 0.1;
  bodyGroup.add(scarfCollar);

  const scarfSegments: THREE.Mesh[] = [];
  const scarfSegGeo = api.trackGeo(new RoundedBoxGeometry(1.75, 0.34, 1.9, 2, 0.14));
  let scarfParent: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(scarfSegGeo, i % 2 === 0 ? scarfMat : api.paintAccentMat);
    if (i === 0) {
      seg.position.set(1.1, 5.6, -2.0);
    } else {
      seg.position.set(0, 0, -1.65);
    }
    seg.scale.set(1 - i * 0.1, 1, 1);
    scarfParent.add(seg);
    scarfSegments.push(seg);
    scarfParent = seg;
  }

  const tail = buildTail(def.id, api, fur, accent, dark, maneMat);
  bodyGroup.add(tail.tailMesh);
  if (tail.tailTip.parent !== tail.tailMesh) {
    bodyGroup.add(tail.tailTip);
  }

  const driverArmGeo = api.trackGeo(new THREE.CapsuleGeometry(0.95, 3.2, 8, 12));
  const gloveGeo = api.trackGeo(new THREE.SphereGeometry(1.18, 12, 10));
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-2.95, 4.4, 0.25);
  armR.position.set(2.95, 4.4, 0.25);
  [-1, 1].forEach((side) => {
    const ag = side < 0 ? armL : armR;
    const arm = api.setShadows(new THREE.Mesh(driverArmGeo, fur));
    arm.position.set(0, -1.8, 0.8);
    arm.rotation.x = -0.9;
    ag.add(arm);
    const glove = api.setShadows(new THREE.Mesh(gloveGeo, dark));
    glove.position.set(side * -0.5, -2.95, 2.7);
    glove.scale.set(0.95, 0.88, 1.12);
    ag.add(glove);
    bodyGroup.add(ag);
  });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 6.2, 0.3);
  bodyGroup.add(headGroup);

  const head = buildHead(def.id, api, {
    fur,
    accent,
    dark,
    innerEarMat,
    blushMat,
    noseGlossMat,
    eyeWhiteMat,
    beakMat,
    tuskMat,
    maneMat,
  });
  headGroup.add(head.cranium);
  for (const extra of head.extras) headGroup.add(extra);

  const eyeMeshes = head.eyeMeshes;
  const browMeshes = head.browMeshes;

  if (def.id !== 'frog') {
    addGoggles(api, headGroup, strapLeatherMat, def.id === 'elephant' ? 4.45 : 4.12);
  } else {
    const bandGeo = api.trackGeo(new THREE.TorusGeometry(4.55, 0.32, 8, 22));
    const band = new THREE.Mesh(bandGeo, strapLeatherMat);
    band.position.set(0, 4.15, 0.2);
    band.rotation.x = Math.PI / 2 - 0.12;
    band.scale.set(1.12, 0.92, 1);
    headGroup.add(band);
  }

  return {
    driverRoot,
    bodyGroup,
    headGroup,
    armL,
    armR,
    earL: head.earL,
    earR: head.earR,
    tailMesh: tail.tailMesh,
    tailTip: tail.tailTip,
    scarfSegments,
    eyeMeshes,
    browMeshes,
  };
}

function addGoggles(
  api: DriverBuildApi,
  headGroup: THREE.Group,
  strapLeatherMat: THREE.Material,
  strapRadius: number
): void {
  const strapGeo = api.trackGeo(new THREE.TorusGeometry(strapRadius, 0.42, 10, 26));
  const strap = new THREE.Mesh(strapGeo, strapLeatherMat);
  strap.position.set(0, 4.85, 0.1);
  strap.rotation.x = Math.PI / 2 - 0.16;
  strap.scale.set(1.08, 0.98, 1.0);
  headGroup.add(strap);

  const goggleRingGeo = api.trackGeo(new THREE.TorusGeometry(1.32, 0.28, 10, 20));
  const goggleLensGeo = api.trackGeo(
    new THREE.SphereGeometry(1.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
  );
  [-1.62, 1.62].forEach((gx) => {
    const gg = new THREE.Group();
    gg.position.set(gx, 5.15, 3.25);
    gg.rotation.y = gx < 0 ? -0.26 : 0.26;
    gg.rotation.x = -0.28;
    const ring = new THREE.Mesh(goggleRingGeo, api.goldMat);
    const lens = new THREE.Mesh(goggleLensGeo, api.glassVisorMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.25;
    gg.add(ring, lens);
    headGroup.add(gg);
  });
  const bridgeGeo = api.trackGeo(new RoundedBoxGeometry(1.1, 0.32, 0.34, 2, 0.1));
  const bridge = new THREE.Mesh(bridgeGeo, api.goldMat);
  bridge.position.set(0, 5.15, 3.55);
  headGroup.add(bridge);
}

function addEyesAndBrows(
  api: DriverBuildApi,
  parent: THREE.Object3D,
  noseGlossMat: THREE.Material,
  eyeWhiteMat: THREE.Material,
  browMat: THREE.Material,
  opts: { x: number; y: number; z: number; scale?: number }
): { eyeMeshes: THREE.Mesh[]; browMeshes: THREE.Mesh[] } {
  const eyeGeo = api.trackGeo(new THREE.SphereGeometry(0.78, 14, 12));
  const catchGeo = api.trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
  const browGeo = api.trackGeo(new RoundedBoxGeometry(1.55, 0.34, 0.4, 2, 0.12));
  const eyeMeshes: THREE.Mesh[] = [];
  const browMeshes: THREE.Mesh[] = [];
  const sc = opts.scale ?? 1;
  [-opts.x, opts.x].forEach((ex) => {
    const eye = new THREE.Mesh(eyeGeo, noseGlossMat);
    eye.position.set(ex, opts.y, opts.z);
    eye.scale.set(0.86 * sc, 1.15 * sc, 0.6 * sc);
    parent.add(eye);
    eyeMeshes.push(eye);

    const catchlight = new THREE.Mesh(catchGeo, eyeWhiteMat);
    catchlight.position.set(0.26, 0.32, 0.65);
    eye.add(catchlight);

    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(ex, opts.y + 1.1, opts.z);
    parent.add(brow);
    browMeshes.push(brow);
  });
  return { eyeMeshes, browMeshes };
}

function buildTail(
  id: string,
  api: DriverBuildApi,
  fur: THREE.Material,
  accent: THREE.Material,
  dark: THREE.Material,
  maneMat: THREE.Material
): { tailMesh: THREE.Object3D; tailTip: THREE.Object3D } {
  if (id === 'fox' || id === 'lion') {
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.6, -2.2),
      new THREE.Vector3(0, 1.4, -4.8),
      new THREE.Vector3(0, 3.8, -6.2),
      new THREE.Vector3(0, 5.5, -5.8),
    ]);
    const tailBaseGeo = api.trackGeo(new THREE.TubeGeometry(tailCurve, 14, id === 'lion' ? 0.72 : 1.45, 10, false));
    const tailMesh = api.setShadows(new THREE.Mesh(tailBaseGeo, fur));
    tailMesh.scale.set(0.95, 1, 1);
    const tailTipGeo = api.trackGeo(new THREE.SphereGeometry(id === 'lion' ? 1.15 : 1.55, 12, 10));
    const tailTip = api.setShadows(new THREE.Mesh(tailTipGeo, id === 'lion' ? maneMat : accent));
    tailTip.position.set(0, 5.6, -5.8);
    tailTip.scale.set(0.9, 1.35, 0.95);
    return { tailMesh, tailTip };
  }

  if (id === 'rabbit') {
    const tailMesh = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.55, 12, 10)), accent));
    tailMesh.position.set(0, 2.4, -3.4);
    const tailTip = tailMesh;
    return { tailMesh, tailTip };
  }

  if (id === 'pig') {
    const curl = api.trackGeo(new THREE.TorusGeometry(0.85, 0.28, 8, 14, Math.PI * 1.45));
    const tailMesh = api.setShadows(new THREE.Mesh(curl, fur));
    tailMesh.position.set(0.2, 2.6, -3.3);
    tailMesh.rotation.set(0.4, 0.6, 0.2);
    return { tailMesh, tailTip: tailMesh };
  }

  if (id === 'elephant') {
    const tailMesh = api.setShadows(
      new THREE.Mesh(api.trackGeo(new THREE.CapsuleGeometry(0.38, 2.4, 6, 8)), fur)
    );
    tailMesh.position.set(0, 2.2, -3.6);
    tailMesh.rotation.x = 0.7;
    const tailTip = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.55, 10, 8)), dark));
    tailTip.position.set(0, 1.15, -4.55);
    return { tailMesh, tailTip };
  }

  const stubScale = id === 'penguin' ? 1.15 : id === 'duck' ? 1.05 : 0.85;
  const tailMesh = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(stubScale, 12, 10)), fur));
  tailMesh.position.set(0, 2.35, -3.35);
  tailMesh.scale.set(1.15, 0.7, 1.25);
  return { tailMesh, tailTip: tailMesh };
}

interface HeadMats {
  fur: THREE.Material;
  accent: THREE.Material;
  dark: THREE.Material;
  innerEarMat: THREE.Material;
  blushMat: THREE.Material;
  noseGlossMat: THREE.Material;
  eyeWhiteMat: THREE.Material;
  beakMat: THREE.Material;
  tuskMat: THREE.Material;
  maneMat: THREE.Material;
}

function buildHead(
  id: string,
  api: DriverBuildApi,
  mats: HeadMats
): {
  cranium: THREE.Mesh;
  extras: THREE.Object3D[];
  earL: THREE.Group;
  earR: THREE.Group;
  eyeMeshes: THREE.Mesh[];
  browMeshes: THREE.Mesh[];
} {
  const extras: THREE.Object3D[] = [];
  const earL = new THREE.Group();
  const earR = new THREE.Group();

  const craniumGeo = api.trackGeo(new THREE.SphereGeometry(id === 'frog' ? 4.25 : 4.05, 22, 16));
  const cranium = api.setShadows(new THREE.Mesh(craniumGeo, mats.fur));
  cranium.position.set(0, 3.2, 0);
  if (id === 'frog') cranium.scale.set(1.28, 0.78, 1.05);
  else if (id === 'penguin') cranium.scale.set(1.02, 1.08, 0.98);
  else if (id === 'bear') cranium.scale.set(1.16, 1.02, 1.04);
  else if (id === 'elephant') cranium.scale.set(1.14, 1.02, 1.02);
  else cranium.scale.set(1.12, 0.96, 1.0);

  const blushGeo = api.trackGeo(new THREE.SphereGeometry(0.72, 10, 8));
  [-2.4, 2.4].forEach((bx) => {
    const blush = new THREE.Mesh(blushGeo, mats.blushMat);
    blush.position.set(bx, 2.05, 3.3);
    blush.scale.set(1.2, 0.65, 0.45);
    extras.push(blush);
  });

  if (id === 'fox') {
    addFoxFeatures(api, extras, earL, earR, mats);
  } else if (id === 'penguin') {
    addPenguinFeatures(api, extras, earL, earR, mats);
  } else if (id === 'duck') {
    addDuckFeatures(api, extras, earL, earR, mats);
  } else if (id === 'elephant') {
    addElephantFeatures(api, extras, earL, earR, mats);
  } else if (id === 'frog') {
    addFrogFeatures(api, extras, earL, earR, mats);
  } else if (id === 'pig') {
    addPigFeatures(api, extras, earL, earR, mats);
  } else if (id === 'turtle') {
    addTurtleFeatures(api, extras, earL, earR, mats);
  } else if (id === 'lion') {
    addLionFeatures(api, extras, earL, earR, mats);
  } else if (id === 'rabbit') {
    addRabbitFeatures(api, extras, earL, earR, mats);
  } else {
    addBearFeatures(api, extras, earL, earR, mats);
  }

  const eyeY = id === 'frog' ? 5.72 : id === 'duck' ? 3.55 : 3.35;
  const eyeZ = id === 'frog' ? 4.45 : id === 'duck' ? 3.72 : id === 'penguin' ? 3.55 : 3.45;
  const face = new THREE.Group();
  face.name = 'DriverFace';
  const eyes = addEyesAndBrows(api, face, mats.noseGlossMat, mats.eyeWhiteMat, mats.dark, {
    x: id === 'frog' ? 2.15 : 1.65,
    y: eyeY,
    z: eyeZ,
    scale: id === 'frog' ? 1.18 : 1,
  });
  extras.push(face);

  extras.push(earL, earR);
  return {
    cranium,
    extras,
    earL,
    earR,
    eyeMeshes: eyes.eyeMeshes,
    browMeshes: eyes.browMeshes,
  };
}

function addFoxFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const cheekGeo = api.trackGeo(new THREE.ConeGeometry(1.9, 3.1, 10));
  [-1, 1].forEach((side) => {
    const cheek = api.setShadows(new THREE.Mesh(cheekGeo, mats.accent));
    cheek.position.set(side * 3.7, 2.05, 0.95);
    cheek.rotation.z = side * -1.25;
    cheek.rotation.x = 0.25;
    cheek.scale.set(0.8, 1, 0.85);
    extras.push(cheek);
  });

  const snoutGeo = api.trackGeo(new THREE.ConeGeometry(2.1, 3.8, 14));
  const snout = api.setShadows(new THREE.Mesh(snoutGeo, mats.accent));
  snout.position.set(0, 1.95, 3.85);
  snout.rotation.x = Math.PI / 2 + 0.08;
  snout.scale.set(1.18, 1.0, 0.72);
  extras.push(snout);

  const nose = new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.76, 14, 12)), mats.noseGlossMat);
  nose.position.set(0, 2.15, 5.55);
  nose.scale.set(1.15, 0.82, 0.95);
  extras.push(nose);

  const mouth = new THREE.Mesh(api.trackGeo(new THREE.TorusGeometry(0.72, 0.14, 8, 14, Math.PI)), mats.dark);
  mouth.position.set(0, 1.5, 4.75);
  mouth.rotation.z = Math.PI;
  mouth.rotation.x = 0.35;
  extras.push(mouth);

  earL.position.set(-2.5, 5.8, -0.35);
  earR.position.set(2.5, 5.8, -0.35);
  const earOuterGeo = api.trackGeo(new THREE.ConeGeometry(1.75, 4.4, 10));
  const earTipGeo = api.trackGeo(new THREE.ConeGeometry(0.78, 1.85, 10));
  const earInnerGeo = api.trackGeo(new THREE.ConeGeometry(1.05, 3.1, 8));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.rotation.z = side * -0.28;
    eg.rotation.x = 0.12;
    const outer = api.setShadows(new THREE.Mesh(earOuterGeo, mats.fur));
    outer.position.y = 2.0;
    outer.scale.set(1.0, 1.0, 0.62);
    eg.add(outer);
    const tip = api.setShadows(new THREE.Mesh(earTipGeo, mats.dark));
    tip.position.y = 3.55;
    tip.scale.set(0.95, 1.0, 0.6);
    eg.add(tip);
    const innerEar = new THREE.Mesh(earInnerGeo, mats.innerEarMat);
    innerEar.position.set(0, 1.65, 0.48);
    innerEar.scale.set(0.95, 1.0, 0.35);
    eg.add(innerEar);
  });
}

function addPenguinFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const face = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(3.05, 18, 14)), mats.accent));
  face.position.set(0, 2.55, 2.35);
  face.scale.set(0.98, 1.12, 0.72);
  extras.push(face);

  const beak = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.ConeGeometry(0.95, 2.35, 14)), mats.beakMat));
  beak.position.set(0, 2.05, 5.15);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1.05, 1, 0.62);
  extras.push(beak);

  const cheekGeo = api.trackGeo(new THREE.SphereGeometry(1.15, 12, 10));
  [-3.15, 3.15].forEach((cx) => {
    const cheek = api.setShadows(new THREE.Mesh(cheekGeo, mats.accent));
    cheek.position.set(cx, 2.7, 0.55);
    cheek.scale.set(0.55, 1.05, 0.85);
    extras.push(cheek);
  });

  earL.position.set(-3.3, 4.4, -0.2);
  earR.position.set(3.3, 4.4, -0.2);
  const tuftGeo = api.trackGeo(new THREE.SphereGeometry(0.72, 10, 8));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    const tuft = api.setShadows(new THREE.Mesh(tuftGeo, mats.fur));
    tuft.scale.set(0.7, 1.15, 0.55);
    eg.add(tuft);
  });
}

function addDuckFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const bill = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.45, 16, 12)), mats.beakMat));
  bill.position.set(0, 1.72, 4.85);
  bill.scale.set(1.42, 0.38, 1.22);
  extras.push(bill);

  const tuft = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.ConeGeometry(0.95, 3.4, 10)), mats.fur));
  tuft.position.set(0.15, 7.85, -0.85);
  tuft.rotation.x = -0.35;
  tuft.rotation.z = -0.22;
  extras.push(tuft);

  earL.position.set(-2.8, 5.2, -0.15);
  earR.position.set(2.8, 5.2, -0.15);
  const nubGeo = api.trackGeo(new THREE.SphereGeometry(0.85, 10, 8));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.add(api.setShadows(new THREE.Mesh(nubGeo, mats.fur)));
  });
}

function addElephantFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.1, 3.6),
    new THREE.Vector3(0, 1.1, 5.3),
    new THREE.Vector3(0, -0.4, 5.8),
    new THREE.Vector3(0.15, -1.5, 5.1),
  ]);
  const trunk = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.TubeGeometry(trunkCurve, 16, 0.72, 10, false)), mats.fur));
  extras.push(trunk);
  const trunkTip = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.78, 12, 10)), mats.fur));
  trunkTip.position.set(0.15, -1.55, 5.05);
  extras.push(trunkTip);

  [-1.15, 1.15].forEach((tx) => {
    const tusk = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.ConeGeometry(0.28, 1.8, 8)), mats.tuskMat));
    tusk.position.set(tx, 1.35, 4.15);
    tusk.rotation.x = 1.15;
    extras.push(tusk);
  });

  earL.position.set(-4.3, 3.6, -0.4);
  earR.position.set(4.3, 3.6, -0.4);
  const earGeo = api.trackGeo(new THREE.SphereGeometry(2.55, 14, 12));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.rotation.z = side * 0.18;
    const outer = api.setShadows(new THREE.Mesh(earGeo, mats.fur));
    outer.scale.set(0.42, 1.15, 0.95);
    eg.add(outer);
    const inner = new THREE.Mesh(earGeo, mats.innerEarMat);
    inner.scale.set(0.22, 0.82, 0.72);
    inner.position.x = side * 0.18;
    eg.add(inner);
  });
}

function addFrogFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const moundGeo = api.trackGeo(new THREE.SphereGeometry(1.55, 14, 12));
  [-2.15, 2.15].forEach((mx) => {
    const mound = api.setShadows(new THREE.Mesh(moundGeo, mats.fur));
    mound.position.set(mx, 5.55, 2.55);
    extras.push(mound);
  });

  const mouth = new THREE.Mesh(api.trackGeo(new THREE.TorusGeometry(1.35, 0.14, 8, 16, Math.PI)), mats.dark);
  mouth.position.set(0, 2.45, 3.95);
  mouth.rotation.z = Math.PI;
  mouth.rotation.x = 0.15;
  extras.push(mouth);

  earL.position.set(-2.15, 5.55, 1.85);
  earR.position.set(2.15, 5.55, 1.85);
}

function addPigFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const snout = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.CylinderGeometry(1.45, 1.55, 1.15, 14)), mats.accent));
  snout.position.set(0, 2.15, 4.35);
  snout.rotation.x = Math.PI / 2;
  extras.push(snout);
  [-0.45, 0.45].forEach((nx) => {
    const nostril = new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), mats.dark);
    nostril.position.set(nx, 2.15, 4.95);
    extras.push(nostril);
  });

  earL.position.set(-2.7, 5.7, -0.2);
  earR.position.set(2.7, 5.7, -0.2);
  const earGeo = api.trackGeo(new THREE.SphereGeometry(1.35, 12, 10));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.rotation.z = side * -0.55;
    eg.rotation.x = 0.35;
    const outer = api.setShadows(new THREE.Mesh(earGeo, mats.fur));
    outer.scale.set(0.7, 1.15, 0.38);
    outer.position.y = 0.7;
    eg.add(outer);
    const inner = new THREE.Mesh(earGeo, mats.innerEarMat);
    inner.scale.set(0.42, 0.78, 0.18);
    inner.position.set(0, 0.65, 0.18);
    eg.add(inner);
  });
}

function addTurtleFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const beak = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.2, 14, 10)), mats.accent));
  beak.position.set(0, 2.05, 4.35);
  beak.scale.set(1.15, 0.62, 0.95);
  extras.push(beak);

  earL.position.set(-2.6, 4.8, -0.1);
  earR.position.set(2.6, 4.8, -0.1);
  const nubGeo = api.trackGeo(new THREE.SphereGeometry(0.7, 10, 8));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.add(api.setShadows(new THREE.Mesh(nubGeo, mats.fur)));
  });
}

function addLionFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const maneGeo = api.trackGeo(new THREE.SphereGeometry(1.55, 12, 10));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tuft = api.setShadows(new THREE.Mesh(maneGeo, mats.maneMat));
    tuft.position.set(Math.cos(a) * 3.55, 3.15 + Math.sin(a) * 2.55, -0.35);
    tuft.scale.set(1.05, 1.15, 0.85);
    extras.push(tuft);
  }

  const muzzle = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.85, 14, 10)), mats.accent));
  muzzle.position.set(0, 2.05, 3.55);
  muzzle.scale.set(1.15, 0.85, 0.8);
  extras.push(muzzle);

  const nose = new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.62, 12, 10)), mats.noseGlossMat);
  nose.position.set(0, 2.25, 4.85);
  extras.push(nose);

  earL.position.set(-2.35, 6.15, -0.15);
  earR.position.set(2.35, 6.15, -0.15);
  const earGeo = api.trackGeo(new THREE.SphereGeometry(1.05, 12, 10));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    const outer = api.setShadows(new THREE.Mesh(earGeo, mats.fur));
    outer.scale.set(0.85, 1, 0.55);
    eg.add(outer);
  });
}

function addRabbitFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const muzzle = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.55, 14, 10)), mats.accent));
  muzzle.position.set(0, 2.15, 3.55);
  muzzle.scale.set(1.05, 0.85, 0.8);
  extras.push(muzzle);

  const nose = new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.48, 10, 8)), mats.innerEarMat);
  nose.position.set(0, 2.25, 4.85);
  extras.push(nose);

  earL.position.set(-1.85, 6.15, -0.25);
  earR.position.set(1.85, 6.15, -0.25);
  const earOuterGeo = api.trackGeo(new THREE.CapsuleGeometry(0.85, 5.4, 8, 12));
  const earInnerGeo = api.trackGeo(new THREE.CapsuleGeometry(0.42, 4.4, 6, 10));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.rotation.z = side * -0.16;
    eg.rotation.x = -0.08;
    const outer = api.setShadows(new THREE.Mesh(earOuterGeo, mats.fur));
    outer.position.y = 3.3;
    outer.scale.set(1, 1, 0.55);
    eg.add(outer);
    const inner = new THREE.Mesh(earInnerGeo, mats.innerEarMat);
    inner.position.set(0, 3.25, 0.28);
    inner.scale.set(1, 1, 0.4);
    eg.add(inner);
  });
}

function addBearFeatures(
  api: DriverBuildApi,
  extras: THREE.Object3D[],
  earL: THREE.Group,
  earR: THREE.Group,
  mats: HeadMats
): void {
  const muzzle = api.setShadows(new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(1.85, 14, 10)), mats.accent));
  muzzle.position.set(0, 2.05, 3.55);
  muzzle.scale.set(1.15, 0.9, 0.85);
  extras.push(muzzle);

  const nose = new THREE.Mesh(api.trackGeo(new THREE.SphereGeometry(0.7, 12, 10)), mats.noseGlossMat);
  nose.position.set(0, 2.25, 4.95);
  nose.scale.set(1.15, 0.8, 0.9);
  extras.push(nose);

  earL.position.set(-2.85, 6.05, -0.2);
  earR.position.set(2.85, 6.05, -0.2);
  const earGeo = api.trackGeo(new THREE.SphereGeometry(1.35, 12, 10));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    const outer = api.setShadows(new THREE.Mesh(earGeo, mats.fur));
    outer.scale.set(0.95, 1, 0.55);
    eg.add(outer);
    const inner = new THREE.Mesh(earGeo, mats.innerEarMat);
    inner.scale.set(0.55, 0.62, 0.28);
    inner.position.z = 0.28;
    eg.add(inner);
  });
}
