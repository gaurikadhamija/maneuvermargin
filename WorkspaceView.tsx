import { useMemo } from 'react';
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
import { Play, Pause, RotateCcw } from 'lucide-react';
import {
  FeasibilityStatus,
  InterventionState,
  ManeuverMode,
  PedestrianBehavior,
  SimulationOutput,
  SimulationParams,
} from '../simulation/types';
import { INTERVENTIONS, SCENARIOS } from '../data/scenarios';
import { buildStoppingCurveData } from '../simulation/engine';

interface WorkspaceViewProps {
  activeScenarioId: string;
  onSelectScenarioById: (id: string) => void;
  params: SimulationParams;
  onParamChange: <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => void;
  interventions: InterventionState;
  onToggleIntervention: (key: keyof InterventionState) => void;
  baseline: SimulationOutput;
  simOutput: SimulationOutput;
  activeMode: ManeuverMode;
  onModeChange: (m: ManeuverMode) => void;
  isPlaying: boolean;
  simTimeS: number;
  onTogglePlay: () => void;
  onReplay: () => void;
  onScrub: (t: number) => void;
}

function badgeClass(s: FeasibilityStatus) {
  if (s === 'feasible') return 'text-[#8CA67B]';
  if (s === 'marginal') return 'text-[#D99A65]';
  return 'text-[#C75D4B]';
}

export function WorkspaceView({
  activeScenarioId,
  onSelectScenarioById,
  params,
  onParamChange,
  interventions,
  onToggleIntervention,
  baseline,
  simOutput,
  activeMode,
  onModeChange,
  isPlaying,
  simTimeS,
  onTogglePlay,
  onReplay,
  onScrub,
}: WorkspaceViewProps) {
  const stoppingData = useMemo(
    () => buildStoppingCurveData(simOutput.effectiveParams.friction, simOutput.effectiveParams.reactionTimeS),
    [simOutput.effectiveParams.friction, simOutput.effectiveParams.reactionTimeS]
  );

  const beforeAfterBars = [
    {
      metric: 'Stop dist (m)',
      Baseline: Number(baseline.requiredStopDistM.toFixed(1)),
      Current: Number(simOutput.requiredStopDistM.toFixed(1)),
    },
    {
      metric: 'Sightline (m)',
      Baseline: Number(baseline.sightline.sightDistanceM.toFixed(1)),
      Current: Number(simOutput.sightline.sightDistanceM.toFixed(1)),
    },
    {
      metric: 'Feasible (%)',
      Baseline: baseline.monteCarlo.feasibleRate,
      Current: simOutput.monteCarlo.feasibleRate,
    },
  ];

  return (
    <div className="fixed inset-0 z-20 pt-16 pointer-events-none flex flex-col lg:flex-row">
      {/* Left focused engineering control column */}
      <aside className="w-full lg:w-[340px] max-h-[45vh] lg:max-h-full overflow-y-auto mm-panel-deep border-t-0 border-l-0 p-5 space-y-6 pointer-events-auto shrink-0">
        <div>
          <div className="text-[11px] text-[#D99A65] tracking-[0.14em] mb-1">
            Engineering Workspace
          </div>
          <label className="block text-xs text-[#A47753] mb-1.5" htmlFor="ws-scenario">
            Scenario preset
          </label>
          <select
            id="ws-scenario"
            value={activeScenarioId}
            onChange={(e) => onSelectScenarioById(e.target.value)}
            className="w-full bg-[#100F0E] border border-[#45352B] text-xs text-[#F4E9DD] px-3 py-2 focus:outline-none focus:border-[#D99A65]"
          >
            {SCENARIOS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.index} — {s.title}
              </option>
            ))}
          </select>
        </div>

        {/* Playback strip */}
        <div className="space-y-2 pb-4 border-b border-[#45352B]/70">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#EBC19C]">Playback</span>
            <span className="font-mono-num text-[#A47753]">
              {simTimeS.toFixed(2)} / {simOutput.durationS.toFixed(1)} s
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onTogglePlay}
              className="px-3 py-1.5 bg-[#D99A65] text-[#100F0E] hover:bg-[#EBC19C] transition-colors cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onReplay}
              className="px-3 py-1.5 border border-[#45352B] text-[#EBC19C] hover:border-[#A47753] transition-colors cursor-pointer"
              aria-label="Replay"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              className="mm-slider flex-1"
              min={0}
              max={simOutput.durationS}
              step={0.02}
              value={simTimeS}
              onChange={(e) => onScrub(parseFloat(e.target.value))}
            />
          </div>
          <div className="grid grid-cols-4 gap-1 pt-2">
            {(['all', 'braking', 'steering', 'combined'] as ManeuverMode[]).map((m) => (
              <button
                key={m}
                onClick={() => onModeChange(m)}
                className={`py-1 text-[11px] capitalize cursor-pointer border transition-colors ${
                  activeMode === m
                    ? 'bg-[#27221E] border-[#D99A65] text-[#F4E9DD]'
                    : 'border-[#45352B]/60 text-[#A47753] hover:text-[#EBC19C]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders */}
        <div className="space-y-4">
          <div className="text-xs font-display font-semibold text-[#F4E9DD]">
            Kinematic Parameters
          </div>
          <WsSlider
            label="Rider speed"
            valueText={`${params.riderSpeedKmh} km/h`}
            min={15}
            max={75}
            step={1}
            value={params.riderSpeedKmh}
            onChange={(v) => onParamChange('riderSpeedKmh', v)}
          />
          <WsSlider
            label="Pedestrian speed"
            valueText={`${params.pedSpeedMs.toFixed(1)} m/s`}
            min={0.6}
            max={3.2}
            step={0.1}
            value={params.pedSpeedMs}
            onChange={(v) => onParamChange('pedSpeedMs', v)}
          />
          <WsSlider
            label="Reaction time"
            valueText={`${params.reactionTimeS.toFixed(2)} s`}
            min={0.4}
            max={1.8}
            step={0.05}
            value={params.reactionTimeS}
            onChange={(v) => onParamChange('reactionTimeS', v)}
          />
          <WsSlider
            label="Tyre friction (μ)"
            valueText={params.friction.toFixed(2)}
            min={0.25}
            max={0.9}
            step={0.02}
            value={params.friction}
            onChange={(v) => onParamChange('friction', v)}
          />
          <WsSlider
            label="Escape corridor"
            valueText={`${params.lateralSpaceM.toFixed(1)} m`}
            min={1.0}
            max={3.6}
            step={0.1}
            value={params.lateralSpaceM}
            onChange={(v) => onParamChange('lateralSpaceM', v)}
          />
          <div className="space-y-1.5">
            <div className="text-[11px] text-[#A47753]">Pedestrian behaviour</div>
            <div className="grid grid-cols-2 gap-1">
              {(['steady', 'hesitate', 'dash', 'reverse'] as PedestrianBehavior[]).map((b) => (
                <button
                  key={b}
                  onClick={() => onParamChange('pedBehavior', b)}
                  className={`py-1.5 text-[11px] capitalize border cursor-pointer transition-colors ${
                    params.pedBehavior === b
                      ? 'bg-[#D99A65] text-[#100F0E] border-[#D99A65] font-medium'
                      : 'border-[#45352B] text-[#EBC19C]/80'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Road interventions quick toggles */}
        <div className="space-y-2.5 pt-4 border-t border-[#45352B]/70">
          <div className="text-xs font-display font-semibold text-[#F4E9DD]">
            Street Interventions
          </div>
          <div className="space-y-1.5">
            {INTERVENTIONS.map((item) => {
              const active = interventions[item.key];
              return (
                <button
                  key={item.key}
                  onClick={() => onToggleIntervention(item.key)}
                  className={`w-full text-left px-3 py-2 text-xs border transition-colors cursor-pointer flex items-center justify-between ${
                    active
                      ? 'border-[#D99A65] bg-[#27221E] text-[#F4E9DD]'
                      : 'border-[#45352B]/70 text-[#A47753] hover:text-[#F4E9DD]'
                  }`}
                >
                  <span>{item.shortLabel}</span>
                  <span className="font-mono-num text-[10px]">
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Center stays open to 3D viewport! */}
      <div className="flex-1 hidden lg:block" />

      {/* Right analytical & feasibility matrix column */}
      <aside className="w-full lg:w-[390px] max-h-[50vh] lg:max-h-full overflow-y-auto mm-panel-deep border-t-0 border-r-0 p-5 space-y-5 pointer-events-auto shrink-0">
        <div>
          <div className="text-xs font-display font-semibold text-[#F4E9DD] mb-3">
            Feasibility Matrix
          </div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-left text-[#A47753] border-b border-[#45352B]">
                <th className="py-1.5 font-normal">Manoeuvre</th>
                <th className="py-1.5 font-normal text-right">Clearance</th>
                <th className="py-1.5 font-normal text-right">Threat</th>
                <th className="py-1.5 font-normal text-right">Status</th>
              </tr>
            </thead>
            <tbody className="font-mono-num">
              {[simOutput.braking, simOutput.steering, simOutput.combined].map((m) => (
                <tr key={m.id} className="border-b border-[#45352B]/45">
                  <td className="py-2 font-sans text-[#F4E9DD]">{m.label}</td>
                  <td className="py-2 text-right text-[#EBC19C]">{m.minClearanceM.toFixed(2)} m</td>
                  <td className="py-2 text-right text-[#A47753]">
                    {m.id === 'braking'
                      ? `BTN ${m.btn.toFixed(2)}`
                      : m.id === 'steering'
                        ? `STN ${m.stn.toFixed(2)}`
                        : `${Math.round(m.peakFrictionUtil * 100)}% μ`}
                  </td>
                  <td className={`py-2 text-right capitalize font-sans ${badgeClass(m.status)}`}>
                    {m.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Stopping Distance vs Speed Chart */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-display font-semibold text-[#F4E9DD]">
              Stopping Curve
            </span>
            <span className="font-mono-num text-[11px] text-[#A47753]">
              {simOutput.requiredStopDistM.toFixed(1)} m total
            </span>
          </div>
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stoppingData} margin={{ top: 4, right: 6, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                <XAxis dataKey="speed" stroke="#A47753" tick={{ fontSize: 10 }} />
                <YAxis stroke="#A47753" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#191715',
                    border: '1px solid #45352B',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine x={`${simOutput.effectiveParams.riderSpeedKmh}`} stroke="#EBC19C" strokeDasharray="3 3" />
                <Area type="monotone" dataKey="reaction" stackId="1" stroke="#A47753" fill="#A47753" fillOpacity={0.25} />
                <Area type="monotone" dataKey="braking" stackId="1" stroke="#D99A65" fill="#D99A65" fillOpacity={0.35} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monte Carlo Clearance Histogram */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-display font-semibold text-[#F4E9DD]">
              Monte Carlo ({simOutput.monteCarlo.sampleCount} trials)
            </span>
            <span className="font-mono-num text-[11px] text-[#8CA67B]">
              {simOutput.monteCarlo.feasibleRate}% feasible
            </span>
          </div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={simOutput.monteCarlo.histogram} margin={{ top: 4, right: 6, left: -20, bottom: 0 }}>
                <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                <XAxis dataKey="bucket" stroke="#A47753" tick={{ fontSize: 10 }} />
                <YAxis stroke="#A47753" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#191715',
                    border: '1px solid #45352B',
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="count">
                  {simOutput.monteCarlo.histogram.map((e, i) => (
                    <Cell key={i} fill={e.feasible ? '#8CA67B' : '#C75D4B'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Before / After Comparison */}
        <div>
          <div className="text-xs font-display font-semibold text-[#F4E9DD] mb-2">
            Baseline vs Active Interventions
          </div>
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={beforeAfterBars} margin={{ top: 4, right: 6, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                <XAxis dataKey="metric" stroke="#A47753" tick={{ fontSize: 10 }} />
                <YAxis stroke="#A47753" tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#191715',
                    border: '1px solid #45352B',
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="Baseline" fill="#45352B" />
                <Bar dataKey="Current" fill="#D99A65" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </aside>
    </div>
  );
}

function WsSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-[#A47753]">{label}</span>
        <span className="font-mono-num text-[#F4E9DD]">{valueText}</span>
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
