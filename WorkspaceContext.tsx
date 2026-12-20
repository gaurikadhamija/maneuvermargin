import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityLogRecord,
  DossierRecord,
  InterventionExperimentRecord,
  InvitationRecord,
  MemberRecord,
  ProjectRecord,
  ProjectStatus,
  ReportRecord,
  ScenarioRecord,
  SimulationRunRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from '../firebase/types';
import { runCloudSimulation } from '../simulation/cloud';
import {
  buildFullScenarioConfig,
  createDossier as fsCreateDossier,
  createInvitation as fsCreateInvitation,
  createProject as fsCreateProject,
  createReportLog as fsCreateReportLog,
  createWorkspace as fsCreateWorkspace,
  deleteDossier as fsDeleteDossier,
  deleteExperiment as fsDeleteExperiment,
  deleteProject as fsDeleteProject,
  deleteReportLog as fsDeleteReportLog,
  deleteScenario as fsDeleteScenario,
  deleteSimulationRun as fsDeleteSimulationRun,
  deleteWorkspace as fsDeleteWorkspace,
  listActivityLogs as fsListActivityLogs,
  listDossiers as fsListDossiers,
  listExperiments as fsListExperiments,
  listMembers as fsListMembers,
  listMyInvitations as fsListMyInvitations,
  listProjects as fsListProjects,
  listReports as fsListReports,
  listScenarios as fsListScenarios,
  listSimulationRuns as fsListSimulationRuns,
  listUserWorkspaces as fsListUserWorkspaces,
  removeMember as fsRemoveMember,
  respondToInvitation as fsRespondToInvitation,
  saveExperiment as fsSaveExperiment,
  saveScenario as fsSaveScenario,
  saveSimulationRun as fsSaveSimulationRun,
  updateDossier as fsUpdateDossier,
  updateMemberRole as fsUpdateMemberRole,
  updateProject as fsUpdateProject,
  updateScenario as fsUpdateScenario,
  updateWorkspace as fsUpdateWorkspace,
} from '../firebase/services';
import {
  DEMO_DEFAULT_WS_ID,
  DEMO_USER_ID,
  DemoDatabaseState,
  computeDemoRunSummary,
  isDemoModeActive,
  loadDemoState,
  makeDemoId,
  resetDemoState,
  saveDemoState,
  setDemoModeActive,
} from '../services/demoStore';
import { formatReadableError, isFileProtocol } from '../firebase/config';
import { useAuth } from './AuthContext';
import { SCENARIOS } from '../data/scenarios';
import {
  DEFAULT_INTERVENTIONS,
  runSimulation,
} from '../simulation/engine';
import {
  InterventionState,
  ManeuverMode,
  SimulationOutput,
  SimulationParams,
} from '../simulation/types';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

const ACTIVE_WS_KEY = 'mm_active_workspace_id';
const ACTIVE_PRJ_KEY = 'mm_active_project_id';

interface WorkspaceContextValue {
  isDemo: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  resetDemoData: () => void;

  workspaces: { workspace: WorkspaceRecord; role: WorkspaceRole }[];
  activeWorkspace: WorkspaceRecord | null;
  activeRole: WorkspaceRole;
  selectWorkspace: (workspaceId: string) => void;
  activeProjectId: string;
  setActiveProjectId: (id: string) => void;

  projects: ProjectRecord[];
  scenarios: ScenarioRecord[];
  runs: SimulationRunRecord[];
  experiments: InterventionExperimentRecord[];
  dossiers: DossierRecord[];
  reports: ReportRecord[];
  activity: ActivityLogRecord[];
  members: MemberRecord[];
  invitations: InvitationRecord[];

  loading: boolean;
  error: string | null;
  clearError: () => void;
  refreshAll: () => Promise<void>;

  // Live shared physics session (so Scenarios / History / Interventions / Simulation stay coupled)
  simParams: SimulationParams;
  setSimParams: React.Dispatch<React.SetStateAction<SimulationParams>>;
  simMode: ManeuverMode;
  setSimMode: (m: ManeuverMode) => void;
  activeScenarioMeta: { id?: string; name: string; projectId?: string } | null;
  setActiveScenarioMeta: (m: { id?: string; name: string; projectId?: string } | null) => void;
  interventions: InterventionState;
  setInterventions: React.Dispatch<React.SetStateAction<InterventionState>>;
  loadScenarioIntoSim: (scn: ScenarioRecord) => void;
  loadRunIntoSim: (run: SimulationRunRecord) => void;

  // Global search & notifications
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Toasts & confirmations
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, kind?: ToastMessage['kind']) => void;
  confirmState: ConfirmDialogState | null;
  requestConfirm: (state: ConfirmDialogState) => void;
  closeConfirm: () => void;

  // CRUD actions
  createWorkspace: (input: {
    name: string;
    description?: string;
    category?: string;
    icon?: string;
    visibility: 'private' | 'shared';
  }) => Promise<WorkspaceRecord | null>;
  updateWorkspace: (
    workspaceId: string,
    updates: Partial<Pick<WorkspaceRecord, 'name' | 'description' | 'category' | 'icon' | 'visibility' | 'archived'>>
  ) => Promise<void>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;

  createProject: (input: {
    title: string;
    description?: string;
    location?: string;
    category?: string;
    status?: ProjectStatus;
  }) => Promise<ProjectRecord | null>;
  updateProject: (
    projectId: string,
    updates: Partial<Pick<ProjectRecord, 'title' | 'description' | 'location' | 'category' | 'status'>>
  ) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;

  createScenario: (input: {
    name: string;
    description?: string;
    projectId?: string;
    params: SimulationParams;
  }) => Promise<ScenarioRecord | null>;
  updateScenario: (
    scenarioId: string,
    updates: { name?: string; description?: string; projectId?: string; params?: SimulationParams }
  ) => Promise<void>;
  deleteScenario: (scenarioId: string) => Promise<void>;

  recordSimulationRun: (input: {
    name: string;
    projectId?: string;
    scenarioId?: string;
    manoeuvreType: ManeuverMode;
    params: SimulationParams;
    output?: SimulationOutput;
    assumptions?: string;
  }) => Promise<SimulationRunRecord | null>;
  deleteSimulationRun: (runId: string) => Promise<void>;

  saveInterventionExperiment: (input: {
    name: string;
    projectId?: string;
    baselineParams: SimulationParams;
    modifiedParams: SimulationParams;
    toggles: InterventionState;
    baselineOut: SimulationOutput;
    modifiedOut: SimulationOutput;
    assumptions?: string;
  }) => Promise<InterventionExperimentRecord | null>;
  deleteExperiment: (expId: string) => Promise<void>;

  createDossier: (
    input: Omit<DossierRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>
  ) => Promise<DossierRecord | null>;
  updateDossier: (
    dossierId: string,
    updates: Partial<Omit<DossierRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  deleteDossier: (dossierId: string) => Promise<void>;

  logReport: (
    input: Omit<ReportRecord, 'id' | 'workspaceId' | 'createdBy' | 'createdAt'>
  ) => Promise<ReportRecord | null>;
  deleteReport: (reportId: string) => Promise<void>;

  inviteMember: (email: string, role: 'editor' | 'viewer') => Promise<void>;
  updateMemberRole: (memberId: string, role: WorkspaceRole) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  respondInvitation: (inv: InvitationRecord, accept: boolean) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const [isDemo, setIsDemo] = useState<boolean>(() =>
    isFileProtocol() ? true : isDemoModeActive()
  );
  const [demoDb, setDemoDb] = useState<DemoDatabaseState>(() => loadDemoState());

  const [fsWorkspaces, setFsWorkspaces] = useState<{ workspace: WorkspaceRecord; role: WorkspaceRole }[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_WS_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeProjectId, setActiveProjectIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_PRJ_KEY) || '';
    } catch {
      return '';
    }
  });

  const [fsProjects, setFsProjects] = useState<ProjectRecord[]>([]);
  const [fsScenarios, setFsScenarios] = useState<ScenarioRecord[]>([]);
  const [fsRuns, setFsRuns] = useState<SimulationRunRecord[]>([]);
  const [fsExperiments, setFsExperiments] = useState<InterventionExperimentRecord[]>([]);
  const [fsDossiers, setFsDossiers] = useState<DossierRecord[]>([]);
  const [fsReports, setFsReports] = useState<ReportRecord[]>([]);
  const [fsActivity, setFsActivity] = useState<ActivityLogRecord[]>([]);
  const [fsMembers, setFsMembers] = useState<MemberRecord[]>([]);
  const [fsInvitations, setFsInvitations] = useState<InvitationRecord[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Shared live simulation parameters across landing & workspace
  const [simParams, setSimParams] = useState<SimulationParams>(() => {
    try {
      const draft = localStorage.getItem('mm_scenario_draft');
      if (draft) return JSON.parse(draft) as SimulationParams;
    } catch {
      // ignore
    }
    return { ...SCENARIOS[0].params };
  });
  const [simMode, setSimMode] = useState<ManeuverMode>(SCENARIOS[0].defaultMode);
  const [activeScenarioMeta, setActiveScenarioMeta] = useState<{
    id?: string;
    name: string;
    projectId?: string;
  } | null>({ name: SCENARIOS[0].title });
  const [interventions, setInterventions] = useState<InterventionState>({
    ...DEFAULT_INTERVENTIONS,
  });

  // Debounce save active simulation draft
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem('mm_scenario_draft', JSON.stringify(simParams));
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearTimeout(id);
  }, [simParams]);

  // Toast & confirmation UI states
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);

  const notify = useCallback((text: string, kind: ToastMessage['kind'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestConfirm = useCallback((state: ConfirmDialogState) => {
    setConfirmState(state);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const setActiveProjectId = useCallback((id: string) => {
    setActiveProjectIdState(id);
    try {
      if (id) localStorage.setItem(ACTIVE_PRJ_KEY, id);
      else localStorage.removeItem(ACTIVE_PRJ_KEY);
    } catch {
      // ignore
    }
  }, []);

  const selectWorkspace = useCallback((wsId: string) => {
    setActiveWorkspaceId(wsId);
    setActiveProjectId('');
    try {
      localStorage.setItem(ACTIVE_WS_KEY, wsId);
    } catch {
      // ignore
    }
  }, [setActiveProjectId]);

  const enterDemoMode = useCallback(() => {
    const loaded = loadDemoState();
    setDemoDb(loaded);
    setDemoModeActive(true);
    setIsDemo(true);
    const targetId = loaded.workspaces.find((w) => w.id === DEMO_DEFAULT_WS_ID)?.id || loaded.workspaces[0]?.id || '';
    setActiveWorkspaceId(targetId);
    setActiveProjectId('');
    try {
      localStorage.setItem(ACTIVE_WS_KEY, targetId);
    } catch {
      // ignore
    }
    setError(null);
    notify('Entered Demo Mode — Campus Road Safety Study loaded.', 'info');
  }, [notify, setActiveProjectId]);

  const exitDemoMode = useCallback(() => {
    setDemoModeActive(false);
    setIsDemo(false);
    setActiveWorkspaceId('');
    setActiveProjectId('');
    try {
      localStorage.removeItem(ACTIVE_WS_KEY);
    } catch {
      // ignore
    }
  }, [setActiveProjectId]);

  const resetDemoData = useCallback(() => {
    const fresh = resetDemoState();
    setDemoDb(fresh);
    setActiveWorkspaceId(DEMO_DEFAULT_WS_ID);
    setActiveProjectId('');
    notify('Demo workspace reset to initial Campus Road Safety Study data.', 'info');
  }, [notify, setActiveProjectId]);

  // If user logs in while not explicitly exploring demo, auto-exit demo only on explicit sign-in or let user choose
  // We keep isDemo controlled cleanly; active workspaces come from demoDb or Firestore
  const workspaces = useMemo(() => {
    if (isDemo) {
      return demoDb.workspaces.map((w) => ({
        workspace: {
          ...w,
          projectCount: demoDb.projects.filter((p) => p.workspaceId === w.id).length,
          scenarioCount: demoDb.scenarios.filter((s) => s.workspaceId === w.id).length,
          runCount: demoDb.runs.filter((r) => r.workspaceId === w.id).length,
        },
        role: 'owner' as WorkspaceRole,
      }));
    }
    return fsWorkspaces;
  }, [isDemo, demoDb, fsWorkspaces]);

  const activeEntry = useMemo(() => {
    if (workspaces.length === 0) return null;
    return (
      workspaces.find((item) => item.workspace.id === activeWorkspaceId) ||
      workspaces[0]
    );
  }, [workspaces, activeWorkspaceId]);

  const activeWorkspace = activeEntry?.workspace || null;
  const activeRole: WorkspaceRole = activeEntry?.role || 'viewer';

  const commitDemo = useCallback((updater: (prev: DemoDatabaseState) => DemoDatabaseState) => {
    setDemoDb((prev) => {
      const next = updater(prev);
      saveDemoState(next);
      return next;
    });
  }, []);

  const addDemoActivity = useCallback(
    (wsId: string, action: string, target?: string) => {
      commitDemo((prev) => ({
        ...prev,
        activity: [
          {
            id: makeDemoId('act'),
            workspaceId: wsId,
            userId: DEMO_USER_ID,
            userName: 'Demo Engineer',
            action,
            target,
            timestamp: new Date().toISOString(),
          },
          ...prev.activity,
        ].slice(0, 40),
      }));
    },
    [commitDemo]
  );

  // Load Firestore workspaces when authenticated and not in Demo Mode
  const loadFirestoreWorkspaces = useCallback(async () => {
    if (isFileProtocol() || !user || isDemo) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fsListUserWorkspaces(user.uid);
      setFsWorkspaces(list);
      if (list.length > 0 && !list.some((x) => x.workspace.id === activeWorkspaceId)) {
        const firstId = list[0].workspace.id;
        setActiveWorkspaceId(firstId);
        try {
          localStorage.setItem(ACTIVE_WS_KEY, firstId);
        } catch {
          // ignore
        }
      }
      if (user.email && user.emailVerified) {
        const invs = await fsListMyInvitations(user.email).catch(() => []);
        setFsInvitations(invs);
      } else {
        setFsInvitations([]);
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
  }, [user, isDemo, activeWorkspaceId]);

  const loadWorkspaceDetails = useCallback(
    async (wsId: string) => {
      if (isFileProtocol() || !user || isDemo || !wsId) return;
      setLoading(true);
      setError(null);
      try {
        const [p, s, r, ex, d, rep, act, m] = await Promise.all([
          fsListProjects(wsId).catch(() => []),
          fsListScenarios(wsId).catch(() => []),
          fsListSimulationRuns(wsId).catch(() => []),
          fsListExperiments(wsId).catch(() => []),
          fsListDossiers(wsId).catch(() => []),
          fsListReports(wsId).catch(() => []),
          fsListActivityLogs(wsId).catch(() => []),
          fsListMembers(wsId).catch(() => []),
        ]);
        setFsProjects(p);
        setFsScenarios(s);
        setFsRuns(r);
        setFsExperiments(ex);
        setFsDossiers(d);
        setFsReports(rep);
        setFsActivity(act);
        setFsMembers(m);
      } catch (err) {
        setError(formatReadableError(err));
      } finally {
        setLoading(false);
      }
    },
    [user, isDemo]
  );

  useEffect(() => {
    if (!authReady) return;
    if (!isDemo && user) {
      loadFirestoreWorkspaces();
    }
    if (!isDemo && !user) {
      setFsWorkspaces([]);
      setFsProjects([]);
      setFsScenarios([]);
      setFsRuns([]);
      setFsExperiments([]);
      setFsDossiers([]);
      setFsReports([]);
      setFsActivity([]);
      setFsMembers([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, isDemo]);

  useEffect(() => {
    if (!isDemo && user && activeWorkspace?.id) {
      loadWorkspaceDetails(activeWorkspace.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, user?.uid, activeWorkspace?.id]);

  const refreshAll = useCallback(async () => {
    if (isDemo) {
      setDemoDb(loadDemoState());
      return;
    }
    await loadFirestoreWorkspaces();
    if (activeWorkspace?.id) {
      await loadWorkspaceDetails(activeWorkspace.id);
    }
  }, [isDemo, loadFirestoreWorkspaces, loadWorkspaceDetails, activeWorkspace?.id]);

  // Scoped records for active workspace
  const projects = useMemo(
    () =>
      isDemo
        ? demoDb.projects.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsProjects,
    [isDemo, demoDb.projects, activeWorkspace?.id, fsProjects]
  );
  const scenarios = useMemo(
    () =>
      isDemo
        ? demoDb.scenarios.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsScenarios,
    [isDemo, demoDb.scenarios, activeWorkspace?.id, fsScenarios]
  );
  const runs = useMemo(
    () =>
      isDemo
        ? demoDb.runs.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsRuns,
    [isDemo, demoDb.runs, activeWorkspace?.id, fsRuns]
  );
  const experiments = useMemo(
    () =>
      isDemo
        ? demoDb.experiments.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsExperiments,
    [isDemo, demoDb.experiments, activeWorkspace?.id, fsExperiments]
  );
  const dossiers = useMemo(
    () =>
      isDemo
        ? demoDb.dossiers.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsDossiers,
    [isDemo, demoDb.dossiers, activeWorkspace?.id, fsDossiers]
  );
  const reports = useMemo(
    () =>
      isDemo
        ? demoDb.reports.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsReports,
    [isDemo, demoDb.reports, activeWorkspace?.id, fsReports]
  );
  const activity = useMemo(
    () =>
      isDemo
        ? demoDb.activity.filter((x) => x.workspaceId === activeWorkspace?.id)
        : fsActivity,
    [isDemo, demoDb.activity, activeWorkspace?.id, fsActivity]
  );
  const members = useMemo(
    () =>
      isDemo
        ? [
            {
              id: DEMO_USER_ID,
              userId: DEMO_USER_ID,
              displayName: 'Demo Engineer',
              email: 'local-demo@maneuvermargin.app',
              role: 'owner' as WorkspaceRole,
              status: 'active' as const,
              joinedAt: activeWorkspace?.createdAt,
            },
          ]
        : fsMembers,
    [isDemo, activeWorkspace?.createdAt, fsMembers]
  );
  const invitations = isDemo ? [] : fsInvitations;

  const loadScenarioIntoSim = useCallback(
    (scn: ScenarioRecord) => {
      setSimParams({ ...scn.configuration.params });
      setActiveScenarioMeta({
        id: scn.id,
        name: scn.name,
        projectId: scn.projectId,
      });
      setInterventions({ ...DEFAULT_INTERVENTIONS });
      notify(`Loaded scenario "${scn.name}".`, 'info');
    },
    [notify]
  );

  const loadRunIntoSim = useCallback(
    (run: SimulationRunRecord) => {
      setSimParams({ ...run.inputParameters });
      setSimMode(run.manoeuvreType);
      setActiveScenarioMeta({
        id: run.scenarioId,
        name: run.name,
        projectId: run.projectId,
      });
      notify(`Reopened simulation parameters from "${run.name}".`, 'info');
    },
    [notify]
  );

  // -------- CRUD IMPLEMENTATIONS --------

  const createWorkspaceAction: WorkspaceContextValue['createWorkspace'] = async (input) => {
    setError(null);
    if (isDemo) {
      const ws: WorkspaceRecord = {
        id: makeDemoId('ws'),
        name: input.name.trim(),
        description: input.description?.trim() || '',
        category: input.category || 'Urban Road Safety',
        icon: input.icon || 'road',
        visibility: input.visibility,
        archived: false,
        ownerId: DEMO_USER_ID,
        ownerName: 'Demo Engineer',
        projectCount: 0,
        scenarioCount: 0,
        runCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({ ...prev, workspaces: [ws, ...prev.workspaces] }));
      addDemoActivity(ws.id, 'Workspace created (Demo)', ws.name);
      selectWorkspace(ws.id);
      notify(`Workspace "${ws.name}" created in Demo Mode.`);
      return ws;
    }
    try {
      const ws = await fsCreateWorkspace(input);
      await loadFirestoreWorkspaces();
      selectWorkspace(ws.id);
      notify(`Workspace "${ws.name}" created.`);
      return ws;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const updateWorkspaceAction: WorkspaceContextValue['updateWorkspace'] = async (workspaceId, updates) => {
    setError(null);
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        workspaces: prev.workspaces.map((w) =>
          w.id === workspaceId
            ? { ...w, ...updates, updatedAt: new Date().toISOString() }
            : w
        ),
      }));
      addDemoActivity(workspaceId, 'Workspace updated (Demo)', updates.name);
      notify('Workspace updated.');
      return;
    }
    try {
      await fsUpdateWorkspace(workspaceId, updates);
      await loadFirestoreWorkspaces();
      notify('Workspace updated.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const deleteWorkspaceAction: WorkspaceContextValue['deleteWorkspace'] = async (workspaceId) => {
    setError(null);
    if (isDemo) {
      commitDemo((prev) => {
        const remaining = prev.workspaces.filter((w) => w.id !== workspaceId);
        return {
          ...prev,
          workspaces: remaining,
          projects: prev.projects.filter((p) => p.workspaceId !== workspaceId),
          scenarios: prev.scenarios.filter((s) => s.workspaceId !== workspaceId),
          runs: prev.runs.filter((r) => r.workspaceId !== workspaceId),
          experiments: prev.experiments.filter((e) => e.workspaceId !== workspaceId),
          dossiers: prev.dossiers.filter((d) => d.workspaceId !== workspaceId),
          reports: prev.reports.filter((r) => r.workspaceId !== workspaceId),
          activity: prev.activity.filter((a) => a.workspaceId !== workspaceId),
        };
      });
      notify('Workspace deleted from Demo Mode.');
      return;
    }
    try {
      await fsDeleteWorkspace(workspaceId);
      await loadFirestoreWorkspaces();
      notify('Workspace deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const createProjectAction: WorkspaceContextValue['createProject'] = async (input) => {
    if (!activeWorkspace) return null;
    setError(null);
    if (isDemo) {
      const p: ProjectRecord = {
        id: makeDemoId('prj'),
        workspaceId: activeWorkspace.id,
        title: input.title.trim(),
        description: input.description?.trim() || '',
        location: input.location?.trim() || '',
        category: input.category || 'Intersection Safety',
        status: input.status || 'planning',
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({
        ...prev,
        projects: [p, ...prev.projects],
        workspaces: prev.workspaces.map((w) =>
          w.id === activeWorkspace.id ? { ...w, updatedAt: new Date().toISOString() } : w
        ),
      }));
      addDemoActivity(activeWorkspace.id, 'Project created (Demo)', p.title);
      notify(`Project "${p.title}" created.`);
      return p;
    }
    try {
      const p = await fsCreateProject(activeWorkspace.id, input);
      setFsProjects((prev) => [p, ...prev]);
      notify(`Project "${p.title}" created.`);
      return p;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const updateProjectAction: WorkspaceContextValue['updateProject'] = async (projectId, updates) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId ? { ...p, ...updates, updatedAt: new Date().toISOString() } : p
        ),
      }));
      addDemoActivity(activeWorkspace.id, 'Project updated (Demo)', updates.title || projectId);
      notify('Project updated.');
      return;
    }
    try {
      await fsUpdateProject(activeWorkspace.id, projectId, updates);
      setFsProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, ...updates } : p))
      );
      notify('Project updated.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const deleteProjectAction: WorkspaceContextValue['deleteProject'] = async (projectId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
      }));
      addDemoActivity(activeWorkspace.id, 'Project deleted (Demo)', projectId);
      if (activeProjectId === projectId) setActiveProjectId('');
      notify('Project deleted.');
      return;
    }
    try {
      await fsDeleteProject(activeWorkspace.id, projectId);
      setFsProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProjectId === projectId) setActiveProjectId('');
      notify('Project deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const createScenarioAction: WorkspaceContextValue['createScenario'] = async (input) => {
    if (!activeWorkspace) return null;
    const config = buildFullScenarioConfig(input.params);
    if (isDemo) {
      const scn: ScenarioRecord = {
        id: makeDemoId('scn'),
        workspaceId: activeWorkspace.id,
        projectId: input.projectId || undefined,
        name: input.name.trim(),
        description: input.description?.trim() || '',
        configuration: config,
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({
        ...prev,
        scenarios: [scn, ...prev.scenarios],
        workspaces: prev.workspaces.map((w) =>
          w.id === activeWorkspace.id ? { ...w, updatedAt: new Date().toISOString() } : w
        ),
      }));
      addDemoActivity(activeWorkspace.id, 'Scenario saved (Demo)', scn.name);
      notify(`Scenario "${scn.name}" saved.`);
      return scn;
    }
    try {
      const scn = await fsSaveScenario(activeWorkspace.id, {
        name: input.name,
        description: input.description,
        projectId: input.projectId,
        configuration: config,
      });
      setFsScenarios((prev) => [scn, ...prev]);
      notify(`Scenario "${scn.name}" saved.`);
      return scn;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const updateScenarioAction: WorkspaceContextValue['updateScenario'] = async (scenarioId, updates) => {
    if (!activeWorkspace) return;
    const configuration = updates.params ? buildFullScenarioConfig(updates.params) : undefined;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        scenarios: prev.scenarios.map((s) =>
          s.id === scenarioId
            ? {
                ...s,
                ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
                ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
                ...(updates.projectId !== undefined ? { projectId: updates.projectId || undefined } : {}),
                ...(configuration ? { configuration } : {}),
                updatedAt: new Date().toISOString(),
              }
            : s
        ),
      }));
      addDemoActivity(activeWorkspace.id, 'Scenario updated (Demo)', updates.name || scenarioId);
      notify('Scenario updated.');
      return;
    }
    try {
      await fsUpdateScenario(activeWorkspace.id, scenarioId, {
        name: updates.name,
        description: updates.description,
        projectId: updates.projectId,
        configuration,
      });
      setFsScenarios((prev) =>
        prev.map((s) =>
          s.id === scenarioId
            ? {
                ...s,
                ...(updates.name !== undefined ? { name: updates.name } : {}),
                ...(updates.description !== undefined ? { description: updates.description } : {}),
                ...(updates.projectId !== undefined ? { projectId: updates.projectId } : {}),
                ...(configuration ? { configuration } : {}),
              }
            : s
        )
      );
      notify('Scenario updated.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const deleteScenarioAction: WorkspaceContextValue['deleteScenario'] = async (scenarioId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        scenarios: prev.scenarios.filter((s) => s.id !== scenarioId),
      }));
      addDemoActivity(activeWorkspace.id, 'Scenario deleted (Demo)', scenarioId);
      notify('Scenario deleted.');
      return;
    }
    try {
      await fsDeleteScenario(activeWorkspace.id, scenarioId);
      setFsScenarios((prev) => prev.filter((s) => s.id !== scenarioId));
      notify('Scenario deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const recordSimulationRunAction: WorkspaceContextValue['recordSimulationRun'] = async (input) => {
    if (!activeWorkspace) return null;
    let output = input.output || runSimulation(input.params);
    if (isDemo) {
      // When the Render API URL is configured, demo runs also execute on the server.
      if (import.meta.env.VITE_PHYSICS_API_URL) {
        const cloudResult = await runCloudSimulation(activeWorkspace.id, input.params);
        output = cloudResult.output;
      }
      const run: SimulationRunRecord = {
        id: makeDemoId('run'),
        workspaceId: activeWorkspace.id,
        projectId: input.projectId || undefined,
        scenarioId: input.scenarioId || undefined,
        name: input.name.trim(),
        manoeuvreType: input.manoeuvreType,
        inputParameters: { ...input.params },
        results: computeDemoRunSummary(input.manoeuvreType, output),
        assumptions:
          input.assumptions ||
          '2D planar point-mass with friction-circle coupling and two-wheeler 0.78μg lateral roll cap.',
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({
        ...prev,
        runs: [run, ...prev.runs],
        workspaces: prev.workspaces.map((w) =>
          w.id === activeWorkspace.id ? { ...w, updatedAt: new Date().toISOString() } : w
        ),
      }));
      addDemoActivity(activeWorkspace.id, 'Simulation run saved (Demo)', run.name);
      notify(`Simulation run "${run.name}" recorded.`);
      return run;
    }
    try {
      // Cloud workspaces execute the model through the Render physics API before persistence.
      const cloudResult = await runCloudSimulation(activeWorkspace.id, input.params);
      const run = await fsSaveSimulationRun(activeWorkspace.id, {
        name: input.name,
        projectId: input.projectId,
        scenarioId: input.scenarioId,
        manoeuvreType: input.manoeuvreType,
        params: input.params,
        output: cloudResult.output,
        assumptions: `${input.assumptions || 'Server-side deterministic physics simulation.'} Model ${cloudResult.modelVersion}; execution ${cloudResult.executionId}; ${cloudResult.executionMs} ms.`,
      });
      setFsRuns((prev) => [run, ...prev]);
      notify(`Simulation run "${run.name}" saved.`);
      return run;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const deleteSimulationRunAction: WorkspaceContextValue['deleteSimulationRun'] = async (runId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({ ...prev, runs: prev.runs.filter((r) => r.id !== runId) }));
      notify('Simulation run deleted.');
      return;
    }
    try {
      await fsDeleteSimulationRun(activeWorkspace.id, runId);
      setFsRuns((prev) => prev.filter((r) => r.id !== runId));
      notify('Simulation run deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const saveInterventionExperimentAction: WorkspaceContextValue['saveInterventionExperiment'] = async (input) => {
    if (!activeWorkspace) return null;
    if (isDemo) {
      const exp: InterventionExperimentRecord = {
        id: makeDemoId('exp'),
        workspaceId: activeWorkspace.id,
        projectId: input.projectId || undefined,
        name: input.name.trim(),
        baseline: { ...input.baselineParams },
        intervention: {
          params: { ...input.modifiedParams },
          toggles: { ...input.toggles },
        },
        comparisonResults: {
          baselineStopDistM: Number(input.baselineOut.requiredStopDistM.toFixed(1)),
          modifiedStopDistM: Number(input.modifiedOut.requiredStopDistM.toFixed(1)),
          baselineSightDistM: Number(input.baselineOut.sightline.sightDistanceM.toFixed(1)),
          modifiedSightDistM: Number(input.modifiedOut.sightline.sightDistanceM.toFixed(1)),
          baselineMarginM: Number(input.baselineOut.maneuverMarginM.toFixed(1)),
          modifiedMarginM: Number(input.modifiedOut.maneuverMarginM.toFixed(1)),
          baselineFeasiblePct: input.baselineOut.monteCarlo.feasibleRate,
          modifiedFeasiblePct: input.modifiedOut.monteCarlo.feasibleRate,
          baselineClearanceM: Number(input.baselineOut.combined.minClearanceM.toFixed(2)),
          modifiedClearanceM: Number(input.modifiedOut.combined.minClearanceM.toFixed(2)),
        },
        assumptions:
          input.assumptions ||
          'Identical pedestrian trajectory and rider baseline; geometric interventions applied instantaneously.',
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({ ...prev, experiments: [exp, ...prev.experiments] }));
      addDemoActivity(activeWorkspace.id, 'Intervention study saved (Demo)', exp.name);
      notify(`Intervention study "${exp.name}" saved.`);
      return exp;
    }
    try {
      const exp = await fsSaveExperiment(activeWorkspace.id, input);
      setFsExperiments((prev) => [exp, ...prev]);
      notify(`Intervention study "${exp.name}" saved.`);
      return exp;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const deleteExperimentAction: WorkspaceContextValue['deleteExperiment'] = async (expId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        experiments: prev.experiments.filter((e) => e.id !== expId),
      }));
      notify('Intervention study deleted.');
      return;
    }
    try {
      await fsDeleteExperiment(activeWorkspace.id, expId);
      setFsExperiments((prev) => prev.filter((e) => e.id !== expId));
      notify('Intervention study deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const createDossierAction: WorkspaceContextValue['createDossier'] = async (input) => {
    if (!activeWorkspace) return null;
    if (isDemo) {
      const d: DossierRecord = {
        ...input,
        id: makeDemoId('dos'),
        workspaceId: activeWorkspace.id,
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({ ...prev, dossiers: [d, ...prev.dossiers] }));
      addDemoActivity(activeWorkspace.id, 'Dossier created (Demo)', d.title);
      notify(`Dossier "${d.title}" created.`);
      return d;
    }
    try {
      const d = await fsCreateDossier(activeWorkspace.id, input);
      setFsDossiers((prev) => [d, ...prev]);
      notify(`Dossier "${d.title}" created.`);
      return d;
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
      return null;
    }
  };

  const updateDossierAction: WorkspaceContextValue['updateDossier'] = async (dossierId, updates) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        dossiers: prev.dossiers.map((d) =>
          d.id === dossierId ? { ...d, ...updates, updatedAt: new Date().toISOString() } : d
        ),
      }));
      notify('Dossier updated.');
      return;
    }
    try {
      await fsUpdateDossier(activeWorkspace.id, dossierId, updates);
      setFsDossiers((prev) =>
        prev.map((d) => (d.id === dossierId ? { ...d, ...updates } : d))
      );
      notify('Dossier updated.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const deleteDossierAction: WorkspaceContextValue['deleteDossier'] = async (dossierId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        dossiers: prev.dossiers.filter((d) => d.id !== dossierId),
      }));
      notify('Dossier deleted.');
      return;
    }
    try {
      await fsDeleteDossier(activeWorkspace.id, dossierId);
      setFsDossiers((prev) => prev.filter((d) => d.id !== dossierId));
      notify('Dossier deleted.');
    } catch (err) {
      const msg = formatReadableError(err);
      setError(msg);
      notify(msg, 'error');
    }
  };

  const logReportAction: WorkspaceContextValue['logReport'] = async (input) => {
    if (!activeWorkspace) return null;
    if (isDemo) {
      const r: ReportRecord = {
        ...input,
        id: makeDemoId('rpt'),
        workspaceId: activeWorkspace.id,
        createdBy: DEMO_USER_ID,
        createdAt: new Date().toISOString(),
      };
      commitDemo((prev) => ({ ...prev, reports: [r, ...prev.reports] }));
      addDemoActivity(activeWorkspace.id, `Report exported (${r.format.toUpperCase()})`, r.title);
      notify(`Exported ${r.format.toUpperCase()} report.`);
      return r;
    }
    try {
      const r = await fsCreateReportLog(activeWorkspace.id, input);
      setFsReports((prev) => [r, ...prev]);
      notify(`Exported ${r.format.toUpperCase()} report.`);
      return r;
    } catch (err) {
      const msg = formatReadableError(err);
      notify(msg, 'error');
      return null;
    }
  };

  const deleteReportAction: WorkspaceContextValue['deleteReport'] = async (reportId) => {
    if (!activeWorkspace) return;
    if (isDemo) {
      commitDemo((prev) => ({
        ...prev,
        reports: prev.reports.filter((r) => r.id !== reportId),
      }));
      notify('Report entry removed.');
      return;
    }
    try {
      await fsDeleteReportLog(activeWorkspace.id, reportId);
      setFsReports((prev) => prev.filter((r) => r.id !== reportId));
      notify('Report entry removed.');
    } catch (err) {
      notify(formatReadableError(err), 'error');
    }
  };

  const inviteMemberAction = async (email: string, role: 'editor' | 'viewer') => {
    if (isDemo || !activeWorkspace) {
      notify('Inviting team members requires a signed-in Firestore workspace.', 'info');
      return;
    }
    try {
      await fsCreateInvitation(activeWorkspace, email, role);
      notify(`Invitation sent to ${email}.`);
    } catch (err) {
      notify(formatReadableError(err), 'error');
    }
  };

  const updateMemberRoleAction = async (memberId: string, role: WorkspaceRole) => {
    if (isDemo || !activeWorkspace) return;
    try {
      await fsUpdateMemberRole(activeWorkspace.id, memberId, role);
      setFsMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
      notify('Member role updated.');
    } catch (err) {
      notify(formatReadableError(err), 'error');
    }
  };

  const removeMemberAction = async (memberId: string) => {
    if (isDemo || !activeWorkspace) return;
    try {
      await fsRemoveMember(activeWorkspace.id, memberId);
      setFsMembers((prev) => prev.filter((m) => m.id !== memberId));
      notify('Member removed.');
    } catch (err) {
      notify(formatReadableError(err), 'error');
    }
  };

  const respondInvitationAction = async (inv: InvitationRecord, accept: boolean) => {
    try {
      await fsRespondToInvitation(inv, accept);
      await loadFirestoreWorkspaces();
      notify(accept ? `Joined "${inv.workspaceName}".` : 'Invitation declined.');
    } catch (err) {
      notify(formatReadableError(err), 'error');
    }
  };

  return (
    <WorkspaceContext.Provider
      value={{
        isDemo,
        enterDemoMode,
        exitDemoMode,
        resetDemoData,
        workspaces,
        activeWorkspace,
        activeRole,
        selectWorkspace,
        activeProjectId,
        setActiveProjectId,
        projects,
        scenarios,
        runs,
        experiments,
        dossiers,
        reports,
        activity,
        members,
        invitations,
        loading,
        error,
        clearError: () => setError(null),
        refreshAll,
        simParams,
        setSimParams,
        simMode,
        setSimMode,
        activeScenarioMeta,
        setActiveScenarioMeta,
        interventions,
        setInterventions,
        loadScenarioIntoSim,
        loadRunIntoSim,
        searchQuery,
        setSearchQuery,
        toasts,
        dismissToast,
        notify,
        confirmState,
        requestConfirm,
        closeConfirm,
        createWorkspace: createWorkspaceAction,
        updateWorkspace: updateWorkspaceAction,
        deleteWorkspace: deleteWorkspaceAction,
        createProject: createProjectAction,
        updateProject: updateProjectAction,
        deleteProject: deleteProjectAction,
        createScenario: createScenarioAction,
        updateScenario: updateScenarioAction,
        deleteScenario: deleteScenarioAction,
        recordSimulationRun: recordSimulationRunAction,
        deleteSimulationRun: deleteSimulationRunAction,
        saveInterventionExperiment: saveInterventionExperimentAction,
        deleteExperiment: deleteExperimentAction,
        createDossier: createDossierAction,
        updateDossier: updateDossierAction,
        deleteDossier: deleteDossierAction,
        logReport: logReportAction,
        deleteReport: deleteReportAction,
        inviteMember: inviteMemberAction,
        updateMemberRole: updateMemberRoleAction,
        removeMember: removeMemberAction,
        respondInvitation: respondInvitationAction,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
