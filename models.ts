import * as THREE from 'three';

/** Builds a composite multi-part Indian commuter two-wheeler + rider with bottom-center pivot */
export function buildTwoWheeler(contactShadowTex: THREE.Texture): {
  group: THREE.Group;
  bodyLeanGroup: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
} {
  const group = new THREE.Group();
  const bodyLeanGroup = new THREE.Group();
  group.add(bodyLeanGroup);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8b7e72, roughness: 0.34, metalness: 0.85 });
  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99a65,
    roughness: 0.28,
    metalness: 0.62,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26211d, roughness: 0.48, metalness: 0.65 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.85, metalness: 0.05 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.78, metalness: 0.05 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4e9dd,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.9,
  });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x11100f, roughness: 0.1, metalness: 0.9 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: 0xebc19c,
    emissiveIntensity: 3.4,
    roughness: 0.1,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xc75d4b,
    emissive: 0xc75d4b,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.3),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.65, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Wheels oriented along +X travel
  const tireGeo = new THREE.TorusGeometry(0.28, 0.065, 10, 24);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16);
  rimGeo.rotateX(Math.PI / 2);

  const rearWheel = new THREE.Mesh(tireGeo, tireMat);
  rearWheel.position.set(-0.66, 0.34, 0);
  rearWheel.castShadow = true;
  rearWheel.add(new THREE.Mesh(rimGeo, rimMat));
  bodyLeanGroup.add(rearWheel);

  const frontWheel = new THREE.Mesh(tireGeo, tireMat);
  frontWheel.position.set(0.68, 0.34, 0);
  frontWheel.castShadow = true;
  frontWheel.add(new THREE.Mesh(rimGeo, rimMat));
  bodyLeanGroup.add(frontWheel);

  // Main chassis / lower frame
  const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.22), darkMetalMat);
  lowerFrame.position.set(-0.02, 0.45, 0);
  lowerFrame.castShadow = true;
  bodyLeanGroup.add(lowerFrame);

  // Sculpted fuel tank & side fairing
  const tankShape = new THREE.Shape();
  tankShape.moveTo(-0.22, 0);
  tankShape.quadraticCurveTo(0.05, 0.28, 0.38, 0.22);
  tankShape.lineTo(0.45, 0.04);
  tankShape.lineTo(-0.22, 0);
  const tankGeo = new THREE.ExtrudeGeometry(tankShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  tankGeo.translate(0, 0, -0.12);
  const tank = new THREE.Mesh(tankGeo, chassisMat);
  tank.position.set(0.02, 0.62, 0);
  tank.castShadow = true;
  bodyLeanGroup.add(tank);

  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.24), seatMat);
  seat.position.set(-0.38, 0.72, 0);
  seat.rotation.z = 0.05;
  seat.castShadow = true;
  bodyLeanGroup.add(seat);

  // Tail cowl & lamp
  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.18), chassisMat);
  tailCowl.position.set(-0.74, 0.76, 0);
  tailCowl.rotation.z = 0.18;
  bodyLeanGroup.add(tailCowl);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.14), tailMat);
  tailLight.position.set(-0.91, 0.77, 0);
  bodyLeanGroup.add(tailLight);

  // Front forks & headlamp assembly
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 10), rimMat);
  fork.position.set(0.56, 0.64, 0.08);
  fork.rotation.z = -0.32;
  bodyLeanGroup.add(fork);
  const forkR = fork.clone();
  forkR.position.z = -0.08;
  bodyLeanGroup.add(forkR);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 10), darkMetalMat);
  handlebar.rotation.x = Math.PI / 2;
  handlebar.position.set(0.42, 0.98, 0);
  bodyLeanGroup.add(handlebar);

  const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.2), darkMetalMat);
  headHousing.position.set(0.58, 0.88, 0);
  bodyLeanGroup.add(headHousing);

  const headLens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), headlightMat);
  headLens.position.set(0.69, 0.88, 0);
  bodyLeanGroup.add(headLens);

  // Exhaust pipe
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.88, 10), rimMat);
  exhaust.rotation.z = Math.PI / 2 + 0.12;
  exhaust.position.set(-0.42, 0.36, 0.18);
  bodyLeanGroup.add(exhaust);

  // Rider figure (torso, arms, legs, helmet + visor)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.36, 6, 12), jacketMat);
  torso.position.set(-0.18, 1.08, 0);
  torso.rotation.z = -0.26;
  torso.castShadow = true;
  bodyLeanGroup.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), helmetMat);
  head.position.set(-0.08, 1.44, 0);
  head.castShadow = true;
  bodyLeanGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.17), visorMat);
  visor.position.set(0.01, 1.44, 0);
  bodyLeanGroup.add(visor);

  // Rider legs
  const thighGeo = new THREE.CapsuleGeometry(0.06, 0.28, 4, 8);
  [-0.17, 0.17].forEach((zOff) => {
    const leg = new THREE.Mesh(thighGeo, darkMetalMat);
    leg.position.set(-0.08, 0.62, zOff);
    leg.rotation.z = 0.55;
    bodyLeanGroup.add(leg);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.34, 4, 8), jacketMat);
    arm.position.set(0.12, 1.08, zOff * 1.15);
    arm.rotation.z = -1.05;
    bodyLeanGroup.add(arm);
  });

  // Volumetric headlight cone projecting along +X
  const beamGeo = new THREE.ConeGeometry(1.75, 8.2, 24, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(4.1, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xebc19c,
    transparent: true,
    opacity: 0.085,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0.72, 0.82, 0);
  beam.rotation.z = -0.07;
  bodyLeanGroup.add(beam);

  return { group, bodyLeanGroup, frontWheel, rearWheel };
}

/** Builds an animated multi-part pedestrian figure */
export function buildPedestrian(contactShadowTex: THREE.Texture): {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  haloMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const clothMat = new THREE.MeshStandardMaterial({ color: 0xe6d3bd, roughness: 0.82, metalness: 0.04 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: 0x2a241f, roughness: 0.88, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xa47753, roughness: 0.7, metalness: 0.04 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.75, metalness: 0.1 });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.6, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  group.add(shadow);

  // Subtle luminous safety/conflict ring around pedestrian feet
  const haloMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.54, 32),
    new THREE.MeshBasicMaterial({
      color: 0xd99a65,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  haloMesh.rotation.x = -Math.PI / 2;
  haloMesh.position.y = 0.04;
  group.add(haloMesh);

  // Legs pivoted at hip
  const makeLeg = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.82, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.56, 4, 8), trouserMat);
    leg.position.y = -0.38;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.2), new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.9 }));
    shoe.position.set(0, -0.77, 0.04);
    pivot.add(shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.36, 6, 12), clothMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  group.add(torso);

  // Shoulder bag detail
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.26), bagMat);
  bag.position.set(0.18, 0.98, -0.02);
  group.add(bag);

  // Arms
  const makeArm = (xOff: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 1.32, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.4, 4, 8), clothMat);
    arm.position.y = -0.22;
    pivot.add(arm);
    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.22);
  const rightArm = makeArm(0.22);

  // Head + hair cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 12), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  group.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    trouserMat
  );
  hair.position.set(0, 1.58, -0.015);
  group.add(hair);

  // Face toward -Z crossing direction
  return { group, leftLeg, rightLeg, leftArm, rightArm, haloMesh };
}

/** Builds a parked urban SUV / hatchback occlusion vehicle */
export function buildParkedVehicle(contactShadowTex: THREE.Texture, colorHex = 0x39312b): THREE.Group {
  const group = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.34,
    metalness: 0.58,
    clearcoat: 0.72,
    clearcoatRoughness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x181512,
    roughness: 0.1,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x131110, roughness: 0.94, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x7c7065, roughness: 0.32, metalness: 0.8 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xc75d4b,
    emissive: 0xc75d4b,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 2.5),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);

  // Lower body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.72, 1.84), paintMat);
  lower.position.y = 0.68;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Upper cabin greenhouse (tapered hatchback SUV silhouette)
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.82, 0);
  cabinShape.lineTo(-1.62, 0.62);
  cabinShape.lineTo(0.45, 0.62);
  cabinShape.lineTo(1.08, 0);
  cabinShape.closePath();
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.54,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -0.77);
  const cabin = new THREE.Mesh(cabinGeo, paintMat);
  cabin.position.y = 1.02;
  cabin.castShadow = true;
  group.add(cabin);

  // Dark tinted window band
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.38, 1.69), glassMat);
  sideWin.position.set(-0.46, 1.32, 0);
  group.add(sideWin);
  const windShield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 1.48), glassMat);
  windShield.position.set(0.76, 1.3, 0);
  windShield.rotation.z = 0.78;
  group.add(windShield);

  // Roof rails
  [-0.58, 0.58].forEach((z) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 0.06), rimMat);
    rail.position.set(-0.55, 1.71, z);
    group.add(rail);
  });

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.24, 14);
  hubGeo.rotateX(Math.PI / 2);
  [
    [-1.32, -0.84],
    [1.32, -0.84],
    [-1.32, 0.84],
    [1.32, 0.84],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, tireMat);
    w.position.set(wx, 0.34, wz);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, rimMat));
    group.add(w);
  });

  // Subtle rear warning lamps
  [-0.68, 0.68].forEach((z) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.28), lampMat);
    tl.position.set(-2.15, 0.82, z);
    group.add(tl);
  });

  return group;
}

/** Builds a distinctive Indian auto-rickshaw parked/ambient accent */
export function buildAutoRickshaw(contactShadowTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x26291e, roughness: 0.42, metalness: 0.3, clearcoat: 0.5 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xa47753, roughness: 0.72, metalness: 0.08 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x151311, roughness: 0.92 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xebc19c, emissive: 0xd99a65, emissiveIntensity: 1.5 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 1.8),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.58, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.55, 1.24), bodyMat);
  base.position.set(0, 0.48, 0);
  base.castShadow = true;
  group.add(base);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.26), canopyMat);
  roof.position.set(-0.18, 1.52, 0);
  roof.castShadow = true;
  group.add(roof);

  // Pillars
  [
    [-1.02, -0.56],
    [-1.02, 0.56],
    [0.62, -0.56],
    [0.62, 0.56],
  ].forEach(([px, pz]) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6), canopyMat);
    p.position.set(px, 1.12, pz);
    group.add(p);
  });

  // 3 wheels (2 rear, 1 front)
  const wGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.12, 14);
  wGeo.rotateX(Math.PI / 2);
  [
    [-0.86, -0.56],
    [-0.86, 0.56],
    [0.98, 0],
  ].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(wx, 0.22, wz);
    group.add(w);
  });

  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), headMat);
  hl.position.set(1.18, 0.65, 0);
  group.add(hl);

  return group;
}

/** Builds a curved sodium-amber streetlamp with soft volumetric ground cone */
export function buildStreetLamp(facingSign: number): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  coneMat: THREE.MeshBasicMaterial;
  pointLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2d2823, roughness: 0.45, metalness: 0.72 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), poleMat);
  base.position.y = 0.275;
  group.add(base);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 6.2, 8), poleMat);
  mast.position.y = 3.1;
  mast.castShadow = true;
  group.add(mast);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.9), poleMat);
  arm.position.set(0, 6.22, facingSign * 0.88);
  arm.rotation.x = -facingSign * 0.12;
  group.add(arm);

  const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.52), poleMat);
  fixture.position.set(0, 6.32, facingSign * 1.75);
  group.add(fixture);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d4,
    emissive: 0xd99a65,
    emissiveIntensity: 3.0,
    roughness: 0.1,
  });
  const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.42), bulbMat);
  bulb.rotation.x = Math.PI / 2;
  bulb.position.set(0, 6.27, facingSign * 1.75);
  group.add(bulb);

  // Soft volumetric cone
  const coneGeo = new THREE.ConeGeometry(3.8, 6.4, 24, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xd99a65,
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(0, 3.05, facingSign * 1.75);
  group.add(cone);

  const pointLight = new THREE.PointLight(0xe5a870, 9.5, 19, 1.6);
  pointLight.position.set(0, 5.9, facingSign * 1.75);
  group.add(pointLight);

  return { group, bulbMat, coneMat, pointLight };
}

/** Builds a raised pedestrian refuge island with tactile amber bollards */
export function buildRefugeIsland(): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x3a322b, roughness: 0.86, metalness: 0.05 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xa47753, roughness: 0.52, metalness: 0.2 });
  const bollardGlow = new THREE.MeshStandardMaterial({
    color: 0xebc19c,
    emissive: 0xd99a65,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.1), concreteMat);
  slab.position.y = 0.11;
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.04, 1.16), trimMat);
  cap.position.y = 0.21;
  group.add(cap);

  [-0.95, 0.95].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.82, 10), concreteMat);
    post.position.set(bx, 0.62, 0);
    post.castShadow = true;
    group.add(post);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 10), bollardGlow);
    ring.position.set(bx, 0.88, 0);
    group.add(ring);
  });

  return group;
}

/** Builds a raised traffic-calming speed table with subtle amber warning chevrons */
export function buildSpeedTable(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.85, metalness: 0.06 });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd99a65,
    emissive: 0xa47753,
    emissiveIntensity: 0.35,
    roughness: 0.55,
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 7.1), bodyMat);
  deck.position.y = 0.05;
  deck.receiveShadow = true;
  group.add(deck);

  [-1.05, 1.05].forEach((rx) => {
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 7.0), bodyMat);
    ramp.position.set(rx * 1.6, 0.02, 0);
    ramp.rotation.z = rx < 0 ? 0.12 : -0.12;
    group.add(ramp);
  });

  for (let i = -3; i <= 3; i++) {
    const chev = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.35), stripeMat);
    chev.position.set(-1.1, 0.115, i * 0.95);
    group.add(chev);
  }

  return group;
}
