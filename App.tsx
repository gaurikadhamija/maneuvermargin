import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Volume2, VolumeX, Menu, X, LayoutDashboard } from 'lucide-react';
import {
  AppView,
  ExperienceMode,
  InterventionState,
  ManeuverMode,
  ScenarioDefinition,
  SimulationParams,
} from './simulation/types';
import {
  DEFAULT_INTERVENTIONS,
  applyInterventions,
  runSimulation,
} from './simulation/engine';
import { SCENARIOS } from './data/scenarios';
import { ambientAudio } from './audio/ambientAudio';
import {
  CameraPreset,
  IntersectionScene,
} from './three/IntersectionScene';
import { EntrySequence } from './components/EntrySequence';
import { ScenarioArchive } from './components/ScenarioArchive';
import { SimulationHUD } from './components/SimulationHUD';
import { CollisionStory } from './components/CollisionStory';
import { InterventionLab } from './components/InterventionLab';
import { EngineeringDossiers } from './components/EngineeringDossiers';
import { useWorkspace } from './context/WorkspaceContext';

const NAV_ITEMS: { view: AppView; label: string }[] = [
  { view: 'explore', label: 'Explore' },
  { view: 'scenarios', label: 'Scenarios' },
  { view: 'simulation', label: 'Simulation' },
  { view: 'interventions', label: 'Interventions' },
  { view: 'dossiers', label: 'Dossiers' },
];

export default function App() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    simParams: params,
    setSimParams: setParams,
    simMode: activeMode,
    setSimMode: setActiveMode,
    interventions,
    setInterventions,
    activeScenarioMeta,
    setActiveScenarioMeta,
    enterDemoMode,
  } = useWorkspace();

  const initialViewParam = searchParams.get('view') as AppView | null;
  const [entryPhase, setEntryPhase] = useState<'loading' | 'reveal' | 'entered'>(
    initialViewParam ? 'entered' : 'loading'
  );
  const [activeView, setActiveView] = useState<AppView>(
    initialViewParam && ['explore', 'scenarios', 'simulation', 'story', 'interventions', 'dossiers'].includes(initialViewParam)
      ? initialViewParam
      : 'explore'
  );
  const experienceMode: ExperienceMode = 'exploration';
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [muted, setMuted] = useState(true);

  const [activeScenarioId, setActiveScenarioId] = useState<string>(SCENARIOS[0].id);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('angled');

  // Collision / Restoration storytelling chapter step (0..3)
  const [storyStep, setStoryStep] = useState<number>(0);

  // Playback state
  const [simTimeS, setSimTimeS] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const lastFrameRef = useRef<number>(performance.now());

  // Compute baseline (no interventions) & live active simulation
  const baselineOutput = useMemo(() => runSimulation(params), [params]);

  const modifiedParams = useMemo(
    () => applyInterventions(params, interventions),
    [params, interventions]
  );
  const modifiedOutput = useMemo(
    () => runSimulation(modifiedParams),
    [modifiedParams]
  );

  // Collision story uses baseline (steps 0-1) vs full redesign (steps 2-3)
  const storyRedesignedOutput = useMemo(() => {
    const redesignedParams = applyInterventions(SCENARIOS[0].params, {
      removeObstruction: true,
      reduceSpeed: true,
      relocateCrossing: true,
      addRefugeIsland: true,
      trafficCalming: true,
      improveVisibility: true,
    });
    return runSimulation(redesignedParams);
  }, []);

  const storyBaselineOutput = useMemo(
    () => runSimulation(SCENARIOS[0].params),
    []
  );

  const sceneOutput = useMemo(() => {
    if (activeView === 'story') {
      return storyStep >= 2 ? storyRedesignedOutput : storyBaselineOutput;
    }
    if (activeView === 'interventions') {
      return modifiedOutput;
    }
    return baselineOutput;
  }, [
    activeView,
    storyStep,
    storyBaselineOutput,
    storyRedesignedOutput,
    modifiedOutput,
    baselineOutput,
  ]);

  const activeScenario =
    SCENARIOS.find((s) => s.id === activeScenarioId) || SCENARIOS[0];

  // Smooth simulation clock driving rider/pedestrian/scrubber
  useEffect(() => {
    const shouldAdvance =
      entryPhase === 'entered' &&
      isPlaying &&
      (activeView === 'simulation' ||
        activeView === 'interventions' ||
        activeView === 'story');

    if (!shouldAdvance) return;

    lastFrameRef.current = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      setSimTimeS((prev) => {
        const next = prev + dt;
        return next >= sceneOutput.durationS ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [entryPhase, isPlaying, activeView, sceneOutput.durationS]);

  const handleToggleAudio = useCallback(() => {
    const nextMuted = ambientAudio.toggle();
    setMuted(nextMuted);
  }, []);

  const handleEnter = useCallback(() => {
    setEntryPhase('entered');
    ambientAudio.playCue(440);
  }, []);

  const handleSelectScenario = useCallback(
    (scenario: ScenarioDefinition) => {
      setActiveScenarioId(scenario.id);
      setParams({ ...scenario.params });
      setActiveMode(scenario.defaultMode);
      setActiveScenarioMeta({ name: scenario.title });
      setInterventions({ ...DEFAULT_INTERVENTIONS });
      setSimTimeS(0);
      ambientAudio.playCue(360);
    },
    [setParams, setActiveMode, setActiveScenarioMeta, setInterventions]
  );

  const handleOpenSimulation = useCallback(
    (scenario: ScenarioDefinition) => {
      handleSelectScenario(scenario);
      setActiveView('simulation');
      setIsPlaying(true);
      setSimTimeS(0);
    },
    [handleSelectScenario]
  );

  const handleParamChange = useCallback(
    <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => {
      setParams((prev) => ({ ...prev, [key]: value }));
    },
    [setParams]
  );

  const handleToggleIntervention = useCallback(
    (key: keyof InterventionState) => {
      setInterventions((prev) => ({ ...prev, [key]: !prev[key] }));
      ambientAudio.playCue(420);
    },
    [setInterventions]
  );

  const handleNavigate = useCallback((view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    if (view === 'story') {
      setStoryStep(0);
      setSimTimeS(0);
      setIsPlaying(true);
    } else if (view === 'simulation' || view === 'interventions') {
      setSimTimeS(0);
      setIsPlaying(true);
    }
    ambientAudio.playCue(300);
  }, []);

  const handleOpenWorkspaceRoute = useCallback(
    (subpath = '/workspace/overview') => {
      setMobileMenuOpen(false);
      ambientAudio.playCue(400);
      navigate(subpath);
    },
    [navigate]
  );

  const handleOpenDemoWorkspace = useCallback(() => {
    enterDemoMode();
    navigate('/workspace/overview');
  }, [enterDemoMode, navigate]);

  const showComparisonGhost =
    (activeView === 'interventions' &&
      Object.values(interventions).some(Boolean)) ||
    (activeView === 'story' && storyStep >= 2);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative w-full h-screen overflow-hidden bg-[#100F0E] text-[#F4E9DD]">
        {/* Persistent Full-Viewport 3D Urban Intersection Engine (ONLY mounted on landing route /) */}
        <IntersectionScene
          simOutput={sceneOutput}
          baselineOutput={
            activeView === 'story' ? storyBaselineOutput : baselineOutput
          }
          activeMode={activeView === 'story' ? 'all' : activeMode}
          simTimeS={simTimeS}
          isPlaying={isPlaying}
          entryPhase={entryPhase}
          activeView={activeView}
          experienceMode={experienceMode}
          cameraPreset={cameraPreset}
          showComparisonGhost={showComparisonGhost}
          storyTransformed={storyStep >= 2}
        />

        {/* Cinematic Opening Sequence */}
        <EntrySequence
          phase={entryPhase}
          onAdvanceToReveal={() => setEntryPhase('reveal')}
          onEnter={handleEnter}
          muted={muted}
          onToggleAudio={handleToggleAudio}
        />

        {/* Main Landing / 3D Explorer Shell */}
        {entryPhase === 'entered' && (
          <>
            {/* Strict 3-Zone Top Navigation Bar */}
            <header
              className="fixed top-0 left-0 right-0 z-30 h-16 px-6 md:px-10 flex items-center justify-between gap-8"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16,15,14,0.88) 0%, rgba(16,15,14,0.0) 100%)',
              }}
            >
              {/* Zone 1: Brand wordmark */}
              <button
                onClick={() => handleNavigate('explore')}
                className="font-display text-base font-semibold tracking-[0.14em] text-[#F4E9DD] hover:text-[#EBC19C] transition-colors cursor-pointer uppercase whitespace-nowrap shrink-0"
              >
                ManeuverMargin
              </button>

              {/* Zone 2: 5 concise single-line text links */}
              <nav
                className="hidden md:flex items-center gap-7 text-xs font-medium"
                aria-label="Primary navigation"
              >
                {NAV_ITEMS.map((item) => {
                  const isActive = activeView === item.view;
                  return (
                    <button
                      key={item.view}
                      onClick={() => handleNavigate(item.view)}
                      className={`relative py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'text-[#F4E9DD]'
                          : 'text-[#A47753] hover:text-[#EBC19C]'
                      }`}
                    >
                      {item.label}
                      {isActive && (
                        <motion.span
                          layoutId="mm-nav-underline"
                          className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#D99A65]"
                          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Zone 3: Single clear Workspace entry */}
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => handleOpenWorkspaceRoute('/workspace/overview')}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-[#45352B] bg-[#191715]/90 text-[#EBC19C] hover:border-[#D99A65] hover:text-[#F4E9DD] transition-colors cursor-pointer whitespace-nowrap shrink-0 text-xs font-display font-semibold"
                  title="Open Full-Page Engineering Workspace"
                >
                  <LayoutDashboard className="w-3.5 h-3.5 text-[#D99A65]" />
                  <span>Workspace</span>
                </button>
                <button
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="md:hidden p-2 text-[#EBC19C] hover:text-[#F4E9DD] cursor-pointer"
                  aria-label="Toggle navigation menu"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            </header>

            {/* Mobile menu drawer */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  className="fixed top-16 left-0 right-0 z-30 mm-panel-deep p-5 flex flex-col gap-3 md:hidden"
                >
                  {NAV_ITEMS.map((item) => (
                    <button
                      key={item.view}
                      onClick={() => handleNavigate(item.view)}
                      className={`text-left py-2 text-sm cursor-pointer ${
                        activeView === item.view
                          ? 'text-[#D99A65] font-medium'
                          : 'text-[#F4E9DD]/80'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                  <button
                    onClick={() => handleOpenWorkspaceRoute('/workspace/overview')}
                    className="mt-2 py-2.5 px-4 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold text-center cursor-pointer"
                  >
                    Open Workspace
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Landing & 3D Views */}
            {activeView === 'explore' && (
              <div className="fixed inset-0 z-20 flex flex-col justify-end pb-10 px-6 md:px-12 pointer-events-none">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 max-w-7xl mx-auto w-full">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                    className="max-w-xl pointer-events-auto space-y-5"
                  >
                    <p className="text-xs tracking-[0.16em] text-[#D99A65] font-medium">
                      Road-Safety Simulation Universe
                    </p>
                    <h1
                      className="font-display font-semibold text-[#F4E9DD] leading-[1.06] tracking-[-0.025em]"
                      style={{
                        fontSize: 'clamp(2.2rem, 4.4vw, 3.8rem)',
                        textWrap: 'balance',
                      }}
                    >
                      Every metre can change the outcome.
                    </h1>
                    <p className="text-sm md:text-base text-[#EBC19C]/82 leading-relaxed max-w-[54ch]">
                      Drag to orbit the night intersection. Watch live braking, evasive
                      steering, and combined friction-circle trajectories respond to real
                      urban sightline geometry.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        onClick={() => handleNavigate('simulation')}
                        className="group inline-flex items-center gap-2.5 px-6 py-3 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold tracking-wide hover:bg-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Start Simulation</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </button>
                      <button
                        onClick={handleOpenDemoWorkspace}
                        className="inline-flex items-center gap-2 px-5 py-3 text-xs font-medium text-[#F4E9DD] border border-[#45352B] bg-[#191715]/85 hover:border-[#D99A65] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>Demo Workspace</span>
                      </button>
                      <button
                        onClick={() => handleNavigate('story')}
                        className="inline-flex items-center gap-2 px-4 py-3 text-xs font-medium text-[#EBC19C] hover:text-[#F4E9DD] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>What If We Changed the Road?</span>
                      </button>
                    </div>
                  </motion.div>

                  {/* Quiet live encounter summary + sound toggle */}
                  <div className="flex flex-col items-start lg:items-end gap-4 pointer-events-auto">
                    <div className="flex items-center gap-6 text-xs font-mono-num text-[#EBC19C]/85">
                      <div>
                        <span className="text-[#A47753] mr-2">Stop dist</span>
                        <span>{baselineOutput.requiredStopDistM.toFixed(1)} m</span>
                      </div>
                      <div>
                        <span className="text-[#A47753] mr-2">Sightline</span>
                        <span>{baselineOutput.sightline.sightDistanceM.toFixed(1)} m</span>
                      </div>
                      <div>
                        <span className="text-[#A47753] mr-2">Feasible</span>
                        <span>{baselineOutput.monteCarlo.feasibleRate}%</span>
                      </div>
                    </div>

                    <button
                      onClick={handleToggleAudio}
                      className="inline-flex items-center gap-2 text-xs text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer"
                      aria-label={muted ? 'Unmute ambient sound' : 'Mute ambient sound'}
                    >
                      {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{muted ? 'Ambient Sound Off' : 'Ambient Sound On'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeView === 'scenarios' && (
              <ScenarioArchive
                scenarios={SCENARIOS}
                activeScenarioId={activeScenarioId}
                onSelectScenario={handleSelectScenario}
                onOpenSimulation={handleOpenSimulation}
              />
            )}

            {activeView === 'simulation' && (
              <SimulationHUD
                params={params}
                simOutput={baselineOutput}
                activeMode={activeMode}
                onModeChange={setActiveMode}
                onParamChange={handleParamChange}
                simTimeS={simTimeS}
                isPlaying={isPlaying}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onReplay={() => {
                  setSimTimeS(0);
                  setIsPlaying(true);
                }}
                onScrub={(t) => {
                  setIsPlaying(false);
                  setSimTimeS(t);
                }}
                cameraPreset={cameraPreset}
                onCameraPreset={setCameraPreset}
                scenarioTitle={activeScenarioMeta?.name || `${activeScenario.index} · ${activeScenario.title}`}
                onSaveToWorkspace={() => handleOpenWorkspaceRoute('/workspace/simulation')}
              />
            )}

            {activeView === 'story' && (
              <CollisionStory
                step={storyStep}
                onStepChange={(s) => {
                  setStoryStep(s);
                  setSimTimeS(0);
                  setIsPlaying(true);
                  ambientAudio.playCue(s >= 2 ? 480 : 320);
                }}
                baseline={storyBaselineOutput}
                redesigned={storyRedesignedOutput}
                onOpenInterventions={() => handleNavigate('interventions')}
              />
            )}

            {activeView === 'interventions' && (
              <InterventionLab
                interventions={interventions}
                onToggleIntervention={handleToggleIntervention}
                onResetInterventions={() => setInterventions({ ...DEFAULT_INTERVENTIONS })}
                onApplyAll={() =>
                  setInterventions({
                    removeObstruction: true,
                    reduceSpeed: true,
                    relocateCrossing: true,
                    addRefugeIsland: true,
                    trafficCalming: true,
                    improveVisibility: true,
                  })
                }
                baseline={baselineOutput}
                modified={modifiedOutput}
                onSaveExperiment={() => handleOpenWorkspaceRoute('/workspace/interventions')}
              />
            )}

            {activeView === 'dossiers' && (
              <EngineeringDossiers simOutput={sceneOutput} />
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}
