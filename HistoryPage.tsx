import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Trash2, Download, GitCompare } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { exportSimulationRunsCSV } from '../../utils/exportReports';
import { PageHeader, EmptyPanel, formatWorkspaceDate } from '../ui';
import { AnimatedNumber, RingGauge, StatusChip, TiltCard, ProgressBar, C, statusHex } from '../visuals';
import { RunTimeline } from '../three3d/RunTimeline';
import { Clearance3D } from '../three3d/simScenes';
import { runSimulation } from '../../simulation/engine';

export function HistoryPage() {
  const {
    activeWorkspace,
    activeRole,
    runs,
    scenarios,
    loadRunIntoSim,
    deleteSimulationRun,
    logReport,
    requestConfirm,
  } = useWorkspace();
  const navigate = useNavigate();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev.slice(-1), id]
    );
  };

  const compared = compareIds
    .map((id) => runs.find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  const handleExportCSV = async () => {
    if (!activeWorkspace || runs.length === 0) return;
    exportSimulationRunsCSV(runs, activeWorkspace.name);
    await logReport({
      title: `Simulation Runs Export (CSV)`,
      format: 'csv',
      scope: 'workspace',
      summary: `Exported ${runs.length} simulation run records.`,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`History · ${activeWorkspace?.name || 'Workspace'}`}
        title="Simulation History"
        description="Every saved run at a glance. Tick two to compare them."
        actions={
          runs.length > 0 && (
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#45352B] bg-[#191715] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )
        }
      />

      <RunTimeline runs={runs} selected={compareIds} onSelect={toggleCompare} />

      {compared.length === 2 && (
        <section className="mm-card border-[#D99A65]/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD] inline-flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[#D99A65]" />
              <span>Side-by-Side Comparison</span>
            </h2>
            <button onClick={() => setCompareIds([])} className="text-xs text-[#A47753] cursor-pointer">
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {compared.map((r, i) => {
              const o = compared[1 - i];
              const best = r.results.minClearanceM >= o.results.minClearanceM;
              return (
                <div key={r.id} className="mm-card p-4 space-y-3" style={best ? { borderColor: `${C.green}88` } : undefined}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-sm font-semibold text-[#F4E9DD] truncate">{r.name}</div>
                    {best && <span className="text-[10px] px-1.5 py-0.5 text-[#8CA67B] border border-[#8CA67B]/60">More clearance</span>}
                  </div>
                  <Clearance3D output={runSimulation(r.inputParameters)} className="h-40 border border-[#45352B]/70" />
                  <div className="flex items-center justify-around">
                    <RingGauge value={r.results.monteCarloFeasibleRate} size={84} color={statusHex(r.results.combinedStatus)} sub="feasible" />
                    <div className="space-y-2 text-xs font-mono-num">
                      <div><span className="text-[#A47753] font-sans">Stops in </span><span className="text-[#EBC19C]">{r.results.stoppingDistanceM.toFixed(1)} m</span></div>
                      <div><span className="text-[#A47753] font-sans">Clearance </span><span className="text-[#F4E9DD]">{r.results.minClearanceM.toFixed(2)} m</span></div>
                      <StatusChip status={r.results.combinedStatus} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="space-y-2.5">
            {[
              { l: 'Stopping distance (m)', a: compared[0].results.stoppingDistanceM, b: compared[1].results.stoppingDistanceM, lower: true },
              { l: 'Minimum clearance (m)', a: compared[0].results.minClearanceM, b: compared[1].results.minClearanceM, lower: false },
              { l: 'Feasible trials (%)', a: compared[0].results.monteCarloFeasibleRate, b: compared[1].results.monteCarloFeasibleRate, lower: false },
            ].map((m) => {
              const mx = Math.max(Math.abs(m.a), Math.abs(m.b), 0.01);
              const aWin = m.lower ? m.a <= m.b : m.a >= m.b;
              return (
                <div key={m.l} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-[11px] font-mono-num">
                  <div className="flex items-center gap-2 justify-end">
                    <span style={{ color: aWin ? C.green : C.copper }}>{m.a.toFixed(1)}</span>
                    <div className="w-full max-w-[160px]"><ProgressBar value={(Math.abs(m.a) / mx) * 100} color={aWin ? C.green : C.copper} /></div>
                  </div>
                  <span className="font-sans text-[#A47753] text-center min-w-[120px]">{m.l}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-full max-w-[160px]"><ProgressBar value={(Math.abs(m.b) / mx) * 100} color={!aWin ? C.green : C.copper} /></div>
                    <span style={{ color: !aWin ? C.green : C.copper }}>{m.b.toFixed(1)}</span>
                  </div>
                </div>
              );
            })}
            <div className="text-[11px] text-[#A47753] text-center font-mono-num">
              Brake / steer threat (BTN / STN): {compared[0].results.btn} / {compared[0].results.stn} vs {compared[1].results.btn} / {compared[1].results.stn}
            </div>
          </div>
        </section>
      )}

      {runs.length === 0 ? (
        <EmptyPanel
          title="No simulation history recorded"
          description="Open the Simulation page and save a run to build a reproducible audit trail."
          action={
            <button
              onClick={() => navigate('/workspace/simulation')}
              className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
            >
              Open Simulation
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {/* Summary strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(['feasible', 'marginal', 'insufficient'] as const).map((st) => {
              const n = runs.filter((r) => r.results.combinedStatus === st).length;
              return (
                <TiltCard key={st} className="mm-card p-4 flex items-center gap-3">
                  <RingGauge value={(n / runs.length) * 100} size={56} stroke={6} color={statusHex(st)} suffix="" decimals={0} />
                  <div>
                    <div className="font-mono-num text-xl text-[#F4E9DD]"><AnimatedNumber value={n} /></div>
                    <div className="text-[11px] capitalize" style={{ color: statusHex(st) }}>{st}</div>
                  </div>
                </TiltCard>
              );
            })}
            <TiltCard className="mm-card p-4">
              <div className="text-[11px] text-[#A47753]">Total runs</div>
              <div className="font-mono-num text-xl text-[#F4E9DD]"><AnimatedNumber value={runs.length} /></div>
              <div className="text-[11px] text-[#A47753]">Tick two to compare</div>
            </TiltCard>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {runs.map((r, idx) => {
              const scn = scenarios.find((s) => s.id === r.scenarioId);
              const selected = compareIds.includes(r.id);
              const color = statusHex(r.results.combinedStatus);
              return (
                <TiltCard
                  key={r.id}
                  max={3}
                  className="mm-card mm-rise p-4 space-y-3"
                >
                  <div style={{ animationDelay: `${idx * 40}ms`, borderTop: `2px solid ${color}`, marginTop: -16, marginInline: -16 }} />
                  <div className="flex items-start gap-3">
                    <RingGauge value={r.results.monteCarloFeasibleRate} size={64} stroke={6} color={color} />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-semibold text-sm text-[#F4E9DD] truncate">{r.name}</div>
                      <div className="text-[11px] font-mono-num text-[#A47753]">
                        {formatWorkspaceDate(r.createdAt)} · <span className="capitalize">{r.manoeuvreType}</span>
                      </div>
                      <div className="text-[11px] text-[#EBC19C]/80 truncate">{scn?.name || 'Custom inputs'}</div>
                    </div>
                    <label className="flex items-center gap-1 text-[11px] text-[#A47753] cursor-pointer shrink-0">
                      <input type="checkbox" checked={selected} onChange={() => toggleCompare(r.id)} aria-label={`Compare ${r.name}`} />
                      Compare
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="py-2 bg-[#100F0E]/60 border border-[#45352B]/60">
                      <div className="font-mono-num text-sm text-[#EBC19C]">{r.results.stoppingDistanceM.toFixed(1)} m</div>
                      <div className="text-[10px] text-[#A47753]">Stops in</div>
                    </div>
                    <div className="py-2 bg-[#100F0E]/60 border border-[#45352B]/60">
                      <div className="font-mono-num text-sm text-[#F4E9DD]">{r.results.minClearanceM.toFixed(2)} m</div>
                      <div className="text-[10px] text-[#A47753]">Clearance</div>
                    </div>
                    <div className="py-2 bg-[#100F0E]/60 border border-[#45352B]/60">
                      <div className="font-mono-num text-sm text-[#A47753]">{r.results.btn} / {r.results.stn}</div>
                      <div className="text-[10px] text-[#A47753]">Brake / steer</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip status={r.results.combinedStatus} />
                    <span className="text-[11px] font-mono-num text-[#A47753]">{r.inputParameters.riderSpeedKmh} km/h · μ {r.inputParameters.friction}</span>
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          loadRunIntoSim(r);
                          navigate('/workspace/simulation');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#27221E] border border-[#D99A65]/70 text-xs text-[#F4E9DD] hover:bg-[#D99A65] hover:text-[#100F0E] cursor-pointer"
                        title="Reopen in Simulation"
                      >
                        <Play className="w-3 h-3" />
                        <span>Reopen</span>
                      </button>
                      {canEdit && (
                        <button
                          onClick={() =>
                            requestConfirm({
                              title: `Delete "${r.name}"?`,
                              description: 'This permanently deletes the run from history.',
                              confirmLabel: 'Delete Run',
                              danger: true,
                              onConfirm: () => deleteSimulationRun(r.id),
                            })
                          }
                          className="p-1.5 border border-[#45352B] text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                          title="Delete run"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </TiltCard>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
