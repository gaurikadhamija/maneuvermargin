import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX, ArrowRight } from 'lucide-react';

interface EntrySequenceProps {
  phase: 'loading' | 'reveal' | 'entered';
  onAdvanceToReveal: () => void;
  onEnter: () => void;
  muted: boolean;
  onToggleAudio: () => void;
}

export function EntrySequence({
  phase,
  onAdvanceToReveal,
  onEnter,
  muted,
  onToggleAudio,
}: EntrySequenceProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (phase !== 'loading') return;
    let start = performance.now();
    let raf = 0;
    const duration = 2200; // crisp, cinematic 2.2s animated road rail loader

    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        onAdvanceToReveal();
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, onAdvanceToReveal]);

  if (phase === 'entered') return null;

  return (
    <AnimatePresence>
      <motion.div
        key="entry-overlay"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        className="fixed inset-0 z-40 flex flex-col justify-between p-6 md:p-12 pointer-events-auto"
        style={{
          background:
            phase === 'loading'
              ? 'radial-gradient(ellipse at 50% 60%, rgba(25,23,21,0.55) 0%, rgba(16,15,14,0.96) 72%)'
              : 'linear-gradient(180deg, rgba(16,15,14,0.68) 0%, rgba(16,15,14,0.22) 48%, rgba(16,15,14,0.88) 100%)',
        }}
      >
        {/* Top bar during intro */}
        <div className="flex items-center justify-between">
          <span className="font-display text-sm tracking-[0.22em] text-[#EBC19C] uppercase whitespace-nowrap">
            ManeuverMargin
          </span>
          <div className="flex items-center gap-5">
            <button
              onClick={onToggleAudio}
              className="flex items-center gap-2 text-xs text-[#EBC19C]/80 hover:text-[#F4E9DD] transition-colors cursor-pointer whitespace-nowrap"
              aria-label={muted ? 'Enable ambient sound' : 'Mute ambient sound'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{muted ? 'Sound Off' : 'Sound On'}</span>
            </button>
            {phase === 'loading' && (
              <button
                onClick={onEnter}
                className="text-xs text-[#A47753] hover:text-[#F4E9DD] transition-colors cursor-pointer whitespace-nowrap"
              >
                Skip Intro
              </button>
            )}
          </div>
        </div>

        {/* Center / Loading vs Cinematic Reveal */}
        <div className="flex-1 flex flex-col items-center justify-center text-center px-4">
          {phase === 'loading' ? (
            <div className="w-full max-w-xl flex flex-col items-center gap-8">
              {/* Custom amber perspective road light-rail loader (no circular spinner) */}
              <svg
                viewBox="0 0 420 120"
                className="w-full h-28 overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="mmHorizon" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#100F0E" stopOpacity="0" />
                    <stop offset="50%" stopColor="#EBC19C" stopOpacity="1" />
                    <stop offset="100%" stopColor="#100F0E" stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="mmRail" x1="0%" y1="100%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#D99A65" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#EBC19C" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                {/* Distant horizon gleam */}
                <line
                  x1={210 - 165 * progress}
                  y1="38"
                  x2={210 + 165 * progress}
                  y2="38"
                  stroke="url(#mmHorizon)"
                  strokeWidth="1.5"
                />
                {/* Expanding perspective road rails */}
                <line
                  x1="210"
                  y1="38"
                  x2={210 - 190 * Math.min(1, progress * 1.15)}
                  y2="112"
                  stroke="url(#mmRail)"
                  strokeWidth="1.4"
                />
                <line
                  x1="210"
                  y1="38"
                  x2={210 + 190 * Math.min(1, progress * 1.15)}
                  y2="112"
                  stroke="url(#mmRail)"
                  strokeWidth="1.4"
                />
                {/* Animated dashed centerline rail */}
                <line
                  x1="210"
                  y1="38"
                  x2="210"
                  y2="112"
                  stroke="#EBC19C"
                  strokeWidth="1.6"
                  strokeOpacity={0.35 + progress * 0.65}
                  className="mm-rail-animate"
                />
                {/* Cross-trajectory arc */}
                <path
                  d="M 140 86 Q 210 64 280 86"
                  fill="none"
                  stroke="#D99A65"
                  strokeWidth="1.2"
                  strokeDasharray="160"
                  strokeDashoffset={160 * (1 - progress)}
                  strokeOpacity="0.7"
                />
                <circle
                  cx={140 + 140 * progress}
                  cy={86 - Math.sin(progress * Math.PI) * 14}
                  r="3.2"
                  fill="#F4E9DD"
                />
              </svg>

              <div className="space-y-3 w-full max-w-xs">
                <div className="h-[1px] w-full bg-[#45352B] overflow-hidden">
                  <div
                    className="h-full bg-[#D99A65] transition-[width] duration-75"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
                <p className="font-mono-num text-xs text-[#A47753] tracking-wider">
                  Initializing physics environment · {Math.round(progress * 100)}%
                </p>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-3xl space-y-6"
            >
              <p className="text-xs tracking-[0.18em] text-[#EBC19C] font-medium">
                Urban Intersection Physics Simulation
              </p>
              <h1
                className="font-display font-semibold text-[#F4E9DD] leading-[1.06] tracking-[-0.025em]"
                style={{ fontSize: 'clamp(2.4rem, 5.4vw, 4.5rem)', textWrap: 'balance' }}
              >
                The space between danger and safety.
              </h1>
              <p className="text-base md:text-lg text-[#EBC19C]/82 max-w-xl mx-auto leading-relaxed">
                Explore the physics of avoidance. Every road encounter is a moment of uncertainty.
                Every manoeuvre is a possibility. Every metre can change the outcome.
              </p>

              <div className="pt-4 flex items-center justify-center">
                <button
                  onClick={onEnter}
                  className="group inline-flex items-center gap-3 px-8 py-4 bg-[#D99A65] text-[#100F0E] font-display font-semibold text-sm tracking-wide hover:bg-[#EBC19C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Enter the Experience</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Quiet bottom line */}
        <div className="flex items-center justify-between text-xs text-[#A47753]">
          <span>Two-wheeler &amp; pedestrian kinematics</span>
          <span className="font-mono-num">Friction-circle · Sightline occlusion · Monte Carlo</span>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
