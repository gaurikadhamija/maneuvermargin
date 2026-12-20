import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import {
  ArrowRight,
  Plus,
  Play,
  FlaskConical,
  FileDown,
  FolderKanban,
  FileCode2,
  History as HistoryIcon,
  Activity,
} from 'lucide-react';
import { runSimulation } from '../../simulation/engine';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  PageHeader,
  EmptyPanel,
  formatWorkspaceDate,
  projectStatusColor,
  projectStatusLabel,
  statusTextColor,
} from '../ui';
import { AnimatedNumber, RingGauge, Sparkline, StatusChip, TiltCard, C, statusHex } from '../visuals';
import { StoppingSim3D } from '../three3d/simScenes';
import { HeroRoad3D, Outcomes3D } from '../three3d/siteScenes';

export function OverviewPage() {
  const { user, profile } = useAuth();
  const {
    isDemo,
    workspaces,
    activeWorkspace,
    selectWorkspace,
    projects,
    scenarios,
    runs,
    experiments,
    activity,
    loading,
    loadRunIntoSim,
    setActiveProjectId,
    simParams,
    activeScenarioMeta,
  } = useWorkspace();
  const live = useMemo(() => runSimulation(simParams), [simParams]);
  const navigate = useNavigate();

  const greetingName = isDemo
    ? 'Demo Engineer'
    : profile?.displayName?.split(' ')[0] || user?.displayName?.split(' ')[0] || 'Engineer';

  if (!activeWorkspace) {
    return (
      <div className="space-y-6">
        <PageHeader
          kicker="Overview"
          title={`Welcome back, ${greetingName}`}
          description="Select or create a workspace to begin organizing road-safety studies, scenarios, and simulations."
        />
        <EmptyPanel
          title={loading ? 'Loading workspaces...' : 'No active workspace yet'}
          description="Create your first engineering workspace to manage projects, road scenarios, simulations, and intervention comparisons."
          action={
            <button
              onClick={() => navigate('/workspace/workspaces')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Go to My Workspaces</span>
            </button>
          }
        />
      </div>
    );
  }

  const statusCounts = (['feasible', 'marginal', 'insufficient'] as const).map((st) => ({
    st,
    n: runs.filter((r) => r.results.combinedStatus === st).length,
  }));
  const chartRuns = runs.slice(0, 8).reverse().map((r, i) => ({
    name: r.name.length > 12 ? `${r.name.slice(0, 11)}…` : r.name || `Run ${i + 1}`,
    clearance: Number(r.results.minClearanceM.toFixed(2)),
    status: r.results.combinedStatus,
  }));
  const kpis = [
    { label: 'Projects', value: projects.length, to: '/workspace/projects', Icon: FolderKanban, spark: [] as number[] },
    { label: 'Scenarios', value: scenarios.length, to: '/workspace/scenarios', Icon: FileCode2, spark: [] as number[] },
    { label: 'Simulation runs', value: runs.length, to: '/workspace/history', Icon: HistoryIcon, spark: runs.slice(0, 10).reverse().map((r) => r.results.stoppingDistanceM) },
    { label: 'Intervention studies', value: experiments.length, to: '/workspace/interventions', Icon: FlaskConical, spark: [] as number[] },
  ];

  return (
    <div className="space-y-6">
      {/* Hero: live 3D road + workspace summary */}
      <section className="relative overflow-hidden border border-[#45352B]/80 mm-card">
        <div className="absolute inset-0"><HeroRoad3D className="w-full h-full" riskTone={live.combined.status} fallbackParams={simParams} /></div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#100F0E] via-[#100F0E]/80 to-transparent pointer-events-none" />
        <div className="relative z-10 p-6 md:p-9 min-h-[280px] flex flex-col justify-between gap-6 max-w-2xl">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] tracking-[0.12em] text-[#D99A65]">
              <span className="mm-live-dot" />
              {isDemo ? 'DEMO WORKSPACE' : 'LIVE WORKSPACE'}
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-semibold text-[#F4E9DD] tracking-[-0.02em] leading-tight">
              Welcome, {greetingName}
            </h1>
            <p className="text-sm text-[#EBC19C]/90 max-w-md leading-snug">
              {activeWorkspace.name}
              {activeWorkspace.description ? ` — ${activeWorkspace.description}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => navigate('/workspace/simulation')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Simulation</span>
            </button>
            {workspaces.length > 1 && (
              <select
                value={activeWorkspace.id}
                onChange={(e) => selectWorkspace(e.target.value)}
                aria-label="Switch workspace"
                className="bg-[#191715]/90 border border-[#45352B] px-3 py-2.5 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              >
                {workspaces.map(({ workspace: ws }) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <div className="absolute right-4 bottom-4 hidden sm:flex items-center gap-2 px-3 py-2 bg-[#100F0E]/80 border border-[#45352B] text-[11px]">
          <Activity className="w-3.5 h-3.5 text-[#D99A65]" />
          <span className="text-[#A47753]">Current encounter</span>
          <StatusChip status={live.combined.status} />
        </div>
      </section>

      {/* KPI cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(({ label, value, to, Icon, spark }, idx) => (
          <button
            key={label}
            onClick={() => navigate(to)}
            aria-label={`Open ${label}`}
            className="group relative text-left cursor-pointer bg-[#191715] border border-[#45352B]/80 p-5 pt-6 shadow-[0_1px_0_rgba(235,193,156,0.06)_inset,0_10px_24px_-14px_rgba(0,0,0,0.9)] transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[#A47753] hover:shadow-[0_1px_0_rgba(235,193,156,0.1)_inset,0_18px_30px_-14px_rgba(0,0,0,0.95)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D99A65]"
          >
            <span className="absolute left-0 top-0 h-[3px] w-10 bg-[#A47753] transition-all duration-300 group-hover:w-full" />
            <span className="absolute -bottom-[3px] left-[3px] right-[-3px] h-[3px] bg-[#27221E] border-x border-b border-[#45352B]/70 -z-10" />
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium tracking-wide text-[#A47753]">{String(idx + 1).padStart(2, '0')} · {label}</span>
              <Icon className="w-4 h-4 text-[#D99A65]" />
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="font-display text-[2.6rem] font-semibold tabular-nums text-[#F4E9DD] leading-none tracking-tight">
                <AnimatedNumber value={value} />
              </span>
              {spark.length > 1 ? (
                <Sparkline data={spark} width={72} height={28} />
              ) : (
                <span className="flex items-end gap-[3px] h-7" aria-hidden>
                  {[0.35, 0.55, 0.45, 0.8, 0.6].map((h, i) => <i key={i} className="w-[5px] bg-[#45352B] group-hover:bg-[#A47753] transition-colors" style={{ height: `${h * 100}%` }} />)}
                </span>
              )}
            </div>
          </button>
        ))}
      </section>

      {/* Live stopping-distance + safety outcomes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 mm-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Can the rider stop in time?</h2>
              <p className="text-[11px] text-[#A47753]">{activeScenarioMeta?.name || 'Current simulation inputs'} · {simParams.riderSpeedKmh} km/h</p>
            </div>
            <button onClick={() => navigate('/workspace/simulation')} className="inline-flex items-center gap-1 text-xs text-[#D99A65] hover:text-[#EBC19C] cursor-pointer">
              <span>Adjust</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <StoppingSim3D output={live} className="h-[340px] sm:h-[420px] border border-[#45352B]" />
          <div className="grid grid-cols-3 border border-[#45352B]/70 divide-x divide-[#45352B]/70 text-center">
            {[['Reaction', live.reactionDistM, C.amber], ['Braking', live.brakingDistM, C.copper], ['Total stop', live.requiredStopDistM, C.champagne]].map(([l, v, c]) => (
              <div key={l as string} className="py-2.5">
                <div className="text-[11px] text-[#A47753]">{l as string}</div>
                <div className="font-mono-num text-lg" style={{ color: c as string }}><AnimatedNumber value={v as number} decimals={1} suffix=" m" /></div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 mm-card p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Run outcomes</h2>
          {runs.length === 0 ? (
            <div className="text-xs text-[#A47753]">No runs saved yet. Run the solver to see outcomes here.</div>
          ) : (
            <>
              <div className="flex items-center justify-around">
                {statusCounts.map(({ st, n }) => (
                  <div key={st} className="flex flex-col items-center gap-1">
                    <RingGauge value={(n / runs.length) * 100} size={72} stroke={7} color={statusHex(st)} suffix="%" />
                    <span className="text-[11px] capitalize" style={{ color: statusHex(st) }}>{st} · {n}</span>
                  </div>
                ))}
              </div>
              <Outcomes3D data={chartRuns} className="h-48 border border-[#45352B]/70" />
              <div className="text-[11px] text-[#A47753]">Minimum clearance of the latest runs</div>
            </>
          )}
        </section>
      </div>

      {/* Quick actions */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'New Project', to: '/workspace/projects', Icon: Plus },
          { label: 'New Scenario', to: '/workspace/scenarios', Icon: Plus },
          { label: 'Compare Interventions', to: '/workspace/interventions', Icon: FlaskConical },
          { label: 'Generate Report', to: '/workspace/reports', Icon: FileDown },
        ].map(({ label, to, Icon }) => (
          <TiltCard as="button" key={label} onClick={() => navigate(to)} max={6} className="mm-card px-4 py-3.5 flex items-center gap-3 text-sm text-[#F4E9DD] cursor-pointer text-left">
            <span className="w-8 h-8 flex items-center justify-center bg-[#D99A65]/15 border border-[#D99A65]/40"><Icon className="w-4 h-4 text-[#D99A65]" /></span>
            <span className="text-xs font-medium">{label}</span>
          </TiltCard>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="mm-card">
            <div className="px-5 py-3.5 border-b border-[#45352B]/70 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Recent projects</h2>
              <button onClick={() => navigate('/workspace/projects')} className="inline-flex items-center gap-1 text-xs text-[#D99A65] hover:text-[#EBC19C] cursor-pointer">
                <span>View all</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {projects.length === 0 ? (
              <div className="p-6 text-xs text-[#A47753]">No projects recorded yet.</div>
            ) : (
              <div className="divide-y divide-[#45352B]/50">
                {projects.slice(0, 5).map((p) => {
                  const scnCount = scenarios.filter((s) => s.projectId === p.id).length;
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        setActiveProjectId(p.id);
                        navigate('/workspace/scenarios');
                      }}
                      className="w-full text-left px-5 py-3.5 hover:bg-[#221E1A] transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-display text-sm font-semibold text-[#F4E9DD] truncate">{p.title}</div>
                        <div className="text-xs text-[#A47753]">
                          {p.location || p.category || 'Urban Corridor'} · {scnCount} scenario{scnCount === 1 ? '' : 's'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-xs font-medium ${projectStatusColor(p.status)}`}>{projectStatusLabel(p.status)}</div>
                        <div className="text-[11px] font-mono-num text-[#A47753]">{formatWorkspaceDate(p.updatedAt)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="mm-card overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[#45352B]/70 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Latest simulation runs</h2>
              <button onClick={() => navigate('/workspace/history')} className="inline-flex items-center gap-1 text-xs text-[#D99A65] hover:text-[#EBC19C] cursor-pointer">
                <span>Open History</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {runs.length === 0 ? (
              <div className="p-6 text-xs text-[#A47753]">No simulation runs saved yet.</div>
            ) : (
              <div className="divide-y divide-[#45352B]/40">
                {runs.slice(0, 6).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      loadRunIntoSim(r);
                      navigate('/workspace/simulation');
                    }}
                    className="w-full text-left px-5 py-3 hover:bg-[#221E1A] transition-colors flex items-center gap-4 cursor-pointer"
                  >
                    <span className="w-1 self-stretch" style={{ background: statusHex(r.results.combinedStatus) }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-[#F4E9DD] truncate">{r.name}</div>
                      <div className="text-[11px] capitalize text-[#A47753]">{r.manoeuvreType}</div>
                    </div>
                    <div className="hidden sm:block font-mono-num text-xs text-[#EBC19C] w-20 text-right">{r.results.stoppingDistanceM.toFixed(1)} m</div>
                    <div className="hidden sm:block font-mono-num text-xs text-[#F4E9DD] w-20 text-right">{r.results.minClearanceM.toFixed(2)} m</div>
                    <div className="font-mono-num text-xs text-[#EBC19C] w-12 text-right">{r.results.monteCarloFeasibleRate}%</div>
                    <StatusChip status={r.results.combinedStatus} />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4 mm-card">
          <div className="px-5 py-3.5 border-b border-[#45352B]/70">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Recent activity</h2>
          </div>
          {activity.length === 0 ? (
            <div className="p-6 text-xs text-[#A47753]">No recorded activity yet.</div>
          ) : (
            <ol className="relative px-5 py-4 space-y-4 before:absolute before:left-[25px] before:top-5 before:bottom-5 before:w-px before:bg-[#45352B]">
              {activity.slice(0, 8).map((item) => (
                <li key={item.id} className="relative pl-6 text-xs">
                  <span className="absolute left-0 top-1 w-2.5 h-2.5 rounded-full bg-[#D99A65] border-2 border-[#191715]" />
                  <div className="text-[#F4E9DD]">{item.action}</div>
                  {item.target && <div className="text-[#EBC19C]/80 truncate">{item.target}</div>}
                  <div className="text-[11px] text-[#A47753]">{item.userName} · {formatWorkspaceDate(item.timestamp)}</div>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}
