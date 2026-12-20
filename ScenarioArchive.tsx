import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { ScenarioDefinition } from '../simulation/types';

interface ScenarioArchiveProps {
  scenarios: ScenarioDefinition[];
  activeScenarioId: string;
  onSelectScenario: (scenario: ScenarioDefinition) => void;
  onOpenSimulation: (scenario: ScenarioDefinition) => void;
}

export function ScenarioArchive({
  scenarios,
  activeScenarioId,
  onSelectScenario,
  onOpenSimulation,
}: ScenarioArchiveProps) {
  const [tilt, setTilt] = useState<{ id: string; rx: number; ry: number } | null>(null);
  const selectedIndex = Math.max(
    0,
    scenarios.findIndex((s) => s.id === activeScenarioId)
  );
  const selected = scenarios[selectedIndex];

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ id, rx: -py * 8, ry: px * 10 });
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pt-20 pb-8 px-6 md:px-12 pointer-events-none">
      {/* Section Header */}
      <div className="max-w-xl pointer-events-auto">
        <p className="text-xs tracking-[0.16em] text-[#D99A65] font-medium mb-2">
          Scenario Archive
        </p>
        <h2
          className="font-display font-semibold text-[#F4E9DD] leading-[1.08] tracking-[-0.02em]"
          style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
        >
          Seven encounters on an Indian urban street.
        </h2>
      </div>

      {/* Center floating rail corridor */}
      <div className="relative flex-1 flex flex-col justify-end gap-5 my-4 pointer-events-auto">
        {/* Selected dossier spotlight */}
        <motion.div
          key={selected.id}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="mm-panel-deep max-w-2xl p-6 md:p-7"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono-num text-sm text-[#D99A65] font-medium">
                {selected.index}
              </span>
              <h3 className="font-display text-2xl font-semibold text-[#F4E9DD]">
                {selected.title}
              </h3>
            </div>
            <span className="text-xs text-[#EBC19C]/80">{selected.focusTag}</span>
          </div>

          <p className="text-sm text-[#F4E9DD]/80 leading-relaxed mb-5 max-w-[62ch]">
            {selected.description}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#45352B]/70">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A47753] font-mono-num">
              <span>{selected.params.riderSpeedKmh} km/h</span>
              <span aria-hidden="true">·</span>
              <span>μ {selected.params.friction.toFixed(2)}</span>
              <span aria-hidden="true">·</span>
              <span>t_r {selected.params.reactionTimeS.toFixed(2)} s</span>
              <span aria-hidden="true">·</span>
              <span>{selected.params.lateralSpaceM.toFixed(1)} m escape</span>
            </div>

            <button
              onClick={() => onOpenSimulation(selected)}
              className="group inline-flex items-center gap-2.5 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold tracking-wide hover:bg-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Simulate Scenario</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </motion.div>

        {/* Connected floating 3D perspective panels */}
        <div className="relative" style={{ perspective: '1200px' }}>
          {/* Glowing SVG light rail connecting all 7 scenario nodes */}
          <svg
            viewBox="0 0 1200 18"
            preserveAspectRatio="none"
            className="w-full h-4 mb-2 overflow-visible hidden md:block"
            aria-hidden="true"
          >
            <line
              x1="30"
              y1="9"
              x2="1170"
              y2="9"
              stroke="#45352B"
              strokeWidth="1"
            />
            <line
              x1="30"
              y1="9"
              x2="1170"
              y2="9"
              stroke="#D99A65"
              strokeWidth="1.5"
              strokeOpacity="0.65"
              className="mm-rail-animate"
            />
            {scenarios.map((s, idx) => {
              const cx = 80 + idx * (1040 / (scenarios.length - 1));
              const active = s.id === activeScenarioId;
              return (
                <circle
                  key={s.id}
                  cx={cx}
                  cy="9"
                  r={active ? 5 : 2.8}
                  fill={active ? '#F4E9DD' : '#A47753'}
                />
              );
            })}
          </svg>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {scenarios.map((scenario, idx) => {
              const isSelected = scenario.id === activeScenarioId;
              const dist = Math.abs(idx - selectedIndex);
              const isTilted = tilt?.id === scenario.id;
              const rx = isTilted ? tilt.rx : 0;
              const ry = isTilted ? tilt.ry : (idx - selectedIndex) * -2.2;
              const tz = isSelected ? 22 : Math.max(-24, -dist * 7);

              return (
                <button
                  key={scenario.id}
                  onClick={() => onSelectScenario(scenario)}
                  onDoubleClick={() => onOpenSimulation(scenario)}
                  onMouseMove={(e) => handleMove(e, scenario.id)}
                  onMouseLeave={() => setTilt(null)}
                  className={`group text-left p-3.5 transition-all duration-300 cursor-pointer flex flex-col justify-between min-h-[104px] ${
                    isSelected
                      ? 'mm-panel-elevated border-[#D99A65]'
                      : 'mm-panel opacity-82 hover:opacity-100 hover:border-[#A47753]'
                  }`}
                  style={{
                    transform: `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(${tz}px)`,
                    transformStyle: 'preserve-3d',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`font-mono-num text-xs font-medium ${
                        isSelected ? 'text-[#EBC19C]' : 'text-[#A47753]'
                      }`}
                    >
                      {scenario.index}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#A47753]">
                      {scenario.params.riderSpeedKmh}k
                    </span>
                  </div>
                  <div>
                    <div className="font-display text-sm font-semibold text-[#F4E9DD] leading-snug">
                      {scenario.title}
                    </div>
                    <div className="text-[11px] text-[#A47753] mt-1 line-clamp-1">
                      {scenario.focusTag}
                    </div>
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
