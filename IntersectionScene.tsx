import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AppView,
  ExperienceMode,
  ManeuverMode,
  SimulationOutput,
} from '../simulation/types';
import { createProceduralTextures } from './proceduralTextures';
import {
  buildAutoRickshaw,
  buildParkedVehicle,
  buildPedestrian,
  buildRefugeIsland,
  buildSpeedTable,
  buildStreetLamp,
  buildTwoWheeler,
} from './models';

export type CameraPreset = 'cinematic' | 'angled' | 'overhead' | 'chase';

interface IntersectionSceneProps {
  simOutput: SimulationOutput;
  baselineOutput?: SimulationOutput | null;
  activeMode: ManeuverMode;
  simTimeS: number;
  isPlaying: boolean;
  entryPhase: 'loading' | 'reveal' | 'entered';
  activeView: AppView;
  experienceMode: ExperienceMode;
  cameraPreset: CameraPreset;
  showComparisonGhost?: boolean;
  storyTransformed?: boolean;
}

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

// Reusable module-scope math helpers (zero per-frame GC)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _color = new THREE.Color();

function getCameraGoal(
  entryPhase: 'loading' | 'reveal' | 'entered',
  activeView: AppView,
  experienceMode: ExperienceMode,
  preset: CameraPreset,
  crossingX: number
): CameraGoal {
  if (entryPhase === 'loading') {
    return {
      pos: new THREE.Vector3(-42, 3.2, 6.2),
      target: new THREE.Vector3(2, 1.0, 0),
    };
  }
  if (entryPhase === 'reveal') {
    return {
      pos: new THREE.Vector3(-23, 5.2, 11.5),
      target: new THREE.Vector3(-3, 1.2, 0.2),
    };
  }

  if (experienceMode === 'workspace') {
    return {
      pos: new THREE.Vector3(crossingX - 11, 21.5, 19.5),
      target: new THREE.Vector3(crossingX - 9, 0.3, 0),
    };
  }

  if (activeView === 'simulation' || activeView === 'interventions') {
    if (preset === 'overhead') {
      return {
        pos: new THREE.Vector3(crossingX - 11, 31, 0.5),
        target: new THREE.Vector3(crossingX - 11, 0, 0.1),
      };
    }
    if (preset === 'chase') {
      return {
        pos: new THREE.Vector3(-34, 4.4, 3.8),
        target: new THREE.Vector3(crossingX, 1.1, 0.2),
      };
    }
    if (preset === 'cinematic') {
      return {
        pos: new THREE.Vector3(crossingX - 24, 9.5, 17.5),
        target: new THREE.Vector3(crossingX - 6, 0.8, 0.2),
      };
    }
    // angled default
    return {
      pos: new THREE.Vector3(crossingX - 14, 15.8, 22.0),
      target: new THREE.Vector3(crossingX - 8, 0.3, 0.2),
    };
  }

  if (activeView === 'story') {
    return {
      pos: new THREE.Vector3(crossingX - 17, 10.6, 17.8),
      target: new THREE.Vector3(crossingX - 5, 0.7, 0.4),
    };
  }

  if (activeView === 'scenarios') {
    return {
      pos: new THREE.Vector3(-19, 8.6, 20.5),
      target: new THREE.Vector3(-4, 0.8, 0),
    };
  }

  if (activeView === 'dossiers') {
    return {
      pos: new THREE.Vector3(-10, 14.5, 25),
      target: new THREE.Vector3(-6, 0.6, 0),
    };
  }

  // explore hero
  return {
    pos: new THREE.Vector3(-21, 7.6, 15.8),
    target: new THREE.Vector3(-4, 1.1, 0.3),
  };
}

function interpolateTrajectory(
  pts: { t: number; x: number; z: number; vx: number; vz: number; ay: number }[],
  timeS: number
) {
  if (!pts.length) return { x: -28, z: 0, vx: 1, vz: 0, ay: 0 };
  const clamped = Math.max(0, Math.min(pts[pts.length - 1].t, timeS));
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].t >= clamped) {
      const a = pts[i - 1];
      const b = pts[i];
      const span = Math.max(1e-5, b.t - a.t);
      const u = (clamped - a.t) / span;
      return {
        x: a.x + (b.x - a.x) * u,
        z: a.z + (b.z - a.z) * u,
        vx: a.vx + (b.vx - a.vx) * u,
        vz: a.vz + (b.vz - a.vz) * u,
        ay: a.ay + (b.ay - a.ay) * u,
      };
    }
  }
  const last = pts[pts.length - 1];
  return { x: last.x, z: last.z, vx: last.vx, vz: last.vz, ay: last.ay };
}

function statusColorHex(status: string): number {
  if (status === 'feasible') return 0x8ca67b;
  if (status === 'marginal') return 0xd99a65;
  return 0xc75d4b;
}

function buildRailTube(
  points: { x: number; z: number }[],
  yOffset: number,
  radius: number,
  colorHex: number,
  opacity: number
): THREE.Mesh {
  const vecs: THREE.Vector3[] = [];
  const step = Math.max(1, Math.floor(points.length / 44));
  for (let i = 0; i < points.length; i += step) {
    vecs.push(new THREE.Vector3(points[i].x, yOffset, points[i].z));
  }
  const last = points[points.length - 1];
  if (last && (vecs.length === 0 || vecs[vecs.length - 1].distanceTo(new THREE.Vector3(last.x, yOffset, last.z)) > 0.05)) {
    vecs.push(new THREE.Vector3(last.x, yOffset, last.z));
  }
  if (vecs.length < 2) {
    vecs.push(new THREE.Vector3(-27, yOffset, 0));
  }
  const curve = new THREE.CatmullRomCurve3(vecs);
  const geo = new THREE.TubeGeometry(curve, Math.max(20, vecs.length * 2), radius, 6, false);
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  return mesh;
}

function buildSightlineWedge(
  riderX: number,
  crossingX: number,
  pedStartZ: number,
  occluded: boolean
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(riderX, 0);
  shape.lineTo(crossingX, pedStartZ);
  shape.lineTo(crossingX, -0.4);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape);
  // Rotate from XY to XZ plane: y -> -z, so flip sign
  geo.rotateX(Math.PI / 2);

  const color = occluded ? 0xc75d4b : 0x8ca67b;
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: occluded ? 0.14 : 0.09,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.035;
  mesh.renderOrder = 1;
  return mesh;
}

export function IntersectionScene({
  simOutput,
  baselineOutput,
  activeMode,
  simTimeS,
  isPlaying,
  entryPhase,
  activeView,
  experienceMode,
  cameraPreset,
  showComparisonGhost = false,
}: IntersectionSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Store reactive props in refs so the Three.js loop never tears down
  const stateRef = useRef({
    simOutput,
    baselineOutput,
    activeMode,
    simTimeS,
    isPlaying,
    entryPhase,
    activeView,
    experienceMode,
    cameraPreset,
    showComparisonGhost,
  });
  stateRef.current = {
    simOutput,
    baselineOutput,
    activeMode,
    simTimeS,
    isPlaying,
    entryPhase,
    activeView,
    experienceMode,
    cameraPreset,
    showComparisonGhost,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL detection per GPU renderer string
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    // Scene + horizon-matched atmospheric fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x100f0e);
    scene.fog = new THREE.FogExp2(0x100f0e, 0.0155);

    // Procedural Studio Environment (ensures metals & clearcoat reflect richly)
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      220
    );
    camera.position.set(-42, 3.2, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 58;
    controls.target.set(0, 1.0, 0);

    let userControlling = false;
    let cameraTransitionActive = true;
    let lastCameraSignature = '';
    const handleControlStart = () => {
      userControlling = true;
      cameraTransitionActive = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    // Lighting Rig: Warm key light + subtle cool-brown hemisphere fill + amber streetlamps
    const hemi = new THREE.HemisphereLight(0x8e7c6d, 0x1a1613, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf2cfa7, 1.45);
    keyLight.position.set(-18, 28, 20);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 85;
    keyLight.shadow.camera.left = -38;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa47753, 0.55);
    rimLight.position.set(22, 12, -18);
    scene.add(rimLight);

    // Extended dark urban ground plane (never a floating box in void)
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.96, metalness: 0.02 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.08;
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // Subtle illuminated simulation engineering grid
    const gridHelper = new THREE.GridHelper(120, 60, 0x45352b, 0x221d19);
    gridHelper.position.y = -0.04;
    const gridMats = Array.isArray(gridHelper.material) ? gridHelper.material : [gridHelper.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
    });
    scene.add(gridHelper);

    // Main carriageway roadbed (X from -65 to +45, Z width 7.4m)
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltAlbedo,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.82,
      metalness: 0.08,
    });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 7.4), asphaltMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(-10, 0.0, 0);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Cross-street intersection deck
    const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 44), asphaltMat);
    crossRoad.rotation.x = -Math.PI / 2;
    crossRoad.position.set(14.5, -0.005, 0);
    crossRoad.receiveShadow = true;
    scene.add(crossRoad);

    // Glowing amber centerline dashes (road markings)
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xe6b687,
      emissive: 0xa47753,
      emissiveIntensity: 0.55,
      roughness: 0.45,
    });
    const dashCount = 26;
    const dashGeo = new THREE.BoxGeometry(1.9, 0.015, 0.14);
    const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dashCount; i++) {
      dummy.position.set(-54 + i * 3.8, 0.01, -0.02);
      dummy.updateMatrix();
      dashMesh.setMatrixAt(i, dummy.matrix);
    }
    dashMesh.computeBoundingSphere();
    scene.add(dashMesh);

    // Side boundary edge lines
    [-3.42, 3.42].forEach((edgeZ) => {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(108, 0.015, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xf4e9dd, transparent: true, opacity: 0.42 })
      );
      line.position.set(-10, 0.01, edgeZ);
      scene.add(line);
    });

    // Raised footpaths & kerbstone stripes on both sides
    const footpathMat = new THREE.MeshStandardMaterial({
      map: textures.footpathAlbedo,
      roughness: 0.9,
      metalness: 0.04,
    });
    const kerbMat = new THREE.MeshStandardMaterial({
      map: textures.kerbStripe,
      roughness: 0.78,
      metalness: 0.05,
    });

    [-1, 1].forEach((side) => {
      const path = new THREE.Mesh(new THREE.BoxGeometry(110, 0.18, 4.4), footpathMat);
      path.position.set(-10, 0.09, side * 5.9);
      path.receiveShadow = true;
      scene.add(path);

      const kerb = new THREE.Mesh(new THREE.BoxGeometry(110, 0.2, 0.24), kerbMat);
      kerb.position.set(-10, 0.1, side * 3.74);
      kerb.receiveShadow = true;
      scene.add(kerb);
    });

    // Zebra crossing + Stop line (slides dynamically when crossingRelocatedM changes)
    const crossingGroup = new THREE.Group();
    const zebraMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 7.1),
      new THREE.MeshBasicMaterial({
        map: textures.zebraStripe,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    zebraMesh.rotation.x = -Math.PI / 2;
    zebraMesh.position.y = 0.02;
    crossingGroup.add(zebraMesh);

    const stopLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 3.3),
      new THREE.MeshBasicMaterial({ color: 0xf4e9dd, transparent: true, opacity: 0.68, depthWrite: false })
    );
    stopLine.rotation.x = -Math.PI / 2;
    stopLine.position.set(-3.1, 0.022, 1.7);
    crossingGroup.add(stopLine);
    scene.add(crossingGroup);

    // Streetlamps with controllable brightness
    const lampRefs: ReturnType<typeof buildStreetLamp>[] = [];
    const lampPositions: [number, number, number][] = [
      [-26, -4.5, 1],
      [-10, -4.5, 1],
      [6, -4.5, 1],
      [-18, 4.5, -1],
      [-2, 4.5, -1],
      [14, 4.5, -1],
    ];
    lampPositions.forEach(([lx, lz, face]) => {
      const lamp = buildStreetLamp(face);
      lamp.group.position.set(lx, 0.18, lz);
      scene.add(lamp.group);
      lampRefs.push(lamp);
    });

    // Ambient low-rise Indian urban commercial building silhouettes + subtle warm shopfront bays
    const buildingMat = new THREE.MeshStandardMaterial({ color: 0x1e1a17, roughness: 0.92, metalness: 0.08 });
    const windowMat = new THREE.MeshBasicMaterial({ color: 0xd99a65, transparent: true, opacity: 0.24 });
    const buildingDefs: [number, number, number, number, number][] = [
      [-34, -12, 11, 7.2, 7.5],
      [-20, -13, 12, 9.8, 8.2],
      [-4, -12.5, 10, 6.4, 7.0],
      [26, -12.5, 11, 11.2, 8.4],
      [-32, 12.8, 13, 8.0, 7.8],
      [-16, 13.4, 11, 6.2, 7.5],
      [4, 13.0, 12, 9.4, 8.0],
      [25, 12.8, 10, 7.6, 7.6],
    ];
    buildingDefs.forEach(([bx, bz, bw, bh, bd], idx) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), buildingMat);
      b.position.set(bx, bh * 0.5, bz);
      b.receiveShadow = true;
      scene.add(b);

      // Architectural parapet cornice line
      const cornice = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.35, 0.28, bd + 0.35),
        new THREE.MeshStandardMaterial({ color: 0x352c25, roughness: 0.8 })
      );
      cornice.position.set(bx, bh + 0.14, bz);
      scene.add(cornice);

      // Warm lit window slits facing road
      const faceZ = bz < 0 ? bz + bd * 0.5 + 0.03 : bz - bd * 0.5 - 0.03;
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col <= 1; col++) {
          if ((idx + row + col) % 3 === 0) continue;
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), windowMat);
          win.position.set(bx + col * 2.8, 2.2 + row * 2.4, faceZ);
          if (bz > 0) win.rotation.y = Math.PI;
          scene.add(win);
        }
      }
    });

    // Ambient Indian auto-rickshaw parked far on opposite edge for cultural context
    const rickshaw = buildAutoRickshaw(textures.contactShadow);
    rickshaw.position.set(9.5, 0, -2.5);
    rickshaw.rotation.y = Math.PI;
    scene.add(rickshaw);

    // Hero actors
    const rider = buildTwoWheeler(textures.contactShadow);
    scene.add(rider.group);

    const pedestrian = buildPedestrian(textures.contactShadow);
    scene.add(pedestrian.group);

    const parkedCar = buildParkedVehicle(textures.contactShadow, 0x3d332c);
    scene.add(parkedCar);

    const refugeIsland = buildRefugeIsland();
    refugeIsland.position.set(0, -0.35, 0);
    scene.add(refugeIsland);

    const speedTable = buildSpeedTable();
    speedTable.position.set(-10, -0.25, 0);
    scene.add(speedTable);

    // Dynamic trajectory group (light rails + sightline wedge + conflict markers)
    const trajectoryGroup = new THREE.Group();
    scene.add(trajectoryGroup);

    // Traveling light pulse beads along active rails
    const beadGeo = new THREE.SphereGeometry(0.16, 12, 12);
    const makeBead = (hex: number) => {
      const m = new THREE.Mesh(
        beadGeo,
        new THREE.MeshBasicMaterial({ color: hex })
      );
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.lightGlow,
          color: hex,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      glow.scale.set(1.5, 1.5, 1);
      m.add(glow);
      m.renderOrder = 5;
      scene.add(m);
      return m;
    };
    const beadBraking = makeBead(0xc75d4b);
    const beadSteering = makeBead(0xebc19c);
    const beadCombined = makeBead(0x8ca67b);

    // Subtle atmospheric warm dust motes
    const moteCount = 140;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = -42 + Math.random() * 68;
      motePositions[i * 3 + 1] = 0.6 + Math.random() * 7.5;
      motePositions[i * 3 + 2] = -10 + Math.random() * 20;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xebc19c,
      size: 0.19,
      map: textures.lightGlow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    // Track last rebuilt trajectory key so we only regenerate tubes when physics actually change
    let lastTrajKey = '';
    const clearTrajGroup = () => {
      while (trajectoryGroup.children.length > 0) {
        const child = trajectoryGroup.children[0] as THREE.Mesh;
        trajectoryGroup.remove(child);
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      }
    };

    const rebuildTrajectories = () => {
      const s = stateRef.current;
      const out = s.simOutput;
      const base = s.baselineOutput;
      clearTrajGroup();

      const showAll = s.activeMode === 'all' || s.entryPhase !== 'entered' || s.activeView === 'story';
      const showBrake = showAll || s.activeMode === 'braking';
      const showSteer = showAll || s.activeMode === 'steering';
      const showComb = showAll || s.activeMode === 'combined';

      // Baseline ghost comparison rails (in Intervention Lab / Comparison)
      if (s.showComparisonGhost && base) {
        trajectoryGroup.add(buildRailTube(base.braking.points, 0.05, 0.04, 0xa47753, 0.25));
        trajectoryGroup.add(buildRailTube(base.combined.points, 0.06, 0.045, 0xc75d4b, 0.28));
      }

      if (showBrake) {
        const hex = statusColorHex(out.braking.status);
        trajectoryGroup.add(buildRailTube(out.braking.points, 0.09, s.activeMode === 'braking' ? 0.11 : 0.075, hex, s.activeMode === 'braking' ? 0.96 : 0.72));
      }
      if (showSteer) {
        const hex = statusColorHex(out.steering.status);
        trajectoryGroup.add(buildRailTube(out.steering.points, 0.11, s.activeMode === 'steering' ? 0.11 : 0.075, s.activeMode === 'steering' ? hex : 0xebc19c, s.activeMode === 'steering' ? 0.96 : 0.78));
      }
      if (showComb) {
        const hex = statusColorHex(out.combined.status);
        trajectoryGroup.add(buildRailTube(out.combined.points, 0.13, s.activeMode === 'combined' ? 0.12 : 0.085, hex, 0.95));
      }

      // Sightline wedge on tarmac
      const wedge = buildSightlineWedge(
        out.sightline.firstVisibleRiderXM,
        out.crossingXM,
        out.pedStartZM,
        out.sightline.occluded
      );
      trajectoryGroup.add(wedge);

      // Update bead colors
      (beadBraking.material as THREE.MeshBasicMaterial).color.setHex(statusColorHex(out.braking.status));
      (beadSteering.material as THREE.MeshBasicMaterial).color.setHex(statusColorHex(out.steering.status));
      (beadCombined.material as THREE.MeshBasicMaterial).color.setHex(statusColorHex(out.combined.status));
    };

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize observer
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Smooth animation state for road interventions
    let curParkedY = 0;
    let curParkedZ = 2.45;
    let curRefugeY = -0.35;
    let curSpeedTableY = -0.25;
    let curCrossingX = simOutput.crossingXM;
    let elapsedTotal = 0;
    let lastTs = performance.now();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsedTotal += dt;

      const s = stateRef.current;
      const out = s.simOutput;
      const ep = out.effectiveParams;

      // Rebuild trajectories only when data or mode changed
      const trajKey = `${out.crossingXM}|${ep.riderSpeedKmh}|${ep.friction}|${ep.reactionTimeS}|${ep.lateralSpaceM}|${ep.pedBehavior}|${ep.hasParkedVehicle}|${ep.hasRefugeIsland}|${s.activeMode}|${s.showComparisonGhost}|${s.baselineOutput?.crossingXM ?? -1}|${s.entryPhase}|${s.activeView}`;
      if (trajKey !== lastTrajKey) {
        lastTrajKey = trajKey;
        rebuildTrajectories();
      }

      // Detect camera preset / view transitions
      const camSig = `${s.entryPhase}|${s.activeView}|${s.experienceMode}|${s.cameraPreset}|${out.crossingXM}`;
      if (camSig !== lastCameraSignature) {
        lastCameraSignature = camSig;
        cameraTransitionActive = true;
        userControlling = false;
      }

      if (cameraTransitionActive && !userControlling) {
        const goal = getCameraGoal(
          s.entryPhase,
          s.activeView,
          s.experienceMode,
          s.cameraPreset,
          out.crossingXM
        );
        const lambda = s.entryPhase === 'loading' ? 2.2 : 3.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, goal.target.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, goal.target.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, goal.target.z, lambda, dt);

        if (
          camera.position.distanceTo(goal.pos) < 0.08 &&
          controls.target.distanceTo(goal.target) < 0.08
        ) {
          cameraTransitionActive = false;
        }
      }

      // Subtle atmospheric drift on idle entry / explore views
      if (s.entryPhase === 'loading') {
        controls.target.y = 1.0 + Math.sin(elapsedTotal * 0.4) * 0.08;
      }

      controls.update();

      // Dynamic wet-surface asphalt roughness response
      const targetRoughness = THREE.MathUtils.clamp(0.28 + (ep.friction - 0.25) * 0.92, 0.24, 0.9);
      asphaltMat.roughness = THREE.MathUtils.damp(asphaltMat.roughness, targetRoughness, 3.0, dt);

      // Smoothly animate road interventions in 3D space
      curCrossingX = THREE.MathUtils.damp(curCrossingX, out.crossingXM, 4.5, dt);
      crossingGroup.position.x = curCrossingX;

      const targetParkedY = ep.hasParkedVehicle ? 0 : -2.6;
      const targetParkedZ = ep.hasParkedVehicle ? out.sightline.parkedCarPos.z : 6.2;
      curParkedY = THREE.MathUtils.damp(curParkedY, targetParkedY, 3.6, dt);
      curParkedZ = THREE.MathUtils.damp(curParkedZ, targetParkedZ, 3.6, dt);
      parkedCar.position.set(out.sightline.parkedCarPos.x, curParkedY, curParkedZ);
      parkedCar.visible = curParkedY > -2.4;

      const targetRefugeY = ep.hasRefugeIsland ? 0 : -0.45;
      curRefugeY = THREE.MathUtils.damp(curRefugeY, targetRefugeY, 4.5, dt);
      refugeIsland.position.set(curCrossingX, curRefugeY, 0);
      refugeIsland.visible = curRefugeY > -0.35;

      const targetTableY = ep.hasTrafficCalming ? 0 : -0.26;
      curSpeedTableY = THREE.MathUtils.damp(curSpeedTableY, targetTableY, 4.5, dt);
      speedTable.position.set(curCrossingX - 10.5, curSpeedTableY, 0);
      speedTable.visible = curSpeedTableY > -0.22;

      // Overhead lighting boost when improvedVisibility is active
      const lampIntensity = ep.improvedLighting ? 16.5 : 8.5;
      lampRefs.forEach((lr) => {
        lr.pointLight.intensity = THREE.MathUtils.damp(lr.pointLight.intensity, lampIntensity, 3.5, dt);
        lr.coneMat.opacity = THREE.MathUtils.damp(lr.coneMat.opacity, ep.improvedLighting ? 0.08 : 0.042, 3.5, dt);
      });

      // Determine active actor playback time (auto-cycle gently during entry/explore/scenarios)
      const isInteractiveSim =
        s.activeView === 'simulation' ||
        s.activeView === 'interventions' ||
        s.activeView === 'story' ||
        s.experienceMode === 'workspace';
      const displayTimeS = isInteractiveSim
        ? s.simTimeS
        : (elapsedTotal * 0.78) % out.durationS;

      // Choose primary rider trajectory for the 3D motorcycle model
      const primaryResult =
        s.activeMode === 'braking'
          ? out.braking
          : s.activeMode === 'steering'
            ? out.steering
            : out.combined;
      const rPose = interpolateTrajectory(primaryResult.points, displayTimeS);
      rider.group.position.set(rPose.x, 0, rPose.z);
      const heading = Math.atan2(-rPose.vz, Math.max(0.25, rPose.vx));
      rider.group.rotation.y = heading;
      // Realistic lean angle proportional to lateral acceleration
      const targetLean = THREE.MathUtils.clamp(-rPose.ay * 0.068, -0.45, 0.45);
      rider.bodyLeanGroup.rotation.x = THREE.MathUtils.damp(rider.bodyLeanGroup.rotation.x, targetLean, 9, dt);
      // Wheel spin
      const spin = rPose.vx * dt * 3.1;
      rider.frontWheel.rotation.z -= spin;
      rider.rearWheel.rotation.z -= spin;

      // Update pedestrian pose & stride cycle
      const pIdx = Math.min(
        out.pedPoints.length - 1,
        Math.max(0, Math.round(displayTimeS / out.dt))
      );
      const pPt = out.pedPoints[pIdx] || out.pedPoints[0];
      pedestrian.group.position.set(pPt.x, 0, pPt.z);
      const stridePhase = pPt.speed > 0.05 ? displayTimeS * (pPt.speed * 4.2) : 0;
      const swing = Math.sin(stridePhase) * (pPt.speed > 0.05 ? 0.48 : 0.04);
      pedestrian.leftLeg.rotation.x = swing;
      pedestrian.rightLeg.rotation.x = -swing;
      pedestrian.leftArm.rotation.x = -swing * 0.75;
      pedestrian.rightArm.rotation.x = swing * 0.75;
      _color.setHex(pPt.visible ? 0xebc19c : 0xc75d4b);
      (pedestrian.haloMesh.material as THREE.MeshBasicMaterial).color.copy(_color);

      // Update traveling light beads along the 3 trajectory rails
      const pulseT = (elapsedTotal * 0.95) % out.durationS;
      const bPt = interpolateTrajectory(out.braking.points, pulseT);
      const stPt = interpolateTrajectory(out.steering.points, pulseT);
      const cPt = interpolateTrajectory(out.combined.points, pulseT);

      const showAll = s.activeMode === 'all' || s.entryPhase !== 'entered' || s.activeView === 'story';
      beadBraking.visible = showAll || s.activeMode === 'braking';
      beadSteering.visible = showAll || s.activeMode === 'steering';
      beadCombined.visible = showAll || s.activeMode === 'combined';
      _vA.set(bPt.x, 0.14, bPt.z);
      beadBraking.position.copy(_vA);
      _vB.set(stPt.x, 0.16, stPt.z);
      beadSteering.position.copy(_vB);
      beadCombined.position.set(cPt.x, 0.18, cPt.z);

      // Slow ambient particle drift
      motes.position.x = Math.sin(elapsedTotal * 0.12) * 1.4;
      motes.position.y = Math.cos(elapsedTotal * 0.18) * 0.28;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      clearTrajGroup();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="fixed inset-0 bg-[#100F0E] flex items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#F4E9DD]">
            Interactive 3D Viewport Unavailable
          </h2>
          <p className="text-sm text-[#A47753]">
            Hardware-accelerated WebGL could not initialize in this browser. All physics simulations,
            scenario analytics, and intervention comparisons remain active across the engineering panels.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full z-0"
      aria-label="Interactive 3D urban intersection road-safety simulation"
    />
  );
}
