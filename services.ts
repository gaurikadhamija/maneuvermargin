import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './config';
import {
  ActivityLogRecord,
  DossierRecord,
  FullScenarioConfig,
  InterventionExperimentRecord,
  InvitationRecord,
  MemberRecord,
  ProjectRecord,
  ProjectStatus,
  ReportRecord,
  ScenarioRecord,
  SimulationRunRecord,
  UserProfileRecord,
  WorkspaceRecord,
  WorkspaceRefRecord,
  WorkspaceRole,
} from './types';
import { InterventionState, ManeuverMode, SimulationOutput, SimulationParams } from '../simulation/types';

function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

function cleanStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (ts instanceof Date) {
    return ts.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return 'Recent';
}

// -------- USER PROFILES --------

const inFlightProfiles = new Map<string, Promise<UserProfileRecord>>();

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfileRecord> {
  const existingPromise = inFlightProfiles.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);

    // Ensure fresh Auth ID token is propagated before first Firestore read/write
    if (auth.currentUser && auth.currentUser.uid === user.uid) {
      await auth.currentUser.getIdToken().catch(() => {});
    }

    let exists = false;
    let existingData: UserProfileRecord | null = null;
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        exists = true;
        existingData = snap.data() as UserProfileRecord;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }

    if (exists && existingData) {
      return existingData;
    }

    const displayName = cleanStr(
      user.displayName || user.email?.split('@')[0] || 'Engineer',
      100
    ) || 'Engineer';
    const email = cleanStr(user.email || 'user@maneuvermargin.local', 254);

    const profile: UserProfileRecord = {
      userId: user.uid,
      displayName,
      email,
      ...(user.photoURL ? { photoURL: cleanStr(user.photoURL, 500) } : {}),
      defaultUnits: 'metric',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, profile);
      return profile;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  })().finally(() => {
    inFlightProfiles.delete(user.uid);
  });

  inFlightProfiles.set(user.uid, task);
  return task;
}

export async function updateUserProfileDoc(
  uid: string,
  updates: { displayName?: string; photoURL?: string; defaultUnits?: 'metric' | 'imperial' }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = cleanStr(updates.displayName, 100);
    if (updates.photoURL !== undefined) payload.photoURL = cleanStr(updates.photoURL, 500);
    if (updates.defaultUnits !== undefined) payload.defaultUnits = updates.defaultUnits;
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -------- ACTIVITY LOGGING --------

export async function logActivity(workspaceId: string, action: string, target?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = newId('act');
  const path = `workspaces/${workspaceId}/activityLogs/${id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activityLogs', id), {
      workspaceId,
      userId: user.uid,
      userName: cleanStr(user.displayName || user.email?.split('@')[0] || 'Engineer', 100),
      action: cleanStr(action, 180),
      ...(target ? { target: cleanStr(target, 160) } : {}),
      timestamp: serverTimestamp(),
    });
  } catch {
    // Activity log failures shouldn't block primary mutations
  }
}

export async function listActivityLogs(workspaceId: string): Promise<ActivityLogRecord[]> {
  const path = `workspaces/${workspaceId}/activityLogs`;
  try {
    const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ActivityLogRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// -------- WORKSPACES --------

export async function listUserWorkspaces(uid: string): Promise<{ workspace: WorkspaceRecord; role: WorkspaceRole }[]> {
  const refsPath = `users/${uid}/workspaceRefs`;
  try {
    const refsSnap = await getDocs(query(collection(db, refsPath), limit(40)));
    const refs = refsSnap.docs.map((d) => d.data() as WorkspaceRefRecord);

    const results: { workspace: WorkspaceRecord; role: WorkspaceRole }[] = [];
    for (const ref of refs) {
      try {
        const wsSnap = await getDoc(doc(db, 'workspaces', ref.workspaceId));
        if (wsSnap.exists()) {
          results.push({
            workspace: { id: wsSnap.id, ...wsSnap.data() } as WorkspaceRecord,
            role: ref.role,
          });
        }
      } catch {
        // Stale ref if workspace deleted or access revoked
      }
    }
    return results;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, refsPath);
  }
}

export async function createWorkspace(input: {
  name: string;
  description?: string;
  category?: string;
  icon?: string;
  visibility: 'private' | 'shared';
}): Promise<WorkspaceRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to create a workspace.');

  const workspaceId = newId('ws');
  const displayName = cleanStr(user.displayName || user.email?.split('@')[0] || 'Engineer', 100);
  const path = `workspaces/${workspaceId}`;

  try {
    const batch = writeBatch(db);
    const wsData = {
      name: cleanStr(input.name, 120),
      description: cleanStr(input.description, 600),
      category: cleanStr(input.category || 'Urban Road Safety', 80),
      icon: cleanStr(input.icon || 'road', 40),
      visibility: input.visibility,
      archived: false,
      ownerId: user.uid,
      ownerName: displayName,
      projectCount: 0,
      scenarioCount: 0,
      runCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'workspaces', workspaceId), wsData);
    batch.set(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
      userId: user.uid,
      displayName,
      email: cleanStr(user.email || '', 254),
      role: 'owner',
      status: 'active',
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', user.uid, 'workspaceRefs', workspaceId), {
      workspaceId,
      name: wsData.name,
      ownerId: user.uid,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });

    await batch.commit();
    await logActivity(workspaceId, 'Workspace created', wsData.name);

    return { id: workspaceId, ...wsData };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWorkspace(
  workspaceId: string,
  updates: Partial<Pick<WorkspaceRecord, 'name' | 'description' | 'category' | 'icon' | 'visibility' | 'archived'>>
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const path = `workspaces/${workspaceId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = cleanStr(updates.name, 120);
    if (updates.description !== undefined) payload.description = cleanStr(updates.description, 600);
    if (updates.category !== undefined) payload.category = cleanStr(updates.category, 80);
    if (updates.icon !== undefined) payload.icon = cleanStr(updates.icon, 40);
    if (updates.visibility !== undefined) payload.visibility = updates.visibility;
    if (updates.archived !== undefined) payload.archived = updates.archived;

    await updateDoc(doc(db, 'workspaces', workspaceId), payload);
    if (updates.name !== undefined) {
      await updateDoc(doc(db, 'users', user.uid, 'workspaceRefs', workspaceId), {
        name: cleanStr(updates.name, 120),
      }).catch(() => {});
    }
    await logActivity(workspaceId, updates.archived ? 'Workspace archived' : 'Workspace updated', updates.name);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const path = `workspaces/${workspaceId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId));
    await deleteDoc(doc(db, 'users', user.uid, 'workspaceRefs', workspaceId)).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- PROJECTS --------

export async function listProjects(workspaceId: string): Promise<ProjectRecord[]> {
  const path = `workspaces/${workspaceId}/projects`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ProjectRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createProject(
  workspaceId: string,
  input: {
    title: string;
    description?: string;
    location?: string;
    category?: string;
    status?: ProjectStatus;
  }
): Promise<ProjectRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to create a project.');
  const id = newId('prj');
  const path = `workspaces/${workspaceId}/projects/${id}`;
  try {
    const batch = writeBatch(db);
    const data = {
      workspaceId,
      title: cleanStr(input.title, 140),
      description: cleanStr(input.description, 1000),
      location: cleanStr(input.location, 160),
      category: cleanStr(input.category || 'Intersection Safety', 80),
      status: input.status || ('planning' as ProjectStatus),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'workspaces', workspaceId, 'projects', id), data);
    batch.update(doc(db, 'workspaces', workspaceId), {
      projectCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Project created', data.title);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProject(
  workspaceId: string,
  projectId: string,
  updates: Partial<Pick<ProjectRecord, 'title' | 'description' | 'location' | 'category' | 'status'>>
): Promise<void> {
  const path = `workspaces/${workspaceId}/projects/${projectId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = cleanStr(updates.title, 140);
    if (updates.description !== undefined) payload.description = cleanStr(updates.description, 1000);
    if (updates.location !== undefined) payload.location = cleanStr(updates.location, 160);
    if (updates.category !== undefined) payload.category = cleanStr(updates.category, 80);
    if (updates.status !== undefined) payload.status = updates.status;
    await updateDoc(doc(db, 'workspaces', workspaceId, 'projects', projectId), payload);
    await logActivity(workspaceId, 'Project updated', updates.title || projectId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProject(workspaceId: string, projectId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/projects/${projectId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'projects', projectId));
    batch.update(doc(db, 'workspaces', workspaceId), {
      projectCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Project deleted', projectId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- SCENARIOS --------

export function buildFullScenarioConfig(params: SimulationParams): FullScenarioConfig {
  const surfaceType =
    params.friction >= 0.72
      ? 'dry'
      : params.friction >= 0.55
        ? 'worn'
        : params.friction >= 0.42
          ? 'gravel'
          : 'wet';
  return {
    params,
    road: {
      roadWidthM: 7.2,
      laneCount: 2,
      crossingPositionM: params.crossingRelocatedM,
      obstructionGeometry: params.hasParkedVehicle
        ? `Parked SUV 4.35×1.88m @ ${params.parkedVehicleOffsetM.toFixed(1)}m upstream`
        : 'No kerbside obstruction',
      availableLateralM: params.lateralSpaceM,
    },
    rider: {
      initialPositionM: -28,
      headingDeg: 0,
      brakingProfile: 'threshold',
      absEquipped: true,
    },
    pedestrian: {
      initialPositionZM: 2.95,
      direction: 'southbound',
      uncertaintySigmaS: 0.16,
    },
    surface: {
      type: surfaceType,
    },
    simulation: {
      timeStepS: 0.02,
      durationS: 4.6,
      monteCarloSamples: 320,
    },
  };
}

export async function listScenarios(workspaceId: string): Promise<ScenarioRecord[]> {
  const path = `workspaces/${workspaceId}/scenarios`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ScenarioRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveScenario(
  workspaceId: string,
  input: {
    name: string;
    description?: string;
    projectId?: string;
    configuration: FullScenarioConfig;
  }
): Promise<ScenarioRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to save scenarios.');
  const id = newId('scn');
  const path = `workspaces/${workspaceId}/scenarios/${id}`;
  try {
    const batch = writeBatch(db);
    const data = {
      workspaceId,
      ...(input.projectId ? { projectId: cleanStr(input.projectId, 128) } : {}),
      name: cleanStr(input.name, 140),
      description: cleanStr(input.description, 800),
      configuration: input.configuration,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'workspaces', workspaceId, 'scenarios', id), data);
    batch.update(doc(db, 'workspaces', workspaceId), {
      scenarioCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Scenario saved', data.name);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateScenario(
  workspaceId: string,
  scenarioId: string,
  updates: { name?: string; description?: string; projectId?: string; configuration?: FullScenarioConfig }
): Promise<void> {
  const path = `workspaces/${workspaceId}/scenarios/${scenarioId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = cleanStr(updates.name, 140);
    if (updates.description !== undefined) payload.description = cleanStr(updates.description, 800);
    if (updates.projectId !== undefined) payload.projectId = cleanStr(updates.projectId, 128);
    if (updates.configuration !== undefined) payload.configuration = updates.configuration;
    await updateDoc(doc(db, 'workspaces', workspaceId, 'scenarios', scenarioId), payload);
    await logActivity(workspaceId, 'Scenario updated', updates.name || scenarioId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteScenario(workspaceId: string, scenarioId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/scenarios/${scenarioId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'scenarios', scenarioId));
    batch.update(doc(db, 'workspaces', workspaceId), {
      scenarioCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Scenario deleted', scenarioId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- SIMULATION RUNS --------

export async function listSimulationRuns(workspaceId: string): Promise<SimulationRunRecord[]> {
  const path = `workspaces/${workspaceId}/simulationRuns`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as SimulationRunRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSimulationRun(
  workspaceId: string,
  input: {
    name: string;
    projectId?: string;
    scenarioId?: string;
    manoeuvreType: ManeuverMode;
    params: SimulationParams;
    output: SimulationOutput;
    assumptions?: string;
  }
): Promise<SimulationRunRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to save simulation runs.');
  const id = newId('run');
  const path = `workspaces/${workspaceId}/simulationRuns/${id}`;
  const out = input.output;
  const focal =
    input.manoeuvreType === 'braking'
      ? out.braking
      : input.manoeuvreType === 'steering'
        ? out.steering
        : out.combined;

  const stabilityFlags: string[] = [];
  if (out.steering.stabilityLimited) stabilityFlags.push('Steering near roll-angle limit');
  if (out.combined.stabilityLimited) stabilityFlags.push('Combined maneuver near friction circle');
  if (out.sightline.occluded) stabilityFlags.push('Sightline occluded by parked vehicle');
  if (out.effectiveParams.friction < 0.45) stabilityFlags.push('Low wet-surface adhesion');

  const results = {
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

  try {
    const batch = writeBatch(db);
    const data = {
      workspaceId,
      ...(input.projectId ? { projectId: cleanStr(input.projectId, 128) } : {}),
      ...(input.scenarioId ? { scenarioId: cleanStr(input.scenarioId, 128) } : {}),
      name: cleanStr(input.name, 140),
      manoeuvreType: input.manoeuvreType,
      inputParameters: input.params,
      results,
      assumptions: cleanStr(
        input.assumptions || '2D planar point-mass with friction-circle coupling and two-wheeler 0.78μg lateral roll cap.',
        1000
      ),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'workspaces', workspaceId, 'simulationRuns', id), data);
    batch.update(doc(db, 'workspaces', workspaceId), {
      runCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Simulation run saved', data.name);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSimulationRun(workspaceId: string, runId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/simulationRuns/${runId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'simulationRuns', runId));
    batch.update(doc(db, 'workspaces', workspaceId), {
      runCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity(workspaceId, 'Simulation run deleted', runId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- INTERVENTION EXPERIMENTS --------

export async function listExperiments(workspaceId: string): Promise<InterventionExperimentRecord[]> {
  const path = `workspaces/${workspaceId}/interventionExperiments`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as InterventionExperimentRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveExperiment(
  workspaceId: string,
  input: {
    name: string;
    projectId?: string;
    baselineParams: SimulationParams;
    modifiedParams: SimulationParams;
    toggles: InterventionState;
    baselineOut: SimulationOutput;
    modifiedOut: SimulationOutput;
    assumptions?: string;
  }
): Promise<InterventionExperimentRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to save intervention experiments.');
  const id = newId('exp');
  const path = `workspaces/${workspaceId}/interventionExperiments/${id}`;
  try {
    const data = {
      workspaceId,
      ...(input.projectId ? { projectId: cleanStr(input.projectId, 128) } : {}),
      name: cleanStr(input.name, 140),
      baseline: input.baselineParams,
      intervention: {
        params: input.modifiedParams,
        toggles: input.toggles,
      },
      comparisonResults: {
        baselineStopDistM: Number(input.baselineOut.requiredStopDistM.toFixed(1)),
        modifiedStopDistM: Number(input.modifiedOut.requiredStopDistM.toFixed(1)),
        baselineSightDistM: Number(input.baselineOut.sightline.sightDistanceM.toFixed(1)),
        modifiedSightDistM: Number(input.modifiedOut.sightline.sightDistanceM.toFixed(1)),
        baselineMarginM: Number(input.baselineOut.maneuverMarginM.toFixed(1)),
        modifiedMarginM: Number(input.modifiedOut.maneuverMarginM.toFixed(1)),
        baselineFeasiblePct: input.baselineOut.monteCarlo.feasibleRate,
        modifiedFeasiblePct: input.modifiedOut.monteCarlo.feasibleRate,
        baselineClearanceM: Number(input.baselineOut.combined.minClearanceM.toFixed(2)),
        modifiedClearanceM: Number(input.modifiedOut.combined.minClearanceM.toFixed(2)),
      },
      assumptions: cleanStr(
        input.assumptions || 'Identical pedestrian trajectory and rider baseline; geometric interventions applied instantaneously.',
        1000
      ),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'workspaces', workspaceId, 'interventionExperiments', id), data);
    await logActivity(workspaceId, 'Intervention comparison saved', data.name);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteExperiment(workspaceId: string, expId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/interventionExperiments/${expId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'interventionExperiments', expId));
    await logActivity(workspaceId, 'Experiment deleted', expId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- MEMBERS & COLLABORATION --------

export async function listMembers(workspaceId: string): Promise<MemberRecord[]> {
  const path = `workspaces/${workspaceId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as MemberRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateMemberRole(
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole
): Promise<void> {
  const path = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', memberId), { role });
    await logActivity(workspaceId, `Updated member role to ${role}`, memberId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeMember(workspaceId: string, memberId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberId));
    await logActivity(workspaceId, 'Removed team member', memberId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listWorkspaceInvitations(workspaceId: string): Promise<InvitationRecord[]> {
  const path = `workspaces/${workspaceId}/invitations`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as InvitationRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listMyInvitations(email: string): Promise<InvitationRecord[]> {
  const path = 'userInvitations';
  try {
    const q = query(
      collection(db, path),
      where('invitedEmail', '==', email.toLowerCase()),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as InvitationRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createInvitation(
  workspace: WorkspaceRecord,
  invitedEmail: string,
  role: 'editor' | 'viewer'
): Promise<InvitationRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const id = newId('inv');
  const emailLower = cleanStr(invitedEmail.toLowerCase(), 254);
  const path = `workspaces/${workspace.id}/invitations/${id}`;
  try {
    const invData = {
      workspaceId: workspace.id,
      workspaceName: cleanStr(workspace.name, 120),
      invitedEmail: emailLower,
      role,
      status: 'pending' as const,
      invitedBy: user.uid,
      invitedByName: cleanStr(user.displayName || user.email?.split('@')[0] || 'Owner', 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspace.id, 'invitations', id), invData);
    batch.set(doc(db, 'userInvitations', id), invData);
    await batch.commit();
    await logActivity(workspace.id, `Invited ${emailLower} as ${role}`, emailLower);
    return { id, ...invData };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondToInvitation(
  inv: InvitationRecord,
  accept: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before accepting shared workspace invitations.');
  }
  const path = `userInvitations/${inv.id}`;
  try {
    const batch = writeBatch(db);
    const status = accept ? 'accepted' : 'declined';
    batch.update(doc(db, 'userInvitations', inv.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (accept) {
      batch.set(doc(db, 'workspaces', inv.workspaceId, 'members', user.uid), {
        userId: user.uid,
        displayName: cleanStr(user.displayName || user.email?.split('@')[0] || 'Member', 100),
        email: cleanStr(user.email || '', 254),
        role: inv.role,
        status: 'active',
        joinedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid, 'workspaceRefs', inv.workspaceId), {
        workspaceId: inv.workspaceId,
        name: inv.workspaceName,
        ownerId: inv.invitedBy,
        role: inv.role,
        joinedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    if (accept) {
      await updateDoc(doc(db, 'workspaces', inv.workspaceId, 'invitations', inv.id), {
        status,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await logActivity(inv.workspaceId, 'Accepted workspace invitation', user.email || user.uid);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function revokeInvitation(workspaceId: string, invitationId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/invitations/${invitationId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'invitations', invitationId));
    batch.delete(doc(db, 'userInvitations', invitationId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- DOSSIERS --------

export async function listDossiers(workspaceId: string): Promise<DossierRecord[]> {
  const path = `workspaces/${workspaceId}/dossiers`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as DossierRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createDossier(
  workspaceId: string,
  input: Omit<DossierRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<DossierRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to create a dossier.');
  const id = newId('dos');
  const path = `workspaces/${workspaceId}/dossiers/${id}`;
  try {
    const data = {
      workspaceId,
      ...(input.projectId ? { projectId: cleanStr(input.projectId, 128) } : {}),
      title: cleanStr(input.title, 160),
      summary: cleanStr(input.summary, 1500),
      assumptions: cleanStr(input.assumptions, 1500),
      parameterSources: cleanStr(input.parameterSources, 1200),
      limitations: cleanStr(input.limitations, 1500),
      linkedScenarioIds: (input.linkedScenarioIds || []).slice(0, 50),
      linkedRunIds: (input.linkedRunIds || []).slice(0, 50),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'workspaces', workspaceId, 'dossiers', id), data);
    await logActivity(workspaceId, 'Dossier created', data.title);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDossier(
  workspaceId: string,
  dossierId: string,
  updates: Partial<Omit<DossierRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const path = `workspaces/${workspaceId}/dossiers/${dossierId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.projectId !== undefined) payload.projectId = cleanStr(updates.projectId, 128);
    if (updates.title !== undefined) payload.title = cleanStr(updates.title, 160);
    if (updates.summary !== undefined) payload.summary = cleanStr(updates.summary, 1500);
    if (updates.assumptions !== undefined) payload.assumptions = cleanStr(updates.assumptions, 1500);
    if (updates.parameterSources !== undefined) payload.parameterSources = cleanStr(updates.parameterSources, 1200);
    if (updates.limitations !== undefined) payload.limitations = cleanStr(updates.limitations, 1500);
    if (updates.linkedScenarioIds !== undefined) payload.linkedScenarioIds = updates.linkedScenarioIds.slice(0, 50);
    if (updates.linkedRunIds !== undefined) payload.linkedRunIds = updates.linkedRunIds.slice(0, 50);
    await updateDoc(doc(db, 'workspaces', workspaceId, 'dossiers', dossierId), payload);
    await logActivity(workspaceId, 'Dossier updated', updates.title || dossierId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDossier(workspaceId: string, dossierId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/dossiers/${dossierId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'dossiers', dossierId));
    await logActivity(workspaceId, 'Dossier deleted', dossierId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -------- REPORTS --------

export async function listReports(workspaceId: string): Promise<ReportRecord[]> {
  const path = `workspaces/${workspaceId}/reports`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ReportRecord));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createReportLog(
  workspaceId: string,
  input: Omit<ReportRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt'>
): Promise<ReportRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to log reports.');
  const id = newId('rpt');
  const path = `workspaces/${workspaceId}/reports/${id}`;
  try {
    const data = {
      workspaceId,
      ...(input.projectId ? { projectId: cleanStr(input.projectId, 128) } : {}),
      title: cleanStr(input.title, 160),
      format: input.format,
      scope: input.scope,
      summary: cleanStr(input.summary, 800),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'workspaces', workspaceId, 'reports', id), data);
    await logActivity(workspaceId, `Report exported (${input.format.toUpperCase()})`, data.title);
    return { id, ...data };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteReportLog(workspaceId: string, reportId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/reports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'reports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

