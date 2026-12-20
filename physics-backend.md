# ManeuverMargin physics backend

## What this change adds

- Firebase Callable Cloud Function `executePhysicsSimulation` in `asia-south1`.
- Server-side input validation for every `SimulationParams` field and its supported range.
- Firebase Authentication enforcement and workspace membership / editor-role checks.
- Execution against the shared TypeScript simulation engine (the same deterministic model used by the interactive prototype).
- Server-side execution audit records at `workspaces/{workspaceId}/physicsExecutions/{executionId}`. Records include model version, input parameters, key outcome metrics, runtime and user ID.
- Cloud-mode saved simulation runs now request a server result first. Demo mode remains browser-local and unchanged.
- Named Firestore database selection matches `firebase-applet-config.json`.

## Deploy

The configured Firebase project is `gen-lang-client-0297784120`, and the named Firestore database is configured in `firebase.json` and `firebase-applet-config.json`.

1. Use a Firebase project with billing enabled (Cloud Functions deployment requires the Blaze plan).
2. From the project root, install the frontend dependencies: `npm install`.
3. Install function dependencies: `cd functions && npm install && npm run build && cd ..`.
4. Confirm the Firebase CLI is authenticated and the selected project is correct: `firebase projects:list`.
5. Deploy: `firebase deploy --only functions,firestore:rules`.
6. Test using a signed-in editor/owner account. A viewer must receive `permission-denied`; unauthenticated requests must receive `unauthenticated`.

For local emulation, run `cd functions && npm install && npm run build`, then from the root run `firebase emulators:start --only functions,firestore`.

## Client behaviour

- Demo workspaces continue using the local deterministic simulation and browser storage.
- In Firebase workspaces, saving a simulation invokes `executePhysicsSimulation`; the returned server output is what is persisted as the run summary.
- The live interactive charts still calculate locally for immediate feedback. The saved cloud run is server-computed and has an execution ID/model version in its assumptions metadata.

## Model scope and scientific limitations

This deployment is **server execution of the current ManeuverMargin v1 numerical model**, not a claim that a production-grade, experimentally validated vehicle-dynamics solver is complete. The current model remains a simplified 2D planar representation with idealized braking/steering profiles, simplified motorcycle lateral-grip/roll cap, simplified pedestrian behaviour and approximate Monte Carlo clearance estimates. It does not yet represent a calibrated tyre model, suspension/chassis dynamics, transient load transfer, road banking/grade, vehicle-specific braking curves, detailed pedestrian intent distributions or validated collision reconstruction.

The current 320-sample uncertainty sweep includes approximate clearance estimation rather than a full independent trajectory integration for every sample. Consequently, outputs are comparative engineering indicators for prototype/research exploration, not certified crash probabilities or field-validated safety predictions.

## Required next physics-model phase

1. Replace the idealized path profiles with a time-stepped 3-DOF planar vehicle model (longitudinal/lateral velocity and yaw rate), with tyre-force saturation and combined-slip constraints.
2. Add two-wheeler lean dynamics and stability envelopes with calibrated parameters; keep vehicle classes and parameter sets versioned.
3. Integrate pedestrian trajectories and vehicle/pedestrian collision geometry at each solver step.
4. Run complete independent trajectory simulations for each uncertainty sample; report confidence intervals and sensitivity, not only a point estimate.
5. Add benchmark scenarios and calibrate/validate against traceable literature datasets or controlled test data before making real-world predictive claims.

## Security and operations

- The function checks Authentication and workspace membership; only owners/editors can execute a saved cloud run.
- Server writes use the Admin SDK and therefore bypass Firestore rules. Keep the function's authorization checks in place.
- App Check is not enforced in this first deployment because the current project has no confirmed App Check registration. Enable and enforce it after registering the web app and validating tokens.
- Set budget alerts, review function logs, and configure production App Check before public rollout.
