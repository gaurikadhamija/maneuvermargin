import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Save, Trash2, Download, RotateCcw } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { INTERVENTIONS } from '../../data/scenarios';
import {
  DEFAULT_INTERVENTIONS,
  applyInterventions,
  runSimulation,
} from '../../simulation/engine';
import { exportInterventionPDF } from '../../utils/exportReports';
import { PageHeader, EmptyPanel, formatWorkspaceDate } from '../ui';
import { AnimatedNumber, TiltCard, StatusChip, C } from '../visuals';
import { Intervention3D } from '../three3d/siteScenes';
import { StoppingSim3D } from '../three3d/simScenes';

export function InterventionsPage() {
  const {
    activeWorkspace,
    activeRole,
    activeScenarioMeta,
    simParams,
    interventions,
    setInterventions,
    experiments,
    saveInterventionExperiment,
    deleteExperiment,
    requestConfirm,
  } = useWorkspace();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';
  const [expName, setExpName] = useState('');

  const baselineOut = useMemo(() => runSimulation(simParams), [simParams]);
  const modifiedParams = useMemo(
    () => applyInterventions(simParams, interventions),
    [simParams, interventions]
  );
  const modifiedOut = useMemo(() => runSimulation(modifiedParams), [modifiedParams]);

  const anyActive = Object.values(interventions).some(Boolean);

  const comparisonData = [
    {
      metric: 'Stop Dist (m)',
      Baseline: Number(baselineOut.requiredStopDistM.toFixed(1)),
      Modified: Number(modifiedOut.requiredStopDistM.toFixed(1)),
    },
    {
      metric: 'Sightline (m)',
      Baseline: Number(baselineOut.sightline.sightDistanceM.toFixed(1)),
      Modified: Number(modifiedOut.sightline.sightDistanceM.toFixed(1)),
    },
    {
      metric: 'Feasible (%)',
      Baseline: baselineOut.monteCarlo.feasibleRate,
      Modified: modifiedOut.monteCarlo.feasibleRate,
    },
  ];

  const handleToggle = (key: keyof typeof interventions) => {
    setInterventions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    if (!activeWorkspace) return;
    const label =
      expName.trim() ||
      `${activeScenarioMeta?.name || 'Encounter'} — ${Object.entries(interventions)
        .filter(([, v]) => v)
        .map(([k]) => INTERVENTIONS.find((i) => i.key === k)?.shortLabel || k)
        .join(' + ') || 'Baseline'}`;

    await saveInterventionExperiment({
      name: label,
      projectId: activeScenarioMeta?.projectId,
      baselineParams: simParams,
      modifiedParams,
      toggles: interventions,
      baselineOut,
      modifiedOut,
    });
    setExpName('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Interventions · Counterfactual Geometry Comparison"
        title="Road-Design Intervention Lab"
        description={`Flip a fix on and watch the road change. Baseline: ${activeScenarioMeta?.name || 'Active Parameters'}.`}
        actions={
          <>
            <button
              onClick={() => setInterventions({ ...DEFAULT_INTERVENTIONS })}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#45352B] text-xs text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Toggles</span>
            </button>
            <button
              onClick={() =>
                setInterventions({
                  removeObstruction: true,
                  reduceSpeed: true,
                  relocateCrossing: true,
                  addRefugeIsland: true,
                  trafficCalming: true,
                  improveVisibility: true,
                })
              }
              className="px-4 py-2 border border-[#D99A65] text-xs text-[#EBC19C] hover:bg-[#27221E] cursor-pointer"
            >
              Apply Full Redesign
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Intervention Toggles */}
        <section className="lg:col-span-4 space-y-2.5">
          {INTERVENTIONS.map((item) => {
            const active = interventions[item.key];
            return (
              <button
                key={item.key}
                onClick={() => handleToggle(item.key)}
                className={`w-full text-left p-4 border transition-colors cursor-pointer space-y-1.5 ${
                  active
                    ? 'bg-[#27221E] border-[#D99A65]'
                    : 'bg-[#191715] border-[#45352B]/80 hover:border-[#A47753]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-display text-sm font-semibold text-[#F4E9DD]">
                    {item.index}. {item.label}
                  </span>
                  <span
                    aria-label={active ? 'On' : 'Off'}
                    className={`relative inline-block w-9 h-5 rounded-full shrink-0 transition-colors ${active ? 'bg-[#D99A65]' : 'bg-[#45352B]'}`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-[#100F0E] transition-all ${active ? 'left-[18px]' : 'left-0.5'}`} />
                  </span>
                </div>
                <p className="text-xs text-[#EBC19C]/80 leading-snug">{item.description}</p>
                {active && <p className="text-[11px] text-[#A47753] leading-snug mm-rise">{item.mechanism}</p>}
              </button>
            );
          })}
        </section>

        {/* Right: Before vs After Comparison Chart & Delta Table */}
        <div className="lg:col-span-8 space-y-6">
          <section className="mm-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Before vs after</h2>
              <div className="flex items-center gap-2 text-[11px]">
                <StatusChip status={baselineOut.combined.status} />
                <span className="text-[#A47753]">→</span>
                <StatusChip status={modifiedOut.combined.status} />
              </div>
            </div>
            <Intervention3D before={baselineOut} after={modifiedOut} className="h-[340px] sm:h-[420px] border border-[#45352B]" />
            <p className="text-[11px] text-[#A47753]">Switch between the current road and the road with your fixes. {anyActive ? '' : 'Turn on a fix on the left to see the road change.'}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { l: 'Stopping distance', b: baselineOut.requiredStopDistM, m: modifiedOut.requiredStopDistM, u: ' m', d: 1, lower: true },
                { l: 'Sight distance', b: baselineOut.sightline.sightDistanceM, m: modifiedOut.sightline.sightDistanceM, u: ' m', d: 1, lower: false },
                { l: 'Safety margin', b: baselineOut.maneuverMarginM, m: modifiedOut.maneuverMarginM, u: ' m', d: 1, lower: false },
                { l: 'Feasible trials', b: baselineOut.monteCarlo.feasibleRate, m: modifiedOut.monteCarlo.feasibleRate, u: '%', d: 0, lower: false },
              ].map((k) => {
                const delta = k.m - k.b;
                const better = k.lower ? delta < -0.05 : delta > 0.05;
                const worse = k.lower ? delta > 0.05 : delta < -0.05;
                return (
                  <TiltCard key={k.l} className="mm-card p-3.5 space-y-1">
                    <div className="text-[11px] text-[#A47753]">{k.l}</div>
                    <div className="font-mono-num text-xl text-[#F4E9DD]"><AnimatedNumber value={k.m} decimals={k.d} suffix={k.u} /></div>
                    <div className="text-[11px] font-mono-num" style={{ color: better ? C.green : worse ? C.red : C.copper }}>
                      {better ? '▲' : worse ? '▼' : '•'} {delta > 0 ? '+' : ''}{delta.toFixed(k.d)}{k.u} <span className="text-[#A47753]">from {k.b.toFixed(k.d)}</span>
                    </div>
                  </TiltCard>
                );
              })}
            </div>
          </section>

          <section className="mm-card p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Stopping distance, with fixes applied</h2>
            <StoppingSim3D output={modifiedOut} className="h-[320px] border border-[#45352B]" />
          </section>

          <section className="bg-[#191715] border border-[#45352B]/80 p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">
              Compare the numbers
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#2C251F" strokeDasharray="3 3" />
                  <XAxis dataKey="metric" stroke="#A47753" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#A47753" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#191715', border: '1px solid #45352B', fontSize: 11 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Baseline" fill="#45352B" />
                  <Bar dataKey="Modified" fill="#D99A65" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <details className="group">
              <summary className="cursor-pointer text-xs text-[#D99A65] hover:text-[#EBC19C]">Show detailed table</summary>
            <table className="w-full text-xs border-collapse font-mono-num mt-2">
              <thead>
                <tr className="text-left text-[#A47753] border-b border-[#45352B]">
                  <th className="py-2 font-sans font-normal">Metric</th>
                  <th className="py-2 font-sans font-normal text-right">Baseline</th>
                  <th className="py-2 font-sans font-normal text-right">Modified</th>
                  <th className="py-2 font-sans font-normal text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#45352B]/45">
                {[
                  {
                    label: 'Stopping Distance',
                    b: baselineOut.requiredStopDistM,
                    m: modifiedOut.requiredStopDistM,
                    unit: 'm',
                    lowerBetter: true,
                  },
                  {
                    label: 'Sight Distance',
                    b: baselineOut.sightline.sightDistanceM,
                    m: modifiedOut.sightline.sightDistanceM,
                    unit: 'm',
                    lowerBetter: false,
                  },
                  {
                    label: 'Manoeuvre Margin',
                    b: baselineOut.maneuverMarginM,
                    m: modifiedOut.maneuverMarginM,
                    unit: 'm',
                    lowerBetter: false,
                  },
                  {
                    label: 'Combined Min Clearance',
                    b: baselineOut.combined.minClearanceM,
                    m: modifiedOut.combined.minClearanceM,
                    unit: 'm',
                    lowerBetter: false,
                  },
                  {
                    label: 'Monte Carlo Feasible Rate',
                    b: baselineOut.monteCarlo.feasibleRate,
                    m: modifiedOut.monteCarlo.feasibleRate,
                    unit: '%',
                    lowerBetter: false,
                  },
                ].map((row) => {
                  const delta = row.m - row.b;
                  const improved = row.lowerBetter ? delta < -0.05 : delta > 0.05;
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 font-sans text-[#F4E9DD]">{row.label}</td>
                      <td className="py-2.5 text-right text-[#A47753]">
                        {row.b.toFixed(row.unit === '%' ? 0 : 1)} {row.unit}
                      </td>
                      <td className="py-2.5 text-right text-[#F4E9DD]">
                        {row.m.toFixed(row.unit === '%' ? 0 : 1)} {row.unit}
                      </td>
                      <td className={`py-2.5 text-right ${improved ? 'text-[#8CA67B]' : 'text-[#A47753]'}`}>
                        {delta > 0 ? '+' : ''}
                        {delta.toFixed(row.unit === '%' ? 0 : 1)} {row.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </details>

            {canEdit && activeWorkspace && (
              <div className="pt-4 border-t border-[#45352B]/60 flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="Experiment name (e.g. Daylight + Refuge Island)"
                  className="flex-1 bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                />
                <button
                  onClick={handleSave}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{anyActive ? 'Save Experiment' : 'Save Baseline Comparison'}</span>
                </button>
              </div>
            )}
          </section>

          {/* Saved Intervention Studies */}
          <section className="space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">
              Saved Intervention Studies ({experiments.length})
            </h2>
            {experiments.length === 0 ? (
              <EmptyPanel
                title="No saved intervention studies yet"
                description="Toggle one or more road-design interventions above and click Save Experiment to store the comparison."
              />
            ) : (
              <div className="space-y-3">
                {experiments.map((exp) => {
                  const c = exp.comparisonResults;
                  return (
                    <article
                      key={exp.id}
                      className="mm-card mm-rise p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                          {exp.name}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[11px] font-mono-num">
                          {[
                            { l: 'Stop', b: c.baselineStopDistM, m: c.modifiedStopDistM, u: 'm', lower: true },
                            { l: 'Sight', b: c.baselineSightDistM, m: c.modifiedSightDistM, u: 'm', lower: false },
                            { l: 'Feasible', b: c.baselineFeasiblePct, m: c.modifiedFeasiblePct, u: '%', lower: false },
                          ].map((x) => {
                            const good = x.lower ? x.m < x.b : x.m > x.b;
                            return (
                              <span key={x.l} className="px-2 py-1 border border-[#45352B]" style={{ color: good ? C.green : C.champagne }}>
                                {x.l} {x.b}→{x.m}{x.u} {good ? '▲' : ''}
                              </span>
                            );
                          })}
                        </div>
                        <div className="text-[11px] text-[#A47753]">
                          Saved {formatWorkspaceDate(exp.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {activeWorkspace && (
                          <button
                            onClick={() => exportInterventionPDF(activeWorkspace, exp)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                        )}
                        {canEdit && (
                          <button
                            onClick={() =>
                              requestConfirm({
                                title: `Delete "${exp.name}"?`,
                                description: 'This permanently deletes the saved intervention comparison.',
                                confirmLabel: 'Delete Study',
                                danger: true,
                                onConfirm: () => deleteExperiment(exp.id),
                              })
                            }
                            className="p-2 border border-[#45352B] text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                            title="Delete experiment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
