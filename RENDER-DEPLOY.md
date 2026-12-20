# Deploy ManeuverMargin Physics API on Render

This is the fastest backend-only deployment path. The API runs the project's existing TypeScript simulation engine on the server. It does not require Firebase CLI or Firebase credentials.

## 1. Push this project to GitHub

Create a GitHub repository, upload/push the contents of this folder, and make sure `render.yaml`, `package.json`, `server/`, and `src/simulation/` are included.

## 2. Create the Render service

1. Open https://render.com/ and sign in with GitHub.
2. Choose **New → Blueprint** (or **New → Web Service**) and select this repository.
3. If using Blueprint, Render reads `render.yaml`. If creating a Web Service manually, use:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm run start:api`
   - Health check path: `/health`
4. Deploy. Render will provide a URL such as `https://maneuvermargin-physics-api.onrender.com`.

## 3. Configure the frontend

Set `VITE_PHYSICS_API_URL` to the Render URL (no trailing slash) in the frontend hosting provider's environment variables, then rebuild/redeploy the frontend. For local testing, add this to `.env.local`:

```env
VITE_PHYSICS_API_URL=https://YOUR-SERVICE.onrender.com
```

## 4. Verify

Open `https://YOUR-SERVICE.onrender.com/health`. It should return JSON with `status: "ok"`.

## API

`POST /api/simulate` with JSON body `{ "params": { ...SimulationParams } }`. The API validates the complete parameter object, executes `runSimulation`, and returns the simulation output, execution ID, model version, and runtime.

## Demo limitations / security

- This API is intentionally public for a time-limited demo. It has a basic per-IP in-memory limit (30 requests/minute/instance) and strict input validation, but no user authentication, durable execution history, or multi-instance shared rate limiting.
- Existing Firebase-backed workspace persistence/authentication remains separate. This deployment replaces Firebase only for physics computation; it does not migrate Firestore data.
- The model is the existing ManeuverMargin v1 simulation model, not independently experimentally validated vehicle-dynamics software. Do not present its outputs as certified crash predictions.
- Render free services may sleep when idle, so the first request after inactivity can be slow.
