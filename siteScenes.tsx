import { addStreetEnvironment } from './environment';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimulationOutput, SimulationParams } from '../../simulation/types';
import { buildTwoWheeler, buildPedestrian, buildParkedVehicle, buildStreetLamp, buildRefugeIsland, buildSpeedTable } from '../../three/models';
import { createProceduralTextures, TextureBundle } from '../../three/proceduralTextures';
import { Scene3D, SceneCtx, SceneInstance, addStageLights, buildRoadStrip, addZebra, label, mesh, std, smoothstep, disposeObject } from './core';
import { RoadThumb, statusHex } from '../visuals';

const ROAD_W = 7.4;
type Tone = 'feasible' | 'marginal' | 'insufficient';
const shadowAll = (g: THREE.Object3D) => g.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; c.receiveShadow = true; } });

function lamps(ctx: SceneCtx, x0: number, x1: number, lit = true) {
  const out: ReturnType<typeof buildStreetLamp>[] = [];
  for (let x = x0; x <= x1; x += 14) {
    for (const s of [-1, 1]) {
      const l = buildStreetLamp(s);
      l.group.position.set(x, 0.16, s * (ROAD_W / 2 + 0.55));
      l.pointLight.intensity = 0; // emissive only: keeps the light count constant and cheap
      if (!lit) { l.bulbMat.emissiveIntensity = 0.2; }
      ctx.root.add(l.group);
      out.push(l);
    }
  }
  return out;
}

/* ══ Overview hero: live intersection with moving traffic ═════ */
export function HeroRoad3D({ className = '', fallbackParams, riskTone = 'marginal' }: { className?: string; fallbackParams?: Partial<SimulationParams>; riskTone?: Tone }) {
  const speed = (fallbackParams?.riderSpeedKmh ?? 40) / 3.6;
  const parked = fallbackParams?.hasParkedVehicle ?? true;
  const build = (ctx: SceneCtx): SceneInstance => {
    addStageLights(ctx, 40);
    buildRoadStrip(ctx, -40, 40, ROAD_W);
    addZebra(ctx, 6, ROAD_W);
    const env = addStreetEnvironment(ctx, { x0: -40, x1: 40, crossingX: 6, roadW: ROAD_W, traffic: false, seed: 5 });
    lamps(ctx, -35, 35);
    if (parked) { const car = buildParkedVehicle(ctx.tex.contactShadow); car.position.set(-1, 0, 2.45); shadowAll(car); ctx.root.add(car); }
    const car2 = buildParkedVehicle(ctx.tex.contactShadow, 0x5a4636); car2.position.set(17, 0, 2.45); shadowAll(car2); ctx.root.add(car2);
    const rider = buildTwoWheeler(ctx.tex.contactShadow); shadowAll(rider.group); ctx.root.add(rider.group);
    const oncoming = buildTwoWheeler(ctx.tex.contactShadow); shadowAll(oncoming.group); oncoming.group.rotation.y = Math.PI; ctx.root.add(oncoming.group);
    const ped = buildPedestrian(ctx.tex.contactShadow); shadowAll(ped.group); ctx.root.add(ped.group);
    const tone = new THREE.Color(statusHex(riskTone));
    (ped.haloMesh.material as THREE.MeshBasicMaterial).color.copy(tone);
    const place = (t: number) => {
      const span = 70, v = Math.max(5, speed * 0.7);
      rider.group.position.set(-35 + ((t * v) % span), 0, -1.1);
      oncoming.group.position.set(35 - ((t * v * 0.8 + 20) % span), 0, 1.0);
      rider.frontWheel.rotation.z -= v * 0.016 * 3; rider.rearWheel.rotation.z -= v * 0.016 * 3;
      const cyc = (t % 16) / 16; // 0..1: wait, cross, wait
      const k = smoothstep((cyc - 0.15) / 0.55);
      ped.group.position.set(6.4, 0, 3.4 - k * 6.8);
      ped.group.rotation.y = Math.PI;
      const sw = k > 0 && k < 1 ? Math.sin(t * 7) * 0.48 : 0.03;
      ped.leftLeg.rotation.x = sw; ped.rightLeg.rotation.x = -sw; ped.leftArm.rotation.x = -sw * 0.7; ped.rightArm.rotation.x = sw * 0.7;
    };
    place(ctx.reduced ? 5 : 0);
    ctx.camera.position.set(-2, 3.6, 9.5);
    ctx.camera.lookAt(7, 0.9, -1);
    return { update: (t, dt) => { env.update(t, dt); place(t); ctx.camera.position.x = -2 + Math.sin(t * 0.12) * 1.2; ctx.camera.lookAt(7, 0.9, -1); return true; } };
  };
  return (
    <Scene3D className={className} build={build} deps={[speed, parked, riskTone]} orbit={false} fog={[40, 150]} camera={{ pos: [-2, 3.6, 9.5], target: [7, 0.9, -1], fov: 40 }}
      ariaLabel="Live 3D urban road section with a two-wheeler, oncoming traffic and a pedestrian crossing"
      fallback={<RoadThumb params={fallbackParams ?? {}} />} />
  );
}

/* ══ Intervention laboratory: before / after road infrastructure ══ */
export function Intervention3D({ before, after, className = '' }: { before: SimulationOutput; after: SimulationOutput; className?: string }) {
  const [mode, setMode] = useState<'before' | 'after'>('after');
  const inst = useRef<SceneInstance | null>(null);
  const key = [before, after].map((o) => `${o.crossingXM}|${o.requiredStopDistM.toFixed(2)}|${o.sightline.sightDistanceM.toFixed(2)}|${o.effectiveParams.hasParkedVehicle}|${o.effectiveParams.hasRefugeIsland}|${o.effectiveParams.hasTrafficCalming}|${o.effectiveParams.improvedLighting}`).join('#');

  const build = (ctx: SceneCtx): SceneInstance => {
    const outs = [before, after];
    const x0 = Math.min(...outs.map((o) => o.sightline.firstVisibleRiderXM)) - 12;
    const x1 = Math.max(...outs.map((o) => o.crossingXM)) + 22;
    addStageLights(ctx, 45);
    buildRoadStrip(ctx, x0, x1, ROAD_W);
    addStreetEnvironment(ctx, { x0, x1, crossingX: after.crossingXM, roadW: ROAD_W, traffic: true, seed: 3 });
    const litAfter = after.effectiveParams.improvedLighting;
    lamps(ctx, Math.ceil(x0 / 14) * 14, x1, litAfter);
    const groups = outs.map((o, gi) => {
      const g = new THREE.Group();
      const p = o.effectiveParams;
      const cx = o.crossingXM;
      const zebra = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, ROAD_W - 1.2), std(0xf1e6d6, 0.65), 8);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 8; i++) { m4.makeRotationX(-Math.PI / 2).setPosition(cx - 3.5 + i * 1.0, 0.008, 0); zebra.setMatrixAt(i, m4); }
      g.add(zebra);
      if (p.hasParkedVehicle) { const car = buildParkedVehicle(ctx.tex.contactShadow); car.position.set(o.sightline.parkedCarPos.x, 0, o.sightline.parkedCarPos.z); shadowAll(car); g.add(car); }
      if (p.hasRefugeIsland) { const r = buildRefugeIsland(); r.position.set(cx, 0, 0); shadowAll(r); g.add(r); }
      if (p.hasTrafficCalming) { const t = buildSpeedTable(); t.position.set(cx - 11, 0, 0); shadowAll(t); g.add(t); }
      // sight wedge on the road surface: rider eye → crossing waiting area
      const vis = o.sightline.firstVisibleRiderXM;
      const tri = new THREE.Shape();
      tri.moveTo(vis, -1.1); tri.lineTo(cx, 3.9); tri.lineTo(cx, 2.1); tri.closePath();
      const wedge = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: statusHex(o.combined.status), transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      wedge.rotation.x = -Math.PI / 2; wedge.position.y = 0.03; g.add(wedge);
      // required stopping distance bar from first sight
      const bar = mesh(new THREE.BoxGeometry(o.requiredStopDistM, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: statusHex(o.combined.status) }), vis + o.requiredStopDistM / 2, 0.06, -ROAD_W / 2 - 0.9, false);
      g.add(bar);
      const lb = label(`${gi === 0 ? 'BEFORE' : 'AFTER'}  stop ${o.requiredStopDistM.toFixed(1)} m · sight ${o.sightline.sightDistanceM.toFixed(1)} m`, '#' + new THREE.Color(statusHex(o.combined.status)).getHexString(), 0.7);
      lb.position.set(vis + o.requiredStopDistM / 2, 1.0, -ROAD_W / 2 - 0.9); g.add(lb);
      // rider at first-sight position
      const rider = buildTwoWheeler(ctx.tex.contactShadow); shadowAll(rider.group); rider.group.position.set(vis, 0, -1.1); g.add(rider.group);
      ctx.root.add(g);
      return g;
    });
    let cur = mode === 'after' ? 1 : 0, tgt = cur, anim = 1;
    const apply = (k: number) => groups.forEach((g, i) => {
      const w = i === tgt ? smoothstep(k) : 1 - smoothstep(k);
      const vis = Math.max(0.0001, w);
      g.visible = w > 0.001;
      g.scale.set(1, vis, 1);
    });
    groups.forEach((g, i) => g.scale.set(1, i === tgt ? 1 : 0.0001, 1));
    groups[1 - tgt].visible = false;
    const mid = (x0 + x1) / 2;
    ctx.camera.position.set(mid - 6, 8.5, 13);
    ctx.controls?.target.set(mid + 2, 0.4, 0);
    ctx.camera.lookAt(mid + 2, 0.4, 0);
    return {
      api: { show: (m: string) => { tgt = m === 'after' ? 1 : 0; if (tgt === cur) return; anim = ctx.reduced ? 1 : 0; cur = tgt; ctx.reduced ? apply(1) : void 0; ctx.invalidate(); } },
      update: (_t, dt) => { if (anim >= 1) { apply(1); return false; } anim = Math.min(1, anim + dt / 0.7); apply(anim); return anim < 1; },
    };
  };

  const tab = (m: 'before' | 'after', t: string) => (
    <button key={m} onClick={() => { setMode(m); inst.current?.api?.show(m); }}
      className={`px-3 py-1 text-[11px] font-medium border ${mode === m ? 'bg-[#A47753] text-[#100F0E] border-[#A47753]' : 'bg-[#191715]/85 text-[#EBC19C] border-[#45352B] hover:border-[#A47753]'}`}>{t}</button>
  );
  return (
    <div className={`relative ${className}`}>
      <Scene3D className="w-full h-full min-h-[320px]" build={build} deps={[key]} fog={[60, 160]} camera={{ pos: [0, 9, 14], target: [0, 0.4, 0], fov: 40 }}
        ariaLabel="3D road before and after interventions" onInstance={(i) => (inst.current = i)} />
      <div className="absolute top-2 left-2 flex gap-1">{tab('before', 'Before')}{tab('after', 'With fixes')}</div>
    </div>
  );
}

/* ══ Scenario / run thumbnails: one shared offscreen renderer ══ */
let shared: { r: THREE.WebGLRenderer; tex: TextureBundle } | null = null;
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, string>();

function getShared() {
  if (shared) return shared;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  r.setPixelRatio(1);
  r.setSize(480, 270, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  shared = { r, tex: createProceduralTextures(2) };
  return shared;
}

function renderThumb(p: Partial<SimulationParams>, tone?: Tone): string {
  const { r, tex } = getShared();
  const scene = new THREE.Scene();
  const vis = Math.min(1, Math.max(0.15, (p.visibilityM ?? 40) / 50));
  scene.background = new THREE.Color(0x14110f);
  scene.fog = new THREE.Fog(0x14110f, 8 + 50 * vis * 0.5, 22 + 110 * vis);
  const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 200);
  const root = new THREE.Group();
  scene.add(root);
  const ctx = { root, tex, renderer: r, scene, camera: cam, controls: null, reduced: true, invalidate() {} } as unknown as SceneCtx;
  root.add(new THREE.HemisphereLight(0xf2d7bb, 0x2a1f18, 1.7));
  const sun = new THREE.DirectionalLight(p.improvedLighting ? 0xfff0d8 : 0xffd2a3, 2.2);
  sun.position.set(-10, 14, 8);
  root.add(sun);
  buildRoadStrip(ctx, -34, 40, ROAD_W);
  addZebra(ctx, 4, ROAD_W);
  const cx = p.crossingRelocatedM ?? 0;
  if (p.hasParkedVehicle) { const c = buildParkedVehicle(tex.contactShadow); c.position.set(cx - (p.parkedVehicleOffsetM ?? 4) - 2.2, 0, 2.45); root.add(c); }
  if (p.hasRefugeIsland) { const i = buildRefugeIsland(); i.position.set(cx, 0, 0); root.add(i); }
  if (p.hasTrafficCalming) { const t = buildSpeedTable(); t.position.set(cx - 9, 0, 0); root.add(t); }
  const lit = p.improvedLighting;
  for (let x = -28; x <= 36; x += 14) for (const s of [-1, 1]) {
    const l = buildStreetLamp(s); l.group.position.set(x, 0.16, s * (ROAD_W / 2 + 0.55)); l.pointLight.intensity = 0;
    if (!lit) l.bulbMat.emissiveIntensity = 0.25; root.add(l.group);
  }
  const rider = buildTwoWheeler(tex.contactShadow); rider.group.position.set(cx - 14, 0, -1.1); root.add(rider.group);
  const ped = buildPedestrian(tex.contactShadow); ped.group.position.set(cx, 0, 2.9); ped.group.rotation.y = Math.PI; root.add(ped.group);
  (ped.haloMesh.material as THREE.MeshBasicMaterial).color.set(statusHex(tone ?? 'marginal'));
  // camera angle chosen from the scenario's own characteristics
  if (p.hasParkedVehicle) { cam.position.set(cx - 22, 1.7, -3.2); cam.lookAt(cx, 0.9, 1.2); }
  else if (p.hasRefugeIsland) { cam.position.set(cx - 7, 8.5, 9.5); cam.lookAt(cx + 1, 0, 0); }
  else if (p.hasTrafficCalming) { cam.position.set(cx - 18, 3.2, 8); cam.lookAt(cx - 4, 0.3, 0); }
  else { cam.position.set(cx - 11, 4.6, 9); cam.lookAt(cx + 2, 0.5, 0); }
  r.render(scene, cam);
  const url = r.domElement.toDataURL('image/jpeg', 0.82);
  disposeObject(root);
  return url;
}

export function RoadThumb3D({ params, className = '', tone }: { params: Partial<SimulationParams>; animated?: boolean; className?: string; tone?: Tone }) {
  const key = JSON.stringify([params, tone]);
  const [src, setSrc] = useState<string | null>(cache.get(key) ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (cache.has(key)) { setSrc(cache.get(key)!); return; }
    let live = true;
    queue = queue.then(() => new Promise<void>((res) => setTimeout(() => {
      try { const u = renderThumb(params, tone); cache.set(key, u); if (live) setSrc(u); }
      catch { if (live) setFailed(true); }
      res();
    }, 0)));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (failed) return <RoadThumb params={params} tone={tone} className={className} />;
  return (
    <div className={`relative w-full aspect-[16/9] bg-[#191715] overflow-hidden ${className}`}>
      {src ? <img src={src} alt="3D preview of the road environment" className="w-full h-full object-cover" draggable={false} /> : <div className="w-full h-full animate-pulse" />}
    </div>
  );
}

/* ══ Safety outcomes: dimensional columns with axes ═══════════ */
export function Outcomes3D({ data, className = '' }: { data: { name: string; clearance: number; status: Tone }[]; className?: string }) {
  const key = data.map((d) => d.clearance.toFixed(3) + d.status).join('|');
  const build = (ctx: SceneCtx): SceneInstance => {
    addStageLights(ctx, 12);
    const n = data.length;
    const maxAbs = Math.max(1, ...data.map((d) => Math.abs(d.clearance)));
    const nice = Math.ceil(maxAbs);
    const H = 3 / nice, sx = 0.9, W = n * sx + 1;
    ctx.root.add(mesh(new THREE.BoxGeometry(W, 0.16, 2.4), std(0x2a231e, 0.88), 0, -0.08, 0, false));
    // back wall with gridlines at integer metres
    for (let v = -nice; v <= nice; v++) {
      const line = mesh(new THREE.BoxGeometry(W, v === 0 ? 0.03 : 0.012, 0.012), new THREE.MeshBasicMaterial({ color: v === 0 ? 0xc75d4b : 0x5a4838 }), 0, v * H, -1.15, false);
      ctx.root.add(line);
      if (v !== 0 && (nice <= 4 || v % 2 === 0)) { const l = label(`${v} m`, '#a89888', 0.4); l.position.set(-W / 2 - 0.45, v * H, -1.15); ctx.root.add(l); }
    }
    const z0 = label('0 · contact', '#C75D4B', 0.4); z0.position.set(-W / 2 - 0.55, 0.1, -1.15); ctx.root.add(z0);
    const cols: { m: THREE.Mesh; h: number }[] = [];
    const ox = -((n - 1) * sx) / 2;
    data.forEach((d, i) => {
      const m = mesh(new THREE.BoxGeometry(sx * 0.62, 1, 0.9), new THREE.MeshStandardMaterial({ color: statusHex(d.status), roughness: 0.4, metalness: 0.3 }), ox + i * sx, 0, 0);
      ctx.root.add(m);
      cols.push({ m, h: d.clearance * H });
      if (n <= 10) { const l = label(d.clearance.toFixed(2), '#F4E9DD', 0.4); l.position.set(ox + i * sx, Math.max(0, d.clearance * H) + 0.4, 0.5); ctx.root.add(l); }
    });
    let k = ctx.reduced ? 1 : 0;
    const apply = (e: number) => cols.forEach((c) => { const h = c.h * e, a = Math.max(0.015, Math.abs(h)); c.m.scale.y = a; c.m.position.y = h >= 0 ? a / 2 : -a / 2; });
    apply(k);
    return { update: (_t, dt) => { if (k >= 1) return false; k = Math.min(1, k + dt / 0.9); apply(smoothstep(k)); return k < 1; } };
  };
  return <Scene3D className={className} build={build} deps={[key]} camera={{ pos: [3.6, 3.2, 6.4], target: [0, 0.4, 0], fov: 38 }}
    ariaLabel={`Minimum clearance of the latest ${data.length} runs in metres`} />;
}
