import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Copy,
  Play,
  Download,
  FileText,
  Users,
  Check,
  X,
  Archive,
  Save,
  GitCompare,
  Mail,
} from 'lucide-react';
import {
  ActivityLogRecord,
  InterventionExperimentRecord,
  InvitationRecord,
  MemberRecord,
  ProjectRecord,
  ProjectStatus,
  ScenarioRecord,
  SimulationRunRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from '../../firebase/types';
import {
  buildFullScenarioConfig,
  createInvitation,
  createProject,
  deleteExperiment,
  deleteProject,
  deleteScenario,
  deleteSimulationRun,
  deleteWorkspace,
  formatTimestamp,
  listActivityLogs,
  listExperiments,
  listMembers,
  listProjects,
  listScenarios,
  listSimulationRuns,
  listWorkspaceInvitations,
  removeMember,
  revokeInvitation,
  saveExperiment,
  saveScenario,
  saveSimulationRun,
  updateMemberRole,
  updateProject,
  updateScenario,
  updateWorkspace,
} from '../../firebase/services';
import {
  exportInterventionPDF,
  exportProjectSummaryPDF,
  exportScenarioJSON,
  exportSimulationRunsCSV,
} from '../../utils/exportReports';
import { formatReadableError } from '../../firebase/config';
import { InterventionState, ManeuverMode, SimulationOutput, SimulationParams } from '../../simulation/types';

export type WorkspaceSubTab =
  | 'overview'
  | 'projects'
  | 'scenarios'
  | 'runs'
  | 'experiments'
  | 'team'
  | 'reports'
  | 'settings';

interface WorkspaceDetailViewProps {
  workspace: WorkspaceRecord;
  role: WorkspaceRole;
  initialTab?: WorkspaceSubTab;
  onBack: () => void;
  onWorkspaceUpdated: () => Promise<void>;
  onWorkspaceDeleted: () => void;
  currentParams: SimulationParams;
  currentMode: ManeuverMode;
  currentOutput: SimulationOutput;
  baselineOutput: SimulationOutput;
  currentInterventions: InterventionState;
  onLoadScenarioToSim: (params: SimulationParams, mode?: ManeuverMode, scenarioId?: string, projectId?: string) => void;
  onOpenSimChamber: () => void;
  onOpenInterventionLab: () => void;
}

const STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: 'Planning',
  in_progress: 'In Progress',
  analysis_complete: 'Analysis Complete',
  archived: 'Archived',
};

export function WorkspaceDetailView({
  workspace,
  role,
  initialTab = 'overview',
  onBack,
  onWorkspaceUpdated,
  onWorkspaceDeleted,
  currentParams,
  currentMode,
  currentOutput,
  baselineOutput,
  currentInterventions,
  onLoadScenarioToSim,
  onOpenSimChamber,
  onOpenInterventionLab,
}: WorkspaceDetailViewProps) {
  const [tab, setTab] = useState<WorkspaceSubTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [scenarios, setScenarios] = useState<ScenarioRecord[]>([]);
  const [runs, setRuns] = useState<SimulationRunRecord[]>([]);
  const [experiments, setExperiments] = useState<InterventionExperimentRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [activity, setActivity] = useState<ActivityLogRecord[]>([]);

  // Form states
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newProjectLoc, setNewProjectLoc] = useState('');
  const [newProjectCat, setNewProjectCat] = useState('Urban Intersection');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  const [scenarioName, setScenarioName] = useState('Live Road Encounter');
  const [scenarioDesc, setScenarioDesc] = useState('');

  const [runName, setRunName] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [detailRun, setDetailRun] = useState<SimulationRunRecord | null>(null);

  const [expName, setExpName] = useState('');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor');

  const [wsName, setWsName] = useState(workspace.name);
  const [wsDesc, setWsDesc] = useState(workspace.description || '');
  const [wsVisibility, setWsVisibility] = useState<'private' | 'shared'>(workspace.visibility);
  const [confirmDeleteWs, setConfirmDeleteWs] = useState(false);

  const canEdit = role === 'owner' || role === 'editor';
  const isOwner = role === 'owner';

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s, r, ex, m, inv, act] = await Promise.all([
        listProjects(workspace.id),
        listScenarios(workspace.id),
        listSimulationRuns(workspace.id),
        listExperiments(workspace.id),
        listMembers(workspace.id),
        listWorkspaceInvitations(workspace.id),
        listActivityLogs(workspace.id),
      ]);
      setProjects(p);
      setScenarios(s);
      setRuns(r);
      setExperiments(ex);
      setMembers(m);
      setInvitations(inv);
      setActivity(act);
      if (p.length > 0 && !selectedProjectId) setSelectedProjectId(p[0].id);
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    setWsName(workspace.name);
    setWsDesc(workspace.description || '');
    setWsVisibility(workspace.visibility);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.id]);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Actions
  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectTitle.trim()) return setError('Project title is required.');
    setError(null);
    try {
      const p = await createProject(workspace.id, {
        title: newProjectTitle,
        description: newProjectDesc,
        location: newProjectLoc,
        category: newProjectCat,
        status: 'planning',
      });
      setProjects((prev) => [p, ...prev]);
      setNewProjectTitle('');
      setNewProjectDesc('');
      setNewProjectLoc('');
      notify(`Project "${p.title}" created.`);
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleDuplicateProject = async (p: ProjectRecord) => {
    try {
      const dup = await createProject(workspace.id, {
        title: `${p.title} (Copy)`,
        description: p.description,
        location: p.location,
        category: p.category,
        status: 'planning',
      });
      setProjects((prev) => [dup, ...prev]);
      notify('Project duplicated.');
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleProjectStatus = async (p: ProjectRecord, status: ProjectStatus) => {
    try {
      await updateProject(workspace.id, p.id, { status });
      setProjects((prev) => prev.map((x) => (x.id === p.id ? { ...x, status } : x)));
      notify('Project status updated.');
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleDeleteProject = async (p: ProjectRecord) => {
    if (!window.confirm(`Delete project "${p.title}"? This action cannot be undone.`)) return;
    try {
      await deleteProject(workspace.id, p.id);
      setProjects((prev) => prev.filter((x) => x.id !== p.id));
      notify('Project deleted.');
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleSaveCurrentScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scenarioName.trim()) return setError('Enter a name for this scenario.');
    setError(null);
    try {
      const s = await saveScenario(workspace.id, {
        name: scenarioName,
        description: scenarioDesc,
        projectId: selectedProjectId || undefined,
        configuration: buildFullScenarioConfig(currentParams),
      });
      setScenarios((prev) => [s, ...prev]);
      setScenarioDesc('');
      notify(`Scenario "${s.name}" saved.`);
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleDuplicateScenario = async (s: ScenarioRecord) => {
    try {
      const dup = await saveScenario(workspace.id, {
        name: `${s.name} (Copy)`,
        description: s.description,
        projectId: s.projectId,
        configuration: s.configuration,
      });
      setScenarios((prev) => [dup, ...prev]);
      notify('Scenario duplicated.');
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleUpdateScenarioWithCurrent = async (s: ScenarioRecord) => {
    try {
      const config = buildFullScenarioConfig(currentParams);
      await updateScenario(workspace.id, s.id, { configuration: config });
      setScenarios((prev) => prev.map((x) => (x.id === s.id ? { ...x, configuration: config } : x)));
      notify(`Updated "${s.name}" with current simulator parameters.`);
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleDeleteScenario = async (s: ScenarioRecord) => {
    if (!window.confirm(`Delete scenario "${s.name}"?`)) return;
    try {
      await deleteScenario(workspace.id, s.id);
      setScenarios((prev) => prev.filter((x) => x.id !== s.id));
      notify('Scenario deleted.');
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleSaveCurrentRun = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = runName.trim() || `Run @ ${currentParams.riderSpeedKmh} km/h (${currentMode})`;
    setError(null);
    try {
      const r = await saveSimulationRun(workspace.id, {
        name: finalName,
        projectId: selectedProjectId || undefined,
        manoeuvreType: currentMode,
        params: currentParams,
        output: currentOutput,
      });
      setRuns((prev) => [r, ...prev]);
      setRunName('');
      notify(`Simulation run "${r.name}" persisted.`);
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleDeleteRun = async (r: SimulationRunRecord) => {
    if (!window.confirm(`Delete simulation run "${r.name}"?`)) return;
    try {
      await deleteSimulationRun(workspace.id, r.id);
      setRuns((prev) => prev.filter((x) => x.id !== r.id));
      setCompareIds((prev) => prev.filter((id) => id !== r.id));
      notify('Simulation run deleted.');
      await onWorkspaceUpdated();
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleSaveExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = expName.trim() || `Intervention Comparison @ ${currentParams.riderSpeedKmh} km/h`;
    setError(null);
    try {
      const ex = await saveExperiment(workspace.id, {
        name: finalName,
        projectId: selectedProjectId || undefined,
        baselineParams: currentParams,
        modifiedParams: currentOutput.effectiveParams,
        toggles: currentInterventions,
        baselineOut: baselineOutput,
        modifiedOut: currentOutput,
      });
      setExperiments((prev) => [ex, ...prev]);
      setExpName('');
      notify(`Experiment "${ex.name}" saved.`);
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteEmail.includes('@')) {
      return setError('Enter a valid collaborator email address.');
    }
    setError(null);
    try {
      const inv = await createInvitation(workspace, inviteEmail, inviteRole);
      setInvitations((prev) => [inv, ...prev]);
      setInviteEmail('');
      notify(`Pending invitation recorded for ${inv.invitedEmail}.`);
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const handleSaveWsSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return setError('Workspace name cannot be empty.');
    try {
      await updateWorkspace(workspace.id, {
        name: wsName,
        description: wsDesc,
        visibility: wsVisibility,
      });
      await onWorkspaceUpdated();
      notify('Workspace settings saved.');
    } catch (err) {
      setError(formatReadableError(err));
    }
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 2
          ? [prev[1], id]
          : [...prev, id]
    );
  };

  const comparedRuns = compareIds
    .map((id) => runs.find((r) => r.id === id))
    .filter((r): r is SimulationRunRecord => Boolean(r));

  const tabs: { id: WorkspaceSubTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'projects', label: 'Projects', count: projects.length },
    { id: 'scenarios', label: 'Scenarios', count: scenarios.length },
    { id: 'runs', label: 'Simulation Runs', count: runs.length },
    { id: 'experiments', label: 'Interventions', count: experiments.length },
    { id: 'team', label: 'Team Members', count: members.length },
    { id: 'reports', label: 'Reports' },
    { id: 'settings', label: 'Settings' },
  ];

  const completedCount = projects.filter((p) => p.status === 'analysis_complete').length;

  return (
    <div className="space-y-6">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#45352B]/70">
        <div className="space-y-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-[#A47753] hover:text-[#EBC19C] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Workspaces</span>
          </button>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[#F4E9DD]">
              {workspace.name}
            </h2>
            <span className="font-mono-num text-[11px] text-[#D99A65] uppercase">
              {role} · {workspace.visibility}
            </span>
          </div>
          {workspace.description && (
            <p className="text-sm text-[#A47753] max-w-2xl">{workspace.description}</p>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[#45352B]/55">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
              tab === t.id
                ? 'border-[#D99A65] text-[#F4E9DD] font-medium'
                : 'border-transparent text-[#A47753] hover:text-[#EBC19C]'
            }`}
          >
            <span>{t.label}</span>
            {t.count !== undefined && (
              <span className="ml-1.5 font-mono-num text-[10px] text-[#A47753]">{t.count}</span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 border border-[#C75D4B]/80 bg-[#C75D4B]/12 text-xs text-[#F4E9DD]">
          {error}
        </div>
      )}
      {toast && (
        <div className="p-3.5 border border-[#8CA67B]/80 bg-[#8CA67B]/12 text-xs text-[#F4E9DD]">
          {toast}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs text-[#A47753]">
          Loading workspace records from Firestore...
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div>
                <div className="text-xs tracking-[0.14em] text-[#D99A65] uppercase mb-3">
                  Workspace Overview
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatBlock label="Total Projects" value={projects.length} />
                  <StatBlock label="Saved Scenarios" value={scenarios.length} />
                  <StatBlock label="Simulation Runs" value={runs.length} />
                  <StatBlock label="Completed Analyses" value={completedCount} />
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setTab('projects')}
                  className="px-4 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] transition-colors cursor-pointer"
                >
                  Create Project
                </button>
                <button
                  onClick={() => setTab('scenarios')}
                  className="px-4 py-2.5 border border-[#45352B] bg-[#27221E] text-[#F4E9DD] hover:border-[#D99A65] text-xs font-medium transition-colors cursor-pointer"
                >
                  Build Scenario
                </button>
                <button
                  onClick={onOpenSimChamber}
                  className="px-4 py-2.5 border border-[#45352B] bg-[#191715] text-[#EBC19C] hover:border-[#D99A65] text-xs font-medium transition-colors cursor-pointer"
                >
                  Run Simulation
                </button>
                <button
                  onClick={() => setTab('reports')}
                  className="px-4 py-2.5 border border-[#45352B] bg-[#191715] text-[#EBC19C] hover:border-[#D99A65] text-xs font-medium transition-colors cursor-pointer"
                >
                  View Reports
                </button>
              </div>

              {/* Recent Activity */}
              <div className="mm-panel p-5 space-y-3">
                <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                  Recent Activity
                </div>
                {activity.length === 0 ? (
                  <p className="text-xs text-[#A47753]">
                    Activity appears here as you create projects, save scenarios, and persist simulation runs.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#45352B]/55 text-xs">
                    {activity.slice(0, 8).map((a) => (
                      <li key={a.id} className="py-2.5 flex items-baseline justify-between gap-4">
                        <div>
                          <span className="text-[#F4E9DD]">{a.action}</span>
                          {a.target && <span className="text-[#EBC19C] ml-1.5">· {a.target}</span>}
                          <span className="text-[#A47753] ml-2">by {a.userName}</span>
                        </div>
                        <span className="font-mono-num text-[11px] text-[#A47753] whitespace-nowrap">
                          {formatTimestamp(a.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* PROJECTS */}
          {tab === 'projects' && (
            <div className="space-y-6">
              {canEdit && (
                <form onSubmit={handleCreateProject} className="mm-panel p-5 space-y-4">
                  <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                    Create New Project
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={newProjectTitle}
                      onChange={(e) => setNewProjectTitle(e.target.value)}
                      placeholder="Project title (e.g., Blind Crossing Analysis)"
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                    <input
                      type="text"
                      value={newProjectLoc}
                      onChange={(e) => setNewProjectLoc(e.target.value)}
                      placeholder="Location or road context"
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                    <input
                      type="text"
                      value={newProjectDesc}
                      onChange={(e) => setNewProjectDesc(e.target.value)}
                      placeholder="Short objective or scope"
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                    <select
                      value={newProjectCat}
                      onChange={(e) => setNewProjectCat(e.target.value)}
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    >
                      <option>Urban Intersection</option>
                      <option>Campus Pedestrian Safety</option>
                      <option>Two-Wheeler Braking</option>
                      <option>Road Intervention Study</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Project</span>
                  </button>
                </form>
              )}

              {projects.length === 0 ? (
                <EmptyState label="No projects in this workspace yet. Create your first road-safety study above." />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {projects.map((p) => {
                    const scCount = scenarios.filter((s) => s.projectId === p.id).length;
                    const rnCount = runs.filter((r) => r.projectId === p.id).length;
                    return (
                      <div key={p.id} className="mm-panel p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h4 className="font-display text-base font-semibold text-[#F4E9DD]">
                              {p.title}
                            </h4>
                            <div className="text-[11px] text-[#A47753] mt-0.5">
                              {p.category || 'Intersection Safety'}
                              {p.location ? ` · ${p.location}` : ''}
                            </div>
                          </div>
                          <select
                            disabled={!canEdit}
                            value={p.status}
                            onChange={(e) => handleProjectStatus(p, e.target.value as ProjectStatus)}
                            className="bg-[#100F0E] border border-[#45352B] px-2 py-1 text-[11px] text-[#EBC19C] focus:outline-none disabled:opacity-60"
                          >
                            {(Object.keys(STATUS_LABEL) as ProjectStatus[]).map((st) => (
                              <option key={st} value={st}>{STATUS_LABEL[st]}</option>
                            ))}
                          </select>
                        </div>
                        {p.description && (
                          <p className="text-xs text-[#F4E9DD]/75 leading-relaxed">{p.description}</p>
                        )}
                        <div className="flex items-center justify-between pt-3 border-t border-[#45352B]/60 text-[11px] text-[#A47753]">
                          <span className="font-mono-num">
                            {scCount} scenarios · {rnCount} runs · {formatTimestamp(p.updatedAt)}
                          </span>
                          {canEdit && (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleDuplicateProject(p)}
                                className="hover:text-[#EBC19C] cursor-pointer"
                                title="Duplicate project"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteProject(p)}
                                className="hover:text-[#C75D4B] cursor-pointer"
                                title="Delete project"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SCENARIOS */}
          {tab === 'scenarios' && (
            <div className="space-y-6">
              {canEdit && (
                <form onSubmit={handleSaveCurrentScenario} className="mm-panel p-5 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                      Save Current Simulator Configuration
                    </div>
                    <div className="font-mono-num text-[11px] text-[#A47753]">
                      {currentParams.riderSpeedKmh} km/h · μ {currentParams.friction.toFixed(2)} · t_r {currentParams.reactionTimeS.toFixed(2)}s
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={scenarioName}
                      onChange={(e) => setScenarioName(e.target.value)}
                      placeholder="Scenario name"
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                    <select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    >
                      <option value="">Unassigned project</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.title}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={scenarioDesc}
                      onChange={(e) => setScenarioDesc(e.target.value)}
                      placeholder="Optional notes"
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Scenario</span>
                  </button>
                </form>
              )}

              {scenarios.length === 0 ? (
                <EmptyState label="No saved scenarios yet. Save your active road configuration above." />
              ) : (
                <div className="space-y-3">
                  {scenarios.map((s) => (
                    <div key={s.id} className="mm-panel p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="font-display text-sm font-semibold text-[#F4E9DD]">{s.name}</div>
                        <div className="font-mono-num text-[11px] text-[#A47753] mt-1">
                          {s.configuration.params.riderSpeedKmh} km/h · μ {s.configuration.params.friction.toFixed(2)} ·
                          {' '}{s.configuration.surface.type} surface · {s.configuration.params.pedBehavior} · {formatTimestamp(s.updatedAt)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => onLoadScenarioToSim(s.configuration.params, 'all', s.id, s.projectId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D99A65] text-[#100F0E] text-xs font-medium hover:bg-[#EBC19C] cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Load</span>
                        </button>
                        {canEdit && (
                          <>
                            <button
                              onClick={() => handleUpdateScenarioWithCurrent(s)}
                              className="px-2.5 py-1.5 border border-[#45352B] text-[11px] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                              title="Overwrite with current live simulator state"
                            >
                              Update
                            </button>
                            <button
                              onClick={() => handleDuplicateScenario(s)}
                              className="p-1.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                              title="Duplicate"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => exportScenarioJSON(s, workspace.name)}
                          className="p-1.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                          title="Export JSON"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {canEdit && (
                          <button
                            onClick={() => handleDeleteScenario(s)}
                            className="p-1.5 border border-[#45352B] text-[#C75D4B] hover:border-[#C75D4B] cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SIMULATION RUNS */}
          {tab === 'runs' && (
            <div className="space-y-6">
              {canEdit && (
                <form onSubmit={handleSaveCurrentRun} className="mm-panel p-5 flex flex-wrap items-end gap-3">
                  <label className="flex-1 min-w-[220px] space-y-1.5">
                    <span className="text-[11px] text-[#A47753]">
                      Save active engine run ({currentOutput.combined.minClearanceM.toFixed(2)}m clear · {currentOutput.monteCarlo.feasibleRate}% feasible)
                    </span>
                    <input
                      type="text"
                      value={runName}
                      onChange={(e) => setRunName(e.target.value)}
                      placeholder={`Run @ ${currentParams.riderSpeedKmh} km/h (${currentMode})`}
                      className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                  </label>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Result</span>
                  </button>
                  {runs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => exportSimulationRunsCSV(runs, workspace.name)}
                      className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  )}
                </form>
              )}

              {/* Side-by-side comparison drawer */}
              {comparedRuns.length === 2 && (
                <div className="mm-panel-elevated p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-display font-semibold text-[#F4E9DD]">
                      <GitCompare className="w-4 h-4 text-[#D99A65]" />
                      <span>Comparing Two Runs</span>
                    </div>
                    <button
                      onClick={() => setCompareIds([])}
                      className="text-[11px] text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
                    >
                      Clear comparison
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
                    <div className="text-[#A47753]">Metric</div>
                    <div className="text-[#EBC19C] truncate">{comparedRuns[0].name}</div>
                    <div className="text-[#EBC19C] truncate">{comparedRuns[1].name}</div>
                    <div className="text-[#A47753]">Min Clearance</div>
                    <div>{comparedRuns[0].results.minClearanceM} m</div>
                    <div>{comparedRuns[1].results.minClearanceM} m</div>
                    <div className="text-[#A47753]">Stop Distance</div>
                    <div>{comparedRuns[0].results.stoppingDistanceM} m</div>
                    <div>{comparedRuns[1].results.stoppingDistanceM} m</div>
                    <div className="text-[#A47753]">BTN / STN</div>
                    <div>{comparedRuns[0].results.btn} / {comparedRuns[0].results.stn}</div>
                    <div>{comparedRuns[1].results.btn} / {comparedRuns[1].results.stn}</div>
                    <div className="text-[#A47753]">Feasible (MC)</div>
                    <div>{comparedRuns[0].results.monteCarloFeasibleRate}%</div>
                    <div>{comparedRuns[1].results.monteCarloFeasibleRate}%</div>
                  </div>
                </div>
              )}

              {runs.length === 0 ? (
                <EmptyState label="No saved simulation runs yet. Run a physics encounter and save the computed result." />
              ) : (
                <div className="overflow-x-auto mm-panel">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[#A47753] border-b border-[#45352B]">
                        <th className="py-2.5 px-3 font-normal">Run</th>
                        <th className="py-2.5 px-3 font-normal">Mode</th>
                        <th className="py-2.5 px-3 font-normal text-right">Clearance</th>
                        <th className="py-2.5 px-3 font-normal text-right">Stop Dist</th>
                        <th className="py-2.5 px-3 font-normal text-right">Feasible</th>
                        <th className="py-2.5 px-3 font-normal text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {runs.map((r) => {
                        const isComp = compareIds.includes(r.id);
                        return (
                          <tr key={r.id} className="border-b border-[#45352B]/40">
                            <td className="py-2.5 px-3">
                              <div className="text-[#F4E9DD] font-medium">{r.name}</div>
                              <div className="text-[10px] text-[#A47753] font-mono-num">{formatTimestamp(r.createdAt)}</div>
                            </td>
                            <td className="py-2.5 px-3 capitalize text-[#EBC19C]">{r.manoeuvreType}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num">{r.results.minClearanceM} m</td>
                            <td className="py-2.5 px-3 text-right font-mono-num">{r.results.stoppingDistanceM} m</td>
                            <td className="py-2.5 px-3 text-right font-mono-num text-[#8CA67B]">
                              {r.results.monteCarloFeasibleRate}%
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                onClick={() => setDetailRun(r)}
                                className="px-2 py-1 text-[11px] text-[#EBC19C] hover:text-[#F4E9DD] cursor-pointer"
                              >
                                Details
                              </button>
                              <button
                                onClick={() => toggleCompare(r.id)}
                                className={`px-2 py-1 text-[11px] cursor-pointer ${
                                  isComp ? 'text-[#D99A65] underline' : 'text-[#A47753] hover:text-[#EBC19C]'
                                }`}
                              >
                                {isComp ? 'Selected' : 'Compare'}
                              </button>
                              <button
                                onClick={() => onLoadScenarioToSim(r.inputParameters, r.manoeuvreType, r.scenarioId, r.projectId)}
                                className="px-2 py-1 text-[11px] text-[#D99A65] hover:text-[#EBC19C] cursor-pointer"
                              >
                                Reopen
                              </button>
                              {canEdit && (
                                <button
                                  onClick={() => handleDeleteRun(r)}
                                  className="ml-1 text-[#C75D4B] hover:opacity-80 cursor-pointer"
                                  title="Delete run"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {detailRun && (
                <div className="mm-panel-elevated p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                      Run Details · {detailRun.name}
                    </div>
                    <button onClick={() => setDetailRun(null)} className="text-[#A47753] hover:text-[#F4E9DD] cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-num">
                    <div><span className="text-[#A47753] block">Braking</span>{detailRun.results.brakingStatus}</div>
                    <div><span className="text-[#A47753] block">Steering</span>{detailRun.results.steeringStatus}</div>
                    <div><span className="text-[#A47753] block">Combined</span>{detailRun.results.combinedStatus}</div>
                    <div><span className="text-[#A47753] block">Sight Dist</span>{detailRun.results.sightDistanceM} m</div>
                    <div><span className="text-[#A47753] block">Long Margin</span>{detailRun.results.longitudinalMarginM} m</div>
                    <div><span className="text-[#A47753] block">Lat Margin</span>{detailRun.results.lateralMarginM} m</div>
                    <div><span className="text-[#A47753] block">BTN</span>{detailRun.results.btn}</div>
                    <div><span className="text-[#A47753] block">STN</span>{detailRun.results.stn}</div>
                  </div>
                  {detailRun.results.stabilityFlags.length > 0 && (
                    <div className="text-xs text-[#D99A65]">
                      Flags: {detailRun.results.stabilityFlags.join(' · ')}
                    </div>
                  )}
                  <div className="text-[11px] text-[#A47753]">Assumptions: {detailRun.assumptions}</div>
                </div>
              )}
            </div>
          )}

          {/* INTERVENTION EXPERIMENTS */}
          {tab === 'experiments' && (
            <div className="space-y-6">
              {canEdit && (
                <form onSubmit={handleSaveExperiment} className="mm-panel p-5 flex flex-wrap items-end gap-3">
                  <label className="flex-1 min-w-[220px] space-y-1.5">
                    <span className="text-[11px] text-[#A47753]">
                      Capture active Intervention Lab comparison
                    </span>
                    <input
                      type="text"
                      value={expName}
                      onChange={(e) => setExpName(e.target.value)}
                      placeholder="Experiment title (e.g., Clear Parking + Speed Table)"
                      className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                  >
                    Save Experiment
                  </button>
                  <button
                    type="button"
                    onClick={onOpenInterventionLab}
                    className="px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                  >
                    Open Lab
                  </button>
                </form>
              )}

              {experiments.length === 0 ? (
                <EmptyState label="No saved intervention experiments yet. Toggle changes in the Intervention Lab and capture a comparison." />
              ) : (
                <div className="space-y-3">
                  {experiments.map((ex) => (
                    <div key={ex.id} className="mm-panel p-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="font-display text-sm font-semibold text-[#F4E9DD]">{ex.name}</div>
                        <div className="font-mono-num text-[11px] text-[#A47753] mt-1">
                          Stop: {ex.comparisonResults.baselineStopDistM}m → {ex.comparisonResults.modifiedStopDistM}m ·
                          Sight: {ex.comparisonResults.baselineSightDistM}m → {ex.comparisonResults.modifiedSightDistM}m ·
                          Feasible: {ex.comparisonResults.baselineFeasiblePct}% → {ex.comparisonResults.modifiedFeasiblePct}%
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => exportInterventionPDF(workspace, ex)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        {canEdit && (
                          <button
                            onClick={async () => {
                              if (!window.confirm(`Delete experiment "${ex.name}"?`)) return;
                              await deleteExperiment(workspace.id, ex.id);
                              setExperiments((p) => p.filter((x) => x.id !== ex.id));
                            }}
                            className="p-1.5 border border-[#45352B] text-[#C75D4B] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TEAM MEMBERS */}
          {tab === 'team' && (
            <div className="space-y-6">
              {isOwner && (
                <form onSubmit={handleInviteMember} className="mm-panel p-5 space-y-3">
                  <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                    Invite Collaborator
                  </div>
                  <p className="text-[11px] text-[#A47753]">
                    Invitations are saved immediately as pending records in the collaborator&apos;s Shared With Me inbox (automated email delivery requires an external SMTP/SendGrid service).
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@domain.edu"
                      className="flex-1 min-w-[220px] bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}
                      className="bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send Invite</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="mm-panel p-5 space-y-3">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#F4E9DD]">
                  <Users className="w-4 h-4 text-[#D99A65]" />
                  <span>Active Members</span>
                </div>
                <ul className="divide-y divide-[#45352B]/55 text-xs">
                  {members.map((m) => (
                    <li key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[#F4E9DD] font-medium">{m.displayName}</div>
                        <div className="text-[11px] text-[#A47753]">{m.email || m.userId}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        {isOwner && m.role !== 'owner' ? (
                          <select
                            value={m.role}
                            onChange={async (e) => {
                              const nextRole = e.target.value as WorkspaceRole;
                              await updateMemberRole(workspace.id, m.id, nextRole);
                              setMembers((prev) => prev.map((x) => (x.id === m.id ? { ...x, role: nextRole } : x)));
                              notify('Member role updated.');
                            }}
                            className="bg-[#100F0E] border border-[#45352B] px-2 py-1 text-[11px] text-[#EBC19C]"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                        ) : (
                          <span className="font-mono-num text-[11px] text-[#D99A65] uppercase">{m.role}</span>
                        )}
                        {isOwner && m.role !== 'owner' && (
                          <button
                            onClick={async () => {
                              await removeMember(workspace.id, m.id);
                              setMembers((prev) => prev.filter((x) => x.id !== m.id));
                              notify('Member removed.');
                            }}
                            className="text-[#C75D4B] hover:opacity-80 cursor-pointer"
                            title="Remove member"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {invitations.length > 0 && (
                <div className="mm-panel p-5 space-y-3">
                  <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                    Pending &amp; Sent Invitations
                  </div>
                  <ul className="divide-y divide-[#45352B]/55 text-xs">
                    {invitations.map((inv) => (
                      <li key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[#F4E9DD]">{inv.invitedEmail}</span>
                          <span className="text-[#A47753] ml-2">· {inv.role} · {inv.status}</span>
                        </div>
                        {isOwner && (
                          <button
                            onClick={async () => {
                              await revokeInvitation(workspace.id, inv.id);
                              setInvitations((p) => p.filter((x) => x.id !== inv.id));
                            }}
                            className="text-[11px] text-[#C75D4B] hover:underline cursor-pointer"
                          >
                            Revoke
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* REPORTS */}
          {tab === 'reports' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="mm-panel p-5 space-y-3">
                <div className="font-display text-base font-semibold text-[#F4E9DD]">
                  Workspace Summary PDF
                </div>
                <p className="text-xs text-[#A47753] leading-relaxed">
                  Exports branded ManeuverMargin PDF with projects, saved simulation runs, assumptions, and limitations disclaimer.
                </p>
                <button
                  onClick={() => exportProjectSummaryPDF(workspace, projects, scenarios, runs)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Download PDF Summary</span>
                </button>
              </div>
              <div className="mm-panel p-5 space-y-3">
                <div className="font-display text-base font-semibold text-[#F4E9DD]">
                  Simulation History CSV
                </div>
                <p className="text-xs text-[#A47753] leading-relaxed">
                  Exports all {runs.length} persisted simulation run records with BTN, STN, clearance, and Monte Carlo rates.
                </p>
                <button
                  disabled={runs.length === 0}
                  onClick={() => exportSimulationRunsCSV(runs, workspace.name)}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>
              {scenarios.length > 0 && (
                <div className="mm-panel p-5 space-y-3 md:col-span-2">
                  <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                    Scenario JSON Exports
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {scenarios.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => exportScenarioJSON(s, workspace.name)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{s.name}.json</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              {isOwner ? (
                <>
                  <form onSubmit={handleSaveWsSettings} className="mm-panel p-5 space-y-4">
                    <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                      Workspace Settings
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#A47753]">Name</span>
                      <input
                        type="text"
                        value={wsName}
                        onChange={(e) => setWsName(e.target.value)}
                        className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#A47753]">Description</span>
                      <textarea
                        rows={3}
                        value={wsDesc}
                        onChange={(e) => setWsDesc(e.target.value)}
                        className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[#A47753]">Visibility</span>
                      <select
                        value={wsVisibility}
                        onChange={(e) => setWsVisibility(e.target.value as 'private' | 'shared')}
                        className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                      >
                        <option value="private">Private (invited members only)</option>
                        <option value="shared">Shared (collaboration ready)</option>
                      </select>
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Changes</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateWorkspace(workspace.id, { archived: !workspace.archived });
                          await onWorkspaceUpdated();
                          notify(workspace.archived ? 'Workspace restored.' : 'Workspace archived.');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{workspace.archived ? 'Unarchive' : 'Archive Workspace'}</span>
                      </button>
                    </div>
                  </form>

                  <div className="mm-panel p-5 border-[#C75D4B]/60 space-y-3">
                    <div className="font-display text-sm font-semibold text-[#C75D4B]">
                      Danger Zone
                    </div>
                    <p className="text-xs text-[#A47753]">
                      Deleting this workspace removes it from your active portal permanently.
                    </p>
                    {!confirmDeleteWs ? (
                      <button
                        onClick={() => setConfirmDeleteWs(true)}
                        className="px-4 py-2 border border-[#C75D4B] text-xs text-[#C75D4B] hover:bg-[#C75D4B]/15 cursor-pointer"
                      >
                        Delete Workspace
                      </button>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button
                          onClick={async () => {
                            await deleteWorkspace(workspace.id);
                            onWorkspaceDeleted();
                          }}
                          className="px-4 py-2 bg-[#C75D4B] text-[#F4E9DD] text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteWs(false)}
                          className="px-3 py-2 text-xs text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="mm-panel p-5 text-xs text-[#A47753]">
                  Only the workspace owner can modify workspace visibility, archive status, or delete this workspace.
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StatBlock({ label, value }: { label: string; value: number }) {
  return (
    <div className="mm-panel p-4">
      <div className="text-[11px] text-[#A47753]">{label}</div>
      <div className="font-mono-num text-2xl font-semibold text-[#F4E9DD] mt-1">{value}</div>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="mm-panel p-8 text-center text-xs text-[#A47753]">
      {label}
    </div>
  );
}
