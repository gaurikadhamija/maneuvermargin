import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { runSimulation } from '../../src/simulation/engine';
import type { SimulationParams } from '../../src/simulation/types';
import firebaseConfig from '../../firebase-applet-config.json';

initializeApp();
const db = getFirestore(undefined, firebaseConfig.firestoreDatabaseId);
const REGION = 'asia-south1';
const MODEL_VERSION = 'maneuvermargin-physics-1.0.0';

const PARAM_RANGES: Record<keyof SimulationParams, [number, number] | 'boolean' | readonly string[]> = {
  riderSpeedKmh: [15, 75], pedSpeedMs: [0.6, 3.2], reactionTimeS: [0.4, 1.8],
  friction: [0.25, 0.9], visibilityM: [8, 50], lateralSpaceM: [1, 4.5],
  pedBehavior: ['steady', 'hesitate', 'dash', 'reverse'], hasParkedVehicle: 'boolean',
  parkedVehicleOffsetM: [0, 30], crossingRelocatedM: [-15, 25], hasRefugeIsland: 'boolean',
  hasTrafficCalming: 'boolean', improvedLighting: 'boolean'
};

function validateParams(value: unknown): SimulationParams {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument', 'Simulation params must be an object.');
  }
  const input = value as Record<string, unknown>;
  const expected = Object.keys(PARAM_RANGES);
  if (Object.keys(input).some((key) => !expected.includes(key))) {
    throw new HttpsError('invalid-argument', 'Unknown simulation parameter supplied.');
  }
  for (const key of expected) {
    const rule = PARAM_RANGES[key as keyof SimulationParams];
    const v = input[key];
    if (Array.isArray(rule)) {
      if (typeof rule[0] === 'number') {
        const [min, max] = rule as readonly [number, number];
        if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
          throw new HttpsError('invalid-argument', `${key} must be between ${min} and ${max}.`);
        }
      } else if (!(rule as readonly string[]).includes(String(v))) {
        throw new HttpsError('invalid-argument', `${key} has an unsupported value.`);
      }
    } else if (rule === 'boolean') {
      if (typeof v !== 'boolean') throw new HttpsError('invalid-argument', `${key} must be boolean.`);
    }
  }
  return input as unknown as SimulationParams;
}

/** Authoritative server-side simulation. Requires Firebase Authentication and workspace membership. */
export const executePhysicsSimulation = onCall({
  region: REGION,
  timeoutSeconds: 120,
  memory: '1GiB',
  enforceAppCheck: false,
}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to run a cloud simulation.');
  const { workspaceId } = (request.data || {}) as { workspaceId?: unknown };
  if (typeof workspaceId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)) {
    throw new HttpsError('invalid-argument', 'A valid workspaceId is required.');
  }
  const params = validateParams((request.data as { params?: unknown }).params);
  const workspaceRef = db.doc(`workspaces/${workspaceId}`);
  const [workspace, membership] = await Promise.all([
    workspaceRef.get(), db.doc(`workspaces/${workspaceId}/members/${request.auth.uid}`).get()
  ]);
  if (!workspace.exists) throw new HttpsError('not-found', 'Workspace not found.');
  const ownerId = workspace.get('ownerId');
  if (ownerId !== request.auth.uid && !membership.exists) {
    throw new HttpsError('permission-denied', 'You are not a member of this workspace.');
  }
  const role = membership.exists ? membership.get('role') : 'owner';
  if (ownerId !== request.auth.uid && !['owner', 'editor'].includes(String(role))) {
    throw new HttpsError('permission-denied', 'Viewer access cannot execute simulations.');
  }

  try {
    const started = Date.now();
    const output = runSimulation(params);
    const executionMs = Date.now() - started;
    const runRef = workspaceRef.collection('physicsExecutions').doc();
    await runRef.set({
      workspaceId, userId: request.auth.uid, modelVersion: MODEL_VERSION,
      inputParameters: params,
      summary: {
        bestMode: output.bestMode,
        brakingStatus: output.braking.status,
        steeringStatus: output.steering.status,
        combinedStatus: output.combined.status,
        minimumClearanceM: Math.min(output.braking.minClearanceM, output.steering.minClearanceM, output.combined.minClearanceM),
        collisionByMode: { braking: output.braking.collided, steering: output.steering.collided, combined: output.combined.collided },
        monteCarloFeasibleRate: output.monteCarlo.feasibleRate,
        monteCarloCollisionRate: output.monteCarlo.collisionRate,
      },
      executionMs, createdAt: FieldValue.serverTimestamp(),
    });
    return { output, executionId: runRef.id, modelVersion: MODEL_VERSION, executionMs };
  } catch (error) {
    logger.error('Physics simulation failed', { workspaceId, uid: request.auth.uid, error });
    throw new HttpsError('internal', 'The physics simulation could not be completed.');
  }
});

 
