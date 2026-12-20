import {
  ActivityLogRecord,
  DossierRecord,
  InterventionExperimentRecord,
  ProjectRecord,
  ReportRecord,
  ScenarioRecord,
  SimulationRunRecord,
  WorkspaceRecord,
} from '../firebase/types';
import { SCENARIOS } from '../data/scenarios';
import {
  DEFAULT_INTERVENTIONS,
  applyInterventions,
  runSimulation,
} from '../simulation/engine';
import { buildFullScenarioConfig } from '../firebase/services';
import { InterventionState, ManeuverMode, SimulationOutput, SimulationParams } from '../simulation/types';

export const DEMO_STORAGE_KEY = 'mm_demo_workspace_v1';
export const DEMO_MODE_FLAG_KEY = 'mm_demo_mode_active';
export const DEMO_DEFAULT_WS_ID = 'demo-campus-road-safety';
export const DEMO_USER_ID = 'demo-engineer-local';

export interface DemoDatabaseState {
  workspaces: WorkspaceRecord[];
  projects: ProjectRecord[];
  scenarios: ScenarioRecord[];
  runs: SimulationRunRecord[];
  experiments: InterventionExperimentRecord[];
  dossiers: DossierRecord[];
  reports: ReportRecord[];
  activity: ActivityLogRecord[];
}

function nowIso(offsetHours = 0): string {
  return new Date(Date.now() - offsetHours * 3600 * 1000).toISOString();
}

function uid(prefix: string): string {
  return `demo-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function summarizeOutput(
  manoeuvreType: ManeuverMode,
  out: SimulationOutput
): SimulationRunRecord['results'] {
  const focal =
    manoeuvreType === 'braking'
      ? out.braking
      : manoeuvreType === 'steering'
        ? out.steering
        : out.combined;

  const stabilityFlags: string[] = [];
  if (out.steering.stabilityLimited) stabilityFlags.push('Steering near roll-angle limit');
  if (out.combined.stabilityLimited) stabilityFlags.push('Combined maneuver near friction circle');
  if (out.sightline.occluded) stabilityFlags.push('Sightline occluded by parked vehicle');
  if (out.effectiveParams.friction < 0.45) stabilityFlags.push('Low wet-surface adhesion');

  return {
    brakingStatus: out.braking.status,
    steeringStatus: out.steering.status,
    combinedStatus: out.combined.status,
    minClearanceM: Number(focal.minClearanceM.toFixed(2)),
    stoppingDistanceM: Number(out.requiredStopDistM.toFixed(1)),
    longitudinalMarginM: Number(out.maneuverMarginM.toFixed(1)),
    lateralMarginM: Number(focal.lateralDisplacementM.toFixed(2)),
    btn: Number(out.braking.btn.toFixed(2)),
    stn: Number(out.steering.stn.toFixed(2)),
    peakFrictionUtil: Number(focal.peakFrictionUtil.toFixed(2)),
    sightDistanceM: Number(out.sightline.sightDistanceM.toFixed(1)),
    monteCarloFeasibleRate: out.monteCarlo.feasibleRate,
    stabilityFlags,
  };
}

/** Build a fresh, internally consistent demo database where EVERY metric is calculated by runSimulation(). */
export function buildInitialDemoState(): DemoDatabaseState {
  const wsId = DEMO_DEFAULT_WS_ID;
  const ws: WorkspaceRecord = {
    id: wsId,
    name: 'Campus Road Safety Study',
    description:
      'Illustrative university ring-road study examining occluded pedestrian crossings, monsoon grip loss, and speed-calming retrofits for two-wheelers.',
    category: 'Campus Road Safety Study',
    icon: 'campus',
    visibility: 'private',
    archived: false,
    ownerId: DEMO_USER_ID,
    ownerName: 'Demo Engineer',
    projectCount: 3,
    scenarioCount: 4,
    runCount: 4,
    createdAt: nowIso(168),
    updatedAt: nowIso(2),
  };

  const projects: ProjectRecord[] = [
    {
      id: 'demo-prj-north-gate',
      workspaceId: wsId,
      title: 'North Gate Pedestrian Crossing',
      description: 'Evaluating kerbside parking removal and raised flat-top speed table at the main hostel connector.',
      location: 'North Gate Connector · Two-Lane Urban',
      category: 'Crossing Retrofit',
      status: 'in_progress',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(140),
      updatedAt: nowIso(3),
    },
    {
      id: 'demo-prj-monsoon',
      workspaceId: wsId,
      title: 'Monsoon Grip Envelope Study',
      description: 'Mapping two-wheeler stopping and combined brake-steer feasibility under worn wet asphalt.',
      location: 'Central Spine Boulevard',
      category: 'Surface Friction',
      status: 'analysis_complete',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(96),
      updatedAt: nowIso(14),
    },
    {
      id: 'demo-prj-market',
      workspaceId: wsId,
      title: 'Market Loop Escape Corridor',
      description: 'Assessing lateral swerve feasibility where vendor encroachment compresses lane clearance.',
      location: 'South Market Access Road',
      category: 'Lateral Clearance',
      status: 'planning',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(52),
      updatedAt: nowIso(26),
    },
  ];

  // Use real scenario definitions from src/data/scenarios.ts
  const scBlind = SCENARIOS[0];
  const scWet = SCENARIOS[3];
  const scLimited = SCENARIOS[2];
  const scSudden = SCENARIOS[1];

  const scenarios: ScenarioRecord[] = [
    {
      id: 'demo-scn-north-blind',
      workspaceId: wsId,
      projectId: projects[0].id,
      name: 'North Gate — Blind Crossing Baseline',
      description: 'Parked vehicle 2.8 m upstream masks emerging pedestrian during evening peak.',
      configuration: buildFullScenarioConfig(scBlind.params),
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(120),
      updatedAt: nowIso(4),
    },
    {
      id: 'demo-scn-wet-spine',
      workspaceId: wsId,
      projectId: projects[1].id,
      name: 'Central Spine — Wet Asphalt (μ = 0.36)',
      description: 'Post-rain braking corridor with occluded sightline and reduced tyre-road friction.',
      configuration: buildFullScenarioConfig(scWet.params),
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(88),
      updatedAt: nowIso(18),
    },
    {
      id: 'demo-scn-market-narrow',
      workspaceId: wsId,
      projectId: projects[2].id,
      name: 'Market Loop — Constrained Shoulder',
      description: 'Only 1.35 m lateral escape space available alongside steady pedestrian entry.',
      configuration: buildFullScenarioConfig(scLimited.params),
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(48),
      updatedAt: nowIso(24),
    },
    {
      id: 'demo-scn-bus-dash',
      workspaceId: wsId,
      projectId: projects[0].id,
      name: 'Bus Stop — Sudden Intrusion',
      description: 'Pedestrian accelerates from footpath at 2.4 m/s across approaching two-wheeler lane.',
      configuration: buildFullScenarioConfig(scSudden.params),
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(36),
      updatedAt: nowIso(9),
    },
  ];

  // Compute REAL physics outputs for every demo simulation run
  const runs: SimulationRunRecord[] = scenarios.map((scn, idx) => {
    const mode: ManeuverMode = idx === 1 ? 'braking' : idx === 2 ? 'steering' : 'combined';
    const out = runSimulation(scn.configuration.params);
    return {
      id: `demo-run-${idx + 1}`,
      workspaceId: wsId,
      projectId: scn.projectId,
      scenarioId: scn.id,
      name: `${scn.name.split('—')[0].trim()} Run #${idx + 1}`,
      manoeuvreType: mode,
      inputParameters: scn.configuration.params,
      results: summarizeOutput(mode, out),
      assumptions:
        'Illustrative demo run computed via 2D planar friction-circle solver (0.78·μ·g roll limit, 320-trial Monte Carlo).',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(idx * 9 + 2),
    };
  });

  // Compute REAL baseline vs intervention comparisons
  const toggles1: InterventionState = {
    removeObstruction: true,
    reduceSpeed: true,
    relocateCrossing: true,
    addRefugeIsland: true,
    trafficCalming: false,
    improveVisibility: true,
  };
  const mod1Params = applyInterventions(scBlind.params, toggles1);
  const base1Out = runSimulation(scBlind.params);
  const mod1Out = runSimulation(mod1Params);

  const toggles2: InterventionState = {
    ...DEFAULT_INTERVENTIONS,
    trafficCalming: true,
    improveVisibility: true,
    removeObstruction: true,
  };
  const mod2Params = applyInterventions(scWet.params, toggles2);
  const base2Out = runSimulation(scWet.params);
  const mod2Out = runSimulation(mod2Params);

  const experiments: InterventionExperimentRecord[] = [
    {
      id: 'demo-exp-north-retrofit',
      workspaceId: wsId,
      projectId: projects[0].id,
      name: 'North Gate Daylight & Refuge Retrofit',
      baseline: scBlind.params,
      intervention: { params: mod1Params, toggles: toggles1 },
      comparisonResults: {
        baselineStopDistM: Number(base1Out.requiredStopDistM.toFixed(1)),
        modifiedStopDistM: Number(mod1Out.requiredStopDistM.toFixed(1)),
        baselineSightDistM: Number(base1Out.sightline.sightDistanceM.toFixed(1)),
        modifiedSightDistM: Number(mod1Out.sightline.sightDistanceM.toFixed(1)),
        baselineMarginM: Number(base1Out.maneuverMarginM.toFixed(1)),
        modifiedMarginM: Number(mod1Out.maneuverMarginM.toFixed(1)),
        baselineFeasiblePct: base1Out.monteCarlo.feasibleRate,
        modifiedFeasiblePct: mod1Out.monteCarlo.feasibleRate,
        baselineClearanceM: Number(base1Out.combined.minClearanceM.toFixed(2)),
        modifiedClearanceM: Number(mod1Out.combined.minClearanceM.toFixed(2)),
      },
      assumptions:
        'Illustrative intervention comparison preserving pedestrian path while removing kerbside parking, shifting crossing +6.5 m, and reducing approach speed by 24%.',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(6),
    },
    {
      id: 'demo-exp-monsoon-calming',
      workspaceId: wsId,
      projectId: projects[1].id,
      name: 'Monsoon Speed Table & Lighting Upgrade',
      baseline: scWet.params,
      intervention: { params: mod2Params, toggles: toggles2 },
      comparisonResults: {
        baselineStopDistM: Number(base2Out.requiredStopDistM.toFixed(1)),
        modifiedStopDistM: Number(mod2Out.requiredStopDistM.toFixed(1)),
        baselineSightDistM: Number(base2Out.sightline.sightDistanceM.toFixed(1)),
        modifiedSightDistM: Number(mod2Out.sightline.sightDistanceM.toFixed(1)),
        baselineMarginM: Number(base2Out.maneuverMarginM.toFixed(1)),
        modifiedMarginM: Number(mod2Out.maneuverMarginM.toFixed(1)),
        baselineFeasiblePct: base2Out.monteCarlo.feasibleRate,
        modifiedFeasiblePct: mod2Out.monteCarlo.feasibleRate,
        baselineClearanceM: Number(base2Out.combined.minClearanceM.toFixed(2)),
        modifiedClearanceM: Number(mod2Out.combined.minClearanceM.toFixed(2)),
      },
      assumptions:
        'Evaluates 22% speed-table reduction and high-CRI lighting (-0.14 s reaction lag) on wet asphalt (μ = 0.36).',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(20),
    },
  ];

  const dossiers: DossierRecord[] = [
    {
      id: 'demo-dos-north-gate',
      workspaceId: wsId,
      projectId: projects[0].id,
      title: 'North Gate Sightline & Stopping Envelope Memo',
      summary:
        'Synthesizes baseline occluded-crossing kinematics with daylighting and refuge island retrofits to support campus traffic-calming prioritization.',
      assumptions:
        '2D planar point-mass two-wheeler; friction-circle coupling ((ax/μg)² + (ay/μg)² ≤ 1); lateral lean capped at 0.78·μ·g; deterministic ray-cast occlusion past parked SUV corner.',
      parameterSources:
        'Illustrative urban arterial values adapted from textbook stopping-distance assumptions (NOT field-measured crash telemetry).',
      limitations:
        'Does not model ABS pulse modulation, pillion mass shift, multi-vehicle platoons, or wet-leaf localized slip patches. Field observation required before physical construction.',
      linkedScenarioIds: [scenarios[0].id, scenarios[3].id],
      linkedRunIds: [runs[0].id, runs[3].id],
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(44),
      updatedAt: nowIso(5),
    },
  ];

  const reports: ReportRecord[] = [
    {
      id: 'demo-rpt-1',
      workspaceId: wsId,
      projectId: projects[0].id,
      title: 'North Gate Preliminary Study (PDF)',
      format: 'pdf',
      scope: 'workspace',
      summary: 'Illustrative demo summary covering 3 projects, 4 scenarios, and 2 intervention comparisons.',
      createdBy: DEMO_USER_ID,
      createdAt: nowIso(7),
    },
  ];

  const activity: ActivityLogRecord[] = [
    {
      id: 'demo-act-1',
      workspaceId: wsId,
      userId: DEMO_USER_ID,
      userName: 'Demo Engineer',
      action: 'Intervention comparison computed',
      target: experiments[0].name,
      timestamp: nowIso(6),
    },
    {
      id: 'demo-act-2',
      workspaceId: wsId,
      userId: DEMO_USER_ID,
      userName: 'Demo Engineer',
      action: 'Simulation run recorded',
      target: runs[0].name,
      timestamp: nowIso(2),
    },
    {
      id: 'demo-act-3',
      workspaceId: wsId,
      userId: DEMO_USER_ID,
      userName: 'Demo Engineer',
      action: 'Research dossier updated',
      target: dossiers[0].title,
      timestamp: nowIso(5),
    },
  ];

  return {
    workspaces: [ws],
    projects,
    scenarios,
    runs,
    experiments,
    dossiers,
    reports,
    activity,
  };
}

export function loadDemoState(): DemoDatabaseState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDatabaseState;
      if (parsed && Array.isArray(parsed.workspaces) && parsed.workspaces.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial seed
  }
  const fresh = buildInitialDemoState();
  saveDemoState(fresh);
  return fresh;
}

export function saveDemoState(state: DemoDatabaseState): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetDemoState(): DemoDatabaseState {
  const fresh = buildInitialDemoState();
  saveDemoState(fresh);
  return fresh;
}

export function makeDemoId(prefix: string): string {
  return uid(prefix);
}

export function computeDemoRunSummary(
  manoeuvreType: ManeuverMode,
  out: SimulationOutput
): SimulationRunRecord['results'] {
  return summarizeOutput(manoeuvreType, out);
}

export function isDemoModeActive(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDemoModeActive(active: boolean): void {
  try {
    if (active) {
      localStorage.setItem(DEMO_MODE_FLAG_KEY, 'true');
    } else {
      localStorage.removeItem(DEMO_MODE_FLAG_KEY);
    }
  } catch {
    // Ignore
  }
}
export function buildDemoScenarioConfig(params: SimulationParams) {
  return buildFullScenarioConfig(params);
}
