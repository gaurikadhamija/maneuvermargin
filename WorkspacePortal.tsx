import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Plus,
  FolderKanban,
  FileCode2,
  History,
  Share2,
  FileText,
  Settings,
  LayoutDashboard,
  LogOut,
  Check,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  InvitationRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from '../firebase/types';
import {
  createWorkspace,
  deleteWorkspace,
  formatTimestamp,
  listMyInvitations,
  listUserWorkspaces,
  respondToInvitation,
} from '../firebase/services';
import { formatReadableError } from '../firebase/config';
import {
  WorkspaceDetailView,
  WorkspaceSubTab,
} from './portal/WorkspaceDetailView';
import { InterventionState, ManeuverMode, SimulationOutput, SimulationParams } from '../simulation/types';

type PortalSection =
  | 'workspaces'
  | 'projects'
  | 'scenarios'
  | 'history'
  | 'shared'
  | 'reports'
  | 'settings';

interface WorkspacePortalProps {
  open: boolean;
  onClose: () => void;
  onRequestAuth: (prompt: string) => void;
  currentParams: SimulationParams;
  currentMode: ManeuverMode;
  currentOutput: SimulationOutput;
  baselineOutput: SimulationOutput;
  currentInterventions: InterventionState;
  onLoadScenarioToSim: (params: SimulationParams, mode?: ManeuverMode, scenarioId?: string, projectId?: string) => void;
  onOpenSimChamber: () => void;
  onOpenInterventionLab: () => void;
}

const PORTAL_NAV: { id: PortalSection; label: string; icon: React.ReactNode }[] = [
  { id: 'workspaces', label: 'My Workspaces', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'projects', label: 'My Projects', icon: <FolderKanban className="w-4 h-4" /> },
  { id: 'scenarios', label: 'Saved Scenarios', icon: <FileCode2 className="w-4 h-4" /> },
  { id: 'history', label: 'Simulation History', icon: <History className="w-4 h-4" /> },
  { id: 'shared', label: 'Shared With Me', icon: <Share2 className="w-4 h-4" /> },
  { id: 'reports', label: 'Reports & Exports', icon: <FileText className="w-4 h-4" /> },
  { id: 'settings', label: 'Workspace Settings', icon: <Settings className="w-4 h-4" /> },
];

export function WorkspacePortal({
  open,
  onClose,
  onRequestAuth,
  currentParams,
  currentMode,
  currentOutput,
  baselineOutput,
  currentInterventions,
  onLoadScenarioToSim,
  onOpenSimChamber,
  onOpenInterventionLab,
}: WorkspacePortalProps) {
  const {
    user,
    profile,
    logout,
    updateUserDisplayName,
    changeUserPassword,
    deleteUserAccount,
    resendVerification,
  } = useAuth();

  const [section, setSection] = useState<PortalSection>('workspaces');
  const [workspaces, setWorkspaces] = useState<{ workspace: WorkspaceRecord; role: WorkspaceRole }[]>([]);
  const [selectedWs, setSelectedWs] = useState<{ workspace: WorkspaceRecord; role: WorkspaceRole } | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<WorkspaceSubTab>('overview');
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create workspace modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCat, setNewCat] = useState('Campus Road Safety Study');
  const [newIcon, setNewIcon] = useState('road');
  const [newVis, setNewVis] = useState<'private' | 'shared'>('private');
  const [creating, setCreating] = useState(false);

  // Profile / Settings state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState(false);

  const loadWorkspaces = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listUserWorkspaces(user.uid);
      setWorkspaces(list);
      if (selectedWs) {
        const refreshed = list.find((item) => item.workspace.id === selectedWs.workspace.id);
        setSelectedWs(refreshed || null);
      }
      if (user.email && user.emailVerified) {
        const invs = await listMyInvitations(user.email);
        setInvitations(invs);
      }
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.email, user?.emailVerified]);

  useEffect(() => {
    if (open && user) {
      loadWorkspaces();
      setEditDisplayName(profile?.displayName || user.displayName || '');
    }
  }, [open, user, profile?.displayName, loadWorkspaces]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setError('Workspace name is required.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const ws = await createWorkspace({
        name: newName,
        description: newDesc,
        category: newCat,
        icon: newIcon,
        visibility: newVis,
      });
      setShowCreate(false);
      setNewName('');
      setNewDesc('');
      await loadWorkspaces();
      setSelectedWs({ workspace: ws, role: 'owner' });
      setDetailInitialTab('overview');
    } catch (err) {
      setError(formatReadableError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSectionSelect = (sec: PortalSection) => {
    setSection(sec);
    setError(null);
    setNotice(null);

    if (sec === 'workspaces') {
      setSelectedWs(null);
      return;
    }
    if (sec === 'shared' || sec === 'settings') {
      setSelectedWs(null);
      return;
    }
    // If user clicks Projects / Saved Scenarios / Simulation History / Reports, open the active/first workspace directly on that tab
    const targetTab: WorkspaceSubTab =
      sec === 'projects'
        ? 'projects'
        : sec === 'scenarios'
          ? 'scenarios'
          : sec === 'history'
            ? 'runs'
            : 'reports';
    setDetailInitialTab(targetTab);
    if (!selectedWs && workspaces.length > 0) {
      setSelectedWs(workspaces[0]);
    }
  };

  const initials = (profile?.displayName || user?.displayName || user?.email || 'M')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-40 flex flex-col overflow-hidden"
          style={{
            background:
              'radial-gradient(ellipse at 22% 18%, rgba(69,53,43,0.28) 0%, rgba(16,15,14,0.97) 62%)',
          }}
        >
          {/* Portal Top Bar */}
          <div className="h-16 px-6 md:px-10 border-b border-[#45352B]/70 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <LayoutDashboard className="w-4 h-4 text-[#D99A65] shrink-0" />
              <span className="font-display text-sm font-semibold tracking-[0.14em] text-[#F4E9DD] uppercase whitespace-nowrap">
                ManeuverMargin Portal
              </span>
            </div>

            <div className="flex items-center gap-4">
              {user && (
                <div className="hidden sm:flex items-center gap-2.5 text-xs text-[#EBC19C]">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={profile?.displayName || 'Profile'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-[#45352B]"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#27221E] border border-[#A47753] flex items-center justify-center font-mono-num text-[11px] text-[#F4E9DD]">
                      {initials}
                    </div>
                  )}
                  <span className="max-w-[160px] truncate">
                    {profile?.displayName || user.displayName || user.email}
                  </span>
                </div>
              )}

              <button
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] hover:text-[#F4E9DD] cursor-pointer"
                aria-label="Close workspace portal"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Close</span>
              </button>
            </div>
          </div>

          {/* Unauthenticated Gate */}
          {!user ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="mm-panel-deep max-w-lg w-full p-8 text-center space-y-5">
                <div className="font-display text-xs tracking-[0.18em] text-[#D99A65] uppercase">
                  Engineering Space
                </div>
                <h2 className="font-display text-3xl font-semibold text-[#F4E9DD] leading-tight">
                  Your engineering space.
                </h2>
                <p className="text-sm text-[#EBC19C]/80 leading-relaxed">
                  Every scenario, every simulation, every insight — organised in one place. Sign in
                  with Google or email to create persistent workspaces, save road scenarios, store
                  simulation runs, and collaborate with your team.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => onRequestAuth('Sign in to unlock persistent workspaces, project management, and cloud simulation history.')}
                    className="px-6 py-3 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold tracking-wide hover:bg-[#EBC19C] cursor-pointer"
                  >
                    Sign In or Create Account
                  </button>
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSimChamber();
                    }}
                    className="px-5 py-3 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                  >
                    Continue in Demo Mode
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col lg:flex-row min-h-0">
              {/* Left Portal Navigation */}
              <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-[#45352B]/65 p-4 flex lg:flex-col justify-between gap-4 overflow-x-auto lg:overflow-y-auto shrink-0">
                <nav className="flex lg:flex-col gap-1" aria-label="Workspace portal navigation">
                  {PORTAL_NAV.map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSectionSelect(item.id)}
                        className={`flex items-center gap-2.5 px-3 py-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-[#27221E] text-[#F4E9DD] border-l-0 border border-[#D99A65]/70'
                            : 'text-[#A47753] hover:text-[#F4E9DD] border border-transparent'
                        }`}
                      >
                        <span className={active ? 'text-[#D99A65]' : 'text-[#A47753]'}>{item.icon}</span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="hidden lg:block pt-4 border-t border-[#45352B]/60 space-y-2">
                  <button
                    onClick={async () => {
                      await logout();
                      onClose();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#A47753] hover:text-[#C75D4B] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Log out</span>
                  </button>
                </div>
              </aside>

              {/* Main Portal Content */}
              <main className="flex-1 overflow-y-auto p-6 md:p-10">
                <div className="max-w-6xl mx-auto space-y-7">
                  {error && (
                    <div className="p-3.5 border border-[#C75D4B]/80 bg-[#C75D4B]/12 text-xs text-[#F4E9DD]">
                      {error}
                    </div>
                  )}
                  {notice && (
                    <div className="p-3.5 border border-[#8CA67B]/80 bg-[#8CA67B]/12 text-xs text-[#F4E9DD]">
                      {notice}
                    </div>
                  )}

                  {/* Active Opened Workspace Detail View */}
                  {selectedWs && section !== 'shared' && section !== 'settings' ? (
                    <WorkspaceDetailView
                      workspace={selectedWs.workspace}
                      role={selectedWs.role}
                      initialTab={detailInitialTab}
                      onBack={() => {
                        setSelectedWs(null);
                        setSection('workspaces');
                      }}
                      onWorkspaceUpdated={loadWorkspaces}
                      onWorkspaceDeleted={() => {
                        setSelectedWs(null);
                        setSection('workspaces');
                        loadWorkspaces();
                      }}
                      currentParams={currentParams}
                      currentMode={currentMode}
                      currentOutput={currentOutput}
                      baselineOutput={baselineOutput}
                      currentInterventions={currentInterventions}
                      onLoadScenarioToSim={(p, m, sid, pid) => {
                        onLoadScenarioToSim(p, m, sid, pid);
                        onClose();
                      }}
                      onOpenSimChamber={() => {
                        onClose();
                        onOpenSimChamber();
                      }}
                      onOpenInterventionLab={() => {
                        onClose();
                        onOpenInterventionLab();
                      }}
                    />
                  ) : section === 'shared' ? (
                    /* SHARED WITH ME */
                    <div className="space-y-5">
                      <div>
                        <h2 className="font-display text-2xl font-semibold text-[#F4E9DD]">
                          Shared With Me
                        </h2>
                        <p className="text-sm text-[#A47753] mt-1">
                          Accept pending invitations to join another engineer&apos;s workspace.
                        </p>
                      </div>

                      {!user.emailVerified && (
                        <div className="mm-panel p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#EBC19C]">
                          <span>
                            Verify your email ({user.email}) to view and accept shared workspace invitations.
                          </span>
                          <button
                            onClick={async () => {
                              await resendVerification();
                              setNotice('Verification email sent. Refresh after verifying.');
                            }}
                            className="px-3 py-1.5 border border-[#D99A65] text-[#F4E9DD] cursor-pointer"
                          >
                            Resend Verification
                          </button>
                        </div>
                      )}

                      {invitations.length === 0 ? (
                        <div className="mm-panel p-10 text-center text-xs text-[#A47753]">
                          No pending invitations found for {user.email}.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {invitations.map((inv) => (
                            <div key={inv.id} className="mm-panel p-5 flex flex-wrap items-center justify-between gap-4">
                              <div>
                                <div className="font-display text-base font-semibold text-[#F4E9DD]">
                                  {inv.workspaceName}
                                </div>
                                <div className="text-xs text-[#A47753] mt-1">
                                  Invited as <span className="text-[#EBC19C]">{inv.role}</span> by {inv.invitedByName || 'owner'} · Status: {inv.status}
                                </div>
                              </div>
                              {inv.status === 'pending' && (
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={async () => {
                                      try {
                                        await respondToInvitation(inv, true);
                                        setNotice(`Joined "${inv.workspaceName}".`);
                                        await loadWorkspaces();
                                      } catch (err) {
                                        setError(formatReadableError(err));
                                      }
                                    }}
                                    className="px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    onClick={async () => {
                                      try {
                                        await respondToInvitation(inv, false);
                                        await loadWorkspaces();
                                      } catch (err) {
                                        setError(formatReadableError(err));
                                      }
                                    }}
                                    className="px-4 py-2 border border-[#45352B] text-xs text-[#A47753] cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : section === 'settings' ? (
                    /* USER PROFILE & ACCOUNT SETTINGS */
                    <div className="space-y-6 max-w-2xl">
                      <div>
                        <h2 className="font-display text-2xl font-semibold text-[#F4E9DD]">
                          Profile &amp; Account Settings
                        </h2>
                        <p className="text-sm text-[#A47753] mt-1">
                          Manage your identity, password, and account preferences.
                        </p>
                      </div>

                      <div className="mm-panel p-5 space-y-4">
                        <div className="text-xs text-[#A47753]">Signed in as {user.email}</div>
                        <label className="block space-y-1.5">
                          <span className="text-[11px] text-[#A47753]">Display name</span>
                          <input
                            type="text"
                            value={editDisplayName}
                            onChange={(e) => setEditDisplayName(e.target.value)}
                            className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                          />
                        </label>
                        <button
                          onClick={async () => {
                            try {
                              await updateUserDisplayName(editDisplayName);
                              setNotice('Display name updated.');
                            } catch (err) {
                              setError(formatReadableError(err));
                            }
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Profile</span>
                        </button>
                      </div>

                      <div className="mm-panel p-5 space-y-3">
                        <div className="font-display text-sm font-semibold text-[#F4E9DD]">
                          Change Password
                        </div>
                        <input
                          type="password"
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="New password (min 6 characters)"
                          className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                        />
                        <button
                          onClick={async () => {
                            if (newPass.length < 6) return setError('Password must be at least 6 characters.');
                            try {
                              await changeUserPassword(newPass);
                              setNewPass('');
                              setNotice('Password updated successfully.');
                            } catch (err) {
                              setError(formatReadableError(err));
                            }
                          }}
                          className="px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                        >
                          Update Password
                        </button>
                      </div>

                      <div className="mm-panel p-5 border-[#C75D4B]/60 space-y-3">
                        <div className="font-display text-sm font-semibold text-[#C75D4B]">
                          Delete Account
                        </div>
                        <p className="text-xs text-[#A47753]">
                          Permanently removes your authentication account and user profile record.
                        </p>
                        {!confirmDeleteAcc ? (
                          <button
                            onClick={() => setConfirmDeleteAcc(true)}
                            className="px-4 py-2 border border-[#C75D4B] text-xs text-[#C75D4B] cursor-pointer"
                          >
                            Delete Account
                          </button>
                        ) : (
                          <div className="flex items-center gap-3">
                            <button
                              onClick={async () => {
                                try {
                                  await deleteUserAccount();
                                  onClose();
                                } catch (err) {
                                  setError(formatReadableError(err));
                                }
                              }}
                              className="px-4 py-2 bg-[#C75D4B] text-[#F4E9DD] text-xs font-semibold cursor-pointer"
                            >
                              Confirm Delete Account
                            </button>
                            <button
                              onClick={() => setConfirmDeleteAcc(false)}
                              className="text-xs text-[#A47753] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* MY WORKSPACES DIRECTORY */
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-end justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="text-xs tracking-[0.16em] text-[#D99A65] uppercase">
                            Engineering Portal
                          </div>
                          <h1
                            className="font-display font-semibold text-[#F4E9DD] leading-[1.08]"
                            style={{ fontSize: 'clamp(1.8rem, 3.2vw, 2.6rem)' }}
                          >
                            Your engineering space.
                          </h1>
                          <p className="text-sm text-[#A47753]">
                            Every scenario, every simulation, every insight — organised in one place.
                          </p>
                        </div>

                        <button
                          onClick={() => setShowCreate(true)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>New Workspace</span>
                        </button>
                      </div>

                      {/* Create Workspace Form */}
                      {showCreate && (
                        <form onSubmit={handleCreateWorkspace} className="mm-panel-elevated p-6 space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="font-display text-base font-semibold text-[#F4E9DD]">
                              Create Engineering Workspace
                            </div>
                            <button type="button" onClick={() => setShowCreate(false)} className="text-[#A47753] cursor-pointer">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#A47753]">Workspace name</span>
                              <input
                                type="text"
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                                placeholder="Delhi Urban Intersection Analysis"
                                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                              />
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#A47753]">Category</span>
                              <select
                                value={newCat}
                                onChange={(e) => setNewCat(e.target.value)}
                                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                              >
                                <option>Campus Road Safety Study</option>
                                <option>Urban Intersection Analysis</option>
                                <option>Road Safety Hackathon</option>
                                <option>Pedestrian Crossing Research</option>
                              </select>
                            </label>
                            <label className="space-y-1 block md:col-span-2">
                              <span className="text-[11px] text-[#A47753]">Description</span>
                              <input
                                type="text"
                                value={newDesc}
                                onChange={(e) => setNewDesc(e.target.value)}
                                placeholder="Scope, road context, or research objectives"
                                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                              />
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#A47753]">Visibility</span>
                              <select
                                value={newVis}
                                onChange={(e) => setNewVis(e.target.value as 'private' | 'shared')}
                                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                              >
                                <option value="private">Private</option>
                                <option value="shared">Shared</option>
                              </select>
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#A47753]">Icon tag</span>
                              <select
                                value={newIcon}
                                onChange={(e) => setNewIcon(e.target.value)}
                                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
                              >
                                <option value="road">Corridor</option>
                                <option value="crossing">Crossing</option>
                                <option value="campus">Campus</option>
                                <option value="lab">Research Lab</option>
                              </select>
                            </label>
                          </div>
                          <button
                            type="submit"
                            disabled={creating}
                            className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer disabled:opacity-50"
                          >
                            {creating ? 'Creating...' : 'Create Workspace'}
                          </button>
                        </form>
                      )}

                      {loading ? (
                        <div className="py-14 text-center text-xs text-[#A47753]">
                          Retrieving your workspaces...
                        </div>
                      ) : workspaces.length === 0 ? (
                        <div className="mm-panel p-12 text-center space-y-3">
                          <p className="font-display text-base text-[#F4E9DD]">
                            No workspaces created yet
                          </p>
                          <p className="text-xs text-[#A47753] max-w-md mx-auto">
                            Create your first engineering workspace to organize projects, save
                            road scenarios, persist simulation history, and export PDF reports.
                          </p>
                          <button
                            onClick={() => setShowCreate(true)}
                            className="mt-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
                          >
                            Create First Workspace
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {workspaces.map(({ workspace: ws, role }) => (
                            <div
                              key={ws.id}
                              onClick={() => {
                                setSelectedWs({ workspace: ws, role });
                                setDetailInitialTab('overview');
                              }}
                              className="mm-panel p-5 space-y-4 hover:border-[#D99A65] transition-colors cursor-pointer flex flex-col justify-between"
                            >
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num">
                                  <span className="text-[#D99A65] uppercase">{role}</span>
                                  <span className="text-[#A47753]">
                                    {ws.archived ? 'Archived' : ws.visibility}
                                  </span>
                                </div>
                                <h3 className="font-display text-lg font-semibold text-[#F4E9DD] leading-snug">
                                  {ws.name}
                                </h3>
                                <p className="text-xs text-[#A47753] line-clamp-2 leading-relaxed">
                                  {ws.description || ws.category || 'Independent road-safety study environment.'}
                                </p>
                              </div>

                              <div className="pt-3 border-t border-[#45352B]/65 flex items-center justify-between text-[11px] font-mono-num text-[#EBC19C]/80">
                                <span>
                                  {ws.projectCount || 0} proj · {ws.scenarioCount || 0} scen
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="text-[#A47753]">{formatTimestamp(ws.updatedAt)}</span>
                                  {role === 'owner' && (
                                    <button
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        if (!window.confirm(`Delete workspace "${ws.name}"?`)) return;
                                        await deleteWorkspace(ws.id);
                                        loadWorkspaces();
                                      }}
                                      className="text-[#C75D4B] hover:opacity-80 cursor-pointer"
                                      title="Delete workspace"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </main>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
