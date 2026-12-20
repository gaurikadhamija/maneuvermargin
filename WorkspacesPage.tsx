import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Pencil, Trash2, ArrowUpRight, X, Check, Search, FolderKanban,
  Layers3, Activity, Users, LockKeyhole, Globe2, Sparkles, ArrowRight,
  SlidersHorizontal, CalendarDays, LayoutGrid, Inbox,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { WorkspaceRecord } from '../../firebase/types';
import { formatWorkspaceDate } from '../ui';

const categories = [
  'Campus Road Safety Study',
  'Urban Intersection Analysis',
  'Road Safety Hackathon',
  'Pedestrian Crossing Research',
  'Highway Corridor Audit',
];

const accents = [
  { bg: 'from-[#D99A65]/20 to-[#D99A65]/5', line: 'bg-[#D99A65]', text: 'text-[#EBC19C]' },
  { bg: 'from-[#8CA67B]/20 to-[#8CA67B]/5', line: 'bg-[#8CA67B]', text: 'text-[#B6C9A8]' },
  { bg: 'from-[#7E9BA7]/20 to-[#7E9BA7]/5', line: 'bg-[#7E9BA7]', text: 'text-[#B8D0D8]' },
  { bg: 'from-[#B18CBA]/20 to-[#B18CBA]/5', line: 'bg-[#B18CBA]', text: 'text-[#D2B9D8]' },
];

export function WorkspacesPage() {
  const {
    isDemo, workspaces, activeWorkspace, selectWorkspace, createWorkspace,
    updateWorkspace, deleteWorkspace, invitations, respondInvitation, requestConfirm,
  } = useWorkspace();
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WorkspaceRecord | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'owned' | 'shared'>('all');

  const visibleWorkspaces = useMemo(() => workspaces.filter(({ workspace, role }) => {
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || [workspace.name, workspace.description, workspace.category]
      .some((value) => value?.toLowerCase().includes(q));
    const matchesFilter = filter === 'all' || (filter === 'owned' ? role === 'owner' : role !== 'owner');
    return matchesQuery && matchesFilter;
  }), [workspaces, query, filter]);

  const totals = useMemo(() => workspaces.reduce((acc, item) => ({
    projects: acc.projects + (item.workspace.projectCount || 0),
    scenarios: acc.scenarios + (item.workspace.scenarioCount || 0),
    runs: acc.runs + (item.workspace.runCount || 0),
  }), { projects: 0, scenarios: 0, runs: 0 }), [workspaces]);

  const openCreate = () => {
    setEditing(null); setName(''); setDesc(''); setCategory(categories[0]);
    setVisibility('private'); setFormError(null); setShowForm(true);
  };
  const openEdit = (ws: WorkspaceRecord) => {
    setEditing(ws); setName(ws.name); setDesc(ws.description || '');
    setCategory(ws.category || categories[0]); setVisibility(ws.visibility);
    setFormError(null); setShowForm(true);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setFormError('Give this workspace a name before saving.'); return; }
    setSubmitting(true); setFormError(null);
    try {
      if (editing) await updateWorkspace(editing.id, { name: name.trim(), description: desc.trim(), category, visibility });
      else await createWorkspace({ name: name.trim(), description: desc.trim(), category, visibility });
      setShowForm(false); setEditing(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save this workspace. Please try again.');
    } finally { setSubmitting(false); }
  };

  return (
    <div className="space-y-7 pb-10">
      <section className="relative overflow-hidden rounded-[26px] border border-[#5A4434] bg-[radial-gradient(ellipse_at_82%_0%,rgba(217,154,101,0.19),transparent_38%),linear-gradient(125deg,#29221D_0%,#1B1916_58%,#24201B_100%)] px-6 py-7 md:px-9 md:py-9">
        <div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full border border-[#D99A65]/10" />
        <div className="pointer-events-none absolute -right-2 -top-12 h-56 w-56 rounded-full border border-[#D99A65]/10" />
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#D99A65]/30 bg-[#D99A65]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.19em] text-[#EBC19C]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D99A65]" /> Research hub
              </span>
              <span className="rounded-full border border-white/10 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-[#B9A18D]">
                {isDemo ? 'Demo workspace · saved in this browser' : 'Cloud workspace · Firestore'}
              </span>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.24em] text-[#B98A63]">ManeuverMargin / Workspace directory</p>
              <h1 className="font-display text-3xl font-semibold leading-[1.08] tracking-[-0.04em] text-[#F5EDE4] md:text-[42px]">
                Your work, <span className="text-[#D99A65]">in motion.</span>
              </h1>
            </div>
            <p className="max-w-xl text-sm leading-6 text-[#C0AA97]">
              A clear home for every corridor study, intersection model and safety intervention. Pick up where you left off or start a new investigation.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-[#D99A65] px-4 py-3 text-xs font-bold text-[#1A1511] shadow-[0_8px_24px_rgba(217,154,101,0.18)] transition hover:-translate-y-0.5 hover:bg-[#EBC19C]">
                <Plus className="h-4 w-4" /> New workspace
              </button>
              <span className="inline-flex items-center gap-2 text-xs text-[#B99F89]"><Sparkles className="h-3.5 w-3.5 text-[#D99A65]" /> Built for focused road-safety research</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:min-w-[360px]">
            {[
              { label: 'Projects', value: totals.projects, icon: FolderKanban },
              { label: 'Scenarios', value: totals.scenarios, icon: Layers3 },
              { label: 'Simulation runs', value: totals.runs, icon: Activity },
            ].map((item) => {
              const Icon = item.icon;
              return <div key={item.label} className="rounded-2xl border border-white/[0.09] bg-black/20 px-3 py-4 backdrop-blur-sm sm:px-4">
                <Icon className="mb-3 h-4 w-4 text-[#D99A65]" />
                <div className="font-display text-2xl font-semibold tabular-nums text-[#F5EDE4]">{item.value}</div>
                <div className="mt-1 text-[10px] leading-4 text-[#B9A18D] sm:text-[11px]">{item.label}</div>
              </div>;
            })}
          </div>
        </div>
        <div className="absolute bottom-0 left-0 h-[2px] w-1/3 bg-gradient-to-r from-[#D99A65] to-transparent" />
      </section>

      {showForm && <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
        <form onSubmit={handleSubmit} className="my-auto w-full max-w-2xl space-y-5 rounded-3xl border border-[#72543D] bg-[#211C18] p-5 shadow-2xl sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#D99A65]">Workspace setup</p><h2 className="mt-1 font-display text-2xl font-semibold text-[#F4E9DD]">{editing ? 'Refine workspace' : 'Create a workspace'}</h2><p className="mt-1 text-xs text-[#A98D76]">Give this study a home. You can change these details later.</p></div>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-full border border-white/10 p-2 text-[#B99F89] transition hover:bg-white/5 hover:text-white" aria-label="Close form"><X className="h-4 w-4" /></button>
          </div>
          {formError && <p role="alert" className="rounded-xl border border-[#C75D4B]/30 bg-[#C75D4B]/10 px-3 py-2 text-xs text-[#E99A8D]">{formError}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 sm:col-span-2"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C5A98F]">Workspace name</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. North Campus Crossing Audit" className="w-full rounded-xl border border-[#574435] bg-[#151310] px-4 py-3 text-sm text-[#F4E9DD] outline-none transition placeholder:text-[#725F4F] focus:border-[#D99A65] focus:ring-2 focus:ring-[#D99A65]/10" /></label>
            <label className="space-y-2 sm:col-span-2"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C5A98F]">Study category</span><select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-[#574435] bg-[#151310] px-4 py-3 text-sm text-[#F4E9DD] outline-none focus:border-[#D99A65]">{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="space-y-2 sm:col-span-2"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C5A98F]">What are you investigating?</span><textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Add a short note about the location, safety question or intended outcome..." className="w-full resize-y rounded-xl border border-[#574435] bg-[#151310] px-4 py-3 text-sm leading-5 text-[#F4E9DD] outline-none placeholder:text-[#725F4F] focus:border-[#D99A65]" /></label>
            <div className="space-y-2 sm:col-span-2"><span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C5A98F]">Workspace access</span><div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setVisibility('private')} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${visibility === 'private' ? 'border-[#D99A65] bg-[#D99A65]/10' : 'border-[#574435] bg-[#151310] hover:border-[#8A6A4D]'}`}><LockKeyhole className={`mt-0.5 h-4 w-4 ${visibility === 'private' ? 'text-[#EBC19C]' : 'text-[#92765F]'}`} /><span><b className="block text-xs text-[#F4E9DD]">Private</b><small className="mt-1 block text-[10px] leading-4 text-[#A98D76]">Only you and invited members.</small></span></button>
              <button type="button" onClick={() => setVisibility('shared')} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${visibility === 'shared' ? 'border-[#D99A65] bg-[#D99A65]/10' : 'border-[#574435] bg-[#151310] hover:border-[#8A6A4D]'}`}><Users className={`mt-0.5 h-4 w-4 ${visibility === 'shared' ? 'text-[#EBC19C]' : 'text-[#92765F]'}`} /><span><b className="block text-xs text-[#F4E9DD]">Team shared</b><small className="mt-1 block text-[10px] leading-4 text-[#A98D76]">Collaborate with your team.</small></span></button>
            </div></div>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-[#574435]/70 pt-4 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-[#574435] px-4 py-3 text-xs font-semibold text-[#C5A98F] hover:bg-white/5">Cancel</button><button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D99A65] px-5 py-3 text-xs font-bold text-[#1A1511] transition hover:bg-[#EBC19C] disabled:cursor-wait disabled:opacity-60"><Check className="h-4 w-4" />{submitting ? 'Saving workspace…' : editing ? 'Save changes' : 'Create workspace'}</button></div>
        </form>
      </div>}

      {!isDemo && invitations.filter((i) => i.status === 'pending').length > 0 && <section className="rounded-2xl border border-[#D99A65]/30 bg-[#D99A65]/[0.06] p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#EBC19C]"><Inbox className="h-4 w-4" /> Invitations waiting for you</div>
        {invitations.filter((i) => i.status === 'pending').map((inv) => <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#574435]/60 py-3 text-xs"><div><span className="font-semibold text-[#F4E9DD]">{inv.workspaceName}</span><span className="ml-2 text-[#A98D76]">· {inv.role} · from {inv.invitedByName || 'workspace owner'}</span></div><div className="flex gap-2"><button onClick={() => respondInvitation(inv, true)} className="rounded-lg bg-[#D99A65] px-3 py-2 font-semibold text-[#1A1511]">Accept</button><button onClick={() => respondInvitation(inv, false)} className="rounded-lg border border-[#574435] px-3 py-2 text-[#C5A98F]">Decline</button></div></div>)}
      </section>}

      <section className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div><div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B98A63]"><LayoutGrid className="h-3.5 w-3.5" /> Workspace library</div><h2 className="mt-1 font-display text-xl font-semibold text-[#F4E9DD]">All workspaces <span className="ml-1 text-sm font-normal text-[#8F7661]">({workspaces.length})</span></h2></div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8F7661]" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search workspaces..." className="w-full rounded-xl border border-[#49382C] bg-[#191715] py-2.5 pl-9 pr-3 text-xs text-[#F4E9DD] outline-none placeholder:text-[#806B58] focus:border-[#D99A65]" /></div>
            <div className="flex items-center gap-1 rounded-xl border border-[#49382C] bg-[#191715] p-1"><SlidersHorizontal className="ml-2 h-3.5 w-3.5 text-[#8F7661]" />{(['all', 'owned', 'shared'] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`rounded-lg px-3 py-2 text-[10px] font-semibold capitalize transition ${filter === item ? 'bg-[#49382C] text-[#F4E9DD]' : 'text-[#9C826B] hover:text-[#EBC19C]'}`}>{item}</button>)}</div>
          </div>
        </div>

        {visibleWorkspaces.length === 0 ? <div className="rounded-2xl border border-dashed border-[#574435] bg-[#191715]/70 px-6 py-14 text-center"><div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D99A65]/20 bg-[#D99A65]/10"><FolderKanban className="h-5 w-5 text-[#D99A65]" /></div><h3 className="font-display text-lg font-semibold text-[#F4E9DD]">{workspaces.length ? 'No matching workspaces' : 'A fresh space for your next study'}</h3><p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#A98D76]">{workspaces.length ? 'Try another search term or switch the workspace filter.' : 'Create a workspace to bring road scenarios, simulation runs and engineering reports together.'}</p><button onClick={workspaces.length ? () => { setQuery(''); setFilter('all'); } : openCreate} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#D99A65] px-4 py-3 text-xs font-bold text-[#1A1511]">{workspaces.length ? 'Clear filters' : 'Create first workspace'} <ArrowRight className="h-3.5 w-3.5" /></button></div> :
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleWorkspaces.map(({ workspace: ws, role }, index) => {
              const active = activeWorkspace?.id === ws.id;
              const accent = accents[index % accents.length];
              const countItems = [{ label: 'Projects', value: ws.projectCount || 0 }, { label: 'Scenarios', value: ws.scenarioCount || 0 }, { label: 'Runs', value: ws.runCount || 0 }];
              return <article key={ws.id} className={`group relative flex min-h-[270px] flex-col overflow-hidden rounded-2xl border bg-[#1D1A17] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(0,0,0,0.28)] ${active ? 'border-[#D99A65]/80 shadow-[0_0_0_1px_rgba(217,154,101,0.12)]' : 'border-[#49382C] hover:border-[#8A674B]'}`}>
                <div className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${accent.bg}`} />
                <div className="relative flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${accent.line}`} /><span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#BDA18A]">{ws.category || 'Road safety study'}</span></div><span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] ${ws.visibility === 'shared' ? 'border-[#7E9BA7]/30 bg-[#7E9BA7]/10 text-[#B8D0D8]' : 'border-white/10 bg-white/[0.04] text-[#B49B85]'}`}>{ws.visibility === 'shared' ? <Globe2 className="h-3 w-3" /> : <LockKeyhole className="h-3 w-3" />}{ws.visibility}</span></div>
                  <div className="mt-6 flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="font-display text-xl font-semibold leading-tight tracking-[-0.02em] text-[#F4E9DD]">{ws.name}</h3><p className="mt-2 line-clamp-2 min-h-[40px] text-xs leading-5 text-[#A98D76]">{ws.description || 'An independent road-safety engineering study. Add a description to capture its focus.'}</p></div><div className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-gradient-to-br ${accent.bg} sm:flex`}><FolderKanban className={`h-5 w-5 ${accent.text}`} /></div></div>
                  <div className="mt-5 grid grid-cols-3 divide-x divide-[#574435]/70 rounded-xl border border-[#574435]/60 bg-[#141210]/55 py-3">{countItems.map((item) => <div key={item.label} className="px-3 text-center"><div className="font-display text-lg font-semibold tabular-nums text-[#F4E9DD]">{item.value}</div><div className="mt-0.5 text-[9px] uppercase tracking-[0.12em] text-[#927A65]">{item.label}</div></div>)}</div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-5"><div className="min-w-0"><div className="flex items-center gap-1.5 text-[10px] text-[#B49B85]"><Users className="h-3 w-3" />{ws.ownerName || 'Workspace owner'} <span className="text-[#745D49]">·</span><span className="capitalize text-[#D2AE8C]">{role}</span></div><div className="mt-1 flex items-center gap-1.5 text-[9px] text-[#806B58]"><CalendarDays className="h-3 w-3" />Updated {formatWorkspaceDate(ws.updatedAt)}</div></div><div className="flex shrink-0 items-center gap-1">{role === 'owner' && <><button onClick={() => openEdit(ws)} className="rounded-lg border border-[#574435] p-2 text-[#A98D76] transition hover:border-[#D99A65]/50 hover:text-[#EBC19C]" title="Edit workspace" aria-label={`Edit ${ws.name}`}><Pencil className="h-3.5 w-3.5" /></button><button onClick={() => requestConfirm({ title: `Delete "${ws.name}"?`, description: 'This removes the workspace and its associated records from your current storage.', confirmLabel: 'Delete Workspace', danger: true, onConfirm: () => deleteWorkspace(ws.id) })} className="rounded-lg border border-[#574435] p-2 text-[#A98D76] transition hover:border-[#C75D4B]/50 hover:text-[#E99A8D]" title="Delete workspace" aria-label={`Delete ${ws.name}`}><Trash2 className="h-3.5 w-3.5" /></button></>}
                    <button onClick={() => { selectWorkspace(ws.id); navigate('/workspace/overview'); }} className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-[#D99A65] px-3 py-2.5 text-[10px] font-bold text-[#1A1511] transition hover:bg-[#EBC19C]">{active ? 'Open' : 'Enter'}<ArrowUpRight className="h-3.5 w-3.5" /></button></div></div>
                </div>
                {active && <div className="absolute bottom-0 left-0 h-[2px] w-full bg-gradient-to-r from-[#D99A65] via-[#EBC19C] to-transparent" />}
              </article>;
            })}
          </div>}
      </section>
      <div className="flex flex-col gap-2 border-t border-[#49382C]/70 pt-4 text-[10px] text-[#806B58] sm:flex-row sm:items-center sm:justify-between"><span>{isDemo ? 'Demo mode is active. Changes are stored locally in this browser.' : 'Cloud mode is active. Workspace records are stored in Firestore.'}</span><span className="inline-flex items-center gap-1.5"><Activity className="h-3 w-3 text-[#8CA67B]" /> Workspace data overview</span></div>
    </div>
  );
}
