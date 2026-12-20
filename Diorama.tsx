import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createProceduralTextures, TextureBundle } from '../../three/proceduralTextures';
import { buildRoadStrip, addZebra, disposeObject, SceneCtx } from './core';
import { buildParkedVehicle, buildPedestrian, buildRefugeIsland, buildSpeedTable, buildStreetLamp, buildTwoWheeler } from '../../three/models';
import { runSimulation } from '../../simulation/engine';
import type { SimulationParams } from '../../simulation/types';

/* One shared WebGL renderer paints every miniature into a plain 2D canvas, so a page
   with dozens of previews uses a single GL context (browsers cap contexts at ~16). */
let R: { renderer: THREE.WebGLRenderer; env: THREE.Texture; tex: TextureBundle } | null = null;
let failed = false;
function shared() {
  if (failed) return null;
  if (!R) {
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(1);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      const pm = new THREE.PMREMGenerator(renderer);
      const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
      R = { renderer, env, tex: createProceduralTextures(4) };
      renderer.domElement.addEventListener('webglcontextlost', () => { R = null; failed = true; });
    } catch { failed = true; return null; }
  }
  return R;
}

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const shadowAll = (o: THREE.Object3D) => o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });
const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, rough = 0.85) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: rough }));
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
};

interface Built { scene: THREE.Scene; camera: THREE.PerspectiveCamera; target: THREE.Vector3; radius: number; az0: number; el: number }

/** Scenario diorama: a cut-away road model whose contents follow the saved parameters. */
function buildScenario(params: Partial<SimulationParams>, seed: string, aspect: number): Built {
  const { tex } = R!;
  const p = { riderSpeedKmh: 40, friction: 0.7, visibilityM: 40, pedBehavior: 'steady', ...params } as SimulationParams;
  const out = runSimulation(p as SimulationParams);
  const scene = new THREE.Scene();
  const night = !!p.improvedLighting || p.visibilityM < 28;
  scene.background = new THREE.Color(night ? 0x2a211b : 0x5b4a3b);
  scene.fog = new THREE.FogExp2(night ? 0x2a211b : 0x6a5644, 0.006 + (1 - Math.min(1, p.visibilityM / 60)) * 0.02);
  scene.environment = R!.env; scene.environmentIntensity = 0.35;
  const root = new THREE.Group(); scene.add(root);
  const ctx = { root, tex, scene } as unknown as SceneCtx;
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0x3b2e24, night ? 0.7 : 1.1));
  const sun = new THREE.DirectionalLight(night ? 0xffcf9a : 0xfff0d8, night ? 1.4 : 2.4);
  sun.position.set(-14, 26, 14); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 18, bottom: -18, near: 1, far: 80 }); sun.shadow.bias = -0.0005;
  scene.add(sun);
  // plinth
  root.add(box(46, 0.8, 20, 0x2a211a, -11, -0.4, 0, 0.7));
  root.add(box(46.4, 0.06, 20.4, 0xa47753, -11, -0.78, 0, 0.5));
  buildRoadStrip(ctx, -33, 11, 7.4);
  addZebra(ctx, out.crossingXM, 7.4);
  // real stopping geometry: reaction + braking zones from the rider's start
  const x0 = out.initialRiderXM;
  const zone = (a: number, b: number, col: number) => { const m = box(Math.max(0.01, b - a), 0.04, 1.6, col, (a + b) / 2, 0.03, -1.0, 0.9); (m.material as THREE.MeshStandardMaterial).transparent = true; (m.material as THREE.MeshStandardMaterial).opacity = 0.7; m.castShadow = false; return m; };
  root.add(zone(x0, x0 + out.reactionDistM, 0xd99a65), zone(x0 + out.reactionDistM, x0 + out.reactionDistM + out.brakingDistM, 0xc75d4b));
  const rider = buildTwoWheeler(tex.contactShadow); rider.group.position.set(x0, 0, -1.0); shadowAll(rider.group); root.add(rider.group);
  const ped = buildPedestrian(tex.contactShadow); const pz = ({ steady: 3.4, hesitate: 2.6, dash: 3.9, reverse: 3.0 } as Record<string, number>)[p.pedBehavior] ?? 3.4;
  ped.group.position.set(out.crossingXM, 0.16, pz); ped.group.rotation.y = Math.PI; shadowAll(ped.group); root.add(ped.group);
  if (p.hasParkedVehicle) { const c = buildParkedVehicle(tex.contactShadow); c.position.set(out.sightline.parkedCarPos.x, 0, out.sightline.parkedCarPos.z); shadowAll(c); root.add(c); }
  if (p.hasRefugeIsland) { const r = buildRefugeIsland(); r.position.set(out.crossingXM, 0, 0); shadowAll(r); root.add(r); }
  if (p.hasTrafficCalming) { const t = buildSpeedTable(); t.position.set(out.crossingXM - 10.5, 0, 0); shadowAll(t); root.add(t); }
  for (let x = -28; x <= 8; x += 12) for (const s of [-1, 1]) {
    const l = buildStreetLamp(s); l.pointLight.intensity = 0; l.group.position.set(x, 0.16, s * 4.2);
    l.bulbMat.emissiveIntensity = p.improvedLighting ? 4 : 0.8; l.coneMat.opacity = p.improvedLighting ? 0.16 : 0.03; shadowAll(l.group); root.add(l.group);
  }
  // wet carriageway = reflective puddle sheet
  if (p.friction < 0.5) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(44, 7.2), new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.55 }));
    w.rotation.x = -Math.PI / 2; w.position.set(-11, 0.012, 0); root.add(w);
  }
  // frontage blocks behind the pavement
  const h = hash(seed); const cols = [0x8a7d70, 0x6f6359, 0xa3917e, 0x7b5444];
  for (let i = 0; i < 5; i++) { const w = 7 + ((h >> i) % 4), ht = 4 + ((h >> (i + 3)) % 5); root.add(box(w, ht, 5, cols[(h + i) % 4], -30 + i * 9.5, ht / 2, -12.5)); }
  const camera = new THREE.PerspectiveCamera(34, aspect, 0.5, 300);
  const presets = [{ az: -0.55, el: 0.62, r: 33 }, { az: -1.05, el: 0.22, r: 29 }, { az: 0.2, el: 1.1, r: 36 }, { az: -0.2, el: 0.4, r: 32 }];
  const pr = presets[h % presets.length];
  return { scene, camera, target: new THREE.Vector3(-11, 0.4, 0), radius: pr.r, az0: pr.az, el: pr.el };
}

/** Project site model: isometric city-block maquette with a pin per linked scenario. */
function buildSite(pins: number, seed: string, tone: number, aspect: number): Built {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3a2e25); scene.fog = new THREE.Fog(0x3a2e25, 60, 140);
  scene.environment = R!.env; scene.environmentIntensity = 0.3;
  scene.add(new THREE.HemisphereLight(0xffe6cc, 0x3b2e24, 1.0));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.position.set(-18, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 }); scene.add(sun);
  const root = new THREE.Group(); scene.add(root);
  root.add(box(36, 0.8, 30, 0x2a211a, 0, -0.4, 0, 0.7)); root.add(box(36.4, 0.06, 30.4, tone, 0, -0.78, 0, 0.5));
  const road = 0x2f2924; root.add(box(36, 0.06, 5, road, 0, 0.03, 0), box(5, 0.06, 30, road, 3, 0.03, 0));
  for (let x = -17; x < 17; x += 4) root.add(box(1.8, 0.02, 0.18, 0xe9c98f, x, 0.07, 0));
  for (let z = -14; z < 14; z += 4) root.add(box(0.18, 0.02, 1.8, 0xe9c98f, 3, 0.07, z));
  for (let i = 0; i < 5; i++) root.add(box(0.5, 0.02, 4.2, 0xf1e6d6, 0.5 + i * 0.9, 0.08, 0));
  const h = hash(seed); const cols = [0x8a7d70, 0x6f6359, 0xa3917e, 0x7b5444, 0x5f574f];
  let k = 0;
  for (const [cx, cz] of [[-11, -9], [-11, 9], [11, -9], [11, 9], [-2, -10], [-2, 10], [15, 0], [-15, 0]] as [number, number][]) {
    for (let i = 0; i < 2; i++) { const w = 4 + ((h >> k) % 3), d = 4 + ((h >> (k + 2)) % 3), ht = 3 + ((h >> (k + 4)) % 11); k++; root.add(box(w, ht, d, cols[(h + k) % 5], cx + (i - 0.5) * 3.2, ht / 2, cz + (i ? 1 : -1) * 1.2)); }
  }
  // one pin per linked scenario, standing on the main road
  for (let i = 0; i < pins; i++) {
    const g = new THREE.Group(); const px = -12 + (i + 0.5) * (24 / Math.max(1, pins));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0xf4e9dd }))); g.children[0].position.y = 1.6;
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), new THREE.MeshStandardMaterial({ color: 0xd99a65, emissive: 0xd99a65, emissiveIntensity: 0.5, roughness: 0.3, metalness: 0.4 })); head.position.y = 3.8;
    g.add(head); g.position.set(px, 0, (i % 2 ? 1 : -1) * 1.6); shadowAll(g); root.add(g);
  }
  const camera = new THREE.PerspectiveCamera(30, aspect, 0.5, 300);
  return { scene, camera, target: new THREE.Vector3(0, 1, 0), radius: 58, az0: -0.75, el: 0.75 };
}

function frame(b: Built, az: number) {
  const { camera, target, radius, el } = b;
  camera.position.set(target.x + Math.cos(az) * Math.cos(el) * radius, target.y + Math.sin(el) * radius, target.z + Math.sin(az) * Math.cos(el) * radius * -1);
  camera.lookAt(target);
}

let queue: Promise<void> = Promise.resolve();
const later = (fn: () => void) => { queue = queue.then(() => new Promise<void>((res) => requestAnimationFrame(() => { try { fn(); } catch { /* ignore */ } res(); }))); };

type DioramaProps =
  | { kind: 'scenario'; params: Partial<SimulationParams>; seed: string; className?: string; label: string }
  | { kind: 'site'; pins: number; seed: string; tone?: number; className?: string; label: string };

export function Diorama(props: DioramaProps) {
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ b: Built; raf: number } | null>(null);
  const W = 720, H = 405;
  const sig = JSON.stringify(props.kind === 'scenario' ? [props.params, props.seed] : [props.pins, props.seed, props.tone]);
  const make = () => {
    const r = shared(); if (!r) return null;
    return props.kind === 'scenario' ? buildScenario(props.params, props.seed, W / H) : buildSite(props.pins, props.seed, props.tone ?? 0xa47753, W / H);
  };
  const paint = (b: Built, az: number) => {
    const r = shared(); const c = cv.current; if (!r || !c) return;
    r.renderer.setSize(W, H, false); frame(b, az); r.renderer.render(b.scene, b.camera);
    c.getContext('2d')?.drawImage(r.renderer.domElement, 0, 0, W, H);
  };
  useEffect(() => {
    let dead = false;
    later(() => {
      if (dead) return; const b = make(); if (!b) return;
      paint(b, b.az0); disposeObject(b.scene);
    });
    return () => { dead = true; if (live.current) { cancelAnimationFrame(live.current.raf); disposeObject(live.current.b.scene); live.current = null; } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const enter = () => {
    if (live.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const b = make(); if (!b) return;
    const st = { b, raf: 0 }; live.current = st; const t0 = performance.now();
    const loop = () => { paint(b, b.az0 + Math.sin((performance.now() - t0) / 1800) * 0.45); st.raf = requestAnimationFrame(loop); };
    st.raf = requestAnimationFrame(loop);
  };
  const leave = () => {
    const l = live.current; if (!l) return;
    cancelAnimationFrame(l.raf); paint(l.b, l.b.az0); disposeObject(l.b.scene); live.current = null;
  };
  return <canvas ref={cv} width={W} height={H} role="img" aria-label={props.label} onPointerEnter={enter} onPointerLeave={leave} className={`w-full h-auto block bg-[#2a211b] ${props.className ?? ''}`} />;
}
