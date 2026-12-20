import type { SimulationOutput, SimulationParams } from './types';

export interface CloudSimulationResult {
  output: SimulationOutput;
  executionId: string;
  modelVersion: string;
  executionMs: number;
}

/** Executes the simulation through the Render-hosted physics API. */
export async function runCloudSimulation(
  _workspaceId: string,
  params: SimulationParams,
): Promise<CloudSimulationResult> {
  const baseUrl = (import.meta.env.VITE_PHYSICS_API_URL || '').replace(/\/$/, '');
  if (!baseUrl) throw new Error('Physics API is not configured. Set VITE_PHYSICS_API_URL to your deployed Render service URL.');
  const response = await fetch(`${baseUrl}/api/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Physics API request failed (${response.status}).`);
  return payload as CloudSimulationResult;
}
