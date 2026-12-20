# Dependency resolution fix

The previous dependency set paired Vite 8 with esbuild 0.25. Vite 8 declares an optional peer requirement for esbuild `^0.27.0 || ^0.28.0`, so npm correctly rejected the old combination.

The project now declares `esbuild: ^0.28.0` in `devDependencies`. The stale lockfile has been removed so npm can generate a fresh lockfile matching the updated manifest.

From the project root run:

```bash
npm install
npm run dev
```

Then verify a production bundle with:

```bash
npm run build
```

Do not use `--force` or `--legacy-peer-deps`; those flags bypass dependency compatibility checks rather than fixing the mismatch.
