import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate, Link, useLocation } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Search,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  RotateCcw,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Info,
  FolderKanban,
  FileCode2,
  History,
  FlaskConical,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatWorkspaceDate } from './ui';
import { AuthModal } from '../components/AuthModal';

const WORKSPACE_NAV = [
  { to: '/workspace/overview', label: 'Overview' },
  { to: '/workspace/workspaces', label: 'My Workspaces' },
  { to: '/workspace/projects', label: 'Projects' },
  { to: '/workspace/scenarios', label: 'Scenarios' },
  { to: '/workspace/simulation', label: 'Simulation' },
  { to: '/workspace/interventions', label: 'Interventions' },
  { to: '/workspace/dossiers', label: 'Dossiers' },
  { to: '/workspace/history', label: 'History' },
  { to: '/workspace/reports', label: 'Reports' },
];

export function WorkspaceLayout() {
  const { user, profile, authReady, logout } = useAuth();
  const {
    isDemo,
    enterDemoMode,
    exitDemoMode,
    resetDemoData,
    workspaces,
    activeWorkspace,
    selectWorkspace,
    projects,
    scenarios,
    runs,
    experiments,
    dossiers,
    activity,
    invitations,
    searchQuery,
    setSearchQuery,
    loadScenarioIntoSim,
    loadRunIntoSim,
    toasts,
    dismissToast,
    confirmState,
    closeConfirm,
    error,
    clearError,
  } = useWorkspace();

  const navigate = useNavigate();
  const location = useLocation();
  const reduceMotion = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const initials = isDemo
    ? 'DM'
    : (profile?.displayName || user?.displayName || user?.email || 'M')
        .split(' ')
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return {
      projects: projects.filter((p) => p.title.toLowerCase().includes(q) || (p.location || '').toLowerCase().includes(q)),
      scenarios: scenarios.filter((s) => s.name.toLowerCase().includes(q) || (s.description || '').toLowerCase().includes(q)),
      runs: runs.filter((r) => r.name.toLowerCase().includes(q)),
      experiments: experiments.filter((e) => e.name.toLowerCase().includes(q)),
      dossiers: dossiers.filter((d) => d.title.toLowerCase().includes(q)),
    };
  }, [searchQuery, projects, scenarios, runs, experiments, dossiers]);

  const canEnterApp = isDemo || Boolean(user);
  const notifCount = activity.length + invitations.filter((i) => i.status === 'pending').length;

  const handleLogout = async () => {
    setProfileOpen(false);
    if (isDemo) {
      exitDemoMode();
      navigate('/');
      return;
    }
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen w-full bg-[#100F0E] text-[#F4E9DD] flex flex-col">
      {/* Persistent Solid Horizontal Application Navbar */}
      <header className="sticky top-0 z-40 h-16 bg-[#141210] border-b border-[#45352B]/85 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
        {/* Left Brand */}
        <div className="flex items-center gap-4 shrink-0">
          <Link
            to="/"
            className="font-display text-sm font-semibold tracking-[0.15em] text-[#F4E9DD] hover:text-[#EBC19C] transition-colors uppercase whitespace-nowrap shrink-0"
            title="Return to 3D Exploration Landing"
          >
            ManeuverMargin
          </Link>
        </div>

        {/* Center Horizontal Navigation (9 Sections) */}
        <nav
          className="hidden xl:flex items-center gap-1 overflow-x-auto"
          aria-label="Workspace navigation"
        >
          {WORKSPACE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-2.5 py-2 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  isActive
                    ? 'text-[#F4E9DD] border-[#D99A65]'
                    : 'text-[#A47753] border-transparent hover:text-[#EBC19C]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
          <button
            onClick={() => {
              setSearchOpen((v) => !v);
              setNotifOpen(false);
              setProfileOpen(false);
            }}
            className="p-2 text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer"
            title="Search workspace records"
            aria-label="Search workspace records"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setNotifOpen((v) => !v);
              setSearchOpen(false);
              setProfileOpen(false);
            }}
            className="relative p-2 text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer"
            title="Notifications & Activity"
            aria-label="Notifications & Activity"
          >
            <Bell className="w-4 h-4" />
            {canEnterApp && notifCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#D99A65]" />
            )}
          </button>

          <NavLink
            to="/workspace/settings"
            className={({ isActive }) =>
              `hidden sm:inline-flex p-2 transition-colors ${
                isActive ? 'text-[#D99A65]' : 'text-[#A47753] hover:text-[#F4E9DD]'
              }`
            }
            title="Workspace Settings"
            aria-label="Workspace Settings"
          >
            <Settings className="w-4 h-4" />
          </NavLink>

          {canEnterApp ? (
            <button
              onClick={() => {
                setProfileOpen((v) => !v);
                setSearchOpen(false);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2 pl-1 pr-2 py-1 border border-[#45352B] bg-[#191715] hover:border-[#D99A65] transition-colors cursor-pointer"
              aria-label="User profile menu"
            >
              <span className="w-6 h-6 bg-[#27221E] text-[#EBC19C] font-mono-num text-[10px] font-medium flex items-center justify-center">
                {initials}
              </span>
              <span className="hidden md:inline text-[11px] text-[#EBC19C] max-w-[110px] truncate">
                {isDemo ? 'Demo' : profile?.displayName?.split(' ')[0] || 'Account'}
              </span>
            </button>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
          )}

          <button
            onClick={handleLogout}
            className="hidden sm:inline-flex p-2 text-[#A47753] hover:text-[#C75D4B] transition-colors cursor-pointer"
            title={isDemo ? 'Exit Demo Mode' : 'Log out'}
            aria-label={isDemo ? 'Exit Demo Mode' : 'Log out'}
          >
            <LogOut className="w-4 h-4" />
          </button>

          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="xl:hidden p-2 text-[#EBC19C] hover:text-[#F4E9DD] cursor-pointer"
            aria-label="Toggle workspace menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {/* Search Popover */}
          {searchOpen && (
            <div className="fixed sm:absolute top-16 sm:top-12 right-4 sm:right-0 left-4 sm:left-auto sm:w-96 bg-[#191715] border border-[#45352B] shadow-2xl p-4 z-50 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#45352B] pb-2">
                <Search className="w-4 h-4 text-[#A47753] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search projects, scenarios, runs, dossiers..."
                  autoFocus
                  className="w-full bg-transparent text-xs text-[#F4E9DD] placeholder:text-[#A47753]/60 focus:outline-none"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-[#A47753] hover:text-[#F4E9DD] cursor-pointer">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2 text-xs">
                {!searchResults ? (
                  <p className="text-[#A47753] py-2">
                    Type to search across {activeWorkspace?.name || 'your workspace'}.
                  </p>
                ) : (
                  <>
                    {searchResults.projects.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate('/workspace/projects');
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-[#27221E] flex items-center gap-2 cursor-pointer"
                      >
                        <FolderKanban className="w-3.5 h-3.5 text-[#D99A65] shrink-0" />
                        <span className="truncate text-[#F4E9DD]">{p.title}</span>
                        <span className="ml-auto text-[10px] text-[#A47753]">Project</span>
                      </button>
                    ))}
                    {searchResults.scenarios.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          loadScenarioIntoSim(s);
                          setSearchOpen(false);
                          navigate('/workspace/simulation');
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-[#27221E] flex items-center gap-2 cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5 text-[#D99A65] shrink-0" />
                        <span className="truncate text-[#F4E9DD]">{s.name}</span>
                        <span className="ml-auto text-[10px] text-[#A47753]">Scenario</span>
                      </button>
                    ))}
                    {searchResults.runs.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          loadRunIntoSim(r);
                          setSearchOpen(false);
                          navigate('/workspace/simulation');
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-[#27221E] flex items-center gap-2 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-[#D99A65] shrink-0" />
                        <span className="truncate text-[#F4E9DD]">{r.name}</span>
                        <span className="ml-auto text-[10px] text-[#A47753]">Run</span>
                      </button>
                    ))}
                    {searchResults.experiments.map((e) => (
                      <button
                        key={e.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate('/workspace/interventions');
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-[#27221E] flex items-center gap-2 cursor-pointer"
                      >
                        <FlaskConical className="w-3.5 h-3.5 text-[#D99A65] shrink-0" />
                        <span className="truncate text-[#F4E9DD]">{e.name}</span>
                        <span className="ml-auto text-[10px] text-[#A47753]">Study</span>
                      </button>
                    ))}
                    {searchResults.dossiers.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => {
                          setSearchOpen(false);
                          navigate('/workspace/dossiers');
                        }}
                        className="w-full text-left px-2.5 py-2 hover:bg-[#27221E] flex items-center gap-2 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#D99A65] shrink-0" />
                        <span className="truncate text-[#F4E9DD]">{d.title}</span>
                        <span className="ml-auto text-[10px] text-[#A47753]">Dossier</span>
                      </button>
                    ))}
                    {searchResults.projects.length === 0 &&
                      searchResults.scenarios.length === 0 &&
                      searchResults.runs.length === 0 &&
                      searchResults.experiments.length === 0 &&
                      searchResults.dossiers.length === 0 && (
                        <p className="text-[#A47753] py-2">No matching records found.</p>
                      )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Notifications Popover */}
          {notifOpen && (
            <div className="fixed sm:absolute top-16 sm:top-12 right-4 sm:right-0 left-4 sm:left-auto sm:w-80 bg-[#191715] border border-[#45352B] shadow-2xl p-4 z-50 space-y-3">
              <div className="flex items-center justify-between border-b border-[#45352B] pb-2">
                <span className="font-display text-xs font-semibold text-[#F4E9DD]">
                  Activity &amp; Alerts
                </span>
                <button onClick={() => setNotifOpen(false)} className="text-[#A47753] cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2.5 text-xs">
                {invitations.filter((i) => i.status === 'pending').length > 0 && (
                  <button
                    onClick={() => {
                      setNotifOpen(false);
                      navigate('/workspace/workspaces');
                    }}
                    className="w-full text-left p-2.5 bg-[#27221E] border border-[#D99A65]/60 text-[#EBC19C] cursor-pointer"
                  >
                    {invitations.filter((i) => i.status === 'pending').length} pending workspace invitation(s)
                  </button>
                )}
                {activity.length === 0 ? (
                  <p className="text-[#A47753] py-2">No recent workspace activity yet.</p>
                ) : (
                  activity.slice(0, 8).map((a) => (
                    <div key={a.id} className="pb-2 border-b border-[#45352B]/40 last:border-0">
                      <div className="text-[#F4E9DD]">{a.action}</div>
                      {a.target && <div className="text-[#EBC19C]/80 truncate">{a.target}</div>}
                      <div className="text-[10px] text-[#A47753] mt-0.5">
                        {a.userName} · {formatWorkspaceDate(a.timestamp)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Profile Menu */}
          {profileOpen && (
            <div className="absolute top-12 right-0 w-64 bg-[#191715] border border-[#45352B] shadow-2xl p-3 z-50 space-y-2 text-xs">
              <div className="px-2 py-1.5 border-b border-[#45352B]/70">
                <div className="font-display font-semibold text-[#F4E9DD] truncate">
                  {isDemo ? 'Demo Engineer' : profile?.displayName || user?.displayName || 'Engineer'}
                </div>
                <div className="text-[11px] text-[#A47753] truncate">
                  {isDemo ? 'Local browser storage (Demo)' : user?.email}
                </div>
              </div>
              {workspaces.length > 0 && (
                <div className="px-2 py-1 space-y-1">
                  <div className="text-[10px] text-[#A47753]">Active Workspace</div>
                  <select
                    value={activeWorkspace?.id || ''}
                    onChange={(e) => {
                      selectWorkspace(e.target.value);
                      setProfileOpen(false);
                    }}
                    className="w-full bg-[#100F0E] border border-[#45352B] px-2 py-1.5 text-xs text-[#F4E9DD]"
                  >
                    {workspaces.map(({ workspace: ws }) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/workspace/settings');
                }}
                className="w-full text-left px-2 py-1.5 text-[#EBC19C] hover:bg-[#27221E] cursor-pointer"
              >
                Settings &amp; Profile
              </button>
              <button
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/');
                }}
                className="w-full text-left px-2 py-1.5 text-[#EBC19C] hover:bg-[#27221E] flex items-center justify-between cursor-pointer"
              >
                <span>3D Exploration View</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#A47753]" />
              </button>
              <button
                onClick={handleLogout}
                className="w-full text-left px-2 py-1.5 text-[#C75D4B] hover:bg-[#27221E] cursor-pointer"
              >
                {isDemo ? 'Exit Demo Mode' : 'Log out'}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#141210] border-b border-[#45352B] px-4 py-3 grid grid-cols-2 sm:grid-cols-3 gap-1.5 z-30">
          {WORKSPACE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `px-3 py-2 text-xs transition-colors border ${
                  isActive
                    ? 'bg-[#27221E] border-[#D99A65] text-[#F4E9DD]'
                    : 'border-[#45352B]/60 text-[#A47753] hover:text-[#F4E9DD]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <NavLink
            to="/workspace/settings"
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `px-3 py-2 text-xs transition-colors border ${
                isActive
                  ? 'bg-[#27221E] border-[#D99A65] text-[#F4E9DD]'
                  : 'border-[#45352B]/60 text-[#A47753] hover:text-[#F4E9DD]'
              }`
            }
          >
            Settings
          </NavLink>
        </div>
      )}

      {/* Clear Demo Mode Notice Strip (when active) */}
      {isDemo && (
        <div className="bg-[#27221E] border-b border-[#A47753]/50 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 text-[#EBC19C]">
            <span className="font-mono-num font-semibold text-[#D99A65] tracking-wider">DEMO MODE</span>
            <span aria-hidden="true" className="text-[#A47753]">·</span>
            <span className="text-[#F4E9DD]/85">
              Illustrative data saved locally in your browser (not connected to live Firestore records or measured crash telemetry).
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={resetDemoData}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#EBC19C] hover:text-[#F4E9DD] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Demo</span>
            </button>
            <button
              onClick={() => setAuthModalOpen(true)}
              className="text-[11px] text-[#D99A65] hover:text-[#EBC19C] cursor-pointer"
            >
              Sign in for Cloud Sync
            </button>
            <button
              onClick={() => {
                exitDemoMode();
                navigate('/');
              }}
              className="text-[11px] text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area — Completely Opaque Separate Page */}
      <main className="flex-1 w-full bg-[#100F0E]">
        {!authReady && !isDemo ? (
          <div className="max-w-3xl mx-auto px-6 py-24 text-center text-sm text-[#A47753]">
            Checking session...
          </div>
        ) : !canEnterApp ? (
          /* Protected Route Gate (Opaque standalone page, NOT a modal over simulation) */
          <div className="max-w-xl mx-auto px-6 py-20">
            <div className="bg-[#191715] border border-[#45352B] p-8 md:p-10 space-y-6">
              <div className="text-xs font-medium tracking-[0.16em] text-[#D99A65]">
                ManeuverMargin Workspace
              </div>
              <h1 className="font-display text-3xl font-semibold text-[#F4E9DD] leading-tight">
                Your engineering space.
              </h1>
              <p className="text-sm text-[#EBC19C]/80 leading-relaxed">
                Sign in to access your persistent Firestore workspaces, projects, saved road scenarios,
                simulation history, and team collaborations — or launch the pre-populated Demo Workspace
                immediately with no sign-in required.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    enterDemoMode();
                    navigate('/workspace/overview');
                  }}
                  className="px-6 py-3 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] transition-colors cursor-pointer"
                >
                  Open Demo Workspace
                </button>
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="px-5 py-3 border border-[#45352B] bg-[#100F0E] text-xs text-[#F4E9DD] hover:border-[#D99A65] transition-colors cursor-pointer"
                >
                  Sign In or Create Account
                </button>
              </div>
              <div className="pt-4 border-t border-[#45352B]/60 flex items-center justify-between text-xs text-[#A47753]">
                <span>Demo loads Campus Road Safety Study locally.</span>
                <Link to="/" className="text-[#EBC19C] hover:underline">
                  Back to 3D Explorer
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 space-y-6">
            {error && (
              <div className="p-3.5 bg-[#C75D4B]/12 border border-[#C75D4B]/70 flex items-center justify-between gap-3 text-xs text-[#F4E9DD]">
                <span>{error}</span>
                <button onClick={clearError} className="text-[#EBC19C] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            <motion.div
              key={location.pathname}
              initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.995 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              <Outlet />
            </motion.div>
          </div>
        )}
      </main>

      {/* Toasts */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 border text-xs flex items-center gap-2.5 shadow-xl bg-[#191715] ${
              t.kind === 'error'
                ? 'border-[#C75D4B] text-[#F4E9DD]'
                : t.kind === 'info'
                  ? 'border-[#D99A65] text-[#EBC19C]'
                  : 'border-[#8CA67B] text-[#F4E9DD]'
            }`}
          >
            {t.kind === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-[#C75D4B] shrink-0" />
            ) : t.kind === 'info' ? (
              <Info className="w-4 h-4 text-[#D99A65] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#8CA67B] shrink-0" />
            )}
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismissToast(t.id)} className="text-[#A47753] hover:text-[#F4E9DD] cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A0908]/85"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#191715] border border-[#45352B] p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#F4E9DD]">
              {confirmState.title}
            </h3>
            <p className="text-xs text-[#A47753] leading-relaxed">
              {confirmState.description}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={closeConfirm}
                className="px-4 py-2 border border-[#45352B] text-xs text-[#EBC19C] hover:border-[#A47753] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  closeConfirm();
                  await fn();
                }}
                className={`px-4 py-2 font-display text-xs font-semibold cursor-pointer ${
                  confirmState.danger
                    ? 'bg-[#C75D4B] text-[#F4E9DD] hover:opacity-90'
                    : 'bg-[#D99A65] text-[#100F0E] hover:bg-[#EBC19C]'
                }`}
              >
                {confirmState.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal for signing in from workspace gate or demo strip */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          exitDemoMode();
          navigate('/workspace/overview');
        }}
        initialPrompt="Sign in to sync your engineering workspaces and simulation runs with Firestore."
      />
    </div>
  );
}
