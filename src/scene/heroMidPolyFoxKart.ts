import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ExprId, KART_SCALE, KartAnimState, VoxelKartRig } from './voxelCharacters';

/**
 * Generates a procedural vulcanized rubber tire tread texture (bump + subtle roughness feel)
 * so spinning slicks catch light realistically across the rounded tread crown.
 */
function createTireTreadTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(0, 0, w, h);

  // Subtle dual circumferential rain grooves
  ctx.fillStyle = '#27272a';
  ctx.fillRect(w * 0.28, 0, 7, h);
  ctx.fillRect(w * 0.72 - 7, 0, 7, h);

  // Angled shoulder sipes repeating around the circumference
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 4;
  for (let y = -16; y < h + 16; y += 22) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(w * 0.26, y + 10);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w - 8, y);
    ctx.lineTo(w * 0.74, y + 10);
    ctx.stroke();

    // Subtle chevron center grip
    ctx.beginPath();
    ctx.moveTo(w * 0.36, y + 8);
    ctx.lineTo(w * 0.5, y);
    ctx.lineTo(w * 0.64, y + 8);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.needsUpdate = true;
  return tex;
}

interface EnergySpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

/**
 * Stylized mid-poly production-quality vertical-slice hero kart + Fox driver.
 * Preserves the exact footprint, wheel positions, forward (+Z) axis, and KART_SCALE
 * of the voxel karts so physics, camera, shield dome, and VFX align seamlessly.
 */
export function createHeroMidPolyFoxKart(): VoxelKartRig {
  const group = new THREE.Group();
  group.name = 'MidPolyHeroKart_fox';

  const inner = new THREE.Group();
  inner.scale.setScalar(KART_SCALE);
  group.add(inner);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const setShadows = (mesh: THREE.Mesh, cast = true, receive = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  };

  // --- Shared PBR Material Palette (deliberate roughness & metalness contrast) ---
  const paintOrangeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xff6218,
      metalness: 0.24,
      roughness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.85,
    })
  );
  const paintCreamMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff5e6,
      metalness: 0.08,
      roughness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.72,
    })
  );
  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2330,
      metalness: 0.22,
      roughness: 0.64,
      envMapIntensity: 0.7,
    })
  );
  const alcantaraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262934,
      metalness: 0.04,
      roughness: 0.9,
      envMapIntensity: 0.35,
    })
  );
  const brushedMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdce3ed,
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.05,
    })
  );
  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4354,
      metalness: 0.8,
      roughness: 0.32,
      envMapIntensity: 0.82,
    })
  );
  const goldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5b838,
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.1,
    })
  );
  const caliperRedMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      metalness: 0.3,
      roughness: 0.34,
      clearcoat: 0.75,
      clearcoatRoughness: 0.15,
    })
  );
  const treadTex = trackTex(createTireTreadTexture());
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1e26,
      metalness: 0.04,
      roughness: 0.88,
      bumpMap: treadTex,
      bumpScale: 0.18,
      envMapIntensity: 0.45,
    })
  );
  const glassVisorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.1,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      envMapIntensity: 1.5,
    })
  );
  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffbe6,
      emissive: 0xffe699,
      emissiveIntensity: 2.3,
      roughness: 0.15,
    })
  );
  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xff2222,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  const exhaustGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38e8ff,
      emissive: 0x38e8ff,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    })
  );
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Driver character materials (softer satin fur contrasting glossy kart clearcoat)
  const furOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf46820,
      metalness: 0.0,
      roughness: 0.72,
      envMapIntensity: 0.55,
    })
  );
  const furCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff2e0,
      metalness: 0.0,
      roughness: 0.76,
      envMapIntensity: 0.5,
    })
  );
  const furDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2f2328,
      metalness: 0.05,
      roughness: 0.68,
      envMapIntensity: 0.55,
    })
  );
  const noseGlossMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x161318,
      metalness: 0.08,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
    })
  );
  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff8a9d,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.68,
    })
  );
  const strapLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3422,
      roughness: 0.62,
      metalness: 0.05,
    })
  );
  const scarfRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const innerEarPinkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6b89e,
      roughness: 0.82,
      metalness: 0.0,
    })
  );

  // Soft radial contact shadow decal beneath kart (reinforces groundedness close-up & on software GL)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(64, 64, 14, 64, 64, 60);
    grad.addColorStop(0, 'rgba(6, 10, 24, 0.56)');
    grad.addColorStop(0.55, 'rgba(6, 10, 24, 0.28)');
    grad.addColorStop(1, 'rgba(6, 10, 24, 0.0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
  }
  const shadowTex = trackTex(new THREE.CanvasTexture(shadowCanvas));
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(29, 36));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
  );
  const blobShadow = new THREE.Mesh(shadowGeo, shadowMat);
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.set(0, 0.08, 0.4);
  blobShadow.name = 'KartContactShadow';
  inner.add(blobShadow);

  // =========================================================================
  // 1. SCULPTED MID-POLY KART BODY
  // =========================================================================
  const car = new THREE.Group();
  car.name = 'HeroKartChassis';
  inner.add(car);

  // Underbody flat floor pan (carbon splitter + diffuser base)
  const floorPanGeo = trackGeo(new RoundedBoxGeometry(15.2, 1.0, 22.8, 3, 0.35));
  const floorPan = setShadows(new THREE.Mesh(floorPanGeo, carbonMat));
  floorPan.position.set(0, 1.35, 0.8);
  car.add(floorPan);

  // Front sculpted aero splitter lip
  const splitterGeo = trackGeo(new RoundedBoxGeometry(16.6, 0.55, 3.8, 3, 0.22));
  const splitter = setShadows(new THREE.Mesh(splitterGeo, carbonMat));
  splitter.position.set(0, 1.15, 11.9);
  car.add(splitter);

  // Gold front splitter accent bar
  const splitterTrimGeo = trackGeo(new RoundedBoxGeometry(15.4, 0.26, 0.65, 2, 0.1));
  const splitterTrim = new THREE.Mesh(splitterTrimGeo, goldMat);
  splitterTrim.position.set(0, 1.32, 13.55);
  car.add(splitterTrim);

  // Sculpted sloped nose cone (extruded aerodynamic side profile centered on X)
  const noseShape = new THREE.Shape();
  noseShape.moveTo(4.0, 1.7);
  noseShape.lineTo(13.2, 1.7);
  noseShape.quadraticCurveTo(13.7, 2.8, 12.6, 3.8);
  noseShape.quadraticCurveTo(10.0, 5.4, 4.4, 6.2);
  noseShape.lineTo(4.0, 6.2);
  noseShape.closePath();
  const noseGeo = trackGeo(
    new THREE.ExtrudeGeometry(noseShape, {
      depth: 10.6,
      bevelEnabled: true,
      bevelThickness: 0.7,
      bevelSize: 0.6,
      bevelSegments: 4,
      curveSegments: 14,
    })
  );
  // Extrude runs along +Z; rotate so shape X maps to world +Z, shape Y stays +Y, centered on X
  noseGeo.translate(0, 0, -5.3);
  noseGeo.rotateY(-Math.PI / 2);
  const noseMesh = setShadows(new THREE.Mesh(noseGeo, paintOrangeMat));
  car.add(noseMesh);

  // Center pearl-cream racing hood stripe conforming smoothly to nose slope
  const hoodStripeShape = new THREE.Shape();
  hoodStripeShape.moveTo(4.4, 5.95);
  hoodStripeShape.quadraticCurveTo(9.8, 5.42, 12.45, 3.92);
  hoodStripeShape.lineTo(12.25, 3.45);
  hoodStripeShape.quadraticCurveTo(9.6, 4.95, 4.4, 5.45);
  hoodStripeShape.closePath();
  const hoodStripeGeo = trackGeo(
    new THREE.ExtrudeGeometry(hoodStripeShape, {
      depth: 3.4,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 2,
      curveSegments: 12,
    })
  );
  hoodStripeGeo.translate(0, 0, -1.7);
  hoodStripeGeo.rotateY(-Math.PI / 2);
  const hoodStripe = setShadows(new THREE.Mesh(hoodStripeGeo, paintCreamMat));
  hoodStripe.position.y = 0.28;
  car.add(hoodStripe);

  // Thin gold hood crest badge / number medallion
  const crestGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.25, 0.22, 16));
  const crest = new THREE.Mesh(crestGeo, goldMat);
  crest.position.set(0, 5.72, 8.95);
  crest.rotation.x = 0.34;
  car.add(crest);
  const crestInnerGeo = trackGeo(new THREE.CylinderGeometry(0.82, 0.82, 0.25, 16));
  const crestInner = new THREE.Mesh(crestInnerGeo, carbonMat);
  crestInner.position.set(0, 5.74, 8.96);
  crestInner.rotation.x = 0.34;
  car.add(crestInner);

  // Front radiator grille recess
  const grilleGeo = trackGeo(new RoundedBoxGeometry(7.8, 1.35, 1.1, 2, 0.25));
  const grille = new THREE.Mesh(grilleGeo, carbonMat);
  grille.position.set(0, 2.55, 13.05);
  car.add(grille);

  // Sculpted tinted aero windscreen cowl above nose
  const visorGeo = trackGeo(
    new THREE.CylinderGeometry(4.6, 5.1, 2.2, 18, 1, true, -Math.PI * 0.34, Math.PI * 0.68)
  );
  const visor = new THREE.Mesh(visorGeo, glassVisorMat);
  visor.position.set(0, 6.75, 2.3);
  visor.rotation.x = -0.52;
  car.add(visor);
  // Thin visor frame rim
  const visorRimGeo = trackGeo(new THREE.TorusGeometry(4.62, 0.16, 8, 20, Math.PI * 0.68));
  const visorRim = new THREE.Mesh(visorRimGeo, brushedMetalMat);
  visorRim.position.set(0, 7.62, 2.85);
  visorRim.rotation.x = Math.PI / 2 - 0.52;
  visorRim.rotation.z = Math.PI * 0.16;
  car.add(visorRim);

  // Aerodynamic sculpted left/right sidepods & intake vents
  const podProfile = new THREE.Shape();
  podProfile.moveTo(-4.8, 1.7);
  podProfile.lineTo(5.6, 1.7);
  podProfile.quadraticCurveTo(6.4, 2.8, 5.4, 4.1);
  podProfile.lineTo(-2.5, 4.55);
  podProfile.quadraticCurveTo(-5.2, 4.35, -5.8, 3.0);
  podProfile.closePath();
  const sidePodGeo = trackGeo(
    new THREE.ExtrudeGeometry(podProfile, {
      depth: 2.35,
      bevelEnabled: true,
      bevelThickness: 0.48,
      bevelSize: 0.38,
      bevelSegments: 3,
      curveSegments: 10,
    })
  );
  sidePodGeo.translate(0, 0, -1.175);
  sidePodGeo.rotateY(-Math.PI / 2);

  const podTrimGeo = trackGeo(new RoundedBoxGeometry(0.45, 0.55, 8.2, 2, 0.18));
  const intakeGeo = trackGeo(new RoundedBoxGeometry(1.9, 1.4, 1.0, 2, 0.25));
  const fenderGeo = trackGeo(new THREE.TorusGeometry(3.25, 0.62, 8, 16, Math.PI * 0.92));

  [-1, 1].forEach((side) => {
    const pod = setShadows(new THREE.Mesh(sidePodGeo, paintOrangeMat));
    pod.position.set(side * 6.95, 0, 1.4);
    car.add(pod);

    const trim = setShadows(new THREE.Mesh(podTrimGeo, paintCreamMat));
    trim.position.set(side * 8.48, 3.15, 1.6);
    car.add(trim);

    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 7.15, 3.05, 7.05);
    car.add(intake);

    // Sculpted rear wheel-arch flare
    const rearFender = setShadows(new THREE.Mesh(fenderGeo, paintOrangeMat));
    rearFender.position.set(side * 8.5, 2.75, -5.0);
    rearFender.rotation.y = Math.PI / 2;
    rearFender.rotation.z = 0.12;
    car.add(rearFender);
  });

  // Sculpted rear engine deck cowling behind driver
  const rearDeckGeo = trackGeo(new RoundedBoxGeometry(14.6, 3.1, 6.2, 4, 0.85));
  const rearDeck = setShadows(new THREE.Mesh(rearDeckGeo, paintOrangeMat));
  rearDeck.position.set(0, 3.25, -7.2);
  car.add(rearDeck);

  const rearDeckStripeGeo = trackGeo(new RoundedBoxGeometry(3.8, 0.55, 6.3, 3, 0.2));
  const rearDeckStripe = setShadows(new THREE.Mesh(rearDeckStripeGeo, paintCreamMat));
  rearDeckStripe.position.set(0, 4.78, -7.2);
  car.add(rearDeckStripe);

  // Rear diffuser with sculpted vertical aero strakes
  const diffuserGeo = trackGeo(new RoundedBoxGeometry(12.8, 1.25, 2.1, 2, 0.25));
  const diffuser = setShadows(new THREE.Mesh(diffuserGeo, carbonMat));
  diffuser.position.set(0, 1.6, -10.35);
  car.add(diffuser);
  const finGeo = trackGeo(new RoundedBoxGeometry(0.32, 1.05, 1.85, 2, 0.08));
  [-4.2, -2.1, 0, 2.1, 4.2].forEach((fx) => {
    const fin = new THREE.Mesh(finGeo, gunmetalMat);
    fin.position.set(fx, 1.5, -10.6);
    car.add(fin);
  });

  // Continuous sculpted rear LED taillight bar
  const tailBarFrameGeo = trackGeo(new RoundedBoxGeometry(13.8, 1.2, 0.8, 2, 0.28));
  const tailBarFrame = new THREE.Mesh(tailBarFrameGeo, carbonMat);
  tailBarFrame.position.set(0, 3.7, -10.25);
  car.add(tailBarFrame);
  const tailLedGeo = trackGeo(new RoundedBoxGeometry(12.2, 0.58, 0.45, 2, 0.16));
  const tailLed = new THREE.Mesh(tailLedGeo, taillightMat);
  tailLed.position.set(0, 3.7, -10.58);
  car.add(tailLed);

  // Sculpted twin headlight pods with chrome angel-eye bezels on front nose
  const hlPodGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.32, 1.35, 16));
  const hlBezelGeo = trackGeo(new THREE.TorusGeometry(1.06, 0.16, 10, 20));
  const hlLensGeo = trackGeo(new THREE.SphereGeometry(0.95, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
  [-4.65, 4.65].forEach((lx) => {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(lx, 4.05, 11.45);
    hlGroup.rotation.x = Math.PI / 2 - 0.16;
    const pod = setShadows(new THREE.Mesh(hlPodGeo, gunmetalMat));
    const bezel = new THREE.Mesh(hlBezelGeo, brushedMetalMat);
    bezel.position.y = 0.62;
    bezel.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(hlLensGeo, headlightMat);
    lens.position.y = 0.25;
    hlGroup.add(pod, bezel, lens);
    car.add(hlGroup);
  });

  // Mini sculpted twin-cylinder valve cover behind seat
  const engineBlockGeo = trackGeo(new RoundedBoxGeometry(6.8, 1.8, 4.4, 3, 0.35));
  const engineBlock = setShadows(new THREE.Mesh(engineBlockGeo, gunmetalMat));
  engineBlock.position.set(0, 5.15, -6.4);
  car.add(engineBlock);
  const finCapGeo = trackGeo(new RoundedBoxGeometry(5.6, 0.32, 0.45, 2, 0.1));
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finCapGeo, brushedMetalMat);
    fin.position.set(0, 6.12, -5.0 - i * 0.9);
    car.add(fin);
  }

  // Twin curved brushed-titanium exhaust pipes with plasma cores & animated flame cones
  const exhaustFlames: THREE.Mesh[] = [];
  const exhaustFlameCores: THREE.Mesh[] = [];
  const flameOuterGeo = trackGeo(new THREE.ConeGeometry(1.15, 7.6, 12, 1, true));
  flameOuterGeo.rotateX(-Math.PI / 2);
  flameOuterGeo.translate(0, 0, -3.8);
  const flameCoreGeo = trackGeo(new THREE.ConeGeometry(0.62, 5.2, 10, 1, true));
  flameCoreGeo.rotateX(-Math.PI / 2);
  flameCoreGeo.translate(0, 0, -2.6);

  [-3.8, 3.8].forEach((ex) => {
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex * 0.72, 4.4, -7.8),
      new THREE.Vector3(ex * 0.96, 4.5, -10.2),
      new THREE.Vector3(ex, 5.35, -12.6),
    ]);
    const pipeGeo = trackGeo(new THREE.TubeGeometry(pipeCurve, 14, 0.92, 12, false));
    const pipe = setShadows(new THREE.Mesh(pipeGeo, brushedMetalMat));
    car.add(pipe);

    // Flared titanium nozzle collar
    const collarGeo = trackGeo(new THREE.CylinderGeometry(1.12, 0.96, 1.35, 16, 1, false));
    const collar = setShadows(new THREE.Mesh(collarGeo, gunmetalMat));
    collar.position.set(ex, 5.35, -12.55);
    collar.rotation.x = Math.PI / 2 + 0.3;
    car.add(collar);

    // Glowing inner plasma core ring
    const coreGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.84, 0.35, 14));
    const core = new THREE.Mesh(coreGeo, exhaustGlowMat);
    core.position.set(ex, 5.48, -13.1);
    core.rotation.x = Math.PI / 2 + 0.3;
    car.add(core);

    // Animated turbo jet cone
    const flame = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    flame.position.set(ex, 5.5, -13.25);
    flame.rotation.x = 0.25;
    flame.visible = false;
    car.add(flame);
    exhaustFlames.push(flame);

    const flameInner = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    flameInner.position.set(ex, 5.5, -13.25);
    flameInner.rotation.x = 0.25;
    flameInner.visible = false;
    car.add(flameInner);
    exhaustFlameCores.push(flameInner);
  });

  // Sculpted Rear Racing Wing (airfoil profile + swept aluminum pylons + endplates)
  const wingGroup = new THREE.Group();
  wingGroup.position.set(0, 0, -9.2);
  car.add(wingGroup);

  const pylonGeo = trackGeo(new RoundedBoxGeometry(0.55, 5.6, 2.1, 2, 0.16));
  [-4.4, 4.4].forEach((px) => {
    const pylon = setShadows(new THREE.Mesh(pylonGeo, gunmetalMat));
    pylon.position.set(px, 6.7, 0.35);
    pylon.rotation.x = -0.28;
    wingGroup.add(pylon);
  });

  // Cambered airfoil blade extruded across X
  const foilShape = new THREE.Shape();
  foilShape.moveTo(-2.2, 0.25);
  foilShape.quadraticCurveTo(0.2, 0.85, 2.3, -0.3);
  foilShape.quadraticCurveTo(0.4, -0.2, -2.2, 0.25);
  const foilGeo = trackGeo(
    new THREE.ExtrudeGeometry(foilShape, {
      depth: 16.4,
      bevelEnabled: true,
      bevelThickness: 0.2,
      bevelSize: 0.16,
      bevelSegments: 2,
    })
  );
  foilGeo.translate(0, 0, -8.2);
  foilGeo.rotateY(-Math.PI / 2);
  const foilMesh = setShadows(new THREE.Mesh(foilGeo, paintOrangeMat));
  foilMesh.position.set(0, 9.55, -0.45);
  wingGroup.add(foilMesh);

  // Cream racing accent strip along top of wing
  const wingStripeGeo = trackGeo(new RoundedBoxGeometry(16.6, 0.22, 1.35, 2, 0.06));
  const wingStripe = new THREE.Mesh(wingStripeGeo, paintCreamMat);
  wingStripe.position.set(0, 9.95, 0.1);
  wingStripe.rotation.x = -0.14;
  wingGroup.add(wingStripe);

  // Angled wing endplates with gold edge trim
  const endplateGeo = trackGeo(new RoundedBoxGeometry(0.48, 3.1, 5.2, 2, 0.14));
  const endplateTrimGeo = trackGeo(new RoundedBoxGeometry(0.56, 0.45, 5.1, 2, 0.1));
  [-8.55, 8.55].forEach((ex) => {
    const ep = setShadows(new THREE.Mesh(endplateGeo, paintCreamMat));
    ep.position.set(ex, 9.55, -0.5);
    wingGroup.add(ep);

    const trim = new THREE.Mesh(endplateTrimGeo, goldMat);
    trim.position.set(ex, 10.9, -0.5);
    wingGroup.add(trim);
  });

  // Bolstered Racing Bucket Seat & Tubular Chrome Roll Hoop
  const seatBaseGeo = trackGeo(new RoundedBoxGeometry(7.8, 1.4, 6.2, 3, 0.45));
  const seatBase = setShadows(new THREE.Mesh(seatBaseGeo, alcantaraMat));
  seatBase.position.set(0, 2.35, -0.8);
  car.add(seatBase);

  const seatBackGeo = trackGeo(new RoundedBoxGeometry(7.4, 7.6, 1.8, 3, 0.55));
  const seatBack = setShadows(new THREE.Mesh(seatBackGeo, alcantaraMat));
  seatBack.position.set(0, 5.8, -3.5);
  seatBack.rotation.x = -0.18;
  car.add(seatBack);

  const bolsterGeo = trackGeo(new RoundedBoxGeometry(1.4, 5.8, 2.6, 3, 0.45));
  [-3.85, 3.85].forEach((bx) => {
    const bolster = setShadows(new THREE.Mesh(bolsterGeo, paintOrangeMat));
    bolster.position.set(bx, 5.2, -2.5);
    bolster.rotation.x = -0.14;
    car.add(bolster);
  });

  // Curved chrome roll hoop behind driver
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.2, 4.4, -4.3),
    new THREE.Vector3(-3.6, 9.8, -4.8),
    new THREE.Vector3(0, 11.1, -5.0),
    new THREE.Vector3(3.6, 9.8, -4.8),
    new THREE.Vector3(4.2, 4.4, -4.3),
  ]);
  const hoopGeo = trackGeo(new THREE.TubeGeometry(hoopCurve, 22, 0.48, 10, false));
  const hoop = setShadows(new THREE.Mesh(hoopGeo, brushedMetalMat));
  car.add(hoop);

  // Suspension wishbone arms connecting chassis to all 4 wheels
  const armGeo = trackGeo(new RoundedBoxGeometry(4.6, 0.48, 0.72, 2, 0.14));
  (
    [
      [-6.8, -5.0, 2.1],
      [6.8, -5.0, 2.1],
      [-6.8, 9.0, 2.05],
      [6.8, 9.0, 2.05],
      [-6.8, 9.0, 3.05],
      [6.8, 9.0, 3.05],
    ] as const
  ).forEach(([ax, az, ay]) => {
    const arm = setShadows(new THREE.Mesh(armGeo, gunmetalMat));
    arm.position.set(ax, ay, az);
    car.add(arm);
  });

  // --- Multi-Part Wheels (Lathe rounded slick tires, spoked rims, calipers, gold lock nuts) ---
  const spinGroups: THREE.Group[] = [];
  const steerGroups: THREE.Group[] = [];

  // Lathe profile revolved around Y axis, then rotated so axle runs along X
  const buildTireGeo = (radius: number, halfWidth: number) => {
    const pts = [
      new THREE.Vector2(radius * 0.52, -halfWidth),
      new THREE.Vector2(radius * 0.86, -halfWidth),
      new THREE.Vector2(radius, -halfWidth * 0.72),
      new THREE.Vector2(radius * 1.02, 0),
      new THREE.Vector2(radius, halfWidth * 0.72),
      new THREE.Vector2(radius * 0.86, halfWidth),
      new THREE.Vector2(radius * 0.52, halfWidth),
      new THREE.Vector2(radius * 0.52, -halfWidth),
    ];
    const g = new THREE.LatheGeometry(pts, 24);
    g.rotateZ(Math.PI / 2);
    return trackGeo(g);
  };

  const rearTireGeo = buildTireGeo(2.65, 1.45);
  const frontTireGeo = buildTireGeo(2.42, 1.15);
  const barrelGeo = trackGeo(new THREE.CylinderGeometry(1.42, 1.42, 1.9, 18));
  barrelGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new RoundedBoxGeometry(0.32, 2.65, 0.42, 2, 0.08));
  const rimLipGeo = trackGeo(new THREE.TorusGeometry(1.45, 0.16, 8, 20));
  rimLipGeo.rotateY(Math.PI / 2);
  const lockNutGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.52, 0.55, 6));
  lockNutGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackGeo(new RoundedBoxGeometry(0.65, 1.4, 0.95, 2, 0.15));

  (
    [
      [-9.1, -5, true],
      [9.1, -5, true],
      [-9.0, 9, false],
      [9.0, 9, false],
    ] as const
  ).forEach(([x, z, isRear]) => {
    const side = x < 0 ? -1 : 1;
    const radius = isRear ? 2.65 : 2.42;
    const steerG = new THREE.Group();
    steerG.position.set(x, radius, z);
    const spinG = new THREE.Group();
    steerG.add(spinG);

    const tire = setShadows(new THREE.Mesh(isRear ? rearTireGeo : frontTireGeo, tireMat));
    spinG.add(tire);

    const barrel = setShadows(new THREE.Mesh(barrelGeo, gunmetalMat));
    barrel.scale.set(isRear ? 1.1 : 0.9, isRear ? 1.05 : 0.94, isRear ? 1.05 : 0.94);
    spinG.add(barrel);

    // Outer metallic rim lip
    const rimFaceX = side * (isRear ? 1.12 : 0.88);
    const rimLip = new THREE.Mesh(rimLipGeo, brushedMetalMat);
    rimLip.position.x = rimFaceX;
    rimLip.scale.setScalar(isRear ? 1.04 : 0.94);
    spinG.add(rimLip);

    // 5-spoke star alloy wheel
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, brushedMetalMat);
      spoke.position.x = rimFaceX - side * 0.12;
      spoke.scale.set(1, isRear ? 0.56 : 0.5, 1);
      spoke.rotation.x = (s / 5) * Math.PI * 2;
      spoke.position.y = Math.cos(spoke.rotation.x) * (isRear ? 0.65 : 0.58);
      spoke.position.z = -Math.sin(spoke.rotation.x) * (isRear ? 0.65 : 0.58);
      spinG.add(spoke);
    }

    // Gold anodized center lock nut
    const lockNut = new THREE.Mesh(lockNutGeo, goldMat);
    lockNut.position.x = rimFaceX + side * 0.08;
    spinG.add(lockNut);

    // Stationary red racing brake caliper tucked inside wheel
    const caliper = new THREE.Mesh(caliperGeo, caliperRedMat);
    caliper.position.set(-side * 0.4, 0.35, -0.75);
    steerG.add(caliper);

    car.add(steerG);
    spinGroups.push(spinG);
    if (!isRear) steerGroups.push(steerG);
  });

  // Sculpted Round Racing Steering Wheel + Column
  const colShaftGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.52, 4.2, 10));
  const colShaft = new THREE.Mesh(colShaftGeo, gunmetalMat);
  colShaft.position.set(0, 6.2, 6.1);
  colShaft.rotation.x = -0.92;
  car.add(colShaft);

  const steeringMount = new THREE.Group();
  steeringMount.position.set(0, 7.65, 4.4);
  steeringMount.rotation.x = -0.58;
  car.add(steeringMount);

  const steeringWheel = new THREE.Group();
  steeringMount.add(steeringWheel);
  const swRimGeo = trackGeo(new THREE.TorusGeometry(2.55, 0.34, 10, 22));
  const swRim = setShadows(new THREE.Mesh(swRimGeo, carbonMat));
  steeringWheel.add(swRim);
  // Top-center orange racing marker band on wheel
  const swMarkerGeo = trackGeo(new THREE.TorusGeometry(2.55, 0.37, 8, 8, 0.36));
  const swMarker = new THREE.Mesh(swMarkerGeo, paintOrangeMat);
  swMarker.rotation.z = Math.PI / 2 - 0.18;
  steeringWheel.add(swMarker);
  const swSpokeGeo = trackGeo(new RoundedBoxGeometry(4.6, 0.42, 0.3, 2, 0.1));
  steeringWheel.add(new THREE.Mesh(swSpokeGeo, brushedMetalMat));
  const swVertSpokeGeo = trackGeo(new RoundedBoxGeometry(0.5, 2.3, 0.3, 2, 0.1));
  const swVertSpoke = new THREE.Mesh(swVertSpokeGeo, brushedMetalMat);
  swVertSpoke.position.y = -1.25;
  steeringWheel.add(swVertSpoke);
  const swHubGeo = trackGeo(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 14));
  swHubGeo.rotateX(Math.PI / 2);
  steeringWheel.add(new THREE.Mesh(swHubGeo, goldMat));

  // =========================================================================
  // 2. STYLIZED MID-POLY FOX DRIVER
  // =========================================================================
  const driverRoot = new THREE.Group();
  driverRoot.name = 'MidPolyFoxDriver';
  driverRoot.position.set(0, 2.6, -0.2);
  inner.add(driverRoot);

  // Torso (rounded pill-shaped upper body leaning slightly forward)
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 2.0, -0.1);
  driverRoot.add(bodyGroup);

  const torsoGeo = trackGeo(new THREE.CapsuleGeometry(2.85, 3.0, 10, 18));
  const torso = setShadows(new THREE.Mesh(torsoGeo, furOrangeMat));
  torso.position.set(0, 2.8, 0);
  torso.scale.set(1.06, 0.96, 0.92);
  bodyGroup.add(torso);

  // Cream chest bib / racing jersey front
  const chestGeo = trackGeo(new THREE.SphereGeometry(2.35, 16, 12));
  const chest = setShadows(new THREE.Mesh(chestGeo, furCreamMat));
  chest.position.set(0, 2.8, 1.3);
  chest.scale.set(0.88, 1.12, 0.62);
  bodyGroup.add(chest);

  // Neck scarf collar + animated flowing tail ribbon behind driver
  const scarfCollarGeo = trackGeo(new THREE.TorusGeometry(2.25, 0.62, 10, 18));
  const scarfCollar = setShadows(new THREE.Mesh(scarfCollarGeo, scarfRedMat));
  scarfCollar.position.set(0, 5.55, 0.05);
  scarfCollar.rotation.x = Math.PI / 2 + 0.1;
  bodyGroup.add(scarfCollar);

  const scarfSegments: THREE.Mesh[] = [];
  const scarfSegGeo = trackGeo(new RoundedBoxGeometry(1.75, 0.34, 1.9, 2, 0.14));
  let scarfParent: THREE.Object3D = bodyGroup;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(scarfSegGeo, i % 2 === 0 ? scarfRedMat : paintCreamMat);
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

  // Fluffy curved mid-poly Fox tail peeking over seat back
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.6, -2.2),
    new THREE.Vector3(0, 1.4, -4.8),
    new THREE.Vector3(0, 3.8, -6.2),
    new THREE.Vector3(0, 5.5, -5.8),
  ]);
  const tailBaseGeo = trackGeo(new THREE.TubeGeometry(tailCurve, 14, 1.45, 10, false));
  const tailMesh = setShadows(new THREE.Mesh(tailBaseGeo, furOrangeMat));
  tailMesh.scale.set(0.95, 1, 1);
  bodyGroup.add(tailMesh);
  const tailTipGeo = trackGeo(new THREE.SphereGeometry(1.55, 12, 10));
  const tailTip = setShadows(new THREE.Mesh(tailTipGeo, furCreamMat));
  tailTip.position.set(0, 5.6, -5.8);
  tailTip.scale.set(0.9, 1.35, 0.95);
  bodyGroup.add(tailTip);

  // Seated arms reaching cleanly to the steering wheel with racing gloves
  const driverArmGeo = trackGeo(new THREE.CapsuleGeometry(0.95, 3.2, 8, 12));
  const gloveGeo = trackGeo(new THREE.SphereGeometry(1.18, 12, 10));
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-2.95, 4.4, 0.25);
  armR.position.set(2.95, 4.4, 0.25);
  [-1, 1].forEach((side) => {
    const ag = side < 0 ? armL : armR;
    const arm = setShadows(new THREE.Mesh(driverArmGeo, furOrangeMat));
    arm.position.set(0, -1.8, 0.8);
    arm.rotation.x = -0.9;
    ag.add(arm);
    const glove = setShadows(new THREE.Mesh(gloveGeo, furDarkMat));
    glove.position.set(side * -0.5, -2.95, 2.7);
    glove.scale.set(0.95, 0.88, 1.12);
    ag.add(glove);
    bodyGroup.add(ag);
  });

  // Sculpted Fox Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 6.2, 0.3);
  bodyGroup.add(headGroup);

  // Smooth rounded cranium with flared fox cheeks
  const craniumGeo = trackGeo(new THREE.SphereGeometry(4.05, 22, 16));
  const cranium = setShadows(new THREE.Mesh(craniumGeo, furOrangeMat));
  cranium.position.set(0, 3.2, 0);
  cranium.scale.set(1.12, 0.96, 1.0);
  headGroup.add(cranium);

  // Sculpted cream cheek tufts
  const cheekGeo = trackGeo(new THREE.ConeGeometry(1.9, 3.1, 10));
  [-1, 1].forEach((side) => {
    const cheek = setShadows(new THREE.Mesh(cheekGeo, furCreamMat));
    cheek.position.set(side * 3.7, 2.05, 0.95);
    cheek.rotation.z = side * -1.25;
    cheek.rotation.x = 0.25;
    cheek.scale.set(0.8, 1, 0.85);
    headGroup.add(cheek);
  });

  // Protruding sculpted cream Fox snout + glossy button nose
  const snoutGeo = trackGeo(new THREE.ConeGeometry(2.1, 3.8, 14));
  const snout = setShadows(new THREE.Mesh(snoutGeo, furCreamMat));
  snout.position.set(0, 1.95, 3.85);
  snout.rotation.x = Math.PI / 2 + 0.08;
  snout.scale.set(1.18, 1.0, 0.72);
  headGroup.add(snout);

  const buttonNoseGeo = trackGeo(new THREE.SphereGeometry(0.76, 14, 12));
  const nose = new THREE.Mesh(buttonNoseGeo, noseGlossMat);
  nose.position.set(0, 2.15, 5.55);
  nose.scale.set(1.15, 0.82, 0.95);
  headGroup.add(nose);

  // Subtle smile mouth line
  const mouthGeo = trackGeo(new THREE.TorusGeometry(0.72, 0.14, 8, 14, Math.PI));
  const mouth = new THREE.Mesh(mouthGeo, furDarkMat);
  mouth.position.set(0, 1.5, 4.75);
  mouth.rotation.z = Math.PI;
  mouth.rotation.x = 0.35;
  headGroup.add(mouth);

  // Soft blush accents on cheeks
  const blushGeo = trackGeo(new THREE.SphereGeometry(0.72, 10, 8));
  [-2.4, 2.4].forEach((bx) => {
    const blush = new THREE.Mesh(blushGeo, blushMat);
    blush.position.set(bx, 2.05, 3.3);
    blush.scale.set(1.2, 0.65, 0.45);
    headGroup.add(blush);
  });

  // Large Expressive Stylized Fox Ears (outer orange, dark charcoal tip, recessed pink inner)
  const earL = new THREE.Group();
  const earR = new THREE.Group();
  earL.position.set(-2.5, 5.8, -0.35);
  earR.position.set(2.5, 5.8, -0.35);
  const earOuterGeo = trackGeo(new THREE.ConeGeometry(1.75, 4.4, 10));
  const earTipGeo = trackGeo(new THREE.ConeGeometry(0.78, 1.85, 10));
  const earInnerGeo = trackGeo(new THREE.ConeGeometry(1.05, 3.1, 8));
  [-1, 1].forEach((side) => {
    const eg = side < 0 ? earL : earR;
    eg.rotation.z = side * -0.28;
    eg.rotation.x = 0.12;
    const outer = setShadows(new THREE.Mesh(earOuterGeo, furOrangeMat));
    outer.position.y = 2.0;
    outer.scale.set(1.0, 1.0, 0.62);
    eg.add(outer);

    const tip = setShadows(new THREE.Mesh(earTipGeo, furDarkMat));
    tip.position.y = 3.55;
    tip.scale.set(0.95, 1.0, 0.6);
    eg.add(tip);

    const innerEar = new THREE.Mesh(earInnerGeo, innerEarPinkMat);
    innerEar.position.set(0, 1.65, 0.48);
    innerEar.scale.set(0.95, 1.0, 0.35);
    eg.add(innerEar);

    headGroup.add(eg);
  });

  // Expressive 3D glossy eyes + white catchlight highlights + animated eyebrows
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.78, 14, 12));
  const catchGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 8));
  const browGeo = trackGeo(new RoundedBoxGeometry(1.55, 0.34, 0.4, 2, 0.12));
  const eyeMeshes: THREE.Mesh[] = [];
  const browMeshes: THREE.Mesh[] = [];

  [-1.65, 1.65].forEach((ex) => {
    const eye = new THREE.Mesh(eyeGeo, noseGlossMat);
    eye.position.set(ex, 3.35, 3.45);
    eye.scale.set(0.86, 1.15, 0.6);
    headGroup.add(eye);
    eyeMeshes.push(eye);

    const catchlight = new THREE.Mesh(catchGeo, eyeWhiteMat);
    catchlight.position.set(0.26, 0.32, 0.65);
    eye.add(catchlight);

    const brow = new THREE.Mesh(browGeo, furDarkMat);
    brow.position.set(ex, 4.45, 3.45);
    headGroup.add(brow);
    browMeshes.push(brow);
  });

  // Retro-Modern Aviator Racing Goggles strapped across forehead
  const strapGeo = trackGeo(new THREE.TorusGeometry(4.12, 0.42, 10, 26));
  const strap = new THREE.Mesh(strapGeo, strapLeatherMat);
  strap.position.set(0, 4.85, 0.1);
  strap.rotation.x = Math.PI / 2 - 0.16;
  strap.scale.set(1.08, 0.98, 1.0);
  headGroup.add(strap);

  const goggleRingGeo = trackGeo(new THREE.TorusGeometry(1.32, 0.28, 10, 20));
  const goggleLensGeo = trackGeo(new THREE.SphereGeometry(1.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
  [-1.62, 1.62].forEach((gx) => {
    const gg = new THREE.Group();
    gg.position.set(gx, 5.15, 3.25);
    gg.rotation.y = gx < 0 ? -0.26 : 0.26;
    gg.rotation.x = -0.28;
    const ring = new THREE.Mesh(goggleRingGeo, goldMat);
    const lens = new THREE.Mesh(goggleLensGeo, glassVisorMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.25;
    gg.add(ring, lens);
    headGroup.add(gg);
  });
  const bridgeGeo = trackGeo(new RoundedBoxGeometry(1.1, 0.32, 0.34, 2, 0.1));
  const bridge = new THREE.Mesh(bridgeGeo, goldMat);
  bridge.position.set(0, 5.15, 3.55);
  headGroup.add(bridge);

  // =========================================================================
  // 3. LOCAL TAPERED ENERGY SPARKS (diamond-shaped instead of cubes!)
  // =========================================================================
  const SPARK_COUNT = 28;
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.65, 0));
  sparkGeo.scale(0.65, 0.65, 2.2);
  const sparkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparkMesh.frustumCulled = false;
  inner.add(sparkMesh);

  const sparks: EnergySpark[] = Array.from({ length: SPARK_COUNT }, () => ({
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.36,
    color: new THREE.Color(0x38e8ff),
  }));
  let sparkCursor = 0;
  let sparkSpawnAccum = 0;

  // Reusable zero-GC math helpers
  const _m4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _vel = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _zAxis = new THREE.Vector3(0, 0, -1);

  _m4.makeScale(0, 0, 0);
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparkMesh.setMatrixAt(i, _m4);
    sparkMesh.setColorAt(i, sparks[i].color);
  }
  sparkMesh.instanceMatrix.needsUpdate = true;

  // Dynamic expression state
  let currentExpr: ExprId = 'happy';
  let blinking = 0;
  let blinkIn = 2.4;

  const setExpression = (expr: ExprId) => {
    currentExpr = expr;
  };

  const baseBodyY = bodyGroup.position.y;
  const baseHeadY = headGroup.position.y;

  const update = (s: KartAnimState) => {
    const absSpeed = Math.min(1.4, Math.abs(s.speedRatio));
    const wheelSteer = -s.steerAngle;

    for (let i = 0; i < spinGroups.length; i++) {
      spinGroups[i].rotation.x = s.wheelSpin;
    }
    for (let i = 0; i < steerGroups.length; i++) {
      steerGroups[i].rotation.y = wheelSteer;
    }
    steeringWheel.rotation.z = -wheelSteer * 2.8;

    // Squash/stretch & body lean kinematics
    const hitAmt = Math.max(0, Math.min(1, s.hitIntensity ?? 0));
    const isFalling = Boolean(s.falling);
    const panic = isFalling ? 1 : hitAmt;
    const airH = Math.max(0, s.airHeight ?? 0);
    const sq = Math.max(-0.65, Math.min(0.65, s.squash ?? 0));

    inner.scale.set(
      KART_SCALE * (1 - sq * 0.28),
      KART_SCALE * (1 + sq * 0.34),
      KART_SCALE * (1 - sq * 0.22)
    );

    if (isFalling) {
      blobShadow.visible = false;
    } else {
      blobShadow.visible = true;
      const shScale = 1 / (1 + airH * 0.14);
      blobShadow.scale.set(shScale, shScale, 1);
      blobShadow.position.y = 0.08 - (airH / KART_SCALE) * 0.82;
      shadowMat.opacity = Math.max(0.12, 0.9 - airH * 0.13);
    }

    const kLerp = 1 - Math.exp(-12 * s.dt);
    // Subtle chassis roll on corners / pitch on boost & brake
    car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, -s.steerAngle * 0.12, kLerp);
    car.rotation.x = THREE.MathUtils.lerp(
      car.rotation.x,
      s.boosting ? -0.04 : s.braking ? 0.035 : 0,
      kLerp
    );

    // Driver body bounce & corner lean
    const vib =
      panic > 0.05
        ? Math.sin(s.time * 36) * 0.38 * panic
        : absSpeed > 0.04
          ? Math.sin(s.wheelSpin * 0.52) * 0.14 * absSpeed
          : Math.sin(s.time * 2.4) * 0.07;
    bodyGroup.position.y = baseBodyY + vib;
    bodyGroup.rotation.z = THREE.MathUtils.lerp(
      bodyGroup.rotation.z,
      panic > 0.05 ? Math.sin(s.time * 24) * 0.28 * panic : -s.steerAngle * 0.34,
      kLerp
    );
    bodyGroup.rotation.x = THREE.MathUtils.lerp(
      bodyGroup.rotation.x,
      panic > 0.05 ? -0.22 * panic : s.boosting ? 0.18 : s.braking ? -0.1 : 0.05,
      kLerp
    );

    // Arm flail on panic/fall or steering follow
    const kArm = 1 - Math.exp(-16 * s.dt);
    if (panic > 0.05) {
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, -1.6 + Math.sin(s.time * 28) * 0.5, kArm);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, -1.6 - Math.sin(s.time * 28) * 0.5, kArm);
    } else {
      armL.rotation.x = THREE.MathUtils.lerp(armL.rotation.x, s.steerAngle * 0.2, kArm);
      armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, -s.steerAngle * 0.2, kArm);
    }

    // Dynamic scarf flutter driven by speed & boost
    const flutterAmp = 0.08 + absSpeed * 0.28 + (s.boosting ? 0.26 : 0);
    const flutterFreq = 6 + absSpeed * 12 + (s.boosting ? 10 : 0);
    for (let i = 0; i < scarfSegments.length; i++) {
      const seg = scarfSegments[i];
      const wave = Math.sin(s.time * flutterFreq - i * 1.15);
      seg.rotation.y = (i === 0 ? -s.steerAngle * 0.65 : 0) + wave * flutterAmp * (0.65 + i * 0.18);
      seg.rotation.x = (i === 0 ? 0.28 - absSpeed * 0.24 : 0) + Math.cos(s.time * flutterFreq * 0.85 - i) * flutterAmp * 0.38;
    }

    // Expressive ear bounce & subtle tail wag
    const earPin = s.boosting ? -0.45 : -absSpeed * 0.22;
    earL.rotation.x = THREE.MathUtils.lerp(
      earL.rotation.x,
      0.12 + earPin + Math.sin(s.time * 7 + absSpeed * 6) * 0.06,
      kLerp
    );
    earR.rotation.x = THREE.MathUtils.lerp(
      earR.rotation.x,
      0.12 + earPin - Math.sin(s.time * 7 + absSpeed * 6) * 0.06,
      kLerp
    );
    tailMesh.rotation.y = Math.sin(s.time * (3.5 + absSpeed * 6)) * 0.18;
    tailTip.position.x = Math.sin(s.time * (3.5 + absSpeed * 6)) * 0.65;

    // Head look-into-turn & expression reaction
    let targetExpr: ExprId = 'happy';
    if (isFalling || hitAmt > 0.1 || s.wallHit) targetExpr = 'surprised';
    else if (s.boosting) targetExpr = 'surprised';
    else if (s.drifting) targetExpr = 'angry';
    else if (absSpeed > 0.82) targetExpr = 'happy';
    if (targetExpr !== currentExpr) currentExpr = targetExpr;

    headGroup.position.y = baseHeadY + vib * 0.35;
    headGroup.rotation.z = THREE.MathUtils.lerp(
      headGroup.rotation.z,
      panic > 0.05 ? Math.sin(s.time * 30) * 0.3 * panic : -s.steerAngle * 0.24,
      kLerp
    );
    headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, -s.steerAngle * 0.35, kLerp);

    // Blink & brow tilt
    if (blinking > 0) {
      blinking -= s.dt;
    } else {
      blinkIn -= s.dt;
      if (blinkIn <= 0) {
        blinkIn = 2.6 + Math.random() * 2.8;
        blinking = 0.11;
      }
    }
    const eyeScaleY =
      blinking > 0
        ? 0.14
        : currentExpr === 'surprised'
          ? 1.32
          : currentExpr === 'angry'
            ? 0.9
            : 1.12;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      eyeMeshes[i].scale.y = THREE.MathUtils.lerp(eyeMeshes[i].scale.y, eyeScaleY, 0.35);
      const browTilt =
        currentExpr === 'angry' ? side * 0.38 : currentExpr === 'surprised' ? -side * 0.2 : side * -0.05;
      const browY = currentExpr === 'surprised' ? 4.82 : currentExpr === 'angry' ? 4.25 : 4.48;
      browMeshes[i].rotation.z = THREE.MathUtils.lerp(browMeshes[i].rotation.z, browTilt, 0.25);
      browMeshes[i].position.y = THREE.MathUtils.lerp(browMeshes[i].position.y, browY, 0.25);
    }

    // Exhaust glow, plasma flame cones & taillight brake feedback
    const glowColor = s.boosting ? 0x38e8ff : s.drifting ? 0xffb703 : 0x38e8ff;
    exhaustGlowMat.emissive.setHex(glowColor);
    exhaustGlowMat.emissiveIntensity = s.boosting ? 3.8 : s.drifting ? 2.2 : 0.45 + absSpeed * 0.7;
    taillightMat.emissiveIntensity = s.braking ? 3.6 : 1.0;

    const showFlame = s.boosting || s.drifting;
    const flameLen = s.boosting
      ? 1.1 + Math.sin(s.time * 48) * 0.22
      : 0.48 + Math.sin(s.time * 36) * 0.12;
    for (let i = 0; i < 2; i++) {
      exhaustFlames[i].visible = showFlame;
      exhaustFlameCores[i].visible = showFlame;
      if (showFlame) {
        exhaustFlames[i].scale.set(s.boosting ? 1.05 : 0.72, s.boosting ? 1.05 : 0.72, flameLen);
        exhaustFlameCores[i].scale.set(s.boosting ? 1.0 : 0.68, s.boosting ? 1.0 : 0.68, flameLen * 0.9);
        flameOuterMat.color.setHex(s.boosting ? 0x38e8ff : 0xffaa00);
      }
    }

    // Emit local tapered energy sparks during boost or drift
    if (s.drifting || s.boosting) {
      sparkSpawnAccum += s.dt * (s.boosting ? 56 : 36);
      while (sparkSpawnAccum >= 1) {
        sparkSpawnAccum -= 1;
        const p = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
        const side = sparkCursor % 2 === 0 ? -1 : 1;
        if (s.boosting) {
          p.x = side * 3.8 + (Math.random() - 0.5) * 1.2;
          p.y = 5.4 + (Math.random() - 0.5) * 0.9;
          p.z = -13.4;
          p.vx = (Math.random() - 0.5) * 6;
          p.vy = 2 + Math.random() * 4;
          p.vz = -34 - Math.random() * 14;
          p.maxLife = 0.28;
          p.color.setHex(sparkCursor % 3 === 0 ? 0xffffff : 0x38e8ff);
        } else {
          p.x = side * 9.2 + (Math.random() - 0.5) * 1.2;
          p.y = 0.5;
          p.z = -5.6;
          p.vx = side * (7 + Math.random() * 6);
          p.vy = 4.5 + Math.random() * 6.5;
          p.vz = -16 - Math.random() * 10;
          p.maxLife = 0.32;
          p.color.setHex(sparkCursor % 2 === 0 ? 0xffc82c : 0xff6b35);
        }
        p.life = p.maxLife;
      }
    }

    for (let i = 0; i < SPARK_COUNT; i++) {
      const p = sparks[i];
      if (p.life > 0) {
        p.life -= s.dt;
        p.x += p.vx * s.dt;
        p.y += p.vy * s.dt;
        p.z += p.vz * s.dt;
        p.vy -= 18 * s.dt;
        const sc = Math.max(0.01, (p.life / p.maxLife) * (s.boosting ? 1.4 : 1.05));
        _pos.set(p.x, Math.max(0.25, p.y), p.z);
        _vel.set(p.vx, p.vy, p.vz).normalize();
        _quat.setFromUnitVectors(_zAxis, _vel);
        _scale.set(sc, sc, sc);
        _m4.compose(_pos, _quat, _scale);
        sparkMesh.setMatrixAt(i, _m4);
        sparkMesh.setColorAt(i, p.color);
      } else {
        _m4.makeScale(0, 0, 0);
        sparkMesh.setMatrixAt(i, _m4);
      }
    }
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    animalId: 'fox',
    update,
    setExpression,
    dispose,
  };
}
