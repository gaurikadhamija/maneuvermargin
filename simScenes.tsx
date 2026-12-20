import React, { useRef, useState } from 'react';
import * as THREE from 'three';
import type { SimulationOutput, ManeuverResult, TrajectoryPoint } from '../../simulation/types';
import { buildTwoWheeler, buildPedestrian, buildParkedVehicle } from '../../three/models';
import { Scene3D, SceneCtx, SceneInstance, addStageLights, buildRoadStrip, addZebra, label, mesh, std, smoothstep } from './core';
import { C, statusHex } from '../visuals';
import { addStreetEnvironment } from './environment';

const ROAD_W = 7.4;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function sampleAt(points: { t: number }[], t: number, dt: number) {
  const f = Math.min(points.length - 1, Math.max(0, t / dt));
  const i = Math.floor(f);
  return { i, j: Math.min(points.length - 1, i + 1), k: f - i };
}
function lerpPt(pts: TrajectoryPoint[], t: number, dt: number) {
  const { i, j, k } = sampleAt(pts, t, dt);
  const a = pts[i], b = pts[j];
  return {
    x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k,
    vx: a.vx + (b.vx - a.vx) * k, vz: a.vz + (b.vz - a.vz) * k,
    speed: a.speed + (b.speed - a.speed) * k,
  };
}

function marker(ctx: SceneCtx, x: number, text: string, color: number, height = 3.2, z = 0) {
  const post = mesh(new THREE.BoxGeometry(0.05, height, 0.05), new THREE.MeshBasicMaterial({ color }), x, height / 2, z, false);
  const base = mesh(new THREE.PlaneGeometry(0.12, ROAD_W), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }), x, 0.012, 0, false);
  base.rotation.x = -Math.PI / 2;
  const sp = label(text, '#' + color.toString(16).padStart(6, '0'), 0.8);
  sp.position.set(x, height + 0.4, z);
  ctx.root.add(post, base, sp);
}

function slab(ctx: SceneCtx, xa: number, xb: number, z: number, w: number, color: number, op = 0.5) {
  if (xb - xa < 0.01) return;
  const m = mesh(new THREE.BoxGeometry(xb - xa, 0.05, w), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }), (xa + xb) / 2, 0.035, z, false);
  m.castShadow = false;
  ctx.root.add(m);
}

/* ══ 1. Stopping-distance 3D engineering simulation ═══════════ */
export function StoppingSim3D({ output, className = '' }: { output: SimulationOutput; className?: string }) {
  const inst = useRef<SceneInstance | null>(null);
  const [view, setView] = useState<'overview' | 'rider' | 'side' | 'plan'>('overview');
  const o = output;
  const key = [o.requiredStopDistM, o.crossingXM, o.sightline.firstVisibleRiderXM, o.effectiveParams.hasParkedVehicle, o.braking.status].join('|');

  const build = (ctx: SceneCtx): SceneInstance => {
    const { camera, controls } = ctx;
    const pts = o.braking.points;
    const vis = o.sightline.firstVisibleRiderXM;
    const laneZ = pts[0]?.z ?? -1;
    const x0 = Math.min(o.initialRiderXM, vis) - 8;
    const x1 = o.crossingXM + 24;
    addStageLights(ctx, 40);
    buildRoadStrip(ctx, x0, x1, ROAD_W);
    addZebra(ctx, o.crossingXM, ROAD_W);
    const env = addStreetEnvironment(ctx, { x0, x1, crossingX: o.crossingXM, roadW: ROAD_W });

    const tone = new THREE.Color(statusHex(o.braking.status));
    const stopX = vis + o.requiredStopDistM;
    const rEnd = vis + o.reactionDistM;
    slab(ctx, vis, rEnd, laneZ, 1.5, 0xd99a65, 0.55);
    slab(ctx, rEnd, Math.min(stopX, x1), laneZ, 1.5, o.braking.collided ? 0xc75d4b : 0xa47753, 0.6);
    marker(ctx, vis, `HAZARD VISIBLE  ${o.sightline.sightDistanceM.toFixed(1)} m out`, 0xebc19c, 3.4);
    marker(ctx, rEnd, `BRAKE ONSET  +${o.reactionDistM.toFixed(1)} m`, 0xd99a65, 2.6);
    marker(ctx, stopX, `STOP  +${o.requiredStopDistM.toFixed(1)} m`, tone.getHex(), 3.4);
    marker(ctx, o.crossingXM, 'CROSSING', 0xf4e9dd, 4.2);
    // sight-distance dimension line on the near footpath
    const dimZ = -ROAD_W / 2 - 0.9;
    ctx.root.add(mesh(new THREE.BoxGeometry(o.crossingXM - vis, 0.04, 0.05), new THREE.MeshBasicMaterial({ color: 0xebc19c }), (vis + o.crossingXM) / 2, 0.22, dimZ, false));
    const dl = label(`SIGHT DISTANCE ${(o.crossingXM - vis).toFixed(1)} m`, '#EBC19C', 0.8);
    dl.position.set((vis + o.crossingXM) / 2, 0.9, dimZ);
    ctx.root.add(dl);

    // actual simulated stopping position
    const last = pts[pts.length - 1];
    const ring = mesh(new THREE.RingGeometry(0.55, 0.75, 40), new THREE.MeshBasicMaterial({ color: tone, side: THREE.DoubleSide, transparent: true, opacity: 0.95 }), last.x, 0.05, laneZ, false);
    ring.rotation.x = -Math.PI / 2;
    ctx.root.add(ring);
    const rl = label(`SIM STOP  ${(last.x - vis).toFixed(1)} m  ·  ${o.braking.collided ? 'IMPACT' : `CLEAR ${o.braking.minClearanceM.toFixed(2)} m`}`, '#' + tone.getHexString(), 0.8);
    rl.position.set(last.x, 1.2, laneZ + 1.6);
    ctx.root.add(rl);

    if (o.effectiveParams.hasParkedVehicle) {
      const car = buildParkedVehicle(ctx.tex.contactShadow);
      car.position.set(o.sightline.parkedCarPos.x, 0, o.sightline.parkedCarPos.z);
      car.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; });
      ctx.root.add(car);
    }
    const rider = buildTwoWheeler(ctx.tex.contactShadow);
    const ped = buildPedestrian(ctx.tex.contactShadow);
    for (const g of [rider.group, ped.group]) g.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; });
    ctx.root.add(rider.group, ped.group);

    // progressive trail (real positions, coloured by speed)
    const n = pts.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const v0 = Math.max(1, pts[0].speed);
    const cA = new THREE.Color(0xebc19c), cB = new THREE.Color(0xc75d4b), tmp = new THREE.Color();
    pts.forEach((p, i) => {
      pos.set([p.x, 0.06, p.z], i * 3);
      tmp.copy(cB).lerp(cA, clamp01(p.speed / v0));
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
    });
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true }));
    ctx.root.add(trail);

    const dur = o.durationS;
    let play = 0, holding = ctx.reduced ? dur : 0;
    const dest = {
      pos: new THREE.Vector3(), tgt: new THREE.Vector3(), from: new THREE.Vector3(), fromT: new THREE.Vector3(), k: 1, follow: false,
    };
    const midX = (vis + Math.max(stopX, o.crossingXM)) / 2;
    const goView = (v: string, snap = false) => {
      dest.follow = v === 'rider';
      if (controls) controls.enabled = !dest.follow;
      if (v === 'plan') { dest.pos.set(midX, 34, 0.01); dest.tgt.set(midX, 0, 0); }
      else if (v === 'rider') { dest.pos.set(0, 0, 0); dest.tgt.set(0, 0, 0); }
      else if (v === 'side') { dest.pos.set(midX, 4.2, 30); dest.tgt.set(midX, 0.9, 0); }
      else { dest.pos.set(vis - 8, 11.5, 19); dest.tgt.set(midX - 2, 0.2, 0); }
      dest.from.copy(camera.position);
      dest.fromT.copy(controls ? controls.target : new THREE.Vector3());
      dest.k = snap ? 1 : 0;
    };
    goView('overview', true);
    camera.position.copy(dest.pos);
    controls?.target.copy(dest.tgt);

    const pose = (t: number) => {
      const p = lerpPt(pts, t, o.dt);
      rider.group.position.set(p.x, 0, p.z);
      rider.group.rotation.y = Math.atan2(-p.vz, Math.max(0.25, p.vx));
      const spin = p.speed * 0.016 * 3.1;
      rider.frontWheel.rotation.z -= spin; rider.rearWheel.rotation.z -= spin;
      const { i, j } = sampleAt(o.pedPoints, t, o.dt);
      const a = o.pedPoints[i], b = o.pedPoints[j];
      ped.group.position.set(a.x, 0, a.z);
      if (Math.abs(b.z - a.z) > 1e-4) ped.group.rotation.y = b.z < a.z ? Math.PI : 0;
      const sw = Math.sin(t * Math.max(0.1, a.speed) * 4.2) * (a.speed > 0.05 ? 0.48 : 0.03);
      ped.leftLeg.rotation.x = sw; ped.rightLeg.rotation.x = -sw;
      ped.leftArm.rotation.x = -sw * 0.75; ped.rightArm.rotation.x = sw * 0.75;
      (ped.haloMesh.material as THREE.MeshBasicMaterial).color.set(a.visible ? 0xebc19c : 0xc75d4b);
      tg.setDrawRange(0, Math.max(2, Math.floor(clamp01(t / dur) * n)));
      return p;
    };
    pose(holding);

    const api = {
      replay: () => { play = 0; holding = 0; ctx.reduced ? (pose(dur), ctx.invalidate()) : ctx.invalidate(); },
      setView: (v: string) => { goView(v); ctx.invalidate(); },
    };
    return {
      api,
      update: (tNow, dt) => {
        let busy = false;
        if (!ctx.reduced) { env.update(tNow, dt); busy = true; }
        if (!ctx.reduced && holding < dur) { holding = Math.min(dur, holding + dt * 0.8); busy = true; }
        const p = pose(holding);
        if (dest.follow) {
          camera.position.set(p.x - 5.2, 1.9, p.z - 3.4);
          camera.lookAt(p.x + 8, 0.7, p.z + 0.4);
          busy = busy || holding < dur;
        } else if (dest.k < 1) {
          dest.k = Math.min(1, dest.k + dt / 0.9);
          const e = smoothstep(dest.k);
          camera.position.lerpVectors(dest.from, dest.pos, e);
          const tt = new THREE.Vector3().lerpVectors(dest.fromT, dest.tgt, e);
          controls?.target.copy(tt);
          camera.lookAt(tt);
          busy = true;
        }
        return busy;
      },
    };
  };

  const btn = (id: typeof view, text: string) => (
    <button
      key={id}
      onClick={() => { setView(id); inst.current?.api?.setView(id); }}
      className={`px-2.5 py-1 text-[11px] font-medium border transition-colors ${view === id ? 'bg-[#A47753] text-[#100F0E] border-[#A47753]' : 'bg-[#191715]/85 text-[#EBC19C] border-[#45352B] hover:border-[#A47753]'}`}
    >{text}</button>
  );
  return (
    <div className={`relative ${className}`}>
      <Scene3D
        className="w-full h-full min-h-[300px]"
        build={build}
        deps={[key, o.durationS]}
        camera={{ pos: [0, 8, 14], target: [0, 0.5, 0], fov: 40 }}
        fog={[60, 190]}
        ariaLabel={`3D stopping-distance simulation: reaction ${o.reactionDistM.toFixed(1)} m, braking ${o.brakingDistM.toFixed(1)} m, total ${o.requiredStopDistM.toFixed(1)} m`}
        onInstance={(i) => (inst.current = i)}
      />
      <div className="absolute top-2 left-2 flex gap-1">{btn('overview', 'Overview')}{btn('rider', 'Third person')}{btn('side', 'Side')}{btn('plan', 'Aerial')}</div>
      <button onClick={() => inst.current?.api?.replay()} className="absolute top-2 right-2 px-2.5 py-1 text-[11px] font-medium border border-[#45352B] bg-[#191715]/85 text-[#EBC19C] hover:border-[#A47753]">Replay</button>
      <div className="absolute bottom-0 left-0 right-0 px-2 pb-2 pt-6 bg-gradient-to-t from-[#100F0E]/90 to-transparent flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] font-mono text-[#e3d3c0] pointer-events-none">
        <span><i className="inline-block w-2.5 h-2.5 mr-1 align-middle bg-[#D99A65]" />Reaction {o.reactionDistM.toFixed(1)} m</span>
        <span><i className="inline-block w-2.5 h-2.5 mr-1 align-middle bg-[#A47753]" />Braking {o.brakingDistM.toFixed(1)} m</span>
        <span><i className="inline-block w-2.5 h-2.5 mr-1 align-middle" style={{ background: statusHex(o.braking.status) }} />Outcome: {o.braking.status}</span>
      </div>
    </div>
  );
}

/* ══ 2. Vehicle trajectories — ribbons lifted by speed ════════ */
const MODE_COL: Record<string, number> = { braking: 0xa47753, steering: 0xebc19c, combined: 0xd99a65 };
export function Trajectory3D({ output, className = '' }: { output: SimulationOutput; className?: string }) {
  const o = output;
  const modes: ManeuverResult[] = [o.braking, o.steering, o.combined];
  const key = modes.map((m) => m.minClearanceM.toFixed(3) + m.points.length).join('|') + o.crossingXM;
  const build = (ctx: SceneCtx): SceneInstance => {
    const xs = modes.flatMap((m) => m.points.map((p) => p.x));
    const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs, o.crossingXM) + 6;
    addStageLights(ctx, 40);
    buildRoadStrip(ctx, x0, x1, ROAD_W);
    addZebra(ctx, o.crossingXM, ROAD_W);
    const H = 0.075; // metres of height per m/s
    const v0 = Math.max(...modes.map((m) => m.points[0].speed));
    // speed gauge pole
    const gx = x0 + 1.5, gz = -ROAD_W / 2 - 0.4;
    ctx.root.add(mesh(new THREE.BoxGeometry(0.04, v0 * H, 0.04), std(0x8b7e72, 0.4, 0.6), gx, (v0 * H) / 2 + 0.15, gz, false));
    for (let v = 0; v <= v0; v += 5) {
      const tick = mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), std(0xebc19c), gx, 0.15 + v * H, gz, false);
      ctx.root.add(tick);
      if (v > 0) { const l = label(`${v} m/s`, '#EBC19C', 0.55); l.position.set(gx - 0.9, 0.15 + v * H, gz); ctx.root.add(l); }
    }
    const beads: { m: THREE.Mesh; pts: TrajectoryPoint[] }[] = [];
    const geos: { g: THREE.BufferGeometry; total: number }[] = [];
    modes.forEach((m) => {
      const color = MODE_COL[m.id];
      const step = Math.max(1, Math.floor(m.points.length / 120));
      const sel = m.points.filter((_, i) => i % step === 0 || i === m.points.length - 1);
      const curve = new THREE.CatmullRomCurve3(sel.map((p) => new THREE.Vector3(p.x, 0.15 + p.speed * H, p.z)));
      const tube = new THREE.TubeGeometry(curve, sel.length * 2, 0.07, 7, false);
      const tm = mesh(tube, new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4, emissive: color, emissiveIntensity: 0.12 }), 0, 0, 0, true);
      ctx.root.add(tm);
      geos.push({ g: tube, total: tube.index!.count });
      tube.setDrawRange(0, ctx.reduced ? tube.index!.count : 0);
      // floor shadow track + drop lines
      const fl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(sel.map((p) => new THREE.Vector3(p.x, 0.03, p.z))), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
      ctx.root.add(fl);
      const seg: THREE.Vector3[] = [];
      sel.forEach((p, i) => { if (i % 6 === 0) seg.push(new THREE.Vector3(p.x, 0.03, p.z), new THREE.Vector3(p.x, 0.15 + p.speed * H, p.z)); });
      ctx.root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22 })));
      const bead = mesh(new THREE.SphereGeometry(0.17, 14, 14), new THREE.MeshBasicMaterial({ color: 0xf4e9dd }), 0, 0, 0, false);
      ctx.root.add(bead);
      beads.push({ m: bead, pts: m.points });
      // minimum clearance pin
      const mp = lerpPt(m.points, m.timeAtMinClearanceS, o.dt);
      const pin = mesh(new THREE.ConeGeometry(0.16, 0.45, 12), new THREE.MeshBasicMaterial({ color: statusHex(m.status) as any }), mp.x, 0.45 + 0.15 + mp.speed * H, mp.z, false);
      pin.rotation.x = Math.PI;
      ctx.root.add(pin);
      const pl = label(`${m.label.split(' ')[0].toUpperCase()}  ${m.minClearanceM.toFixed(2)} m`, '#' + color.toString(16).padStart(6, '0'), 0.6);
      pl.position.set(mp.x, 1.2 + mp.speed * H, mp.z + (m.id === 'steering' ? -0.8 : 0.8));
      ctx.root.add(pl);
    });
    // pedestrian path on the road surface
    const pp = new THREE.Line(new THREE.BufferGeometry().setFromPoints(o.pedPoints.map((p) => new THREE.Vector3(p.x, 0.06, p.z))), new THREE.LineBasicMaterial({ color: 0xf4e9dd }));
    ctx.root.add(pp);
    const pm = mesh(new THREE.CapsuleGeometry(0.2, 0.9, 4, 10), std(0xf4e9dd, 0.6), 0, 0.7, 0);
    ctx.root.add(pm);
    const dur = o.durationS;
    let tt = ctx.reduced ? dur : 0;
    const place = () => {
      beads.forEach((b) => {
        const p = lerpPt(b.pts, tt, o.dt);
        b.m.position.set(p.x, 0.15 + p.speed * H, p.z);
      });
      const { i } = sampleAt(o.pedPoints, tt, o.dt);
      pm.position.set(o.pedPoints[i].x, 0.7, o.pedPoints[i].z);
      geos.forEach((g) => g.g.setDrawRange(0, Math.floor(g.total * clamp01(tt / dur))));
    };
    place();
    return {
      update: (_t, dt) => {
        if (ctx.reduced || tt >= dur) return false;
        tt = Math.min(dur, tt + dt * 0.7);
        place();
        return true;
      },
    };
  };
  return (
    <div className={className}>
      <Scene3D className="w-full h-full min-h-[300px]" build={build} deps={[key]} camera={{ pos: [o.crossingXM - 16, 9, 13], target: [o.crossingXM - 10, 0.8, 0], fov: 40 }} fog={[50, 150]}
        ariaLabel="3D vehicle trajectories for braking, steering and combined manoeuvres; height shows speed" />
    </div>
  );
}

/* ══ 3. Monte-Carlo 3D histogram (clearance × reaction-time tercile) ══ */
export function MonteCarlo3D({ output, className = '' }: { output: SimulationOutput; className?: string }) {
  const mc = output.monteCarlo;
  const key = mc.samples.length + '|' + mc.histogram.map((h) => h.count).join(',');
  const build = (ctx: SceneCtx): SceneInstance => {
    addStageLights(ctx, 16);
    const hist = mc.histogram, nb = hist.length;
    const rts = mc.samples.map((s) => s.reactionTimeS).sort((a, b) => a - b);
    const cuts = [rts[Math.floor(rts.length / 3)], rts[Math.floor((rts.length * 2) / 3)]];
    const cell = new Array(nb * 3).fill(0);
    mc.samples.forEach((s) => {
      let bi = 0, d = Infinity;
      hist.forEach((h, i) => { const dd = Math.abs(h.midpoint - s.minClearanceM); if (dd < d) { d = dd; bi = i; } });
      const layer = s.reactionTimeS < cuts[0] ? 0 : s.reactionTimeS < cuts[1] ? 1 : 2;
      cell[bi * 3 + layer]++;
    });
    const maxC = Math.max(1, ...cell);
    const sx = 1.25, sz = 1.5, H = 5 / maxC;
    const ox = -(nb - 1) * sx / 2;
    ctx.root.add(mesh(new THREE.BoxGeometry(nb * sx + 1.2, 0.2, 3 * sz + 1), std(0x2a231e, 0.9), 0, -0.1, 0, false));
    const grid = new THREE.GridHelper(nb * sx, nb, 0x6e5440, 0x3a2f27);
    grid.position.y = 0.002; grid.scale.z = (3 * sz) / (nb * sx);
    ctx.root.add(grid);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.25 }), nb * 3);
    inst.castShadow = true; inst.receiveShadow = true;
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const targets: number[] = [];
    for (let b = 0; b < nb; b++) for (let l = 0; l < 3; l++) {
      const idx = b * 3 + l;
      targets.push(cell[idx] * H);
      col.set(hist[b].feasible ? 0xd99a65 : 0xc75d4b).lerp(new THREE.Color(0xf4e9dd), l * 0.14);
      inst.setColorAt(idx, col);
    }
    ctx.root.add(inst);
    const draw = (k: number) => {
      for (let b = 0; b < nb; b++) for (let l = 0; l < 3; l++) {
        const h = Math.max(0.001, targets[b * 3 + l] * k);
        dummy.position.set(ox + b * sx, h / 2, (l - 1) * sz);
        dummy.scale.set(sx * 0.78, h, sz * 0.78);
        dummy.updateMatrix();
        inst.setMatrixAt(b * 3 + l, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    hist.forEach((h, b) => { const l = label(h.bucket, h.feasible ? '#EBC19C' : '#E08B7A', 0.5); l.position.set(ox + b * sx, 0.05, 3 * sz / 2 + 0.7); ctx.root.add(l); });
    ['fast reaction', 'mid', 'slow reaction'].forEach((t, l) => { const s = label(t, '#a89888', 0.5); s.position.set(ox - 1.5, 0.3, (l - 1) * sz); ctx.root.add(s); });
    const mx = label(`MAX ${maxC} runs/cell`, '#F4E9DD', 0.55); mx.position.set(ox + 1, 5.6, 0); ctx.root.add(mx);
    let k = ctx.reduced ? 1 : 0;
    draw(k);
    return { update: (_t, dt) => { if (k >= 1) return false; k = Math.min(1, k + dt / 1.1); draw(smoothstep(k)); return k < 1; } };
  };
  return <Scene3D className={`w-full h-full min-h-[280px] ${className}`} build={build} deps={[key]} camera={{ pos: [9, 8, 11], target: [0, 1.6, 0], fov: 38 }}
    ariaLabel={`3D histogram of ${mc.sampleCount} Monte Carlo runs by minimum clearance bucket and reaction-time tercile`} />;
}

/* ══ 4. Risk surface: smoothed feasibility over friction × reaction ══ */
export function RiskSurface3D({ output, className = '' }: { output: SimulationOutput; className?: string }) {
  const mc = output.monteCarlo;
  const p = output.effectiveParams;
  const key = mc.samples.length + '|' + mc.feasibleRate + '|' + p.friction + '|' + p.reactionTimeS;
  const build = (ctx: SceneCtx): SceneInstance => {
    addStageLights(ctx, 14);
    const S = mc.samples;
    const f0 = Math.min(...S.map((s) => s.friction)), f1 = Math.max(...S.map((s) => s.friction));
    const r0 = Math.min(...S.map((s) => s.reactionTimeS)), r1 = Math.max(...S.map((s) => s.reactionTimeS));
    const N = 36, W = 8, D = 6, H = 3.2;
    const bw = 0.16;
    const at = (fi: number, ri: number) => {
      const f = f0 + (f1 - f0) * fi, r = r0 + (r1 - r0) * ri;
      let ws = 0, vs = 0;
      for (const s of S) {
        const df = (s.friction - f) / ((f1 - f0) * bw + 1e-6), dr = (s.reactionTimeS - r) / ((r1 - r0) * bw + 1e-6);
        const w = Math.exp(-(df * df + dr * dr) / 2);
        ws += w; vs += w * (s.feasible ? 1 : 0);
      }
      return ws > 1e-4 ? vs / ws : 0;
    };
    const geo = new THREE.PlaneGeometry(W, D, N, N);
    geo.rotateX(-Math.PI / 2);
    const posA = geo.attributes.position;
    const cols = new Float32Array(posA.count * 3);
    const vals = new Float32Array(posA.count);
    const lo = new THREE.Color(0xc75d4b), mid = new THREE.Color(0xd99a65), hi = new THREE.Color(0x8ca67b), c = new THREE.Color();
    for (let i = 0; i < posA.count; i++) {
      const fi = (posA.getX(i) + W / 2) / W, ri = (posA.getZ(i) + D / 2) / D;
      const v = at(fi, ri);
      vals[i] = v;
      if (v < 0.5) c.copy(lo).lerp(mid, v * 2); else c.copy(mid).lerp(hi, (v - 0.5) * 2);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const surf = mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }), 0, 0, 0);
    ctx.root.add(surf);
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: 0x14110f, transparent: true, opacity: 0.12 }));
    ctx.root.add(wire);
    ctx.root.add(mesh(new THREE.BoxGeometry(W + 0.6, 0.14, D + 0.6), std(0x2a231e, 0.9), 0, -0.1, 0, false));
    const plane = mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ color: 0xf4e9dd, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), 0, H * 0.5, 0, false);
    plane.rotation.x = -Math.PI / 2;
    ctx.root.add(plane);
    const pl = label('50 % feasible', '#F4E9DD', 0.5); pl.position.set(W / 2 + 0.2, H * 0.5, -D / 2); ctx.root.add(pl);
    const lx = label(`friction μ ${f0.toFixed(2)} → ${f1.toFixed(2)}`, '#EBC19C', 0.55); lx.position.set(0, 0.05, D / 2 + 0.6); ctx.root.add(lx);
    const lz = label(`reaction ${r0.toFixed(2)} → ${r1.toFixed(2)} s`, '#EBC19C', 0.55); lz.position.set(W / 2 + 0.9, 0.05, 0); ctx.root.add(lz);
    // current-parameter pin (value read from the same smoothed field)
    const px = ((p.friction - f0) / (f1 - f0 || 1) - 0.5) * W, pz = ((p.reactionTimeS - r0) / (r1 - r0 || 1) - 0.5) * D;
    const pv = at(Math.min(1, Math.max(0, (p.friction - f0) / (f1 - f0 || 1))), Math.min(1, Math.max(0, (p.reactionTimeS - r0) / (r1 - r0 || 1))));
    ctx.root.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, H * 0.9, 6), new THREE.MeshBasicMaterial({ color: 0xf4e9dd }), px, (H * 0.9) / 2, pz, false));
    const pin = mesh(new THREE.SphereGeometry(0.14, 14, 14), new THREE.MeshBasicMaterial({ color: 0xf4e9dd }), px, pv * H + 0.1, pz, false);
    ctx.root.add(pin);
    const tl = label(`THIS SCENARIO ≈ ${(pv * 100).toFixed(0)} %`, '#F4E9DD', 0.55); tl.position.set(px, H * 0.9 + 0.4, pz); ctx.root.add(tl);
    // rise animation
    let k = ctx.reduced ? 1 : 0;
    const apply = (e: number) => {
      for (let i = 0; i < posA.count; i++) posA.setY(i, vals[i] * H * e);
      posA.needsUpdate = true;
      geo.computeVertexNormals();
      wire.geometry.dispose();
      wire.geometry = new THREE.WireframeGeometry(geo);
      pin.position.y = pv * H * e + 0.1;
    };
    apply(k);
    return { update: (_t, dt) => { if (k >= 1) return false; k = Math.min(1, k + dt / 1.2); apply(smoothstep(k)); return k < 1; } };
  };
  return <Scene3D className={`w-full h-full min-h-[280px] ${className}`} build={build} deps={[key]} camera={{ pos: [8, 6, 9], target: [0, 1, 0], fov: 38 }}
    ariaLabel={`Risk surface: probability of a feasible manoeuvre across friction and reaction time, ${output.monteCarlo.feasibleRate.toFixed(0)} percent overall`} />;
}

/* ══ 5. Clearance comparison — dimensional disc stack ═════════ */
export function Clearance3D({ output, className = '' }: { output: SimulationOutput; className?: string }) {
  const modes = [output.braking, output.steering, output.combined];
  const key = modes.map((m) => m.minClearanceM.toFixed(3)).join('|');
  const build = (ctx: SceneCtx): SceneInstance => {
    addStageLights(ctx, 12);
    const maxAbs = Math.max(1, ...modes.map((m) => Math.abs(m.minClearanceM)));
    const H = 3 / maxAbs;
    ctx.root.add(mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.2, 64), std(0x2a231e, 0.85), 0, -0.1, 0, false));
    const zero = mesh(new THREE.RingGeometry(0.0, 6.0, 64), new THREE.MeshBasicMaterial({ color: 0xf4e9dd, transparent: true, opacity: 0.08, side: THREE.DoubleSide }), 0, 0.01, 0, false);
    zero.rotation.x = -Math.PI / 2; ctx.root.add(zero);
    const zl = label('0 m  ·  contact', '#C75D4B', 0.55); zl.position.set(4.9, 0.2, 2.4); ctx.root.add(zl);
    const discs: { m: THREE.Mesh; h: number; cap: THREE.Mesh }[] = [];
    modes.forEach((m, i) => {
      const x = (i - 1) * 3.6;
      const h = m.minClearanceM * H;
      const hh = Math.max(0.02, Math.abs(h));
      const color = statusHex(m.status);
      const cyl = mesh(new THREE.CylinderGeometry(1.15, 1.15, 1, 48), new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.45 }), x, 0, 0);
      const cap = mesh(new THREE.TorusGeometry(1.15, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xf4e9dd }), x, 0, 0, false);
      cap.rotation.x = Math.PI / 2;
      ctx.root.add(cyl, cap);
      discs.push({ m: cyl, h, cap });
      const l = label(`${m.label.split(' ')[0].toUpperCase()}  ${m.minClearanceM.toFixed(2)} m`, '#' + new THREE.Color(color).getHexString(), 0.7);
      l.position.set(x, Math.max(h, 0) + 0.9, 0); ctx.root.add(l);
      const sub = label(`${m.status}  ·  peak μ-use ${(m.peakFrictionUtil * 100).toFixed(0)} %`, '#a89888', 0.5);
      sub.position.set(x, -0.55, 1.9); ctx.root.add(sub);
      void hh;
    });
    let k = ctx.reduced ? 1 : 0;
    const apply = (e: number) => discs.forEach((d) => {
      const h = d.h * e, a = Math.max(0.02, Math.abs(h));
      d.m.scale.y = a; d.m.position.y = h >= 0 ? a / 2 : -a / 2;
      d.cap.position.y = h >= 0 ? a : -a;
    });
    apply(k);
    return { update: (_t, dt) => { if (k >= 1) return false; k = Math.min(1, k + dt / 0.9); apply(smoothstep(k)); return k < 1; } };
  };
  return <Scene3D className={`w-full h-full min-h-[260px] ${className}`} build={build} deps={[key]} camera={{ pos: [0, 6, 11], target: [0, 1, 0], fov: 38 }}
    ariaLabel={`Minimum clearance: braking ${modes[0].minClearanceM.toFixed(2)} m, steering ${modes[1].minClearanceM.toFixed(2)} m, combined ${modes[2].minClearanceM.toFixed(2)} m`} />;
}
