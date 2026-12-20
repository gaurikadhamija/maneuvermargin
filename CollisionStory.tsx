import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowLeft, RotateCcw } from 'lucide-react';
import { SimulationOutput } from '../simulation/types';

interface CollisionStoryProps {
  step: number;
  onStepChange: (nextStep: number) => void;
  baseline: SimulationOutput;
  redesigned: SimulationOutput;
  onOpenInterventions: () => void;
}

const STORY_CHAPTERS = [
  {
    index: '01',
    kicker: 'Baseline Encounter',
    title: 'A pedestrian emerges from behind parked steel.',
    copy: 'On an uncontrolled urban crossing, a parked hatchback absorbs the rider’s sightline until the final metres. Detection begins late—before any brake lever moves.',
  },
  {
    index: '02',
    kicker: 'Three Trajectories Illuminate',
    title: 'Physics measures every escape path honestly.',
    copy: 'Pure braking demands more runway than remains. Pure steering collides with lateral clearance and lean limits. Combined braking-and-steering shares the tyre friction circle.',
  },
  {
    index: '03',
    kicker: 'Road Transformation',
    title: 'What if we changed the road?',
    copy: 'Instead of asking a rider to perform superhuman reflexes, we redesign the street: remove kerbside parking, shift the crossing downstream, add a refuge island, and calm approach speed.',
  },
  {
    index: '04',
    kicker: 'Recalculated Outcome',
    title: 'Every metre regained reshapes survival margin.',
    copy: 'The exact same rider and pedestrian now resolve with wider sight distance, softer demand on tyre grip, and a higher Monte Carlo feasibility rate.',
  },
];

export function CollisionStory({
  step,
  onStepChange,
  baseline,
  redesigned,
  onOpenInterventions,
}: CollisionStoryProps) {
  const chapter = STORY_CHAPTERS[step] || STORY_CHAPTERS[0];
  const isTransformed = step >= 2;
  const current = isTransformed ? redesigned : baseline;
  const deltaMargin = redesigned.maneuverMarginM - baseline.maneuverMarginM;
  const deltaFeasible =
    redesigned.monteCarlo.feasibleRate - baseline.monteCarlo.feasibleRate;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-end pb-8 px-6 md:px-12 pointer-events-none">
      <div className="w-full max-w-4xl mx-auto pointer-events-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={chapter.index}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="mm-panel-deep p-6 md:p-8"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-4 mb-3">
              <div className="flex items-center gap-3 text-xs text-[#D99A65]">
                <span className="font-mono-num">{chapter.index} / 04</span>
                <span aria-hidden="true">·</span>
                <span>{chapter.kicker}</span>
              </div>
              <span className="font-mono-num text-xs text-[#A47753]">
                {isTransformed ? 'Redesigned Street' : 'Baseline Street'}
              </span>
            </div>

            <h2
              className="font-display font-semibold text-[#F4E9DD] leading-[1.1] tracking-[-0.02em] mb-3"
              style={{ fontSize: 'clamp(1.6rem, 3vw, 2.4rem)', textWrap: 'balance' }}
            >
              {chapter.title}
            </h2>
            <p className="text-sm text-[#F4E9DD]/78 leading-relaxed max-w-[66ch] mb-6">
              {chapter.copy}
            </p>

            {/* Live computed engineering comparison strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[#45352B]/75 mb-6">
              <div>
                <div className="text-[11px] text-[#A47753]">Sight distance</div>
                <div className="font-mono-num text-base font-medium text-[#F4E9DD]">
                  {current.sightline.sightDistanceM.toFixed(1)} m
                </div>
                {isTransformed && (
                  <div className="font-mono-num text-[11px] text-[#8CA67B]">
                    +{(redesigned.sightline.sightDistanceM - baseline.sightline.sightDistanceM).toFixed(1)} m
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-[#A47753]">Braking margin</div>
                <div
                  className={`font-mono-num text-base font-medium ${
                    current.maneuverMarginM >= 0 ? 'text-[#8CA67B]' : 'text-[#C75D4B]'
                  }`}
                >
                  {current.maneuverMarginM >= 0 ? '+' : ''}
                  {current.maneuverMarginM.toFixed(1)} m
                </div>
                {isTransformed && (
                  <div className="font-mono-num text-[11px] text-[#8CA67B]">
                    {deltaMargin >= 0 ? '+' : ''}
                    {deltaMargin.toFixed(1)} m gain
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-[#A47753]">Combined clearance</div>
                <div className="font-mono-num text-base font-medium text-[#F4E9DD]">
                  {current.combined.minClearanceM.toFixed(2)} m
                </div>
                {isTransformed && (
                  <div className="font-mono-num text-[11px] text-[#8CA67B]">
                    vs {baseline.combined.minClearanceM.toFixed(2)} m
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-[#A47753]">Monte Carlo feasible</div>
                <div className="font-mono-num text-base font-medium text-[#EBC19C]">
                  {current.monteCarlo.feasibleRate}%
                </div>
                {isTransformed && (
                  <div className="font-mono-num text-[11px] text-[#8CA67B]">
                    {deltaFeasible >= 0 ? '+' : ''}
                    {deltaFeasible}% trials
                  </div>
                )}
              </div>
            </div>

            {/* Chapter Controls */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {STORY_CHAPTERS.map((c, idx) => (
                  <button
                    key={c.index}
                    onClick={() => onStepChange(idx)}
                    className={`h-1.5 transition-all cursor-pointer ${
                      idx === step
                        ? 'w-10 bg-[#D99A65]'
                        : 'w-4 bg-[#45352B] hover:bg-[#A47753]'
                    }`}
                    aria-label={`Jump to chapter ${c.index}`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-3">
                {step > 0 && (
                  <button
                    onClick={() => onStepChange(step - 1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs text-[#EBC19C] border border-[#45352B] hover:border-[#A47753] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                )}

                {step < STORY_CHAPTERS.length - 1 ? (
                  <button
                    onClick={() => onStepChange(step + 1)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {step === 1 ? 'Transform the Road' : 'Next Chapter'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onStepChange(0)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs text-[#EBC19C] border border-[#45352B] hover:border-[#A47753] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restart</span>
                    </button>
                    <button
                      onClick={onOpenInterventions}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Intervention Lab</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
