import * as THREE from 'three';
import { SceneCtx } from './core';
import { buildAutoRickshaw, buildParkedVehicle, buildPedestrian, buildTwoWheeler } from '../../three/models';

/**
 * Street environment for the simulation scenes: sky, tiled pavements' surroundings,
 * building frontage, trees, lamps, signals, signage, parked + moving traffic and
 * bystanders. Purely scenery: no simulation values are produced here.
 */
const PALETTE = ['#8a7d70', '#6f6359', '#a3917e', '#7b5444', '#8f8577', '#5f574f'];

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function facade(w: number, h: number, base: string, r: () => number): THREE.CanvasTexture {
  const bays = Math.max(2, Math.round(w / 3.2)), floors = Math.max(2, Math.round(h / 3.3));
  const cw = 44, ch = 52;
  const c = document.createElement('canvas');
  c.width = bays * cw; c.height = floors * ch;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * c.width, r() * c.height, 3, 3); }
  for (let f = 0; f < floors; f++) {
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, f * ch + ch - 4, c.width, 3); // floor band
    for (let b = 0; b < bays; b++) {
      const x = b * cw + 9, y = f * ch + 9;
      const ground = f === floors - 1;
      const lit = r() > 0.55;
      const grad = g.createLinearGradient(0, y, 0, y + 30);
      grad.addColorStop(0, lit ? '#e8b073' : '#2a2a2c');
      grad.addColorStop(1, lit ? '#b97f4a' : '#121214');
      g.fillStyle = grad; g.fillRect(x, y, cw - 18, ground ? 34 : 30);
      g.strokeStyle = 'rgba(235,215,190,0.35)'; g.lineWidth = 2; g.strokeRect(x, y, cw - 18, ground ? 34 : 30);
      g.fillStyle = 'rgba(235,215,190,0.2)'; g.fillRect(x - 3, y + 30, cw - 12, 3); // sill
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function skyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#1d1815'); gr.addColorStop(0.55, '#4a3a2e'); gr.addColorStop(0.85, '#9a7550'); gr.addColorStop(1, '#c79a6c');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export interface StreetEnv { update: (t: number, dt: number) => void; animated: boolean }

export function addStreetEnvironment(
  ctx: SceneCtx,
  o: { x0: number; x1: number; crossingX: number; roadW?: number; traffic?: boolean; seed?: number }
): StreetEnv {
  const { root, scene, tex } = ctx;
  const W = o.roadW ?? 7.4;
  const r = rng(o.seed ?? 11);
  const mark = (obj: THREE.Object3D, cast = true) => { obj.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = cast; c.receiveShadow = true; } }); return obj; };
  const sky = skyTexture(); scene.background = sky;
  if (scene.fog) (scene.fog as THREE.Fog).color.set(0x8a6a4c);

  // wide ground so the road never floats in a void
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 300), new THREE.MeshStandardMaterial({ color: 0x2a231d, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set((o.x0 + o.x1) / 2, -0.02, 0); ground.receiveShadow = true; root.add(ground);

  // building frontage on both sides
  const matsToFree: THREE.Material[] = [];
  for (const side of [-1, 1]) {
    let x = o.x0 - 30;
    while (x < o.x1 + 30) {
      const w = 9 + r() * 9, h = 9 + r() * 16, d = 9 + r() * 4;
      const base = PALETTE[Math.floor(r() * PALETTE.length)];
      const t = facade(w, h, base, r);
      const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.88, metalness: 0.02 }); m.userData.ownMap = true; matsToFree.push(m);
      const z = side * (W / 2 + 3.6 + 0.8 + d / 2 + (side > 0 ? 34 : r() < 0.3 ? 1.5 : 0));
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x + w / 2, h / 2, z); b.castShadow = true; b.receiveShadow = true; root.add(b);
      const cor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5), new THREE.MeshStandardMaterial({ color: 0x4a3f36, roughness: 0.8 })); cor.position.set(x + w / 2, h + 0.17, z); root.add(cor);
      // shop awning on the road-facing side
      const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.08, 1.3), new THREE.MeshStandardMaterial({ color: [0x8c4a32, 0xa47753, 0x4e5a45, 0x6a3b2a][Math.floor(r() * 4)], roughness: 0.8 }));
      aw.position.set(x + w / 2, 3.1, z - side * (d / 2 + 0.6)); aw.rotation.x = side * 0.18; aw.castShadow = true; root.add(aw);
      x += w + 0.8 + r() * 1.5;
    }
  }

  // open paved plaza on the camera side (keeps engineering views unobstructed)
  const pc = document.createElement('canvas'); pc.width = pc.height = 128;
  const pg = pc.getContext('2d')!;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { pg.fillStyle = (i + j) % 2 ? '#8d7b6a' : '#a69280'; pg.fillRect(i * 16, j * 16, 16, 16); }
  const plazaTex = new THREE.CanvasTexture(pc); plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping; plazaTex.repeat.set((o.x1 - o.x0) / 2.4, 10); plazaTex.colorSpace = THREE.SRGBColorSpace;
  const plazaMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.9 }); plazaMat.userData.ownMap = true; plazaMat.color.setRGB(0.6, 0.55, 0.5);
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(o.x1 - o.x0 + 80, 26), plazaMat); plaza.rotation.x = -Math.PI / 2; plaza.position.set((o.x0 + o.x1) / 2, 0.01, W / 2 + 3.6 + 13); plaza.receiveShadow = true; root.add(plaza);
  root.add(new THREE.HemisphereLight(0xffe8cf, 0x4a3a2c, 0.9));

  // trees along the far footpath (instanced trunks + canopies)
  const tx: number[] = [];
  for (let x = o.x0 - 6; x < o.x1 + 6; x += 13 + r() * 3) tx.push(x);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.16, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x4a362a, roughness: 0.95 }), tx.length);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 0.9, flatShading: true }), tx.length);
  const m4 = new THREE.Matrix4(), s4 = new THREE.Vector3();
  tx.forEach((x, i) => {
    m4.makeTranslation(x, 1.4, -(W / 2 + 3.0)); trunks.setMatrixAt(i, m4);
    const k = 0.85 + r() * 0.5; s4.set(k, k * 0.9, k); m4.compose(new THREE.Vector3(x, 3.6, -(W / 2 + 3.0)), new THREE.Quaternion(), s4); crowns.setMatrixAt(i, m4);
  });
  trunks.castShadow = crowns.castShadow = true; root.add(trunks, crowns);

  // street furniture: signals at the crossing, pedestrian-crossing signs, bollards
  const pole = new THREE.MeshStandardMaterial({ color: 0x2b2622, roughness: 0.45, metalness: 0.7 });
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 10), pole); p.position.y = 1.8;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.85, 0.26), new THREE.MeshStandardMaterial({ color: 0x14110f, roughness: 0.5 })); head.position.y = 3.6;
    g.add(p, head);
    [[0xb02c1c, 3.88, 1.6], [0x6a5316, 3.6, 0.1], [0x1f5a2a, 3.32, 0.1]].forEach(([c, y, e]) => {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), new THREE.MeshStandardMaterial({ color: c as number, emissive: c as number, emissiveIntensity: e as number }));
      lens.position.set(0, y as number, s * 0.14); g.add(lens);
    });
    g.position.set(o.crossingX + 2.6, 0.16, s * (W / 2 + 0.6)); g.rotation.y = s > 0 ? 0 : Math.PI; root.add(mark(g));
    const sign = new THREE.Group();
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), pole); sp.position.y = 1.2;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.03), new THREE.MeshStandardMaterial({ color: 0x2f5f9a, roughness: 0.5 })); plate.position.y = 2.5;
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 3), new THREE.MeshStandardMaterial({ color: 0xf4efe6 })); tri.position.set(0, 2.5, 0.025);
    sign.add(sp, plate, tri); sign.position.set(o.crossingX - 5, 0.16, s * (W / 2 + 0.5)); sign.rotation.y = -Math.PI / 2; root.add(mark(sign));
  }
  // street lamps (emissive heads; no extra lights)
  for (let x = o.x0; x < o.x1; x += 15) {
    const s = Math.floor(x / 15) % 2 ? 1 : -1;
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 6.4, 8), pole); p.position.y = 3.2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.5), pole); arm.position.set(0, 6.3, -s * 0.75);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.7), new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffc88a, emissiveIntensity: 2.4 })); bulb.position.set(0, 6.22, -s * 1.3);
    g.add(p, arm, bulb); g.position.set(x, 0.16, s * (W / 2 + 0.5)); root.add(mark(g));
  }

  // parked vehicles on the opposite kerb + occasional far-side kerb
  const cols = [0x6b2f27, 0x39413f, 0x8c8478, 0x2a3345, 0x7a6a52];
  [-14, 9, 19].forEach((dx, i) => {
    const c = buildParkedVehicle(tex.contactShadow, cols[i % cols.length]);
    c.position.set(o.crossingX + dx, 0, -2.45); c.rotation.y = Math.PI; root.add(mark(c));
  });
  const far = buildParkedVehicle(tex.contactShadow, cols[3]); far.position.set(o.crossingX + 14, 0, 2.45); root.add(mark(far));

  // bystanders on pavements
  const idle: ReturnType<typeof buildPedestrian>[] = [];
  [[o.crossingX - 9, W / 2 + 1.9, 0.4], [o.crossingX + 7, -(W / 2 + 1.9), 2.6], [o.crossingX + 17, W / 2 + 2.3, 1.2]].forEach(([x, z, ry]) => {
    const p = buildPedestrian(tex.contactShadow); p.group.position.set(x, 0.16, z); p.group.rotation.y = ry; root.add(mark(p.group)); idle.push(p);
  });

  // ambient moving traffic in the oncoming lane
  let rick: THREE.Group | null = null, bike: ReturnType<typeof buildTwoWheeler> | null = null;
  if (o.traffic !== false) {
    rick = buildAutoRickshaw(tex.contactShadow); rick.rotation.y = Math.PI; root.add(mark(rick));
    bike = buildTwoWheeler(tex.contactShadow); bike.group.rotation.y = Math.PI; root.add(mark(bike.group));
  }
  const span = o.x1 - o.x0 + 60;
  const place = (t: number) => {
    if (rick) rick.position.set(o.x1 + 20 - ((t * 5.2) % span), 0, 1.55);
    if (bike) { bike.group.position.set(o.x1 + 20 - ((t * 7.4 + span * 0.55) % span), 0, 1.15); bike.frontWheel.rotation.z -= 0.35; bike.rearWheel.rotation.z -= 0.35; }
    idle.forEach((p, i) => { const sw = Math.sin(t * 1.2 + i) * 0.04; p.leftArm.rotation.x = sw; p.rightArm.rotation.x = -sw; });
  };
  place(ctx.reduced ? 6 : 0);
  void matsToFree;
  return { animated: !!rick, update: (t) => place(t) };
}
