export type PedestrianBehavior = 'steady' | 'hesitate' | 'dash' | 'reverse';

export type ManeuverMode = 'braking' | 'steering' | 'combined' | 'all';

export type FeasibilityStatus = 'feasible' | 'marginal' | 'insufficient';

export type AppView =
  | 'explore'
  | 'scenarios'
  | 'simulation'
  | 'story'
  | 'interventions'
  | 'dossiers';

export type ExperienceMode = 'exploration' | 'workspace';

export interface SimulationParams {
  riderSpeedKmh: number;       // 15 to 75 km/h
  pedSpeedMs: number;          // 0.6 to 3.2 m/s
  reactionTimeS: number;       // 0.4 to 1.8 s
  friction: number;            // 0.25 to 0.90 (mu)
  visibilityM: number;         // 8 to 50 m effective sightline cap
  lateralSpaceM: number;       // 1.0 to 4.5 m available escape corridor width
  pedBehavior: PedestrianBehavior;
  hasParkedVehicle: boolean;   // Sightline obstruction near crossing
  parkedVehicleOffsetM: number; // Distance of parked car upstream of crossing (m)
  crossingRelocatedM: number;  // Shifts crossing downstream (+m) to open sightline
  hasRefugeIsland: boolean;    // Central refuge splitting crossing exposure
  hasTrafficCalming: boolean;  // Speed table reducing approach speed by 22%
  improvedLighting: boolean;   // High-visibility lighting reduces reaction by 0.15s
}

export interface InterventionState {
  removeObstruction: boolean;
  reduceSpeed: boolean;
  relocateCrossing: boolean;
  addRefugeIsland: boolean;
  trafficCalming: boolean;
  improveVisibility: boolean;
}

export interface TrajectoryPoint {
  t: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ax: number;
  ay: number;
  speed: number;
  frictionUtil: number; // 0..1+ (a_total / (mu*g))
  clearanceM: number;
}

export interface PedPoint {
  t: number;
  x: number;
  z: number;
  speed: number;
  visible: boolean;
}

export interface ManeuverResult {
  id: 'braking' | 'steering' | 'combined';
  label: string;
  points: TrajectoryPoint[];
  status: FeasibilityStatus;
  minClearanceM: number;
  timeAtMinClearanceS: number;
  stoppingDistanceM: number;
  lateralDisplacementM: number;
  maxDecelMs2: number;
  maxLatAccelMs2: number;
  peakFrictionUtil: number;
  btn: number;           // Brake Threat Number
  stn: number;           // Steer Threat Number
  marginScore: number;   // Normalized maneuver margin (-1..1, >0 means feasible buffer)
  collided: boolean;
  stabilityLimited: boolean;
  summary: string;
}

export interface SightlineAnalysis {
  occluded: boolean;
  firstVisibleRiderXM: number;     // Rider X position when pedestrian becomes visible
  sightDistanceM: number;          // Distance from rider to crossing when seen
  occlusionDelayS: number;         // Lost time relative to clear sightline
  blockedFraction: number;         // 0..1 fraction of approach occluded
  parkedCarPos: { x: number; z: number; length: number; width: number };
}

export interface MonteCarloSample {
  id: number;
  btn: number;
  stn: number;
  minClearanceM: number;
  friction: number;
  reactionTimeS: number;
  feasible: boolean;
}

export interface MonteCarloSummary {
  sampleCount: number;
  feasibleRate: number;      // 0..100 %
  collisionRate: number;     // 0..100 %
  medianClearanceM: number;
  p5ClearanceM: number;
  samples: MonteCarloSample[];
  histogram: { bucket: string; midpoint: number; count: number; feasible: boolean }[];
}

export interface SimulationOutput {
  effectiveParams: SimulationParams;
  durationS: number;
  dt: number;
  initialRiderXM: number;
  crossingXM: number;
  pedStartZM: number;
  pedPoints: PedPoint[];
  braking: ManeuverResult;
  steering: ManeuverResult;
  combined: ManeuverResult;
  bestMode: 'braking' | 'steering' | 'combined';
  sightline: SightlineAnalysis;
  ttcBaselineS: number;
  requiredStopDistM: number;
  reactionDistM: number;
  brakingDistM: number;
  maneuverMarginM: number;       // Positive = spare meters, negative = deficit meters
  monteCarlo: MonteCarloSummary;
}

export interface ScenarioDefinition {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  description: string;
  focusTag: string;
  environmentNote: string;
  params: SimulationParams;
  defaultMode: ManeuverMode;
  recommendedInterventions?: Partial<InterventionState>;
}

export interface InterventionMeta {
  key: keyof InterventionState;
  index: string;
  label: string;
  shortLabel: string;
  description: string;
  mechanism: string;
}
