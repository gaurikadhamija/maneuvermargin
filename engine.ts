import {
  FeasibilityStatus,
  InterventionState,
  ManeuverResult,
  MonteCarloSample,
  MonteCarloSummary,
  PedPoint,
  SightlineAnalysis,
  SimulationOutput,
  SimulationParams,
  TrajectoryPoint,
} from './types';

export const GRAVITY = 9.81;
const RIDER_HALF_LEN = 1.02;     // Two-wheeler half length (m)
const RIDER_HALF_WID = 0.42;     // Two-wheeler handlebar half width (m)
const PED_RADIUS = 0.34;         // Pedestrian body radius (m)
const TWO_WHEELER_ROLL_FACTOR = 0.78; // Lateral friction utilization cap for safe motorcycle lean
const LANE_HALF_WIDTH = 3.6;     // Half width of carriageway (total 7.2 m two-lane urban road)
const RIDER_INITIAL_X = -28;     // Rider starts 28 m upstream of nominal crossing at x = 0

export const DEFAULT_INTERVENTIONS: InterventionState = {
  removeObstruction: false,
  reduceSpeed: false,
  relocateCrossing: false,
  addRefugeIsland: false,
  trafficCalming: false,
  improveVisibility: false,
};

export function applyInterventions(
  base: SimulationParams,
  interventions: InterventionState
): SimulationParams {
  return {
    ...base,
    hasParkedVehicle: interventions.removeObstruction ? false : base.hasParkedVehicle,
    riderSpeedKmh: interventions.reduceSpeed
      ? Math.max(20, Math.round(base.riderSpeedKmh * 0.76))
      : base.riderSpeedKmh,
    crossingRelocatedM: interventions.relocateCrossing
      ? base.crossingRelocatedM + 6.5
      : base.crossingRelocatedM,
    hasRefugeIsland: interventions.addRefugeIsland ? true : base.hasRefugeIsland,
    hasTrafficCalming: interventions.trafficCalming ? true : base.hasTrafficCalming,
    improvedLighting: interventions.improveVisibility ? true : base.improvedLighting,
    visibilityM: interventions.improveVisibility
      ? Math.min(50, base.visibilityM + 14)
      : base.visibilityM,
  };
}

/** Deterministic PRNG (Mulberry32) so Monte Carlo visuals are stable and reproducible */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Ellipsoidal surface-to-surface clearance between rider motorcycle and pedestrian */
function computeClearance(rx: number, rz: number, px: number, pz: number): number {
  const dx = Math.max(0, Math.abs(rx - px) - RIDER_HALF_LEN);
  const dz = Math.max(0, Math.abs(rz - pz) - RIDER_HALF_WID);
  return Math.hypot(dx, dz) - PED_RADIUS;
}

/** Computes sightline occlusion caused by a parked SUV upstream of the crossing */
function computeSightline(
  params: SimulationParams,
  crossingX: number,
  pedStartZ: number,
  riderSpeedMs: number
): SightlineAnalysis {
  const carLength = 4.35;
  const carWidth = 1.88;
  const carX = crossingX - params.parkedVehicleOffsetM - carLength * 0.5;
  const carZ = 2.45; // Parked along the kerbside right edge (+Z)

  if (!params.hasParkedVehicle) {
    const clearSight = Math.min(Math.abs(RIDER_INITIAL_X - crossingX), params.visibilityM);
    return {
      occluded: false,
      firstVisibleRiderXM: crossingX - clearSight,
      sightDistanceM: clearSight,
      occlusionDelayS: 0,
      blockedFraction: 0,
      parkedCarPos: { x: carX, z: carZ, length: carLength, width: carWidth },
    };
  }

  // Test line-of-sight ray from rider eye (rx, 0) to pedestrian curb entry (crossingX, pedStartZ)
  // Find closest approach rx where the ray clears the near-side corner of the parked vehicle
  const frontCornerX = carX + carLength * 0.5;
  const innerCornerZ = carZ - carWidth * 0.5; // roadside edge closest to rider lane
  const riderZ = 0;

  // Parametric ray check: at x = frontCornerX, z_ray = riderZ + (pedStartZ - riderZ) * (frontCornerX - rx)/(crossingX - rx)
  // Ray clears obstacle when z_ray <= innerCornerZ
  const denomRatio = (innerCornerZ - riderZ) / Math.max(0.2, pedStartZ - riderZ);
  // (frontCornerX - rx) / (crossingX - rx) <= denomRatio
  // => frontCornerX - denomRatio * crossingX <= rx * (1 - denomRatio)
  const rawClearX =
    denomRatio < 0.99
      ? (frontCornerX - denomRatio * crossingX) / (1 - denomRatio)
      : RIDER_INITIAL_X;

  const limitedX = Math.max(rawClearX, crossingX - params.visibilityM);
  const firstVisibleX = Math.min(crossingX - 1.5, Math.max(RIDER_INITIAL_X, limitedX));
  const sightDistanceM = Math.max(1.5, crossingX - firstVisibleX);

  const idealSightDist = Math.min(Math.abs(RIDER_INITIAL_X - crossingX), params.visibilityM);
  const lostDist = Math.max(0, idealSightDist - sightDistanceM);
  const occlusionDelayS = lostDist / Math.max(1, riderSpeedMs);
  const blockedFraction = Math.min(1, Math.max(0, lostDist / Math.max(1, idealSightDist)));

  return {
    occluded: blockedFraction > 0.08,
    firstVisibleRiderXM: firstVisibleX,
    sightDistanceM,
    occlusionDelayS,
    blockedFraction,
    parkedCarPos: { x: carX, z: carZ, length: carLength, width: carWidth },
  };
}

/** Generate pedestrian trajectory for the chosen behaviour model */
function buildPedestrianPath(
  params: SimulationParams,
  crossingX: number,
  pedStartZ: number,
  durationS: number,
  dt: number,
  triggerTimeS: number,
  firstVisibleX: number,
  riderSpeedMs: number
): PedPoint[] {
  const steps = Math.ceil(durationS / dt);
  const pts: PedPoint[] = [];
  let z = pedStartZ;
  const minZ = params.hasRefugeIsland ? 0.35 : -LANE_HALF_WIDTH + 0.1;

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    let speed = 0;

    if (t >= triggerTimeS) {
      const elapsed = t - triggerTimeS;
      if (params.pedBehavior === 'steady') {
        speed = params.pedSpeedMs;
      } else if (params.pedBehavior === 'hesitate') {
        // Walks into lane, hesitates for ~0.9s near z = +0.8, then continues
        if (elapsed > 0.95 && elapsed < 1.85) {
          speed = params.pedSpeedMs * 0.12;
        } else {
          speed = params.pedSpeedMs;
        }
      } else if (params.pedBehavior === 'dash') {
        // Accelerates sharply from kerbside
        speed = params.pedSpeedMs * Math.min(1.65, 0.9 + elapsed * 0.55);
      } else if (params.pedBehavior === 'reverse') {
        // Steps into path, panics near center and steps back
        if (elapsed < 1.15) {
          speed = params.pedSpeedMs;
        } else if (elapsed < 1.5) {
          speed = 0;
        } else {
          speed = -params.pedSpeedMs * 0.82;
        }
      }
    }

    z = Math.max(minZ, Math.min(pedStartZ + 0.6, z - speed * dt));
    const approxRiderX = RIDER_INITIAL_X + riderSpeedMs * t;
    const visible = approxRiderX >= firstVisibleX && t >= triggerTimeS * 0.5;

    pts.push({ t, x: crossingX, z, speed: Math.abs(speed), visible });
  }

  return pts;
}

function classifyStatus(
  minClearanceM: number,
  peakFrictionUtil: number,
  collided: boolean
): FeasibilityStatus {
  if (collided || minClearanceM < 0.12 || peakFrictionUtil > 1.06) {
    return 'insufficient';
  }
  if (minClearanceM < 0.85 || peakFrictionUtil > 0.88) {
    return 'marginal';
  }
  return 'feasible';
}

function simulateBraking(
  params: SimulationParams,
  pedPoints: PedPoint[],
  v0: number,
  dt: number,
  effectiveReactionS: number
): ManeuverResult {
  const maxAx = params.friction * GRAVITY;
  let x = RIDER_INITIAL_X;
  const z = 0;
  let v = v0;
  let minClearance = Infinity;
  let timeAtMin = 0;
  let peakUtil = 0;
  let collided = false;
  const points: TrajectoryPoint[] = [];

  for (let i = 0; i < pedPoints.length; i++) {
    const ped = pedPoints[i];
    const t = ped.t;
    const braking = t >= effectiveReactionS && v > 0;
    const ax = braking ? -maxAx : 0;

    if (i > 0) {
      const vNext = Math.max(0, v + ax * dt);
      x += ((v + vNext) * 0.5) * dt;
      v = vNext;
    }

    const util = Math.abs(ax) / Math.max(0.1, maxAx);
    peakUtil = Math.max(peakUtil, util);
    const clr = computeClearance(x, z, ped.x, ped.z);
    if (clr < minClearance) {
      minClearance = clr;
      timeAtMin = t;
    }
    if (clr <= 0) collided = true;

    points.push({ t, x, z, vx: v, vz: 0, ax, ay: 0, speed: v, frictionUtil: util, clearanceM: clr });
  }

  const stoppingDistM = v0 * effectiveReactionS + (v0 * v0) / (2 * maxAx);
  const crossingX = pedPoints[0].x;
  const distToPed = Math.max(0.5, crossingX - RIDER_INITIAL_X - v0 * effectiveReactionS - RIDER_HALF_LEN - PED_RADIUS);
  const requiredDecel = (v0 * v0) / (2 * distToPed);
  const btn = Math.min(2.5, requiredDecel / Math.max(0.1, maxAx));
  const status = classifyStatus(minClearance, collided ? 1.15 : Math.min(1, btn * 0.92), collided);

  const summary = collided
    ? `Stopping distance (${stoppingDistM.toFixed(1)} m) exceeds available sightline clearance.`
    : status === 'marginal'
      ? `Braking stops with narrow ${(minClearance).toFixed(2)} m buffer near peak grip.`
      : `Full emergency braking arrests forward momentum with ${(minClearance).toFixed(2)} m clearance.`;

  return {
    id: 'braking',
    label: 'Braking',
    points,
    status,
    minClearanceM: minClearance,
    timeAtMinClearanceS: timeAtMin,
    stoppingDistanceM: stoppingDistM,
    lateralDisplacementM: 0,
    maxDecelMs2: maxAx,
    maxLatAccelMs2: 0,
    peakFrictionUtil: peakUtil,
    btn,
    stn: 0,
    marginScore: Math.max(-1, Math.min(1, 1 - btn)),
    collided,
    stabilityLimited: false,
    summary,
  };
}

function simulateSteering(
  params: SimulationParams,
  pedPoints: PedPoint[],
  v0: number,
  dt: number,
  effectiveReactionS: number
): ManeuverResult {
  const maxAy = params.friction * GRAVITY * TWO_WHEELER_ROLL_FACTOR;
  // Choose escape side opposite pedestrian's oncoming direction (toward -Z kerbside)
  const targetLat = -Math.min(params.lateralSpaceM, LANE_HALF_WIDTH - 0.55);
  const steerDir = targetLat < 0 ? -1 : 1;
  const absLat = Math.abs(targetLat);

  // Required duration for sinusoidal lane change: ay_max = (2*pi/T^2) * absLat
  const minSteerDuration = Math.sqrt((2 * Math.PI * absLat) / Math.max(0.5, maxAy));
  const steerDuration = Math.max(0.95, minSteerDuration);

  let x = RIDER_INITIAL_X;
  let z = 0;
  let vzPrev = 0;
  let minClearance = Infinity;
  let timeAtMin = 0;
  let maxLatAccel = 0;
  let peakUtil = 0;
  let collided = false;
  let stabilityLimited = false;
  const points: TrajectoryPoint[] = [];

  for (let i = 0; i < pedPoints.length; i++) {
    const ped = pedPoints[i];
    const t = ped.t;
    let vz = 0;
    let ay = 0;

    if (t >= effectiveReactionS && t <= effectiveReactionS + steerDuration) {
      const u = (t - effectiveReactionS) / steerDuration;
      // Smooth minimum-jerk raised-cosine lateral profile
      z = targetLat * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
      vz = (targetLat / steerDuration) * (1 - Math.cos(2 * Math.PI * u));
      ay = ((2 * Math.PI * targetLat) / (steerDuration * steerDuration)) * Math.sin(2 * Math.PI * u);
    } else if (t > effectiveReactionS + steerDuration) {
      z = targetLat;
      vz = 0;
      ay = 0;
    }

    if (i > 0) {
      x += v0 * dt;
    }
    vzPrev = vz;

    const absAy = Math.abs(ay);
    maxLatAccel = Math.max(maxLatAccel, absAy);
    const util = absAy / Math.max(0.1, params.friction * GRAVITY);
    peakUtil = Math.max(peakUtil, util);
    if (absAy > maxAy * 0.98) stabilityLimited = true;

    const clr = computeClearance(x, z, ped.x, ped.z);
    if (clr < minClearance) {
      minClearance = clr;
      timeAtMin = t;
    }
    if (clr <= 0) collided = true;

    points.push({
      t,
      x,
      z,
      vx: v0,
      vz: vzPrev,
      ax: 0,
      ay,
      speed: Math.hypot(v0, vzPrev),
      frictionUtil: util,
      clearanceM: clr,
    });
  }

  // Steer Threat Number: required lateral accel to clear 2.0m path within available distance
  const crossingX = pedPoints[0].x;
  const distAvail = Math.max(2.0, crossingX - RIDER_INITIAL_X - v0 * effectiveReactionS);
  const tAvail = distAvail / Math.max(1, v0);
  const reqLatClear = Math.max(1.2, Math.min(2.6, Math.abs(steerDir) * 2.15));
  const reqAy = (2 * Math.PI * reqLatClear) / Math.max(0.25, tAvail * tAvail);
  const stn = Math.min(2.5, reqAy / Math.max(0.1, maxAy));
  const status = classifyStatus(minClearance, Math.max(peakUtil, collided ? 1.1 : stn * 0.85), collided);

  const summary = collided
    ? `Lateral escape corridor (${absLat.toFixed(1)} m) is insufficient to clear crossing path at ${params.riderSpeedKmh} km/h.`
    : stabilityLimited
      ? `Steering clears with ${minClearance.toFixed(2)} m buffer while nearing two-wheeler lean-angle limit.`
      : `Clean evasive lane shift achieves ${minClearance.toFixed(2)} m clearance within grip envelope.`;

  return {
    id: 'steering',
    label: 'Steering',
    points,
    status,
    minClearanceM: minClearance,
    timeAtMinClearanceS: timeAtMin,
    stoppingDistanceM: 0,
    lateralDisplacementM: absLat,
    maxDecelMs2: 0,
    maxLatAccelMs2: maxLatAccel,
    peakFrictionUtil: peakUtil,
    btn: 0,
    stn,
    marginScore: Math.max(-1, Math.min(1, 1 - stn)),
    collided,
    stabilityLimited,
    summary,
  };
}

function simulateCombined(
  params: SimulationParams,
  pedPoints: PedPoint[],
  v0: number,
  dt: number,
  effectiveReactionS: number
): ManeuverResult {
  // Allocate friction circle: 72% braking, 69% steering => sqrt(0.72^2 + 0.69^2) <= 1.0
  const maxMuG = params.friction * GRAVITY;
  const maxAxCombined = maxMuG * 0.72;
  const maxAyCombined = maxMuG * Math.min(0.68, TWO_WHEELER_ROLL_FACTOR * 0.82);

  const targetLat = -Math.min(params.lateralSpaceM, LANE_HALF_WIDTH - 0.55) * 0.88;
  const absLat = Math.abs(targetLat);
  const steerDuration = Math.max(1.05, Math.sqrt((2 * Math.PI * absLat) / Math.max(0.5, maxAyCombined)));

  let x = RIDER_INITIAL_X;
  let z = 0;
  let v = v0;
  let minClearance = Infinity;
  let timeAtMin = 0;
  let maxDecel = 0;
  let maxLatAccel = 0;
  let peakUtil = 0;
  let collided = false;
  let stabilityLimited = false;
  const points: TrajectoryPoint[] = [];

  for (let i = 0; i < pedPoints.length; i++) {
    const ped = pedPoints[i];
    const t = ped.t;
    let ax = 0;
    let ay = 0;
    let vz = 0;

    if (t >= effectiveReactionS && v > 0.1) {
      const u = (t - effectiveReactionS) / steerDuration;
      if (u <= 1) {
        z = targetLat * (u - Math.sin(2 * Math.PI * u) / (2 * Math.PI));
        vz = (targetLat / steerDuration) * (1 - Math.cos(2 * Math.PI * u));
        ay = ((2 * Math.PI * targetLat) / (steerDuration * steerDuration)) * Math.sin(2 * Math.PI * u);
      } else {
        z = targetLat;
        vz = 0;
        ay = 0;
      }

      // Couple braking through the friction circle: ax^2 + ay^2 <= (mu * g)^2
      const latRatio = Math.min(0.95, Math.abs(ay) / Math.max(0.1, maxMuG));
      const availAx = Math.sqrt(Math.max(0, 1 - latRatio * latRatio)) * maxMuG;
      ax = -Math.min(maxAxCombined, availAx);

      if (Math.hypot(ax, ay) > maxMuG * 0.96) stabilityLimited = true;
    }

    if (i > 0) {
      const vNext = Math.max(0, v + ax * dt);
      x += ((v + vNext) * 0.5) * dt;
      v = vNext;
    }

    const util = Math.hypot(ax, ay) / Math.max(0.1, maxMuG);
    peakUtil = Math.max(peakUtil, util);
    maxDecel = Math.max(maxDecel, Math.abs(ax));
    maxLatAccel = Math.max(maxLatAccel, Math.abs(ay));

    const clr = computeClearance(x, z, ped.x, ped.z);
    if (clr < minClearance) {
      minClearance = clr;
      timeAtMin = t;
    }
    if (clr <= 0) collided = true;

    points.push({
      t,
      x,
      z,
      vx: v,
      vz,
      ax,
      ay,
      speed: Math.hypot(v, vz),
      frictionUtil: util,
      clearanceM: clr,
    });
  }

  const stoppingDistM = x - RIDER_INITIAL_X;
  const btn = Math.min(2.5, maxDecel / Math.max(0.1, maxMuG));
  const stn = Math.min(2.5, maxLatAccel / Math.max(0.1, maxMuG * TWO_WHEELER_ROLL_FACTOR));
  const combinedNorm = Math.hypot(btn * 0.8, stn * 0.85);
  const status = classifyStatus(minClearance, collided ? 1.12 : peakUtil, collided);

  const summary = collided
    ? `Combined braking and steering hits friction-circle limit with insufficient gap.`
    : status === 'marginal'
      ? `Balanced brake-and-steer holds ${(minClearance).toFixed(2)} m clearance near friction envelope.`
      : `Friction-circle coupled avoidance achieves ${(minClearance).toFixed(2)} m clearance with controlled lean.`;

  return {
    id: 'combined',
    label: 'Combined',
    points,
    status,
    minClearanceM: minClearance,
    timeAtMinClearanceS: timeAtMin,
    stoppingDistanceM: stoppingDistM,
    lateralDisplacementM: absLat,
    maxDecelMs2: maxDecel,
    maxLatAccelMs2: maxLatAccel,
    peakFrictionUtil: peakUtil,
    btn,
    stn,
    marginScore: Math.max(-1, Math.min(1, 1 - combinedNorm)),
    collided,
    stabilityLimited,
    summary,
  };
}

/** Seeded Monte Carlo uncertainty sweep (320 runs) */
function runMonteCarlo(
  params: SimulationParams,
  crossingX: number,
  pedStartZ: number,
  baseReactionS: number
): MonteCarloSummary {
  const sampleCount = 320;
  const rng = createRng(
    Math.round(
      params.riderSpeedKmh * 131 +
      params.friction * 1000 +
      params.reactionTimeS * 997 +
      (params.hasParkedVehicle ? 7919 : 313)
    )
  );

  const samples: MonteCarloSample[] = [];
  const clearances: number[] = [];
  let feasibleCount = 0;
  let collisionCount = 0;

  for (let i = 0; i < sampleCount; i++) {
    const mu = Math.max(0.2, Math.min(0.95, params.friction + gaussian(rng) * 0.06));
    const react = Math.max(0.35, Math.min(2.2, baseReactionS + gaussian(rng) * 0.16));
    const pedSpd = Math.max(0.45, Math.min(3.4, params.pedSpeedMs + gaussian(rng) * 0.25));
    const vKmh = Math.max(12, Math.min(82, params.riderSpeedKmh + gaussian(rng) * 3.2));
    const v0 = vKmh / 3.6;

    const maxAx = mu * GRAVITY;
    const maxAy = mu * GRAVITY * TWO_WHEELER_ROLL_FACTOR;
    const stopDist = v0 * react + (v0 * v0) / (2 * maxAx);
    const distAvailable = Math.max(1.5, crossingX - RIDER_INITIAL_X - RIDER_HALF_LEN - PED_RADIUS);
    const brakeDistAvail = Math.max(0.6, distAvailable - v0 * react);

    const reqAx = (v0 * v0) / (2 * brakeDistAvail);
    const btn = Math.min(2.2, reqAx / Math.max(0.1, maxAx));

    const tAvail = Math.max(0.25, brakeDistAvail / Math.max(1, v0));
    const pedAtCrossZ = Math.max(
      params.hasRefugeIsland ? 0.35 : -LANE_HALF_WIDTH,
      pedStartZ - pedSpd * (distAvailable / Math.max(1, v0))
    );
    const reqLat = Math.max(0.9, Math.min(params.lateralSpaceM, Math.abs(pedAtCrossZ) + 0.9));
    const reqAy = (2 * Math.PI * reqLat) / (tAvail * tAvail);
    const stn = Math.min(2.2, reqAy / Math.max(0.1, maxAy));

    // Combined maneuver clearance approximation calibrated to main solver
    const spareMeters = distAvailable - stopDist * 0.88;
    const lateralBonus = params.lateralSpaceM * (1 - Math.min(1, stn * 0.45)) * 0.45;
    const minClearanceM = Number(Math.max(-0.5, Math.min(3.6, spareMeters * 0.18 + lateralBonus)).toFixed(2));
    const feasible = (btn <= 1.05 || stn <= 1.02) && minClearanceM >= 0.2;

    if (feasible) feasibleCount++;
    if (minClearanceM <= 0) collisionCount++;

    clearances.push(minClearanceM);
    samples.push({
      id: i,
      btn: Number(btn.toFixed(2)),
      stn: Number(stn.toFixed(2)),
      minClearanceM,
      friction: Number(mu.toFixed(2)),
      reactionTimeS: Number(react.toFixed(2)),
      feasible,
    });
  }

  clearances.sort((a, b) => a - b);
  const medianClearanceM = clearances[Math.floor(clearances.length * 0.5)] ?? 0;
  const p5ClearanceM = clearances[Math.floor(clearances.length * 0.05)] ?? 0;

  // Build histogram (-0.5m to 3.5m in 0.5m bins)
  const bins = [
    { label: '<0.0', min: -10, max: 0.0, midpoint: -0.25 },
    { label: '0.0–0.5', min: 0.0, max: 0.5, midpoint: 0.25 },
    { label: '0.5–1.0', min: 0.5, max: 1.0, midpoint: 0.75 },
    { label: '1.0–1.5', min: 1.0, max: 1.5, midpoint: 1.25 },
    { label: '1.5–2.0', min: 1.5, max: 2.0, midpoint: 1.75 },
    { label: '2.0–2.5', min: 2.0, max: 2.5, midpoint: 2.25 },
    { label: '2.5+', min: 2.5, max: 10, midpoint: 2.85 },
  ];

  const histogram = bins.map((b) => ({
    bucket: b.label,
    midpoint: b.midpoint,
    count: clearances.filter((c) => c >= b.min && c < b.max).length,
    feasible: b.midpoint >= 0.25,
  }));

  return {
    sampleCount,
    feasibleRate: Math.round((feasibleCount / sampleCount) * 100),
    collisionRate: Math.round((collisionCount / sampleCount) * 100),
    medianClearanceM: Number(medianClearanceM.toFixed(2)),
    p5ClearanceM: Number(p5ClearanceM.toFixed(2)),
    samples,
    histogram,
  };
}

export function runSimulation(rawParams: SimulationParams): SimulationOutput {
  const effectiveSpeedKmh = rawParams.hasTrafficCalming
    ? rawParams.riderSpeedKmh * 0.78
    : rawParams.riderSpeedKmh;
  const effectiveParams: SimulationParams = {
    ...rawParams,
    riderSpeedKmh: Math.round(effectiveSpeedKmh),
  };

  const v0 = effectiveSpeedKmh / 3.6;
  const dt = 0.02;
  const durationS = 4.6;
  const crossingX = rawParams.crossingRelocatedM;
  const pedStartZ = 2.95;

  const sightline = computeSightline(effectiveParams, crossingX, pedStartZ, v0);
  const lightBonusS = rawParams.improvedLighting ? -0.14 : 0;
  const occlusionPenaltyS = sightline.occluded ? Math.min(0.85, sightline.occlusionDelayS * 0.42) : 0;
  const effectiveReactionS = Math.max(0.32, rawParams.reactionTimeS + occlusionPenaltyS + lightBonusS);

  // Trigger pedestrian entry so the natural encounter happens near the crossing
  const nominalArrivalS = (crossingX - RIDER_INITIAL_X) / Math.max(1, v0);
  const walkTimeToLane = pedStartZ / Math.max(0.4, rawParams.pedSpeedMs);
  const triggerTimeS = Math.max(0.1, nominalArrivalS - walkTimeToLane * 0.92);

  const pedPoints = buildPedestrianPath(
    effectiveParams,
    crossingX,
    pedStartZ,
    durationS,
    dt,
    triggerTimeS,
    sightline.firstVisibleRiderXM,
    v0
  );

  const braking = simulateBraking(effectiveParams, pedPoints, v0, dt, effectiveReactionS);
  const steering = simulateSteering(effectiveParams, pedPoints, v0, dt, effectiveReactionS);
  const combined = simulateCombined(effectiveParams, pedPoints, v0, dt, effectiveReactionS);

  const allModes = [braking, steering, combined];
  allModes.sort((a, b) => b.minClearanceM - a.minClearanceM);
  const bestMode = allModes[0].id;

  const reactionDistM = v0 * effectiveReactionS;
  const brakingDistM = (v0 * v0) / (2 * rawParams.friction * GRAVITY);
  const requiredStopDistM = reactionDistM + brakingDistM;
  const availDistM = crossingX - RIDER_INITIAL_X - RIDER_HALF_LEN - PED_RADIUS;
  const maneuverMarginM = availDistM - requiredStopDistM;
  const ttcBaselineS = Math.max(0.1, availDistM / Math.max(0.5, v0));

  const monteCarlo = runMonteCarlo(effectiveParams, crossingX, pedStartZ, effectiveReactionS);

  return {
    effectiveParams,
    durationS,
    dt,
    initialRiderXM: RIDER_INITIAL_X,
    crossingXM: crossingX,
    pedStartZM: pedStartZ,
    pedPoints,
    braking,
    steering,
    combined,
    bestMode,
    sightline,
    ttcBaselineS,
    requiredStopDistM,
    reactionDistM,
    brakingDistM,
    maneuverMarginM,
    monteCarlo,
  };
}

/** Generate stopping distance curve points for Recharts */
export function buildStoppingCurveData(friction: number, reactionTimeS: number) {
  const speeds = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75];
  return speeds.map((kmh) => {
    const v = kmh / 3.6;
    const reaction = v * reactionTimeS;
    const braking = (v * v) / (2 * friction * GRAVITY);
    return {
      speed: `${kmh}`,
      speedNum: kmh,
      reaction: Number(reaction.toFixed(1)),
      braking: Number(braking.toFixed(1)),
      total: Number((reaction + braking).toFixed(1)),
    };
  });
}
