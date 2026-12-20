# ManeuverMargin

Road-safety physics simulation platform: a cinematic landing page plus a post-login **Demo Workspace** with live 3D simulation, scenario dioramas, Monte Carlo analysis, intervention lab, run history and reports.

**Stack:** React 19 · Vite 8 · TypeScript · Tailwind 4 · Three.js · Framer Motion · Recharts · Firebase · jsPDF

## Quick start
- **No install:** open `index.html` (self-contained build, runs from `file://`).
- **Developer:**
  ```bash
  npm install
  cp .env.example .env      # optional; placeholders only
  npm run dev               # dev server
  npm run build:standalone  # regenerate the self-contained root index.html
  npx tsc --noEmit          # type check
  ```

## Structure
```
index.html                 Standalone production build (generated)
package.json / lock        Dependencies and scripts
.env.example               Environment placeholders (no secrets)
firebase-applet-config.json Firebase *web* client config (public identifiers, not a secret)
firestore.rules            Firestore security rules
scripts/build-standalone.mjs  esbuild + Vite single-file bundler
public/                    assets/ images/ textures/ models/ (static files; textures are currently procedural)
docs/                      security_spec.md, firebase-blueprint.json
src/
  main.tsx, App.tsx        Entry and routing
  styles/index.css         Global theme (brown / bronze / amber)
  simulation/              Physics engine (engine.ts) and types - the real solver
  three/                   Landing-page 3D scene, vehicle/pedestrian models, procedural textures
  workspace/               Demo Workspace
    pages/                 Overview, Projects, Scenarios, Simulation, Runs/History, Interventions, Team, Reports, Settings
    three3d/               core.tsx (Scene3D), environment.ts (street world), simScenes, siteScenes, Diorama
    ui.tsx, visuals.tsx    Shared UI and 2D visuals
  components/              Landing and portal components
  context/ firebase/ services/ audio/ data/ utils/
```

## Phase 1 status
- The Workspace Library screen has been refreshed while retaining the existing context actions and demo/Firestore data paths.
- The checked-in self-contained `index.html` is the prior generated snapshot; it was not regenerated in this pass. Use `npm run dev` to preview the updated source, then `npm run build:standalone` after dependencies install if you need a refreshed file-openable bundle.
- Demo mode remains available without requiring login; demo data is browser-local and is not cloud-synced.
- Firebase project ownership, provider settings, live Firestore rule compatibility, indexes, hosting, App Check, and production monitoring still require verification in the team's Firebase Console. See `docs/phase-1-implementation-notes.md`.
- Before deployment run `npm ci`, `npm run lint`, and `npm run build`.

## Notes
- 3D thumbnails use one shared WebGL renderer (`Diorama.tsx`) to stay under browser context limits.
- 3D scenes respect `prefers-reduced-motion` and show a fallback if WebGL is unavailable.
- Never commit a real `.env`; `.gitignore` excludes it.
