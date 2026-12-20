import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { runSimulation } from '../src/simulation/engine.ts';
import type { SimulationParams } from '../src/simulation/types.ts';

const app = express();
const PORT = Number(process.env.PORT || 10000);
const MODEL_VERSION = 'maneuvermargin-physics-1.0.0';
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '*').split(',').map(v => v.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use(cors({ origin: (origin, callback) => {
  if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
  return callback(new Error('Origin not allowed by CORS.'));
}}));
app.use(express.json({ limit: '32kb' }));

// Lightweight per-instance abuse protection; use a managed gateway for production scale.
const requests = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const current = requests.get(key);
  if (!current || current.resetAt <= now) requests.set(key, { count: 1, resetAt: now + 60_000 });
  else if (++current.count > 30) return res.status(429).json({ error: 'Rate limit reached. Try again in a minute.' });
  next();
});

const rules: Record<keyof SimulationParams, [number, number] | 'boolean' | readonly string[]> = {
  riderSpeedKmh: [15, 75], pedSpeedMs: [0.6, 3.2], reactionTimeS: [0.4, 1.8],
  friction: [0.25, 0.9], visibilityM: [8, 50], lateralSpaceM: [1, 4.5],
  pedBehavior: ['steady', 'hesitate', 'dash', 'reverse'], hasParkedVehicle: 'boolean',
  parkedVehicleOffsetM: [0, 30], crossingRelocatedM: [-15, 25], hasRefugeIsland: 'boolean',
  hasTrafficCalming: 'boolean', improvedLighting: 'boolean'
};
function validateParams(value: unknown): SimulationParams {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('params must be a JSON object.');
  const input = value as Record<string, unknown>;
  const expected = Object.keys(rules);
  if (Object.keys(input).length !== expected.length || expected.some(k => !(k in input)) || Object.keys(input).some(k => !expected.includes(k))) {
    throw new Error('Provide every supported simulation parameter and no additional fields.');
  }
  for (const key of expected) {
    const rule = rules[key as keyof SimulationParams];
    const v = input[key];
    if (Array.isArray(rule)) {
      if (typeof rule[0] === 'number') {
        const [min, max] = rule as [number, number];
        if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw new Error(`${key} must be between ${min} and ${max}.`);
      } else if (!(rule as readonly string[]).includes(String(v))) throw new Error(`${key} has an unsupported value.`);
    } else if (typeof v !== 'boolean') throw new Error(`${key} must be boolean.`);
  }
  return input as unknown as SimulationParams;
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'maneuvermargin-physics-api', modelVersion: MODEL_VERSION }));
app.post('/api/simulate', (req, res) => {
  try {
    const params = validateParams(req.body?.params);
    const started = performance.now();
    const output = runSimulation(params);
    const executionMs = Math.round(performance.now() - started);
    return res.json({ output, executionId: randomUUID(), modelVersion: MODEL_VERSION, executionMs });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid simulation request.' });
  }
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(400).json({ error: err.message || 'Request failed.' });
});
app.listen(PORT, '0.0.0.0', () => console.log(`ManeuverMargin physics API listening on ${PORT}`));
