import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  ScatterChart,
  Scatter,
  ReferenceLine,
} from 'recharts';
import { DOSSIERS } from '../data/scenarios';
import { GRAVITY, buildStoppingCurveData } from '../simulation/engine';
import { SimulationOutput } from '../simulation/types';

interface EngineeringDossiersProps {
  simOutput: SimulationOutput;
}

export function EngineeringDossiers({ simOutput }: EngineeringDossiersProps) {
  const [activeId, setActiveId] = useState(DOSSIERS[0].id);
  const active = DOSSIERS.find((d) => d.id === activeId) || DOSSIERS[0];

  const stoppingData = useMemo(
    () =>
      buildStoppingCurveData(
        simOutput.effectiveParams.friction,
        simOutput.effectiveParams.reactionTimeS
      ),
    [simOutput.effectiveParams.friction, simOutput.effectiveParams.reactionTimeS]
  );

  // Build SVG friction-circle points from the live combined maneuver trajectory
  const muG = simOutput.effectiveParams.friction * GRAVITY;
  const circlePoints = useMemo(() => {
    const pts = simOutput.combined.points;
    const step = Math.max(1, Math.floor(pts.length / 48));
    return pts.filter((_, i) => i % step === 0).map((p) => ({
      nx: p.ax / Math.max(0.1, muG),
      ny: p.ay / Math.max(0.1, muG),
    }));
  }, [simOutput.combined.points, muG]);

  const scatterFeasible = useMemo(
    () => simOutput.monteCarlo.samples.filter((s) => s.feasible),
    [simOutput.monteCarlo.samples]
  );
  const scatterInfeasible = useMemo(
    () => simOutput.monteCarlo.samples.filter((s) => !s.feasible),
    [simOutput.monteCarlo.samples]
  );

  return (
    <div className="fixed inset-0 z-20 pt-20 pb-8 px-6 md:px-12 overflow-y-auto pointer-events-auto">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <p className="text-xs tracking-[0.16em] text-[#D99A65] mb-2">
            Engineering Dossiers
          </p>
          <h2
            className="font-display font-semibold text-[#F4E9DD] leading-[1.08] tracking-[-0.02em]"
            style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.7rem)', textWrap: 'balance' }}
          >
            Physics beneath every trajectory rail.
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Index Rail */}
          <nav className="lg:col-span-4 space-y-1.5" aria-label="Dossier chapters">
            {DOSSIERS.map((d) => {
              const selected = d.id === activeId;
              return (
                <button
                  key={d.id}
                  onClick={() => setActiveId(d.id)}
                  className={`w-full text-left px-4 py-3.5 border transition-colors cursor-pointer flex items-baseline gap-3 ${
                    selected
                      ? 'mm-panel-elevated border-[#D99A65] text-[#F4E9DD]'
                      : 'mm-panel-deep border-[#45352B]/60 text-[#A47753] hover:text-[#F4E9DD] hover:border-[#A47753]'
                  }`}
                >
                  <span
                    className={`font-mono-num text-xs ${
                      selected ? 'text-[#D99A65]' : 'text-[#A47753]'
                    }`}
                  >
                    {d.index}
                  </span>
                  <span className="font-display text-sm font-semibold">
                    {d.title}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Active Technical Dossier Canvas */}
          <div className="lg:col-span-8">
            <AnimatePresence mode="wait">
              <motion.article
                key={active.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="mm-panel-deep p-6 md:p-8 space-y-6"
              >
                <div>
                  <div className="font-mono-num text-xs text-[#D99A65] mb-2">
                    Dossier {active.index}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#F4E9DD]">
                    {active.title}
                  </h3>
                </div>

                {/* Floating illuminated equation strip */}
                <div className="py-5 px-6 bg-[#100F0E]/90 border border-[#45352B] space-y-2">
                  <div className="font-mono-num text-base md:text-xl text-[#EBC19C] tracking-tight overflow-x-auto">
                    {active.equation}
                  </div>
                  <div className="text-xs text-[#A47753]">
                    {active.equationNote}
                  </div>
                </div>

                <p className="text-sm text-[#F4E9DD]/82 leading-relaxed max-w-[65ch]">
                  {active.summary}
                </p>

                <ul className="space-y-2.5 text-sm text-[#F4E9DD]/75 border-t border-[#45352B]/65 pt-5">
                  {active.points.map((pt, i) => (
                    <li key={i} className="flex items-baseline gap-3">
                      <span className="font-mono-num text-[11px] text-[#D99A65] shrink-0">
                        0{i + 1}
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>

                {/* Live Interactive Analytical Figure */}
                <div className="pt-5 border-t border-[#45352B]/65">
                  <div className="flex items-baseline justify-between mb-4">
                    <span className="font-display text-xs font-semibold text-[#EBC19C]">
                      {active.chartType === 'stopping' &&
                        'Stopping distance vs approach speed (live μ & reaction time)'}
                      {active.chartType === 'friction' &&
                        'Normalized tyre friction circle & active combined maneuver trace'}
                      {active.chartType === 'uncertainty' &&
                        'BTN vs STN threat envelope across 320 Monte Carlo trials'}
                      {active.chartType === 'histogram' &&
                        'Distribution of minimum clearance across 320 stochastic trials'}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#A47753]">
                      μ = {simOutput.effectiveParams.friction.toFixed(2)}
                    </span>
                  </div>

                  {active.chartType === 'stopping' && (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={stoppingData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                          <XAxis dataKey="speed" stroke="#A47753" tick={{ fontSize: 11 }} unit=" km/h" />
                          <YAxis stroke="#A47753" tick={{ fontSize: 11 }} unit=" m" />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#191715',
                              border: '1px solid #45352B',
                              color: '#F4E9DD',
                              fontSize: 12,
                            }}
                          />
                          <ReferenceLine
                            x={`${simOutput.effectiveParams.riderSpeedKmh}`}
                            stroke="#EBC19C"
                            strokeDasharray="4 4"
                          />
                          <Area
                            type="monotone"
                            dataKey="reaction"
                            stackId="1"
                            stroke="#A47753"
                            fill="#A47753"
                            fillOpacity={0.28}
                            name="Reaction distance"
                          />
                          <Area
                            type="monotone"
                            dataKey="braking"
                            stackId="1"
                            stroke="#D99A65"
                            fill="#D99A65"
                            fillOpacity={0.34}
                            name="Braking distance"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {active.chartType === 'friction' && (
                    <div className="flex flex-col sm:flex-row items-center gap-8">
                      <svg viewBox="-1.35 -1.35 2.7 2.7" className="w-60 h-60 shrink-0">
                        <line x1="-1.25" y1="0" x2="1.25" y2="0" stroke="#45352B" strokeWidth="0.015" />
                        <line x1="0" y1="-1.25" x2="0" y2="1.25" stroke="#45352B" strokeWidth="0.015" />
                        <circle
                          cx="0"
                          cy="0"
                          r="1"
                          fill="rgba(217,154,101,0.06)"
                          stroke="#D99A65"
                          strokeWidth="0.025"
                        />
                        <circle
                          cx="0"
                          cy="0"
                          r="0.78"
                          fill="none"
                          stroke="#A47753"
                          strokeWidth="0.012"
                          strokeDasharray="0.05 0.04"
                        />
                        {/* Plot actual combined maneuver vector path */}
                        <polyline
                          fill="none"
                          stroke="#EBC19C"
                          strokeWidth="0.028"
                          points={circlePoints.map((p) => `${p.nx.toFixed(3)},${p.ny.toFixed(3)}`).join(' ')}
                        />
                        {circlePoints.slice(-1).map((p, idx) => (
                          <circle key={idx} cx={p.nx} cy={p.ny} r="0.055" fill="#F4E9DD" />
                        ))}
                        <text x="0.95" y="-0.08" fontSize="0.1" fill="#A47753" textAnchor="end">
                          +ax
                        </text>
                        <text x="-0.95" y="-0.08" fontSize="0.1" fill="#A47753" textAnchor="start">
                          −ax (Brake)
                        </text>
                        <text x="0.06" y="-1.08" fontSize="0.1" fill="#A47753">
                          ay (Steer)
                        </text>
                      </svg>
                      <div className="space-y-3 text-xs text-[#A47753]">
                        <div>
                          <div className="text-[#F4E9DD] font-mono-num text-base font-medium">
                            {(simOutput.combined.peakFrictionUtil * 100).toFixed(0)}% peak grip
                          </div>
                          <div>Peak tyre adhesion consumed by combined maneuver</div>
                        </div>
                        <div>
                          <div className="text-[#EBC19C] font-mono-num text-base font-medium">
                            {simOutput.combined.maxDecelMs2.toFixed(2)} m/s²
                          </div>
                          <div>Peak longitudinal deceleration</div>
                        </div>
                        <div>
                          <div className="text-[#EBC19C] font-mono-num text-base font-medium">
                            {simOutput.combined.maxLatAccelMs2.toFixed(2)} m/s²
                          </div>
                          <div>Peak lateral cornering acceleration (roll-bounded)</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {active.chartType === 'uncertainty' && (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                          <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                          <XAxis type="number" dataKey="btn" name="BTN" domain={[0, 2.0]} stroke="#A47753" tick={{ fontSize: 11 }} />
                          <YAxis type="number" dataKey="stn" name="STN" domain={[0, 2.0]} stroke="#A47753" tick={{ fontSize: 11 }} />
                          <Tooltip
                            cursor={{ strokeDasharray: '3 3', stroke: '#A47753' }}
                            contentStyle={{
                              backgroundColor: '#191715',
                              border: '1px solid #45352B',
                              color: '#F4E9DD',
                              fontSize: 12,
                            }}
                          />
                          <ReferenceLine x={1} stroke="#C75D4B" strokeDasharray="4 4" />
                          <ReferenceLine y={1} stroke="#C75D4B" strokeDasharray="4 4" />
                          <Scatter name="Feasible" data={scatterFeasible} fill="#8CA67B" fillOpacity={0.72} />
                          <Scatter name="Insufficient" data={scatterInfeasible} fill="#C75D4B" fillOpacity={0.62} />
                        </ScatterChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {active.chartType === 'histogram' && (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={simOutput.monteCarlo.histogram} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                          <XAxis dataKey="bucket" stroke="#A47753" tick={{ fontSize: 11 }} />
                          <YAxis stroke="#A47753" tick={{ fontSize: 11 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#191715',
                              border: '1px solid #45352B',
                              color: '#F4E9DD',
                              fontSize: 12,
                            }}
                          />
                          <Bar dataKey="count" name="Trials">
                            {simOutput.monteCarlo.histogram.map((entry, idx) => (
                              <Cell key={idx} fill={entry.feasible ? '#8CA67B' : '#C75D4B'} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </motion.article>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
