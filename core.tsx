import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createProceduralTextures, TextureBundle } from '../../three/proceduralTextures';
import { usePrefersReducedMotion } from '../visuals';

/* ──────────────────────────────────────────────────────────────
   Shared engineering-scene runtime.
   • one renderer per visible scene, paused off-screen
   • on-demand rendering under reduced motion
   • full geometry / material / texture disposal on rebuild + unmount
   • graceful fallback when WebGL is unavailable
   ────────────────────────────────────────────────────────────── */

export interface SceneCtx {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls | null;
  renderer: THREE.WebGLRenderer;
  root: THREE.Group;
  tex: TextureBundle;
  reduced: boolean;
  invalidate: () => void;
}

export interface SceneInstance {
  /** Called every frame while visible; return true to keep animating. */
  update?: (t: number, dt: number) => boolean | void;
  /** Imperative API exposed to the owning component. */
  api?: Record<string, (...a: any[]) => void>;
}

export type BuildFn = (ctx: SceneCtx) => SceneInstance | void;

interface Props {
  build: BuildFn;
  deps: React.DependencyList;
  className?: string;
  camera?: { pos: [number, number, number]; target: [number, number, number]; fov?: number };
  orbit?: boolean;
  background?: number | null;
  fog?: [number, number];
  shadows?: boolean;
  fallback?: React.ReactNode;
  ariaLabel: string;
  onInstance?: (inst: SceneInstance | null) => void;
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = (m as any).material as THREE.Material | THREE.Material[] | undefined;
    if (mat) {
      for (const x of Array.isArray(mat) ? mat : [mat]) {
        if (x.userData?.ownMap && (x as any).map) (x as any).map.dispose();
        x.dispose();
      }
    }
  });
}

export function Scene3D({
  build,
  deps,
  className = '',
  camera = { pos: [9, 6, 11], target: [0, 0.5, 0], fov: 42 },
  orbit = true,
  background = 0x14110f,
  fog,
  shadows = true,
  fallback,
  ariaLabel,
  onInstance,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const reduced = usePrefersReducedMotion();
  const buildRef = useRef(build);
  buildRef.current = build;
  const rt = useRef<{ rebuild: () => void } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: background === null, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }
    const mobile = window.innerWidth < 720;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
    renderer.shadowMap.enabled = shadows && !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    if (background !== null) scene.background = new THREE.Color(background);
    if (fog) scene.fog = new THREE.Fog(background ?? 0x14110f, fog[0], fog[1]);
    const cam = new THREE.PerspectiveCamera(camera.fov ?? 42, 1, 0.1, 400);
    cam.position.set(...camera.pos);
    cam.lookAt(...camera.target);
    const tex = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    let controls: OrbitControls | null = null;
    if (orbit) {
      controls = new OrbitControls(cam, renderer.domElement);
      controls.target.set(...camera.target);
      controls.enableDamping = false;
      controls.enablePan = false;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 3;
      controls.maxDistance = 90;
      controls.update();
    }

    let root = new THREE.Group();
    scene.add(root);
    let inst: SceneInstance | void;
    let visible = true;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    let disposed = false;

    const ctx: SceneCtx = { scene, camera: cam, controls, renderer, root, tex, reduced, invalidate: () => kick() };

    const frame = (now: number) => {
      raf = 0;
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const more = (inst && inst.update ? inst.update(t, dt) : false) === true;
      renderer.render(scene, cam);
      if (more && visible && !reduced) raf = requestAnimationFrame(frame);
    };
    function kick() {
      if (raf || disposed || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    controls?.addEventListener('change', kick);

    const resize = () => {
      const w = el.clientWidth || 400;
      const h = el.clientHeight || 260;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      kick();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) kick();
        else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: '80px' }
    );
    io.observe(el);

    const onLost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);

    rt.current = {
      rebuild: () => {
        inst?.api && onInstance?.(null);
        scene.remove(root);
        disposeObject(root);
        root = new THREE.Group();
        scene.add(root);
        ctx.root = root;
        t = 0;
        inst = buildRef.current(ctx);
        onInstance?.(inst ? inst : null);
        setReady(true);
        kick();
      },
    };
    rt.current.rebuild();

    return () => {
      disposed = true;
      rt.current = null;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      controls?.removeEventListener('change', kick);
      controls?.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      disposeObject(scene);
      tex.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      onInstance?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  useEffect(() => {
    rt.current?.rebuild();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  if (failed) {
    return (
      <div className={`flex items-center justify-center text-center p-4 bg-[#191715] ${className}`} role="img" aria-label={ariaLabel}>
        {fallback ?? <p className="text-xs text-[#a89888]">3D view unavailable on this device. Numeric results are shown alongside.</p>}
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={host} className="absolute inset-0" role="img" aria-label={ariaLabel} />
      {!ready && <div className="absolute inset-0 animate-pulse bg-[#191715]" />}
    </div>
  );
}

/* ── Shared scene helpers ───────────────────────────────────── */

export function addStageLights(ctx: SceneCtx, extent = 30) {
  const { root } = ctx;
  root.add(new THREE.HemisphereLight(0xf2d7bb, 0x2a1f18, 1.5));
  const sun = new THREE.DirectionalLight(0xffe2c2, 2.4);
  sun.position.set(-extent * 0.4, extent * 0.7, extent * 0.5);
  sun.castShadow = ctx.renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(1024, 1024);
  const s = extent;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: extent * 3 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  root.add(sun);
}

export const std = (color: number, rough = 0.8, metal = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Road strip along +X, centred on z=0, with kerbs, footpaths, lane markings. */
export function buildRoadStrip(ctx: SceneCtx, x0: number, x1: number, width = 7.4) {
  const { root, tex } = ctx;
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  const asphalt = tex.asphaltAlbedo.clone();
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(len / 6, width / 6);
  asphalt.needsUpdate = true;
  const roadMat = new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.9, metalness: 0.02 });
  roadMat.color.setRGB(2.1, 2.0, 1.9); // lift the dark albedo so the carriageway reads in daylight
  roadMat.userData.ownMap = true;
  const road = mesh(new THREE.PlaneGeometry(len, width), roadMat, cx, 0, 0, false);
  road.rotation.x = -Math.PI / 2;
  root.add(road);
  const foot = tex.footpathAlbedo.clone();
  foot.wrapS = foot.wrapT = THREE.RepeatWrapping;
  foot.repeat.set(len / 4, 1);
  foot.needsUpdate = true;
  const footMat = new THREE.MeshStandardMaterial({ map: foot, roughness: 0.88 });
  footMat.userData.ownMap = true;
  for (const s of [-1, 1]) {
    const fp = mesh(new THREE.BoxGeometry(len, 0.16, 3.4), footMat, cx, 0.08, s * (width / 2 + 1.7), false);
    root.add(fp);
    const kerb = mesh(new THREE.BoxGeometry(len, 0.17, 0.22), std(0x6e5a48, 0.7), cx, 0.085, s * (width / 2 + 0.01), false);
    root.add(kerb);
    const edge = mesh(new THREE.PlaneGeometry(len, 0.1), std(0xe8dccb, 0.7), cx, 0.006, s * (width / 2 - 0.35), false);
    edge.rotation.x = -Math.PI / 2;
    root.add(edge);
  }
  // dashed centre line (instanced)
  const n = Math.floor(len / 4);
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 0.12), std(0xe9c98f, 0.65), n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m4.makeRotationX(-Math.PI / 2).setPosition(x0 + 2 + i * 4, 0.007, 0);
    dash.setMatrixAt(i, m4);
  }
  root.add(dash);
}

export function addZebra(ctx: SceneCtx, x: number, width = 7.4) {
  // bars run along the road's width, spaced along the carriageway like a real zebra crossing
  const n = 8, span = width - 1.2;
  const g = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, span), std(0xf1e6d6, 0.65), n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m4.makeRotationX(-Math.PI / 2).setPosition(x - 3.5 + i * 1.0, 0.008, 0);
    g.setMatrixAt(i, m4);
  }
  ctx.root.add(g);
}

/** Billboard text sprite (disposed by disposeObject through userData.ownMap). */
export function label(text: string, color = '#F4E9DD', scale = 1): THREE.Sprite {
  const c = document.createElement('canvas');
  const dpr = 2;
  const ctx2 = c.getContext('2d')!;
  const font = `600 ${22 * dpr}px "IBM Plex Mono", ui-monospace, monospace`;
  ctx2.font = font;
  const w = Math.ceil(ctx2.measureText(text).width) + 20 * dpr;
  c.width = w;
  c.height = 38 * dpr;
  ctx2.font = font;
  ctx2.fillStyle = 'rgba(20,16,13,0.82)';
  ctx2.fillRect(0, 0, c.width, c.height);
  ctx2.strokeStyle = 'rgba(164,119,83,0.7)';
  ctx2.lineWidth = 2;
  ctx2.strokeRect(1, 1, c.width - 2, c.height - 2);
  ctx2.fillStyle = color;
  ctx2.textBaseline = 'middle';
  ctx2.fillText(text, 10 * dpr, c.height / 2 + 1);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true });
  mat.userData.ownMap = true;
  const sp = new THREE.Sprite(mat);
  const h = 0.42 * scale;
  sp.scale.set((h * c.width) / c.height, h, 1);
  sp.renderOrder = 10;
  return sp;
}

export function smoothstep(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
