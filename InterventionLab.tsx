import { RotateCcw, Check, Save } from 'lucide-react';
import {
  InterventionState,
  SimulationOutput,
} from '../simulation/types';
import { INTERVENTIONS } from '../data/scenarios';

interface InterventionLabProps {
  interventions: InterventionState;
  onToggleIntervention: (key: keyof InterventionState) => void;
  onResetInterventions: () => void;
  onApplyAll: () => void;
  baseline: SimulationOutput;
  modified: SimulationOutput;
  onSaveExperiment?: () => void;
}

export function InterventionLab({
  interventions,
  onToggleIntervention,
  onResetInterventions,
  onApplyAll,
  baseline,
  modified,
  onSaveExperiment,
}: InterventionLabProps) {
  const activeCount = Object.values(interventions).filter(Boolean).length;
  const deltaMargin = modified.maneuverMarginM - baseline.maneuverMarginM;
  const deltaStop = modified.requiredStopDistM - baseline.requiredStopDistM;
  const deltaSight =
    modified.sightline.sightDistanceM - baseline.sightline.sightDistanceM;
  const deltaMC =
    modified.monteCarlo.feasibleRate - baseline.monteCarlo.feasibleRate;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pt-20 pb-6 px-6 md:px-10 pointer-events-none">
      {/* Top row: minimal title + live before/after delta readout */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="mm-panel-deep p-4 max-w-sm pointer-events-auto">
          <div className="text-[11px] tracking-[0.16em] text-[#D99A65] mb-1">
            Intervention Lab
          </div>
          <h2 className="font-display text-lg font-semibold text-[#F4E9DD] leading-snug mb-1.5">
            Reshape the street in real time.
          </h2>
          <p className="text-xs text-[#A47753] leading-relaxed">
            Toggle geometric and operational interventions below. Faint ghost rails preserve
            the baseline trajectory for direct spatial comparison.
          </p>
        </div>

        {/* Live Baseline vs Modified readout */}
        <div className="mm-panel-deep p-4 pointer-events-auto min-w-[290px]">
          <div className="flex items-baseline justify-between gap-4 pb-2 mb-3 border-b border-[#45352B]/70">
            <span className="font-display text-xs font-semibold text-[#F4E9DD]">
              Before / After Impact
            </span>
            <span className="font-mono-num text-[11px] text-[#A47753]">
              {activeCount} / 6 active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
            <DeltaStat
              label="Stopping distance"
              base={`${baseline.requiredStopDistM.toFixed(1)} m`}
              next={`${modified.requiredStopDistM.toFixed(1)} m`}
              delta={`${deltaStop > 0 ? '+' : ''}${deltaStop.toFixed(1)} m`}
              good={deltaStop <= 0}
            />
            <DeltaStat
              label="Sight distance"
              base={`${baseline.sightline.sightDistanceM.toFixed(1)} m`}
              next={`${modified.sightline.sightDistanceM.toFixed(1)} m`}
              delta={`${deltaSight >= 0 ? '+' : ''}${deltaSight.toFixed(1)} m`}
              good={deltaSight >= 0}
            />
            <DeltaStat
              label="Manoeuvre margin"
              base={`${baseline.maneuverMarginM >= 0 ? '+' : ''}${baseline.maneuverMarginM.toFixed(1)} m`}
              next={`${modified.maneuverMarginM >= 0 ? '+' : ''}${modified.maneuverMarginM.toFixed(1)} m`}
              delta={`${deltaMargin >= 0 ? '+' : ''}${deltaMargin.toFixed(1)} m`}
              good={deltaMargin >= 0}
            />
            <DeltaStat
              label="Feasible trials"
              base={`${baseline.monteCarlo.feasibleRate}%`}
              next={`${modified.monteCarlo.feasibleRate}%`}
              delta={`${deltaMC >= 0 ? '+' : ''}${deltaMC}%`}
              good={deltaMC >= 0}
            />
          </div>
        </div>
      </div>

      {/* Bottom dock: 6 interactive road transformation toggles */}
      <div
        className="mx-auto pointer-events-auto"
        style={{ width: 'min(1040px, 95vw)' }}
      >
        <div className="mm-panel-deep p-3.5 md:p-4 space-y-3">
          <div className="flex items-center justify-between gap-4 px-1">
            <span className="text-xs text-[#EBC19C]">
              Select interventions to transform the intersection
            </span>
            <div className="flex items-center gap-3">
              {onSaveExperiment && (
                <button
                  onClick={onSaveExperiment}
                  className="inline-flex items-center gap-1.5 text-xs text-[#F4E9DD] px-2.5 py-1 border border-[#A47753]/70 hover:border-[#D99A65] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3 h-3 text-[#D99A65]" />
                  <span>Save Comparison</span>
                </button>
              )}
              <button
                onClick={onApplyAll}
                className="text-xs text-[#D99A65] hover:text-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
              >
                Apply All
              </button>
              <button
                onClick={onResetInterventions}
                className="inline-flex items-center gap-1 text-xs text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {INTERVENTIONS.map((item) => {
              const active = interventions[item.key];
              return (
                <button
                  key={item.key}
                  onClick={() => onToggleIntervention(item.key)}
                  className={`text-left p-3 border transition-colors cursor-pointer flex items-start gap-3 ${
                    active
                      ? 'bg-[#27221E] border-[#D99A65]'
                      : 'bg-[#141210]/85 border-[#45352B]/80 hover:border-[#A47753]'
                  }`}
                >
                  <div
                    className={`w-4 h-4 mt-0.5 shrink-0 flex items-center justify-center border transition-colors ${
                      active
                        ? 'bg-[#D99A65] border-[#D99A65] text-[#100F0E]'
                        : 'border-[#45352B] text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-num text-[11px] text-[#A47753]">
                        {item.index}
                      </span>
                      <span className="font-display text-xs font-semibold text-[#F4E9DD] truncate">
                        {item.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A47753] mt-1 leading-snug">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function DeltaStat({
  label,
  base,
  next,
  delta,
  good,
}: {
  label: string;
  base: string;
  next: string;
  delta: string;
  good: boolean;
}) {
  return (
    <div>
      <div className="text-[11px] text-[#A47753]">{label}</div>
      <div className="flex items-baseline gap-1.5 mt-0.5">
        <span className="font-mono-num text-sm font-medium text-[#F4E9DD]">
          {next}
        </span>
        <span className="font-mono-num text-[10px] text-[#A47753] line-through">
          {base}
        </span>
      </div>
      <div
        className={`font-mono-num text-[11px] ${
          delta === '0.0 m' || delta === '+0.0 m' || delta === '+0%'
            ? 'text-[#A47753]'
            : good
              ? 'text-[#8CA67B]'
              : 'text-[#C75D4B]'
        }`}
      >
        {delta}
      </div>
    </div>
  );
}
