import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Save, Box, RotateCcw } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { GRAVITY, buildStoppingCurveData, runSimulation } from '../../simulation/engine';
import { ManeuverMode, PedestrianBehavior } from '../../simulation/types';
import { SCENARIOS } from '../../data/scenarios';
import { PageHeader } from '../ui';
import { AnimatedNumber, RingGauge, StatusChip, TiltCard, ProgressBar, C, statusHex } from '../visuals';
import { StoppingSim3D, Trajectory3D, MonteCarlo3D, RiskSurface3D, Clearance3D } from '../three3d/simScenes';

export function SimulationPage() {
  const {
    activeWorkspace,
    activeRole,
    projects,
    scenarios,
    simParams,
    setSimParams,
    simMode,
    setSimMode,
    activeScenarioMeta,
    setActiveScenarioMeta,
    recordSimulationRun,
    createScenario,
  } = useWorkspace();
  const navigate = useNavigate();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';
  const [runName, setRunName] = useState('');
  const [projectId, setProjectId] = useState(activeScenarioMeta?.projectId || projects[0]?.id || '');
  const [saveScnName, setSaveScnName] = useState('');
  const [showSaveScn, setShowSaveScn] = useState(false);

  // REAL ManeuverMargin physics solver
  const output = useMemo(() => runSimulation(simParams), [simParams]);
  const stoppingCurve = useMemo(
    () => buildStoppingCurveData(output.effectiveParams.friction, output.effectiveParams.reactionTimeS),
    [output.effectiveParams.friction, output.effectiveParams.reactionTimeS]
  );

  // Live friction-circle vector trace from combined maneuver trajectory
  const muG = output.effectiveParams.friction * GRAVITY;
  const circlePoints = useMemo(() => {
    const pts = output.combined.points;
    const step = Math.max(1, Math.floor(pts.length / 52));
    return pts
      .filter((_, i) => i % step === 0)
      .map((p) => ({
        nx: p.ax / Math.max(0.1, muG),
        ny: p.ay / Math.max(0.1, muG),
      }));
  }, [output.combined.points, muG]);

  const handleLoadSaved = (id: string) => {
    const saved = scenarios.find((s) => s.id === id);
    if (saved) {
      setSimParams({ ...saved.configuration.params });
      setActiveScenarioMeta({ id: saved.id, name: saved.name, projectId: saved.projectId });
      setProjectId(saved.projectId || '');
      return;
    }
    const builtIn = SCENARIOS.find((s) => s.id === id);
    if (builtIn) {
      setSimParams({ ...builtIn.params });
      setSimMode(builtIn.defaultMode);
      setActiveScenarioMeta({ name: builtIn.title });
    }
  };

  const handleRecordRun = async () => {
    if (!activeWorkspace) return;
    const finalName =
      runName.trim() || `${activeScenarioMeta?.name || 'Scenario'} (${simParams.riderSpeedKmh} km/h)`;
    await recordSimulationRun({
      name: finalName,
      projectId: projectId || activeScenarioMeta?.projectId || undefined,
      scenarioId: activeScenarioMeta?.id,
      manoeuvreType: simMode,
      params: simParams,
      output,
    });
    setRunName('');
  };

  const handleSaveAsScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveScnName.trim()) return;
    const created = await createScenario({
      name: saveScnName,
      projectId: projectId || undefined,
      params: simParams,
    });
    if (created) {
      setActiveScenarioMeta({ id: created.id, name: created.name, projectId: created.projectId });
      setSaveScnName('');
      setShowSaveScn(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Simulation · Live physics"
        title="Manoeuvre Feasibility Chamber"
        description="Change the sliders and watch the rider react. Every number comes from the live physics engine."
        actions={
          <>
            <button
              onClick={() => navigate('/?view=simulation')}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#45352B] bg-[#191715] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Open in 3D Stage</span>
            </button>
            <button
              onClick={() => {
                setSimParams({ ...SCENARIOS[0].params });
                setActiveScenarioMeta({ name: SCENARIOS[0].title });
              }}
              className="inline-flex items-center gap-2 px-3 py-2 border border-[#45352B] text-xs text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scenario Loader & Live Parameter Inputs */}
        <aside className="lg:col-span-4 mm-card p-5 space-y-5 lg:sticky lg:top-20">
          <div className="space-y-2">
            <label htmlFor="sim-load-scn" className="block text-xs text-[#A47753]">
              Load saved scenario or preset
            </label>
            <select
              id="sim-load-scn"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleLoadSaved(e.target.value);
              }}
              className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
            >
              <option value="">Active: {activeScenarioMeta?.name || 'Custom Parameters'}</option>
              {scenarios.length > 0 && (
                <optgroup label="Workspace Saved Scenarios">
                  {scenarios.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Standard Reference Presets">
                {SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.index} — {s.title}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-[#A47753]">Focal manoeuvre</div>
            <div className="grid grid-cols-4 gap-1">
              {(['all', 'braking', 'steering', 'combined'] as ManeuverMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setSimMode(m)}
                  className={`py-1.5 text-[11px] capitalize border cursor-pointer ${
                    simMode === m
                      ? 'bg-[#27221E] border-[#D99A65] text-[#F4E9DD]'
                      : 'border-[#45352B]/70 text-[#A47753] hover:text-[#EBC19C]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-3 border-t border-[#45352B]/60">
            <SimSlider
              label="Approach speed"
              display={`${simParams.riderSpeedKmh} km/h`}
              min={15}
              max={75}
              step={1}
              value={simParams.riderSpeedKmh}
              onChange={(v) => setSimParams((p) => ({ ...p, riderSpeedKmh: v }))}
            />
            <SimSlider
              label="Pedestrian speed"
              display={`${simParams.pedSpeedMs.toFixed(1)} m/s`}
              min={0.6}
              max={3.2}
              step={0.1}
              value={simParams.pedSpeedMs}
              onChange={(v) => setSimParams((p) => ({ ...p, pedSpeedMs: v }))}
            />
            <SimSlider
              label="Reaction time"
              display={`${simParams.reactionTimeS.toFixed(2)} s`}
              min={0.4}
              max={1.8}
              step={0.05}
              value={simParams.reactionTimeS}
              onChange={(v) => setSimParams((p) => ({ ...p, reactionTimeS: v }))}
            />
            <SimSlider
              label="Tyre-road friction (μ)"
              display={simParams.friction.toFixed(2)}
              min={0.25}
              max={0.9}
              step={0.02}
              value={simParams.friction}
              onChange={(v) => setSimParams((p) => ({ ...p, friction: v }))}
            />
            <SimSlider
              label="Visibility range"
              display={`${simParams.visibilityM} m`}
              min={8}
              max={50}
              step={1}
              value={simParams.visibilityM}
              onChange={(v) => setSimParams((p) => ({ ...p, visibilityM: v }))}
            />
            <SimSlider
              label="Lateral escape space"
              display={`${simParams.lateralSpaceM.toFixed(1)} m`}
              min={1.0}
              max={3.6}
              step={0.1}
              value={simParams.lateralSpaceM}
              onChange={(v) => setSimParams((p) => ({ ...p, lateralSpaceM: v }))}
            />

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#A47753]">Pedestrian behaviour</div>
              <div className="grid grid-cols-2 gap-1">
                {(['steady', 'hesitate', 'dash', 'reverse'] as PedestrianBehavior[]).map((b) => (
                  <button
                    key={b}
                    onClick={() => setSimParams((p) => ({ ...p, pedBehavior: b }))}
                    className={`py-1.5 text-[11px] capitalize border cursor-pointer ${
                      simParams.pedBehavior === b
                        ? 'bg-[#D99A65] text-[#100F0E] border-[#D99A65] font-medium'
                        : 'border-[#45352B] text-[#EBC19C]/80'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#EBC19C] cursor-pointer">
              <input
                type="checkbox"
                checked={simParams.hasParkedVehicle}
                onChange={(e) => setSimParams((p) => ({ ...p, hasParkedVehicle: e.target.checked }))}
              />
              <span>Parked vehicle sightline obstruction</span>
            </label>
          </div>

          {/* Save Run / Save Scenario */}
          {canEdit && activeWorkspace && (
            <div className="pt-4 border-t border-[#45352B]/60 space-y-3">
              <div className="text-xs font-display font-semibold text-[#F4E9DD]">
                Persist Results
              </div>
              <input
                type="text"
                value={runName}
                onChange={(e) => setRunName(e.target.value)}
                placeholder="Run label (optional)"
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              />
              {projects.length > 0 && (
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                >
                  <option value="">No project linked</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={handleRecordRun}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Simulation Run to History</span>
              </button>

              {!showSaveScn ? (
                <button
                  onClick={() => setShowSaveScn(true)}
                  className="w-full px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                >
                  Save Current Inputs as Scenario
                </button>
              ) : (
                <form onSubmit={handleSaveAsScenario} className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={saveScnName}
                    onChange={(e) => setSaveScnName(e.target.value)}
                    placeholder="Scenario name..."
                    className="w-full bg-[#100F0E] border border-[#D99A65] px-3 py-2 text-xs text-[#F4E9DD]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2 bg-[#27221E] border border-[#D99A65] text-xs text-[#F4E9DD] cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSaveScn(false)}
                      className="px-3 py-2 text-xs text-[#A47753] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </aside>

        {/* Right: Computed Outputs & Analytical Charts */}
        <div className="lg:col-span-8 space-y-6">
          {/* Live encounter: animated stopping distance + road preview */}
          <section className="mm-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Live encounter</h2>
              </div>
              <StatusChip status={output.combined.status} />
            </div>
            <StoppingSim3D output={output} className="h-[340px] sm:h-[400px] border border-[#45352B]" />
          </section>

          {/* Top Computed Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 mm-card divide-y sm:divide-y-0 sm:divide-x divide-[#45352B]/65">
            <MetricCell
              label="Stopping Distance"
              value={`${output.requiredStopDistM.toFixed(1)} m`}
              sub={`${output.reactionDistM.toFixed(1)} react + ${output.brakingDistM.toFixed(1)} brake`}
            />
            <MetricCell
              label="Manoeuvre Margin"
              value={`${output.maneuverMarginM >= 0 ? '+' : ''}${output.maneuverMarginM.toFixed(1)} m`}
              sub={output.maneuverMarginM >= 0 ? 'Spare longitudinal buffer' : 'Distance deficit'}
              tone={output.maneuverMarginM >= 0 ? 'text-[#8CA67B]' : 'text-[#C75D4B]'}
            />
            <MetricCell
              label="Sight Distance"
              value={`${output.sightline.sightDistanceM.toFixed(1)} m`}
              sub={output.sightline.occluded ? `Occluded (+${output.sightline.occlusionDelayS.toFixed(2)}s)` : 'Clear line of sight'}
            />
            <MetricCell
              label="Monte Carlo Feasible"
              value={`${output.monteCarlo.feasibleRate}%`}
              sub={`p5 clearance ${output.monteCarlo.p5ClearanceM.toFixed(2)} m`}
              tone={output.monteCarlo.feasibleRate >= 70 ? 'text-[#8CA67B]' : output.monteCarlo.feasibleRate >= 40 ? 'text-[#D99A65]' : 'text-[#C75D4B]'}
            />
          </div>

          {/* Braking / Steering / Combined Feasibility Matrix */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Brake, steer or both?</h2>
              <span className="text-[11px] text-[#A47753]">Best: <span className="capitalize text-[#EBC19C]">{output.bestMode}</span></span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[output.braking, output.steering, output.combined].map((m) => {
                const best = m.id === output.bestMode;
                return (
                  <TiltCard key={m.id} className="mm-card p-4 space-y-3" max={4}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display text-sm font-semibold text-[#F4E9DD]">{m.label}</div>
                      {best && <span className="text-[10px] px-1.5 py-0.5 text-[#8CA67B] border border-[#8CA67B]/60">Best</span>}
                    </div>
                    <div className="flex items-center gap-3">
                      <RingGauge value={Math.max(0, m.minClearanceM)} max={Math.max(3, output.braking.minClearanceM, output.steering.minClearanceM, output.combined.minClearanceM)} size={68} stroke={7} color={statusHex(m.status)} suffix=" m" decimals={1} />
                      <div className="space-y-1">
                        <StatusChip status={m.status} />
                        <div className="text-[11px] text-[#A47753]">closest gap to pedestrian</div>
                      </div>
                    </div>
                    <div className="space-y-1.5 text-[11px] font-mono-num">
                      <div className="flex justify-between text-[#A47753]"><span className="font-sans">Grip used</span><span className="text-[#EBC19C]">{Math.round(m.peakFrictionUtil * 100)}%</span></div>
                      <ProgressBar value={Math.min(100, m.peakFrictionUtil * 100)} color={m.peakFrictionUtil > 1 ? C.red : C.amber} height={5} />
                      <div className="flex justify-between text-[#A47753] pt-0.5"><span className="font-sans" title="Brake threat number">Brake threat</span><span className="text-[#EBC19C]">{m.btn.toFixed(2)}</span></div>
                      <div className="flex justify-between text-[#A47753]"><span className="font-sans" title="Steer threat number">Steer threat</span><span className="text-[#EBC19C]">{m.stn.toFixed(2)}</span></div>
                    </div>
                    <details className="text-[11px] text-[#A47753]">
                      <summary className="cursor-pointer text-[#D99A65]">Details</summary>
                      <p className="pt-1 leading-snug">{m.summary}</p>
                    </details>
                  </TiltCard>
                );
              })}
            </div>
          </section>

          {/* 3D trajectories + clearance comparison */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-8 mm-card p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[#F4E9DD]">Rider paths in 3D</h3>
                <span className="text-[11px] text-[#A47753]">Height = speed · drag to orbit</span>
              </div>
              <Trajectory3D output={output} className="h-[320px] border border-[#45352B]" />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#c9b8a6]">
                <span><i className="inline-block w-3 h-1.5 mr-1 align-middle bg-[#A47753]" />Braking</span>
                <span><i className="inline-block w-3 h-1.5 mr-1 align-middle bg-[#EBC19C]" />Steering</span>
                <span><i className="inline-block w-3 h-1.5 mr-1 align-middle bg-[#D99A65]" />Combined</span>
                <span><i className="inline-block w-3 h-1.5 mr-1 align-middle bg-[#F4E9DD]" />Pedestrian</span>
              </div>
            </section>
            <section className="xl:col-span-4 mm-card p-5 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#F4E9DD]">Clearance by manoeuvre</h3>
              <Clearance3D output={output} className="h-[320px] border border-[#45352B]" />
              <p className="text-[11px] text-[#A47753]">Disc height is the closest gap to the pedestrian. Below the plate means contact.</p>
            </section>
          </div>

          {/* Charts Row: Stopping Curve + Friction Circle */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <section className="md:col-span-7 bg-[#191715] border border-[#45352B]/80 p-5 space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F4E9DD]">
                  Stopping Distance vs Speed
                </h3>
                <span className="font-mono-num text-[11px] text-[#A47753]">
                  μ = {output.effectiveParams.friction.toFixed(2)}
                </span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={stoppingCurve} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                    <XAxis dataKey="speed" stroke="#A47753" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#A47753" tick={{ fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#191715', border: '1px solid #45352B', fontSize: 11 }}
                    />
                    <ReferenceLine
                      x={`${output.effectiveParams.riderSpeedKmh}`}
                      stroke="#EBC19C"
                      strokeDasharray="3 3"
                    />
                    <Area type="monotone" dataKey="reaction" stackId="1" stroke="#A47753" fill="#A47753" fillOpacity={0.25} name="Reaction (m)" />
                    <Area type="monotone" dataKey="braking" stackId="1" stroke="#D99A65" fill="#D99A65" fillOpacity={0.35} name="Braking (m)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="md:col-span-5 bg-[#191715] border border-[#45352B]/80 p-5 space-y-3 flex flex-col items-center justify-center">
              <div className="w-full flex items-baseline justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F4E9DD]">
                  Friction Circle
                </h3>
                <span className="font-mono-num text-[11px] text-[#A47753]">
                  {Math.round(output.combined.peakFrictionUtil * 100)}% peak
                </span>
              </div>
              <svg viewBox="-1.3 -1.3 2.6 2.6" className="w-48 h-48">
                <line x1="-1.2" y1="0" x2="1.2" y2="0" stroke="#45352B" strokeWidth="0.015" />
                <line x1="0" y1="-1.2" x2="0" y2="1.2" stroke="#45352B" strokeWidth="0.015" />
                <circle cx="0" cy="0" r="1" fill="rgba(217,154,101,0.06)" stroke="#D99A65" strokeWidth="0.025" />
                <circle cx="0" cy="0" r="0.78" fill="none" stroke="#A47753" strokeWidth="0.014" strokeDasharray="0.05 0.04" />
                <polyline
                  fill="none"
                  stroke="#EBC19C"
                  strokeWidth="0.028"
                  points={circlePoints.map((p) => `${p.nx.toFixed(3)},${p.ny.toFixed(3)}`).join(' ')}
                />
                {circlePoints.slice(-1).map((p, idx) => (
                  <circle key={idx} cx={p.nx} cy={p.ny} r="0.055" fill="#F4E9DD" />
                ))}
                <text x="-1.05" y="-0.08" fontSize="0.11" fill="#A47753">−ax</text>
                <text x="0.06" y="-1.08" fontSize="0.11" fill="#A47753">ay</text>
              </svg>
              <div className="text-[11px] text-[#A47753] text-center">
                Dashed ring shows 0.78·μ·g two-wheeler roll stability cap.
              </div>
            </section>
          </div>

          {/* Monte Carlo Histogram */}
          <section className="mm-card p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#F4E9DD]">
                Monte Carlo Clearance Distribution ({output.monteCarlo.sampleCount} trials)
              </h3>
              <span className="font-mono-num text-xs text-[#A47753]">
                Median {output.monteCarlo.medianClearanceM.toFixed(2)} m · Collision rate {output.monteCarlo.collisionRate}%
              </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <MonteCarlo3D output={output} className="h-[300px] border border-[#45352B]" />
                <p className="text-[11px] text-[#A47753]">Runs by clearance bucket, in three slices of reaction time. Green-amber: feasible. Red: contact.</p>
              </div>
              <div className="space-y-1.5">
                <RiskSurface3D output={output} className="h-[300px] border border-[#45352B]" />
                <p className="text-[11px] text-[#A47753]">Chance of a feasible manoeuvre across grip and reaction time, smoothed from the same {output.monteCarlo.sampleCount} runs.</p>
              </div>
            </div>
            <details className="text-[11px] text-[#A47753]">
              <summary className="cursor-pointer text-[#D99A65]">2D view and data table</summary>
            <div className="h-48 w-full mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={output.monteCarlo.histogram} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                  <XAxis dataKey="bucket" stroke="#A47753" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#A47753" tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#191715', border: '1px solid #45352B', fontSize: 11 }}
                  />
                  <Bar dataKey="count" name="Trials">
                    {output.monteCarlo.histogram.map((entry, idx) => (
                      <Cell key={idx} fill={entry.feasible ? '#8CA67B' : '#C75D4B'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
              <table className="w-full mt-2 font-mono-num text-[11px]">
                <thead><tr className="text-left text-[#A47753]"><th className="py-1">Clearance (m)</th><th>Trials</th><th>Outcome</th></tr></thead>
                <tbody>{output.monteCarlo.histogram.map((h) => (<tr key={h.bucket} className="border-t border-[#45352B]/60 text-[#EBC19C]"><td className="py-1">{h.bucket}</td><td>{h.count}</td><td>{h.feasible ? 'feasible' : 'contact'}</td></tr>))}</tbody>
              </table>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}

function MetricCell({
  label,
  value,
  sub,
  tone = 'text-[#F4E9DD]',
}: {
  label: string;
  value: string;
  sub: string;
  tone?: string;
}) {
  return (
    <div className="p-4 space-y-1">
      <div className="text-[11px] text-[#A47753]">{label}</div>
      <div className={`font-mono-num text-xl font-medium ${tone}`}>{value}</div>
      <div className="text-[10px] text-[#A47753] truncate">{sub}</div>
    </div>
  );
}

function SimSlider({
  label,
  display,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-[#A47753]">{label}</span>
        <span className="font-mono-num text-[#F4E9DD]">{display}</span>
      </div>
      <input
        type="range"
        className="mm-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}
