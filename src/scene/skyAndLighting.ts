import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WORLD_SCALE } from './trackMath';

export type LightingMood = 'twilight' | 'daybreak' | 'starlight';

interface MoodConfig {
  label: string;
  zenithColor: number;
  midSkyColor: number;
  horizonColor: number;
  nadirColor: number;
  sunColor: number;
  sunDir: [number, number, number];
  sunSize: number;
  starIntensity: number;
  fogColor: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
  envIntensity: number;
  bloomStrength: number;
  bloomThreshold: number;
  cloudTint: number;
  crystalEmissive: number;
  waterfallGlow: number;
}

export const LIGHTING_MOODS: Record<LightingMood, MoodConfig> = {
  twilight: {
    label: 'Twilight',
    zenithColor: 0x162452,
    midSkyColor: 0x3b427d,
    horizonColor: 0xd99ab0,
    nadirColor: 0x2b3663,
    sunColor: 0xffd7b0,
    sunDir: [-0.58, 0.26, -0.77],
    sunSize: 0.052,
    starIntensity: 0.65,
    fogColor: 0x6f6899,
    fogDensity: 0.00095 / WORLD_SCALE,
    keyColor: 0xffcfa0,
    keyIntensity: 2.15,
    hemiSky: 0xc2d4ff,
    hemiGround: 0x70649e,
    hemiIntensity: 0.95,
    rimColor: 0x6ce0ff,
    rimIntensity: 0.72,
    exposure: 0.94,
    envIntensity: 0.36,
    bloomStrength: 0.16,
    bloomThreshold: 1.55,
    cloudTint: 0xdfbfd0,
    crystalEmissive: 0.62,
    waterfallGlow: 0.85,
  },
  daybreak: {
    label: 'Daybreak',
    zenithColor: 0x1653a6,
    midSkyColor: 0x459be0,
    horizonColor: 0xffd19c,
    nadirColor: 0x7cb8db,
    sunColor: 0xfff0c4,
    sunDir: [0.55, 0.36, -0.75],
    sunSize: 0.05,
    starIntensity: 0.0,
    fogColor: 0xaad3ed,
    fogDensity: 0.00084 / WORLD_SCALE,
    keyColor: 0xffebc0,
    keyIntensity: 2.35,
    hemiSky: 0xc8e4ff,
    hemiGround: 0x7898b8,
    hemiIntensity: 0.88,
    rimColor: 0x7ce8ff,
    rimIntensity: 0.52,
    exposure: 0.86,
    envIntensity: 0.4,
    bloomStrength: 0.1,
    bloomThreshold: 1.65,
    cloudTint: 0xd8e4f2,
    crystalEmissive: 0.44,
    waterfallGlow: 0.72,
  },
  starlight: {
    label: 'Starlight',
    zenithColor: 0x071026,
    midSkyColor: 0x11244d,
    horizonColor: 0x23557a,
    nadirColor: 0x0d1c36,
    sunColor: 0xcbeeff,
    sunDir: [-0.48, 0.46, -0.74],
    sunSize: 0.042,
    starIntensity: 1.0,
    fogColor: 0x173252,
    fogDensity: 0.00105 / WORLD_SCALE,
    keyColor: 0xa6d2ff,
    keyIntensity: 1.55,
    hemiSky: 0x78a0e0,
    hemiGround: 0x3b527a,
    hemiIntensity: 0.82,
    rimColor: 0x45e6ff,
    rimIntensity: 0.85,
    exposure: 1.0,
    envIntensity: 0.32,
    bloomStrength: 0.22,
    bloomThreshold: 1.45,
    cloudTint: 0x526e98,
    crystalEmissive: 0.88,
    waterfallGlow: 1.0,
  },
};

export interface SkyAndLightingRig {
  skyMesh: THREE.Mesh;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  fog: THREE.FogExp2;
  applyMood: (mood: LightingMood, renderer: THREE.WebGLRenderer) => void;
  updateShadowFocus: (focusPos: THREE.Vector3) => void;
  update: (time: number) => void;
  dispose: () => void;
}

const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uNadir;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunSize;
  uniform float uStars;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float y = d.y;

    // Multi-stop sky gradient
    vec3 col;
    if (y >= 0.0) {
      float tMid = smoothstep(0.0, 0.28, y);
      float tZen = smoothstep(0.22, 0.88, y);
      col = mix(uHorizon, uMid, tMid);
      col = mix(col, uZenith, tZen);
    } else {
      float tNad = smoothstep(0.0, -0.45, y);
      col = mix(uHorizon, uNadir, tNad);
    }

    // Subtle atmospheric horizon glow halo around the sun azimuth
    vec3 sd = normalize(uSunDir);
    float sunDot = max(0.0, dot(d, sd));
    float halo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 64.0) * 0.35;
    col += uSunColor * halo;

    // Crisp voxel-pixelated sun/moon disc for stylistic cohesion
    vec3 qDir = floor(d * 95.0) / 95.0;
    float discDist = length(normalize(qDir) - sd);
    float disc = 1.0 - smoothstep(uSunSize * 0.88, uSunSize * 1.02, discDist);
    col = mix(col, uSunColor * 1.35, disc);

    // Subtle voxel stars in upper sky (twilight & starlight)
    if (uStars > 0.01 && y > 0.04) {
      vec3 cell = floor(d * 180.0);
      float rnd = hash31(cell);
      if (rnd > 0.992) {
        float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + rnd * 120.0);
        float horizonFade = smoothstep(0.04, 0.35, y);
        col += vec3(0.88, 0.94, 1.0) * uStars * horizonFade * twinkle * 0.85;
      }
    }

    // Gentle aurora ribbon hint at high night elevation
    if (uStars > 0.8 && y > 0.08 && y < 0.55) {
      float wave = sin(d.x * 5.0 + uTime * 0.12) * 0.12 + sin(d.z * 7.0 - uTime * 0.08) * 0.08;
      float band = smoothstep(0.18, 0.0, abs(y - 0.30 + wave));
      col += mix(vec3(0.06, 0.65, 0.72), vec3(0.45, 0.25, 0.82), 0.5 + 0.5 * sin(d.x * 3.0)) * band * 0.22;
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyAndLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  initialMood: LightingMood
): SkyAndLightingRig {
  const m = LIGHTING_MOODS[initialMood];

  // Zero-dependency procedural studio environment map for glossy clearcoat, chrome, and rims
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = m.envIntensity;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const skyGeo = new THREE.SphereGeometry(2800, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(m.zenithColor) },
      uMid: { value: new THREE.Color(m.midSkyColor) },
      uHorizon: { value: new THREE.Color(m.horizonColor) },
      uNadir: { value: new THREE.Color(m.nadirColor) },
      uSunColor: { value: new THREE.Color(m.sunColor) },
      uSunDir: { value: new THREE.Vector3(...m.sunDir).normalize() },
      uSunSize: { value: m.sunSize },
      uStars: { value: m.starIntensity },
      uTime: { value: 0 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SkyDome';
  scene.add(skyMesh);

  const fog = new THREE.FogExp2(m.fogColor, m.fogDensity);
  scene.fog = fog;
  scene.background = new THREE.Color(m.fogColor);

  // Warm/cool 3-point sky lighting rig
  const hemiLight = new THREE.HemisphereLight(m.hemiSky, m.hemiGround, m.hemiIntensity);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(m.keyColor, m.keyIntensity);
  const sunDirVec = new THREE.Vector3(...m.sunDir).normalize();
  const shadowFocus = new THREE.Vector3(0, 0, 0);
  const shadowDist = 140;
  keyLight.position.copy(sunDirVec).multiplyScalar(shadowDist);
  keyLight.target.position.copy(shadowFocus);
  scene.add(keyLight.target);

  // Tight orthographic shadow frustum that tracks the player kart for razor-sharp, high-FPS shadows
  keyLight.castShadow = !isSoftwareGl;
  if (keyLight.castShadow) {
    const frustumHalf = 46;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -frustumHalf;
    keyLight.shadow.camera.right = frustumHalf;
    keyLight.shadow.camera.top = frustumHalf;
    keyLight.shadow.camera.bottom = -frustumHalf;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 360;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.035;
    keyLight.shadow.radius = 2.5;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(m.rimColor, m.rimIntensity);
  rimLight.position.set(-m.sunDir[0] * 360, 140, -m.sunDir[2] * 360);
  scene.add(rimLight);

  const _sunOffset = new THREE.Vector3();

  const updateShadowFocus = (focusPos: THREE.Vector3) => {
    shadowFocus.copy(focusPos);
    keyLight.target.position.copy(shadowFocus);
    _sunOffset.copy(sunDirVec).multiplyScalar(shadowDist);
    // Keep elevated sun angle so shadows fall naturally down across the track
    if (_sunOffset.y < 52) _sunOffset.y = 52;
    keyLight.position.copy(shadowFocus).add(_sunOffset);
  };

  const applyMood = (mood: LightingMood, r: THREE.WebGLRenderer) => {
    const cfg = LIGHTING_MOODS[mood];
    skyMat.uniforms.uZenith.value.setHex(cfg.zenithColor);
    skyMat.uniforms.uMid.value.setHex(cfg.midSkyColor);
    skyMat.uniforms.uHorizon.value.setHex(cfg.horizonColor);
    skyMat.uniforms.uNadir.value.setHex(cfg.nadirColor);
    skyMat.uniforms.uSunColor.value.setHex(cfg.sunColor);
    skyMat.uniforms.uSunDir.value.set(...cfg.sunDir).normalize();
    skyMat.uniforms.uSunSize.value = cfg.sunSize;
    skyMat.uniforms.uStars.value = cfg.starIntensity;

    fog.color.setHex(cfg.fogColor);
    fog.density = cfg.fogDensity;
    scene.background = new THREE.Color(cfg.fogColor);

    sunDirVec.set(...cfg.sunDir).normalize();
    keyLight.color.setHex(cfg.keyColor);
    keyLight.intensity = cfg.keyIntensity;
    updateShadowFocus(shadowFocus);

    hemiLight.color.setHex(cfg.hemiSky);
    hemiLight.groundColor.setHex(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    rimLight.color.setHex(cfg.rimColor);
    rimLight.intensity = cfg.rimIntensity;
    rimLight.position.set(-cfg.sunDir[0] * 360, 140, -cfg.sunDir[2] * 360);

    scene.environmentIntensity = cfg.envIntensity;
    r.toneMappingExposure = cfg.exposure;
  };

  applyMood(initialMood, renderer);

  return {
    skyMesh,
    keyLight,
    hemiLight,
    rimLight,
    fog,
    applyMood,
    updateShadowFocus,
    update: (time: number) => {
      skyMat.uniforms.uTime.value = time;
    },
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
      envRT.dispose();
      if (scene.environment === envRT.texture) {
        scene.environment = null;
      }
    },
  };
}
