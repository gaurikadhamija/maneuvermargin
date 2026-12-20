import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, ArrowRight, X, Check, MapPin, Play } from 'lucide-react';
import { TiltCard } from '../visuals';
import { Diorama } from '../three3d/Diorama';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ProjectRecord, ProjectStatus } from '../../firebase/types';
import {
  PageHeader,
  EmptyPanel,
  formatWorkspaceDate,
  projectStatusColor,
  projectStatusLabel,
} from '../ui';

export function ProjectsPage() {
  const {
    activeWorkspace,
    activeRole,
    projects,
    scenarios,
    createProject,
    updateProject,
    deleteProject,
    setActiveProjectId,
    loadScenarioIntoSim,
    requestConfirm,
  } = useWorkspace();
  const navigate = useNavigate();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';
  const [filterStatus, setFilterStatus] = useState<'all' | ProjectStatus>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('Intersection Safety');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [formError, setFormError] = useState<string | null>(null);

  const visibleProjects = projects.filter(
    (p) => filterStatus === 'all' || p.status === filterStatus
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setLocation('');
    setCategory('Intersection Safety');
    setStatus('planning');
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (p: ProjectRecord) => {
    setEditing(p);
    setTitle(p.title);
    setDescription(p.description || '');
    setLocation(p.location || '');
    setCategory(p.category || 'Intersection Safety');
    setStatus(p.status);
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Project title is required.');
      return;
    }
    if (editing) {
      await updateProject(editing.id, { title, description, location, category, status });
    } else {
      await createProject({ title, description, location, category, status });
    }
    setShowForm(false);
    setEditing(null);
  };

  if (!activeWorkspace) {
    return (
      <EmptyPanel
        title="No workspace selected"
        description="Select or create a workspace first to manage engineering projects."
        action={
          <button
            onClick={() => navigate('/workspace/workspaces')}
            className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
          >
            My Workspaces
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`Projects · ${activeWorkspace.name}`}
        title="Engineering Projects"
        description="Group related road scenarios, corridor studies, and evaluations inside this workspace."
        actions={
          canEdit && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#45352B]/60 pb-3">
        {(['all', 'planning', 'in_progress', 'analysis_complete', 'archived'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className={`px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              filterStatus === s
                ? 'bg-[#27221E] text-[#F4E9DD] border border-[#D99A65]/70'
                : 'text-[#A47753] hover:text-[#F4E9DD] border border-transparent'
            }`}
          >
            {s === 'all' ? 'All Projects' : projectStatusLabel(s)}
          </button>
        ))}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-[#191715] border border-[#D99A65]/60 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
              {editing ? `Edit Project — ${editing.title}` : 'Create Project'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-[#A47753] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {formError && <p className="text-xs text-[#C75D4B]">{formError}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Project title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Hostel Gate Zebra Crossing Audit"
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Location / corridor</span>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="North Gate Arterial"
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              />
            </label>
            <label className="space-y-1.5 block md:col-span-2">
              <span className="text-xs text-[#A47753]">Description</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, key safety question, and planned interventions."
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Category</span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
              >
                <option value="planning">Planning</option>
                <option value="in_progress">In Progress</option>
                <option value="analysis_complete">Analysis Complete</option>
                <option value="archived">Archived</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{editing ? 'Save Changes' : 'Create Project'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 border border-[#45352B] text-xs text-[#A47753] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {visibleProjects.length === 0 ? (
        <EmptyPanel
          title="No projects match this filter"
          description="Create a project to organize scenarios, baseline simulations, and intervention comparisons."
          action={
            canEdit && (
              <button
                onClick={openCreate}
                className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
              >
                Create Project
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleProjects.map((p, idx) => {
            const linked = scenarios.filter((s) => s.projectId === p.id);
            const stages: ProjectStatus[] = ['planning', 'in_progress', 'analysis_complete'];
            const stageIdx = p.status === 'archived' ? 2 : stages.indexOf(p.status);
            return (
              <TiltCard
                key={p.id}
                max={3}
                className="mm-card mm-rise overflow-hidden flex flex-col"
              >
                <div className="relative border-b border-[#45352B]/70" style={{ animationDelay: `${idx * 60}ms` }}>
                  <Diorama kind="site" pins={linked.length} seed={p.id} tone={p.status === 'analysis_complete' ? 0x8ca67b : p.status === 'archived' ? 0x6e5440 : 0xa47753} label={`${p.title} site model with ${linked.length} scenario pins`} />
                  <span className={`absolute left-3 top-3 px-2 py-0.5 text-[11px] font-medium bg-[#100F0E]/80 border border-[#45352B] ${projectStatusColor(p.status)}`}>
                    {projectStatusLabel(p.status)}
                  </span>
                </div>
                <div className="p-5 space-y-4 flex-1 flex flex-col">
                  <div className="space-y-1.5 min-w-0">
                    <h2 className="font-display text-lg font-semibold text-[#F4E9DD] leading-tight">{p.title}</h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#A47753]">
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-[#D99A65]" />{p.location || p.category || 'Intersection Safety'}</span>
                      <span className="font-mono-num">Updated {formatWorkspaceDate(p.updatedAt)}</span>
                    </div>
                    <p className="text-xs text-[#A47753] leading-snug line-clamp-2">
                      {p.description || 'No description added yet.'}
                    </p>
                  </div>

                  {/* Stage tracker */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      {stages.map((st, i) => (
                        <div key={st} className="flex-1 h-1.5" style={{ background: i <= stageIdx ? '#D99A65' : '#45352B', opacity: p.status === 'archived' ? 0.45 : 1 }} />
                      ))}
                    </div>
                    <div className="flex justify-between text-[10px] text-[#A47753]">
                      <span>Planning</span><span>In progress</span><span>Analysed</span>
                    </div>
                  </div>

                  {/* Linked scenarios */}
                  <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                    {linked.length === 0 && <span className="text-[11px] text-[#A47753]">No scenarios linked yet</span>}
                    {linked.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          loadScenarioIntoSim(s);
                          navigate('/workspace/simulation');
                        }}
                        title={`${s.configuration.params.riderSpeedKmh} km/h · μ ${s.configuration.params.friction} · t_r ${s.configuration.params.reactionTimeS}s — click to simulate`}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 text-[#D99A65]" />
                        {s.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 mt-auto pt-1">
                    <button
                      onClick={() => {
                        setActiveProjectId(p.id);
                        navigate('/workspace/scenarios');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D99A65] text-[#100F0E] text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
                    >
                      <span>Scenarios ({linked.length})</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    {canEdit && (
                      <div className="ml-auto flex items-center gap-2">
                        <button
                          onClick={() => openEdit(p)}
                          className="p-2 border border-[#45352B] text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
                          title="Edit project"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            requestConfirm({
                              title: `Delete "${p.title}"?`,
                              description: 'This removes the project record from the workspace.',
                              confirmLabel: 'Delete Project',
                              danger: true,
                              onConfirm: () => deleteProject(p.id),
                            })
                          }
                          className="p-2 border border-[#45352B] text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </TiltCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
