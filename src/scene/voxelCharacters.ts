import * as THREE from 'three';
import { createHeroMidPolyKart } from './heroMidPolyFoxKart';

export interface AnimalDef {
  id: string;
  name: string;
  defaultExpr: ExprId;
  pal: Record<string, number>;
  primaryColor: number;
  accentColor: number;
  face?: { ey?: number; my?: number; ez?: number; mz?: number };
  make: (api: VoxelApi, pal: Record<string, number>) => void;
}

export type ExprId = 'neutral' | 'happy' | 'surprised' | 'angry' | 'sad' | 'sleepy' | 'wink';

interface VoxelApi {
  F: (p: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => void;
  S: (p: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number) => void;
  E: (p: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => void;
  base: (o: { fur: number; legs: number; feet: number; hands: number }) => void;
}

const DARK = 0x1e1720;
const WHITE = 0xffffff;
const TEAR = 0x5ec8ff;
const TONGUE = 0xff6f91;
const BLUSH = 0xff8fa3;

const PIVOT: Record<string, [number, number, number]> = {
  legL: [-2, 4, 0],
  legR: [2, 4, 0],
  body: [0, 4, 0.5],
  armL: [-4, 9.5, 0],
  armR: [4, 9.5, 0],
  head: [0, 10, 0.5],
};

const PARENT: Record<string, string | null> = {
  legL: null,
  legR: null,
  body: null,
  armL: 'body',
  armR: 'body',
  head: 'body',
};

export const VOXEL_ANIMALS: AnimalDef[] = [
  {
    id: 'fox',
    name: 'Fox',
    defaultExpr: 'happy',
    pal: { orange: 0xff6b1a, white: 0xfff4e6, boot: 0x3a2a2e },
    primaryColor: 0xff6b1a,
    accentColor: 0xfff4e6,
    face: { mz: 5 },
    make: ({ F, S, base }, p) => {
      base({ fur: p.orange, legs: p.orange, feet: p.boot, hands: p.boot });
      S('leg', -3, -2, 0, 1, -1, 2, p.boot);
      F('body', -2, 1, 4, 8, 2, 2, p.white);
      F('body', -2, 1, 4, 7, -6, -3, p.orange);
      F('body', -2, 1, 4, 7, -8, -7, p.white);
      S('head', -4, -3, 10, 11, 3, 3, p.white);
      F('head', -2, 1, 10, 12, 4, 5, p.white);
      F('head', -1, 0, 12, 12, 6, 6, DARK);
      S('head', -4, -2, 18, 20, -1, 0, p.orange);
      S('head', -4, -2, 20, 20, -1, 0, p.boot);
      S('head', -3, -3, 18, 19, 0, 0, p.white);
    },
  },
  {
    id: 'penguin',
    name: 'Penguin',
    defaultExpr: 'surprised',
    pal: { navy: 0x1f2f6b, belly: 0xf5f7ff, beak: 0xff9f1c },
    primaryColor: 0x1f2f6b,
    accentColor: 0xf5f7ff,
    make: ({ F, base }, p) => {
      base({ fur: p.navy, legs: p.navy, feet: p.beak, hands: p.navy });
      F('body', -2, 1, 4, 9, 2, 2, p.belly);
      F('head', -3, 2, 10, 16, 3, 3, p.belly);
      F('head', -1, 0, 17, 17, 3, 3, p.navy);
      F('head', -1, 0, 12, 12, 4, 5, p.beak);
      F('body', -1, 0, 4, 5, -3, -3, p.navy);
    },
  },
  {
    id: 'duck',
    name: 'Duck',
    defaultExpr: 'wink',
    pal: { yellow: 0xffd23f, wing: 0xf2b705, beak: 0xff7a1a },
    primaryColor: 0xffd23f,
    accentColor: 0xff7a1a,
    face: { mz: 6 },
    make: ({ F, S, base }, p) => {
      base({ fur: p.yellow, legs: p.beak, feet: p.beak, hands: p.wing });
      S('arm', -5, -4, 6, 9, -1, 0, p.wing);
      F('head', -2, 1, 10, 12, 4, 6, p.beak);
      F('head', -1, 0, 18, 19, -1, 0, p.yellow);
      F('body', -2, 1, 4, 6, -4, -3, p.yellow);
      F('body', -1, 0, 6, 7, -4, -4, p.yellow);
    },
  },
  {
    id: 'elephant',
    name: 'Elephant',
    defaultExpr: 'neutral',
    pal: { violet: 0x8c7cf0, ear: 0xff8fc7, tusk: 0xfff8e8 },
    primaryColor: 0x8c7cf0,
    accentColor: 0xff8fc7,
    make: ({ F, S, base }, p) => {
      base({ fur: p.violet, legs: p.violet, feet: 0x6e5fd6, hands: p.violet });
      S('head', -7, -5, 10, 16, -1, 0, p.violet);
      S('head', -6, -5, 11, 15, 0, 0, p.ear);
      F('head', -1, 0, 12, 13, 4, 6, p.violet);
      F('head', -1, 0, 12, 13, 7, 7, 0x6e5fd6);
      S('head', -3, -3, 11, 11, 4, 5, p.tusk);
      F('body', -1, 0, 5, 7, -3, -3, p.violet);
    },
  },
  {
    id: 'frog',
    name: 'Frog',
    defaultExpr: 'happy',
    pal: { green: 0x4cc94c, belly: 0xc8f27a, dark: 0x1e6b2e },
    primaryColor: 0x4cc94c,
    accentColor: 0xc8f27a,
    face: { ey: 16, ez: 1, my: 11 },
    make: ({ F, S, E, base }, p) => {
      base({ fur: p.green, legs: p.green, feet: p.belly, hands: p.belly });
      S('leg', -4, -1, 0, 0, -1, 3, p.belly);
      F('body', -2, 1, 4, 8, 2, 2, p.belly);
      E('head', -4, 3, 16, 17, 2, 3);
      S('head', -4, -2, 16, 19, -1, 1, p.green);
      S('head', -4, -2, 16, 19, 1, 1, WHITE);
      S('head', -4, -4, 11, 11, 3, 3, 0xff8fa3);
    },
  },
  {
    id: 'pig',
    name: 'Pig',
    defaultExpr: 'happy',
    pal: { pink: 0xff8db4, dark: 0xe5578a, hoof: 0x8e3b5a },
    primaryColor: 0xff8db4,
    accentColor: 0xe5578a,
    make: ({ F, S, base }, p) => {
      base({ fur: p.pink, legs: p.pink, feet: p.hoof, hands: p.dark });
      F('head', -3, 2, 12, 13, 4, 4, p.dark);
      S('head', -2, -2, 12, 13, 4, 4, p.hoof);
      S('head', -4, -3, 18, 19, -1, 0, p.dark);
      S('head', -4, -3, 18, 18, 1, 1, p.dark);
      F('body', -1, 0, 6, 7, -3, -3, p.dark);
    },
  },
  {
    id: 'turtle',
    name: 'Turtle',
    defaultExpr: 'happy',
    pal: { shell: 0x14b8a6, dark: 0x0b7a70, skin: 0xa3d94a },
    primaryColor: 0x14b8a6,
    accentColor: 0xa3d94a,
    make: ({ F, S, base }, p) => {
      base({ fur: p.skin, legs: p.skin, feet: 0x7db834, hands: 0x7db834 });
      F('body', -2, 1, 4, 8, 2, 2, 0xf3e39a);
      F('body', -4, 3, 4, 10, -4, -3, p.shell);
      F('body', -4, 3, 10, 10, -4, -3, 0x9fe8d8);
      F('body', -4, 3, 4, 4, -4, -3, 0x9fe8d8);
      S('body', -3, -2, 8, 9, -4, -4, p.dark);
      S('body', -3, -2, 5, 6, -4, -4, p.dark);
      F('body', -1, 0, 6, 8, -5, -5, p.dark);
    },
  },
  {
    id: 'lion',
    name: 'Lion',
    defaultExpr: 'angry',
    pal: { gold: 0xf2a93b, mane: 0xc2410c, cream: 0xffe7b8 },
    primaryColor: 0xf2a93b,
    accentColor: 0xc2410c,
    face: { mz: 4 },
    make: ({ F, base }, p) => {
      base({ fur: p.gold, legs: p.gold, feet: p.cream, hands: p.cream });
      F('head', -6, 5, 10, 19, -2, 1, p.mane);
      F('head', -2, 1, 10, 12, 4, 4, p.cream);
      F('head', -1, 0, 12, 12, 5, 5, DARK);
      F('body', -1, 0, 5, 5, -6, -3, p.gold);
      F('body', -1, 0, 4, 6, -8, -7, p.mane);
    },
  },
  {
    id: 'rabbit',
    name: 'Rabbit',
    defaultExpr: 'surprised',
    pal: { fur: 0xf8f4ec, pink: 0xff9ec0, paw: 0xe8dfd0 },
    primaryColor: 0xf8f4ec,
    accentColor: 0xff9ec0,
    make: ({ F, S, base }, p) => {
      base({ fur: p.fur, legs: p.fur, feet: p.paw, hands: p.paw });
      S('head', -3, -2, 18, 25, -1, 0, p.fur);
      S('head', -2, -2, 19, 24, 0, 0, p.pink);
      F('head', -1, 0, 12, 12, 4, 4, p.pink);
      S('head', -4, -4, 11, 12, 3, 3, p.pink);
      F('body', -2, 1, 4, 6, -4, -3, WHITE);
    },
  },
  {
    id: 'bear',
    name: 'Bear',
    defaultExpr: 'happy',
    pal: { brown: 0x7a4a2e, tan: 0xd9a066, nose: 0x22191f },
    primaryColor: 0x7a4a2e,
    accentColor: 0xd9a066,
    face: { mz: 4 },
    make: ({ F, S, base }, p) => {
      base({ fur: p.brown, legs: p.brown, feet: p.tan, hands: p.tan });
      F('body', -2, 1, 4, 8, 2, 2, p.tan);
      F('head', -2, 1, 10, 12, 4, 4, p.tan);
      F('head', -1, 0, 12, 12, 5, 5, p.nose);
      S('head', -4, -3, 18, 19, -2, -1, p.brown);
      S('head', -3, -3, 18, 18, -1, -1, p.tan);
    },
  },
];

export const KART_SCALE = 0.145; // ~2.5 m wide × ~3.3 m long (~7-8 karts fit across the 22 m road)

type FacePx = [number, number, number];
const mirrorX = (x: number) => -1 - x;
const mirror = (px: FacePx[]): FacePx[] => px.concat(px.map(([x, y, c]) => [mirrorX(x), y, c]));
const eyeOpen = (ey: number): FacePx[] => [
  [-3, ey + 1, WHITE],
  [-2, ey + 1, DARK],
  [-3, ey, DARK],
  [-2, ey, DARK],
];

function eyesFor(e: ExprId | 'blink', ey: number): FacePx[] {
  switch (e) {
    case 'happy':
      return mirror([
        [-4, ey, DARK],
        [-3, ey + 1, DARK],
        [-2, ey, DARK],
      ]);
    case 'surprised':
      return mirror(
        eyeOpen(ey).concat([
          [-3, ey + 3, DARK],
          [-2, ey + 3, DARK],
        ])
      );
    case 'angry':
      return mirror([
        [-3, ey, DARK],
        [-2, ey, DARK],
        [-4, ey + 3, DARK],
        [-3, ey + 3, DARK],
        [-3, ey + 2, DARK],
        [-2, ey + 2, DARK],
      ]);
    case 'sad':
      return mirror(
        eyeOpen(ey).concat([
          [-4, ey + 2, DARK],
          [-3, ey + 2, DARK],
          [-2, ey + 3, DARK],
        ])
      );
    case 'sleepy':
      return mirror([
        [-4, ey, DARK],
        [-3, ey, DARK],
        [-2, ey, DARK],
      ]);
    case 'wink':
      return eyeOpen(ey).concat([
        [1, ey, DARK],
        [2, ey + 1, DARK],
        [3, ey, DARK],
      ]);
    case 'blink':
      return mirror([
        [-3, ey, DARK],
        [-2, ey, DARK],
      ]);
    default:
      return mirror(eyeOpen(ey));
  }
}

function mouthFor(e: ExprId, my: number): FacePx[] {
  switch (e) {
    case 'happy':
      return [
        [-2, my + 1, DARK],
        [-1, my + 1, DARK],
        [0, my + 1, DARK],
        [1, my + 1, DARK],
        [-1, my, TONGUE],
        [0, my, TONGUE],
      ];
    case 'surprised':
      return [
        [-1, my, DARK],
        [0, my, DARK],
        [-1, my + 1, DARK],
        [0, my + 1, DARK],
      ];
    case 'angry':
      return [
        [-2, my + 1, DARK],
        [-1, my + 1, WHITE],
        [0, my + 1, WHITE],
        [1, my + 1, DARK],
        [-2, my, DARK],
        [-1, my, DARK],
        [0, my, DARK],
        [1, my, DARK],
      ];
    case 'sad':
      return [
        [-2, my, DARK],
        [1, my, DARK],
        [-1, my + 1, DARK],
        [0, my + 1, DARK],
      ];
    case 'wink':
      return [
        [-2, my, DARK],
        [-1, my, DARK],
        [0, my, DARK],
        [1, my + 1, DARK],
      ];
    case 'sleepy':
      return [[0, my, DARK]];
    default:
      return [
        [-2, my, DARK],
        [-1, my, DARK],
        [0, my, DARK],
        [1, my, DARK],
      ];
  }
}

function fxFor(e: ExprId, ey: number, my: number): FacePx[] {
  if (e === 'happy' || e === 'wink') {
    return mirror([
      [-4, my + 2, BLUSH],
      [-3, my + 2, BLUSH],
    ]);
  }
  if (e === 'sad') {
    return mirror([
      [-4, ey - 1, TEAR],
      [-4, ey - 2, TEAR],
    ]);
  }
  return [];
}

const HEAD_POSE: Record<ExprId, [number, number]> = {
  neutral: [0, 0],
  happy: [-0.04, -0.06],
  surprised: [-0.1, 0],
  angry: [0.1, 0],
  sad: [0.18, 0],
  sleepy: [0.12, 0.22],
  wink: [0, 0.1],
};

function buildAnimalCells(def: AnimalDef): Record<string, Map<string, number>> {
  const parts: Record<string, Map<string, number>> = {};
  const put = (p: string, x: number, y: number, z: number, c: number) => {
    if (!parts[p]) parts[p] = new Map();
    parts[p].set(`${x},${y},${z}`, c);
  };
  const F: VoxelApi['F'] = (p, x0, x1, y0, y1, z0, z1, c) => {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) put(p, x, y, z, c);
      }
    }
  };
  const E: VoxelApi['E'] = (p, x0, x1, y0, y1, z0, z1) => {
    const map = parts[p];
    if (!map) return;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) map.delete(`${x},${y},${z}`);
      }
    }
  };
  const S: VoxelApi['S'] = (p, x0, x1, y0, y1, z0, z1, c) => {
    const lr = p === 'leg' || p === 'arm';
    F(lr ? `${p}L` : p, x0, x1, y0, y1, z0, z1, c);
    F(lr ? `${p}R` : p, -1 - x1, -1 - x0, y0, y1, z0, z1, c);
  };
  const base: VoxelApi['base'] = (o) => {
    S('leg', -3, -2, 0, 3, -1, 1, o.legs);
    S('leg', -3, -2, 0, 0, -1, 2, o.feet);
    F('body', -3, 2, 4, 9, -2, 2, o.fur);
    S('arm', -5, -4, 5, 9, -1, 0, o.fur);
    S('arm', -5, -4, 5, 5, -1, 0, o.hands);
    F('head', -4, 3, 10, 17, -3, 3, o.fur);
  };
  def.make({ F, S, E, base }, def.pal);
  return parts;
}

export interface KartAnimState {
  wheelSpin: number;
  steerAngle: number; // radians, + right
  speedRatio: number; // 0..1.4
  drifting: boolean;
  boosting: boolean;
  braking: boolean;
  wallHit: boolean;
  hitIntensity?: number; // 0..1 while spinning/launched from a hit
  falling?: boolean; // true while plummeting off the track
  fallProgress?: number; // 0..1 across the fall duration
  airHeight?: number; // meters above the road surface (hop / respawn drop)
  squash?: number; // -1 (flat squash) .. +1 (vertical stretch)
  time: number;
  dt: number;
}

export interface VoxelKartRig {
  group: THREE.Group;
  animalId: string;
  update: (state: KartAnimState) => void;
  setExpression: (expr: ExprId) => void;
  dispose: () => void;
}

export function createVoxelKartRig(animalId = 'fox'): VoxelKartRig {
  const def = VOXEL_ANIMALS.find((a) => a.id === animalId) ?? VOXEL_ANIMALS[0];
  return createHeroMidPolyKart(def);
}
