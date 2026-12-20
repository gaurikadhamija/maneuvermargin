import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Play, Box, X, Check, Download } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ScenarioRecord } from '../../firebase/types';
import { PedestrianBehavior, SimulationParams } from '../../simulation/types';
import { SCENARIOS } from '../../data/scenarios';
import { exportScenarioJSON } from '../../utils/exportReports';
import { PageHeader, EmptyPanel, formatWorkspaceDate } from '../ui';
import { TiltCard } from '../visuals';
import { Diorama } from '../three3d/Diorama';

const DEFAULT_PARAMS: SimulationParams = { ...SCENARIOS[0].params };

export function ScenariosPage() {
  const {
    activeWorkspace,
    activeRole,
    projects,
    activeProjectId,
    setActiveProjectId,
    scenarios,
    createScenario,
    updateScenario,
    deleteScenario,
    loadScenarioIntoSim,
    requestConfirm,
  } = useWorkspace();
  const navigate = useNavigate();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ScenarioRecord | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [formError, setFormError] = useState<string | null>(null);

  const visibleScenarios = activeProjectId
    ? scenarios.filter((s) => s.projectId === activeProjectId)
    : scenarios;

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setProjectId(activeProjectId || projects[0]?.id || '');
    setParams({ ...SCENARIOS[0].params });
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (scn: ScenarioRecord) => {
    setEditing(scn);
    setName(scn.name);
    setDescription(scn.description || '');
    setProjectId(scn.projectId || '');
    setParams({ ...scn.configuration.params });
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Scenario name is required.');
      return;
    }
    if (editing) {
      await updateScenario(editing.id, { name, description, projectId, params });
    } else {
      await createScenario({ name, description, projectId, params });
    }
    setShowForm(false);
    setEditing(null);
  };

  if (!activeWorkspace) {
    return (
      <EmptyPanel
        title="No workspace selected"
        description="Open or create a workspace to manage saved road scenarios."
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
        kicker={`Scenarios · ${activeWorkspace.name}`}
        title="Saved Road Scenarios"
        description="Each card is a road situation you can run again and again."
        actions={
          <>
            <select
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              aria-label="Filter by project"
              className="bg-[#191715] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            {canEdit && (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Scenario</span>
              </button>
            )}
          </>
        }
      />

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-[#191715] border border-[#D99A65]/60 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
              {editing ? `Edit Scenario — ${editing.name}` : 'Create Road Scenario'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-[#A47753] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          {formError && <p className="text-xs text-[#C75D4B]">{formError}</p>}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 block md:col-span-2">
              <span className="text-xs text-[#A47753]">Scenario name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Evening Arterial — Occluded Zebra"
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs text-[#A47753]">Project</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              >
                <option value="">Unassigned</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block md:col-span-3">
              <span className="text-xs text-[#A47753]">Description</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Context, obstruction details, or expected road surface condition."
                className="w-full bg-[#100F0E] border border-[#45352B] px-3 py-2 text-xs text-[#F4E9DD]"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-[#45352B]/60 grid grid-cols-2 md:grid-cols-4 gap-4">
            <NumField
              label="Rider speed (km/h)"
              min={15}
              max={75}
              step={1}
              value={params.riderSpeedKmh}
              onChange={(v) => setParams((p) => ({ ...p, riderSpeedKmh: v }))}
            />
            <NumField
              label="Pedestrian speed (m/s)"
              min={0.6}
              max={3.2}
              step={0.1}
              value={params.pedSpeedMs}
              onChange={(v) => setParams((p) => ({ ...p, pedSpeedMs: v }))}
            />
            <NumField
              label="Reaction time (s)"
              min={0.4}
              max={1.8}
              step={0.05}
              value={params.reactionTimeS}
              onChange={(v) => setParams((p) => ({ ...p, reactionTimeS: v }))}
            />
            <NumField
              label="Friction coeff (μ)"
              min={0.25}
              max={0.9}
              step={0.02}
              value={params.friction}
              onChange={(v) => setParams((p) => ({ ...p, friction: v }))}
            />
            <NumField
              label="Visibility (m)"
              min={8}
              max={50}
              step={1}
              value={params.visibilityM}
              onChange={(v) => setParams((p) => ({ ...p, visibilityM: v }))}
            />
            <NumField
              label="Lateral space (m)"
              min={1.0}
              max={4.5}
              step={0.1}
              value={params.lateralSpaceM}
              onChange={(v) => setParams((p) => ({ ...p, lateralSpaceM: v }))}
            />
            <NumField
              label="Parked car offset (m)"
              min={1.0}
              max={10.0}
              step={0.2}
              value={params.parkedVehicleOffsetM}
              onChange={(v) => setParams((p) => ({ ...p, parkedVehicleOffsetM: v }))}
            />
            <label className="space-y-1.5 block">
              <span className="text-[11px] text-[#A47753]">Pedestrian behaviour</span>
              <select
                value={params.pedBehavior}
                onChange={(e) => setParams((p) => ({ ...p, pedBehavior: e.target.value as PedestrianBehavior }))}
                className="w-full bg-[#100F0E] border border-[#45352B] px-2.5 py-2 text-xs text-[#F4E9DD]"
              >
                <option value="steady">Steady</option>
                <option value="hesitate">Hesitate</option>
                <option value="dash">Dash</option>
                <option value="reverse">Reverse</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#EBC19C]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={params.hasParkedVehicle}
                onChange={(e) => setParams((p) => ({ ...p, hasParkedVehicle: e.target.checked }))}
              />
              <span>Parked vehicle sightline obstruction</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={params.hasRefugeIsland}
                onChange={(e) => setParams((p) => ({ ...p, hasRefugeIsland: e.target.checked }))}
              />
              <span>Central refuge island</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={params.hasTrafficCalming}
                onChange={(e) => setParams((p) => ({ ...p, hasTrafficCalming: e.target.checked }))}
              />
              <span>Traffic calming speed table</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={params.improvedLighting}
                onChange={(e) => setParams((p) => ({ ...p, improvedLighting: e.target.checked }))}
              />
              <span>Improved street lighting</span>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{editing ? 'Update Scenario' : 'Save Scenario'}</span>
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

      {canEdit && !showForm && (
        <section className="space-y-2.5">
          <div className="text-xs text-[#A47753]">Start from a ready-made situation</div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {SCENARIOS.map((preset) => (
              <TiltCard
                as="button"
                key={preset.id}
                max={6}
                onClick={() => {
                  openCreate();
                  setName(preset.title);
                  setParams({ ...preset.params });
                }}
                className="mm-card shrink-0 w-48 text-left overflow-hidden cursor-pointer"
                ariaLabel={`Start from ${preset.title}`}
              >
                <Diorama kind="scenario" params={preset.params} seed={preset.id} label={`${preset.title} 3D model`} />
                <div className="p-2.5">
                  <div className="font-display text-xs font-semibold text-[#F4E9DD]">{preset.title}</div>
                  <div className="text-[10px] text-[#A47753] truncate">{preset.subtitle}</div>
                </div>
              </TiltCard>
            ))}
          </div>
        </section>
      )}

      {visibleScenarios.length === 0 ? (
        <EmptyPanel
          title="No saved scenarios yet"
          description="Define a road encounter with speed, friction, visibility, and pedestrian behavior parameters to run reproducible physics simulations."
          action={
            canEdit && (
              <button
                onClick={openCreate}
                className="px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold cursor-pointer"
              >
                Create First Scenario
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleScenarios.map((scn, idx) => {
            const p = scn.configuration.params;
            const prj = projects.find((x) => x.id === scn.projectId);
            return (
              <TiltCard key={scn.id} max={4} className="mm-card mm-rise overflow-hidden flex flex-col">
                <div className="relative border-b border-[#45352B]/70" style={{ animationDelay: `${idx * 50}ms` }}>
                  <Diorama kind="scenario" params={p} seed={scn.id} label={`${scn.name} 3D model`} />
                  {prj && (
                    <span className="absolute left-3 top-3 px-2 py-0.5 text-[10px] bg-[#100F0E]/80 border border-[#45352B] text-[#EBC19C] max-w-[70%] truncate">{prj.title}</span>
                  )}
                </div>
                <div className="p-4 space-y-3 flex-1 flex flex-col">
                  <div>
                    <div className="font-display font-semibold text-[#F4E9DD] leading-tight">{scn.name}</div>
                    <div className="text-[11px] text-[#A47753] line-clamp-1">
                      {scn.description || `Updated ${formatWorkspaceDate(scn.updatedAt)}`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-mono-num">
                    <span className="px-2 py-0.5 border border-[#45352B] text-[#F4E9DD]">{p.riderSpeedKmh} km/h</span>
                    <span className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C]" title="Tyre-road friction">μ {p.friction.toFixed(2)}</span>
                    <span className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C]" title="Reaction time">{p.reactionTimeS.toFixed(2)} s</span>
                    <span className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C]" title="Visibility">{p.visibilityM} m{p.hasParkedVehicle ? ' · blocked' : ''}</span>
                    <span className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C] capitalize font-sans">{p.pedBehavior} · {p.pedSpeedMs} m/s</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-auto pt-1">
                    <button
                      onClick={() => {
                        loadScenarioIntoSim(scn);
                        navigate('/workspace/simulation');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#D99A65] text-[#100F0E] text-xs font-medium hover:bg-[#EBC19C] cursor-pointer whitespace-nowrap"
                      title="Run in Workspace Simulation"
                    >
                      <Play className="w-3 h-3" />
                      <span>Run</span>
                    </button>
                    <button
                      onClick={() => {
                        loadScenarioIntoSim(scn);
                        navigate('/?view=simulation');
                      }}
                      className="p-1.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                      title="Open in 3D Scenario Builder"
                    >
                      <Box className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => exportScenarioJSON(scn, activeWorkspace.name)}
                      className="p-1.5 border border-[#45352B] text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
                      title="Export JSON"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {canEdit && (
                      <div className="ml-auto flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(scn)}
                          className="p-1.5 border border-[#45352B] text-[#A47753] hover:text-[#F4E9DD] cursor-pointer"
                          title="Edit scenario"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() =>
                            requestConfirm({
                              title: `Delete "${scn.name}"?`,
                              description: 'This permanently removes the saved scenario configuration.',
                              confirmLabel: 'Delete Scenario',
                              danger: true,
                              onConfirm: () => deleteScenario(scn.id),
                            })
                          }
                          className="p-1.5 border border-[#45352B] text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                          title="Delete scenario"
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

function NumField({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="space-y-1.5 block">
      <span className="text-[11px] text-[#A47753]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full bg-[#100F0E] border border-[#45352B] px-2.5 py-2 font-mono-num text-xs text-[#F4E9DD] focus:outline-none focus:border-[#D99A65]"
      />
    </label>
  );
}
