import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Save,
} from 'lucide-react';
import {
  FeasibilityStatus,
  ManeuverMode,
  PedestrianBehavior,
  SimulationOutput,
  SimulationParams,
} from '../simulation/types';
import { CameraPreset } from '../three/IntersectionScene';

interface SimulationHUDProps {
  params: SimulationParams;
  simOutput: SimulationOutput;
  activeMode: ManeuverMode;
  onModeChange: (mode: ManeuverMode) => void;
  onParamChange: <K extends keyof SimulationParams>(
    key: K,
    value: SimulationParams[K]
  ) => void;
  simTimeS: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  onScrub: (timeS: number) => void;
  cameraPreset: CameraPreset;
  onCameraPreset: (preset: CameraPreset) => void;
  scenarioTitle: string;
  onSaveToWorkspace?: () => void;
}

function statusMeta(status: FeasibilityStatus) {
  if (status === 'feasible') return { label: 'Feasible', color: 'text-[#8CA67B]' };
  if (status === 'marginal') return { label: 'Marginal', color: 'text-[#D99A65]' };
  return { label: 'Insufficient', color: 'text-[#C75D4B]' };
}

export function SimulationHUD({
  params,
  simOutput,
  activeMode,
  onModeChange,
  onParamChange,
  simTimeS,
  isPlaying,
  onTogglePlay,
  onReplay,
  onScrub,
  cameraPreset,
  onCameraPreset,
  scenarioTitle,
  onSaveToWorkspace,
}: SimulationHUDProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showSliders, setShowSliders] = useState(false);

  const focal =
    activeMode === 'braking'
      ? simOutput.braking
      : activeMode === 'steering'
        ? simOutput.steering
        : simOutput.combined;

  const st = statusMeta(focal.status);

  return (
    <>
      {/* Subtle top-left readout strip leaving center viewport 100% open */}
      <div className="fixed top-20 left-6 z-20 pointer-events-none max-w-sm">
        <div className="mm-panel-deep p-4 pointer-events-auto">
          <div className="flex items-baseline justify-between gap-4 mb-2">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD] truncate">
              {scenarioTitle}
            </h2>
            <span className={`font-mono-num text-xs font-medium ${st.color} whitespace-nowrap`}>
              {st.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-x-4 gap-y-2.5 text-xs pt-2 border-t border-[#45352B]/65">
            <div>
              <div className="text-[#A47753] text-[11px]">Min clearance</div>
              <div className="font-mono-num text-[#F4E9DD] font-medium">
                {focal.minClearanceM.toFixed(2)} m
              </div>
            </div>
            <div>
              <div className="text-[#A47753] text-[11px]">Stop distance</div>
              <div className="font-mono-num text-[#F4E9DD] font-medium">
                {simOutput.requiredStopDistM.toFixed(1)} m
              </div>
            </div>
            <div>
              <div className="text-[#A47753] text-[11px]">Lateral shift</div>
              <div className="font-mono-num text-[#F4E9DD] font-medium">
                {focal.lateralDisplacementM.toFixed(1)} m
              </div>
            </div>
            <div>
              <div className="text-[#A47753] text-[11px]">BTN</div>
              <div className="font-mono-num text-[#EBC19C]">
                {simOutput.braking.btn.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[#A47753] text-[11px]">STN</div>
              <div className="font-mono-num text-[#EBC19C]">
                {simOutput.steering.stn.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[#A47753] text-[11px]">Sightline</div>
              <div className="font-mono-num text-[#EBC19C]">
                {simOutput.sightline.sightDistanceM.toFixed(1)} m
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#A47753] mt-3 leading-snug">
            {focal.summary}
          </p>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none"
        style={{ width: 'min(960px, 94vw)' }}
      >
        {/* Toggle Tab */}
        <div className="flex items-center gap-2 pointer-events-auto mb-1.5">
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="mm-panel-deep px-3.5 py-1.5 text-[11px] text-[#EBC19C] hover:text-[#F4E9DD] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="w-full mm-panel-deep p-3.5 md:p-4 pointer-events-auto space-y-3"
            >
              {/* Expandable Physics Parameter Drawer */}
              <AnimatePresence initial={false}>
                {showSliders && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25 }}
                    className="overflow-hidden border-b border-[#45352B]/70 pb-3.5 mb-1"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-3.5 pt-1">
                      <SliderField
                        label="Rider speed"
                        valueLabel={`${params.riderSpeedKmh} km/h`}
                        min={15}
                        max={75}
                        step={1}
                        value={params.riderSpeedKmh}
                        onChange={(v) => onParamChange('riderSpeedKmh', v)}
                      />
                      <SliderField
                        label="Pedestrian speed"
                        valueLabel={`${params.pedSpeedMs.toFixed(1)} m/s`}
                        min={0.6}
                        max={3.2}
                        step={0.1}
                        value={params.pedSpeedMs}
                        onChange={(v) => onParamChange('pedSpeedMs', v)}
                      />
                      <SliderField
                        label="Reaction time"
                        valueLabel={`${params.reactionTimeS.toFixed(2)} s`}
                        min={0.4}
                        max={1.8}
                        step={0.05}
                        value={params.reactionTimeS}
                        onChange={(v) => onParamChange('reactionTimeS', v)}
                      />
                      <SliderField
                        label="Road friction (μ)"
                        valueLabel={params.friction.toFixed(2)}
                        min={0.25}
                        max={0.9}
                        step={0.02}
                        value={params.friction}
                        onChange={(v) => onParamChange('friction', v)}
                      />
                      <SliderField
                        label="Visibility"
                        valueLabel={`${params.visibilityM} m`}
                        min={10}
                        max={50}
                        step={1}
                        value={params.visibilityM}
                        onChange={(v) => onParamChange('visibilityM', v)}
                      />
                      <SliderField
                        label="Lateral escape"
                        valueLabel={`${params.lateralSpaceM.toFixed(1)} m`}
                        min={1.0}
                        max={3.6}
                        step={0.1}
                        value={params.lateralSpaceM}
                        onChange={(v) => onParamChange('lateralSpaceM', v)}
                      />
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-[#A47753]">Pedestrian behaviour</div>
                        <div className="grid grid-cols-2 gap-1">
                          {(['steady', 'hesitate', 'dash', 'reverse'] as PedestrianBehavior[]).map(
                            (b) => (
                              <button
                                key={b}
                                onClick={() => onParamChange('pedBehavior', b)}
                                className={`px-2 py-1 text-[11px] capitalize cursor-pointer transition-colors border ${
                                  params.pedBehavior === b
                                    ? 'bg-[#D99A65] text-[#100F0E] border-[#D99A65] font-medium'
                                    : 'border-[#45352B] text-[#EBC19C]/80 hover:border-[#A47753]'
                                }`}
                              >
                                {b}
                              </button>
                            )
                          )}
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-[#A47753]">Sightline obstruction</div>
                        <button
                          onClick={() =>
                            onParamChange('hasParkedVehicle', !params.hasParkedVehicle)
                          }
                          className={`w-full px-3 py-2 text-xs border transition-colors cursor-pointer ${
                            params.hasParkedVehicle
                              ? 'border-[#C75D4B] text-[#F4E9DD] bg-[#C75D4B]/20'
                              : 'border-[#8CA67B] text-[#8CA67B] bg-[#8CA67B]/10'
                          }`}
                        >
                          {params.hasParkedVehicle ? 'Parked SUV Present' : 'Sightline Clear'}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Row 1: Timeline Playback & Scrubber */}
              <div className="flex items-center gap-3">
                <button
                  onClick={onTogglePlay}
                  className="w-8 h-8 flex items-center justify-center bg-[#D99A65] text-[#100F0E] hover:bg-[#EBC19C] transition-colors cursor-pointer shrink-0"
                  aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  onClick={onReplay}
                  className="w-8 h-8 flex items-center justify-center border border-[#45352B] text-[#EBC19C] hover:border-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer shrink-0"
                  aria-label="Replay simulation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <div className="flex-1 flex items-center gap-3">
                  <span className="font-mono-num text-[11px] text-[#EBC19C] w-11 shrink-0">
                    {simTimeS.toFixed(2)}s
                  </span>
                  <input
                    type="range"
                    className="mm-slider"
                    min={0}
                    max={simOutput.durationS}
                    step={0.02}
                    value={simTimeS}
                    onChange={(e) => onScrub(parseFloat(e.target.value))}
                    aria-label="Simulation timeline scrubber"
                  />
                  <span className="font-mono-num text-[11px] text-[#A47753] w-11 text-right shrink-0">
                    {simOutput.durationS.toFixed(1)}s
                  </span>
                </div>
              </div>

              {/* Row 2: Manoeuvre Modes | Camera Angles | Parameters Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#45352B]/65">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['all', 'Compare All'],
                      ['braking', 'Braking'],
                      ['steering', 'Steering'],
                      ['combined', 'Combined'],
                    ] as [ManeuverMode, string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      onClick={() => onModeChange(m)}
                      className={`px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                        activeMode === m
                          ? 'bg-[#D99A65] text-[#100F0E] font-medium'
                          : 'text-[#EBC19C]/80 hover:text-[#F4E9DD] hover:bg-[#27221E]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-1 border-r border-[#45352B] pr-2">
                    {(
                      [
                        ['angled', 'Angled'],
                        ['overhead', 'Top'],
                        ['chase', 'Rider'],
                        ['cinematic', 'Orbit'],
                      ] as [CameraPreset, string][]
                    ).map(([p, label]) => (
                      <button
                        key={p}
                        onClick={() => onCameraPreset(p)}
                        className={`px-2.5 py-1 text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                          cameraPreset === p
                            ? 'text-[#F4E9DD] underline underline-offset-4 decoration-[#D99A65]'
                            : 'text-[#A47753] hover:text-[#EBC19C]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => setShowSliders((v) => !v)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                      showSliders
                        ? 'border-[#D99A65] text-[#F4E9DD] bg-[#27221E]'
                        : 'border-[#45352B] text-[#EBC19C] hover:border-[#A47753]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Parameters</span>
                  </button>

                  {onSaveToWorkspace && (
                    <button
                      onClick={onSaveToWorkspace}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#27221E] border border-[#A47753]/70 text-[#F4E9DD] hover:border-[#D99A65] transition-colors cursor-pointer whitespace-nowrap"
                      title="Save scenario or simulation run to Workspace Portal"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D99A65]" />
                      <span className="hidden sm:inline">Save</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-2">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-[#A47753]">{label}</span>
        <span className="font-mono-num text-[#F4E9DD]">{valueLabel}</span>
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
