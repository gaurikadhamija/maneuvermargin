import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { SimulationParams } from '../simulation/types';

/* ──────────────────────────────────────────────────────────────
   Shared visual primitives for the workspace dashboard.
   All values shown are driven by real engine outputs / saved data.
   ────────────────────────────────────────────────────────────── */

export const C = {
  obsidian: '#100F0E',
  charcoal: '#191715',
  espresso: '#27221E',
  edge: '#45352B',
  copper: '#A47753',
  amber: '#D99A65',
  champagne: '#EBC19C',
  ivory: '#F4E9DD',
  green: '#8CA67B',
  red: '#C75D4B',
};

export function statusHex(s: 'feasible' | 'marginal' | 'insufficient'): string {
  return s === 'feasible' ? C.green : s === 'marginal' ? C.amber : C.red;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/* ── Animated number (count-up) ───────────────────────────── */
export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  duration = 900,
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
}) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const fromRef = useRef(0);
  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - t, 3);
      const v = from + (value - from) * e;
      setShown(v);
      fromRef.current = v;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduced]);
  return (
    <>
      {prefix}
      {shown.toFixed(decimals)}
      {suffix}
    </>
  );
}

/* ── 3D tilt card (CSS perspective, pointer-driven) ───────── */
export function TiltCard({
  children,
  className = '',
  onClick,
  max = 5,
  as = 'div',
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  max?: number;
  as?: 'div' | 'button';
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const move = (e: React.PointerEvent) => {
    if (reduced || e.pointerType === 'touch' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ref.current.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg) translateZ(0)`;
    ref.current.style.setProperty('--mx', `${(px + 0.5) * 100}%`);
    ref.current.style.setProperty('--my', `${(py + 0.5) * 100}%`);
  };
  const leave = () => {
    if (ref.current) ref.current.style.transform = '';
  };
  const props = {
    ref: ref as React.Ref<never>,
    onPointerMove: move,
    onPointerLeave: leave,
    onClick,
    'aria-label': ariaLabel,
    className: `mm-tilt ${className}`,
  };
  return as === 'button' ? (
    <button type="button" {...props}>
      {children}
    </button>
  ) : (
    <div {...props}>{children}</div>
  );
}

/* ── Ring gauge ────────────────────────────────────────────── */
export function RingGauge({
  value,
  max = 100,
  size = 96,
  stroke = 8,
  color = C.amber,
  label,
  sub,
  decimals = 0,
  suffix = '%',
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: string;
  sub?: string;
  decimals?: number;
  suffix?: string;
}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div className="relative inline-flex flex-col items-center" style={{ width: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.edge} strokeWidth={stroke} opacity={0.6} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16,1,0.3,1), stroke 400ms' }}
        />
      </svg>
      <div
        className="absolute inset-0 flex flex-col items-center justify-center font-mono-num text-[#F4E9DD]"
        style={{ height: size }}
      >
        <span className="text-lg leading-none">
          <AnimatedNumber value={value} decimals={decimals} suffix={suffix} />
        </span>
        {sub && <span className="text-[9px] text-[#A47753] mt-0.5 font-sans">{sub}</span>}
      </div>
    </div>
  );
}

/* ── Segmented progress bar ─────────────────────────────────── */
export function ProgressBar({ value, color = C.amber, height = 6 }: { value: number; color?: string; height?: number }) {
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setW(Math.max(0, Math.min(100, value))));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return (
    <div className="w-full overflow-hidden" style={{ height, background: 'rgba(69,53,43,0.7)' }}>
      <div
        style={{
          width: `${w}%`,
          height: '100%',
          background: `linear-gradient(90deg, ${color}99, ${color})`,
          transition: 'width 900ms cubic-bezier(0.16,1,0.3,1)',
        }}
      />
    </div>
  );
}

/* ── Sparkline ──────────────────────────────────────────────── */
export function Sparkline({
  data,
  width = 120,
  height = 32,
  color = C.amber,
}: {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (data.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * (width - 4) + 2, height - 3 - ((d - min) / span) * (height - 6)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <path d={`${line} L${width - 2},${height} L2,${height} Z`} fill={color} opacity={0.12} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" className="mm-draw" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.5} fill={color} />
    </svg>
  );
}

/* ── Status chip ────────────────────────────────────────────── */
export function StatusChip({ status }: { status: 'feasible' | 'marginal' | 'insufficient' }) {
  const color = statusHex(status);
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] capitalize font-medium"
      style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {status}
    </span>
  );
}

/* ── Perspective road thumbnail driven by real scenario params ── */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const roadL = (y: number) => lerp(112, 14, (y - 34) / 106);
const roadR = (y: number) => lerp(128, 226, (y - 34) / 106);

export function RoadThumb({
  params,
  animated = true,
  className = '',
  tone,
}: {
  params: Partial<SimulationParams>;
  animated?: boolean;
  className?: string;
  tone?: 'feasible' | 'marginal' | 'insufficient';
}) {
  const reduced = usePrefersReducedMotion();
  const anim = animated && !reduced;
  const uid = useRef(`rt${Math.random().toString(36).slice(2, 8)}`).current;
  const speed = params.riderSpeedKmh ?? 40;
  const vis = params.visibilityM ?? 30;
  const pedX = { steady: 0.55, hesitate: 0.42, dash: 0.7, reverse: 0.48 }[params.pedBehavior ?? 'steady'];
  const yC = 96;
  const zebra = [0, 1, 2, 3, 4].map((i) => {
    const t = i / 5;
    const x0 = lerp(roadL(yC), roadR(yC), t);
    const x1 = lerp(roadL(yC), roadR(yC), t + 0.1);
    const x0b = lerp(roadL(yC + 12), roadR(yC + 12), t);
    const x1b = lerp(roadL(yC + 12), roadR(yC + 12), t + 0.1);
    return `${x0},${yC} ${x1},${yC} ${x1b},${yC + 12} ${x0b},${yC + 12}`;
  });
  const yPed = yC + 6;
  const xPed = lerp(roadL(yPed), roadR(yPed), pedX);
  const dur = Math.max(2.2, 7 - speed / 14);
  return (
    <svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" className={`w-full h-auto ${className}`} role="img" aria-label="Road scenario preview">
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d1916" />
          <stop offset="1" stopColor="#2a221c" />
        </linearGradient>
        <linearGradient id={`${uid}-road`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2e2823" />
          <stop offset="1" stopColor="#3b322b" />
        </linearGradient>
        <radialGradient id={`${uid}-fog`} cx="50%" cy="22%" r="60%">
          <stop offset="0" stopColor="#D99A65" stopOpacity={0.18 + (1 - Math.min(1, vis / 50)) * 0.3} />
          <stop offset="1" stopColor="#D99A65" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="240" height="150" fill={`url(#${uid}-sky)`} />
      {/* verges */}
      <polygon points="0,150 14,140 112,34 0,34" fill="#201b17" />
      <polygon points="240,150 226,140 128,34 240,34" fill="#201b17" />
      {/* road */}
      <polygon points={`${roadL(140)},140 ${roadR(140)},140 128,34 112,34`} fill={`url(#${uid}-road)`} />
      <polyline points={`${roadL(140)},140 112,34`} stroke={C.copper} strokeOpacity="0.5" strokeWidth="1" fill="none" />
      <polyline points={`${roadR(140)},140 128,34`} stroke={C.copper} strokeOpacity="0.5" strokeWidth="1" fill="none" />
      {/* centre dashes */}
      <line
        x1="120" y1="36" x2="120" y2="140"
        stroke={C.champagne} strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="5 7"
        className={anim ? 'mm-dash-scroll' : undefined}
      />
      <rect width="240" height="150" fill={`url(#${uid}-fog)`} />
      {/* speed table */}
      {params.hasTrafficCalming && (
        <polygon
          points={`${roadL(118)},118 ${roadR(118)},118 ${roadR(126)},126 ${roadL(126)},126`}
          fill={C.amber} fillOpacity="0.55" stroke={C.amber} strokeOpacity="0.8" strokeWidth="0.6"
        />
      )}
      {/* zebra */}
      {zebra.map((z, i) => (
        <polygon key={i} points={z} fill={C.ivory} fillOpacity="0.85" />
      ))}
      {/* refuge island */}
      {params.hasRefugeIsland && (
        <polygon
          points={`${lerp(roadL(yC), roadR(yC), 0.46)},${yC - 4} ${lerp(roadL(yC), roadR(yC), 0.54)},${yC - 4} ${lerp(roadL(yC + 14), roadR(yC + 14), 0.56)},${yC + 15} ${lerp(roadL(yC + 14), roadR(yC + 14), 0.44)},${yC + 15}`}
          fill={C.green} fillOpacity="0.8" stroke={C.ivory} strokeOpacity="0.6" strokeWidth="0.6"
        />
      )}
      {/* parked vehicle blocking sightline */}
      {params.hasParkedVehicle && (
        <g>
          <polygon points="38,100 64,100 70,126 28,126" fill="#6b4a36" stroke={C.champagne} strokeOpacity="0.5" strokeWidth="0.8" />
          <polygon points="42,100 62,100 64,108 40,108" fill="#1a1512" />
          <rect x="30" y="124" width="8" height="4" fill="#0e0c0b" />
          <rect x="60" y="124" width="8" height="4" fill="#0e0c0b" />
        </g>
      )}
      {/* street light glow */}
      {params.improvedLighting && (
        <g>
          <line x1="206" y1="120" x2="206" y2="62" stroke={C.copper} strokeWidth="2" />
          <circle cx="206" cy="60" r="14" fill={C.champagne} fillOpacity="0.16" />
          <circle cx="206" cy="60" r="3.2" fill={C.champagne} />
        </g>
      )}
      {/* pedestrian */}
      <g transform={`translate(${xPed},${yPed})`}>
        <ellipse cx="0" cy="3" rx="4" ry="1.4" fill="#000" opacity="0.4" />
        <rect x="-1.6" y="-9" width="3.2" height="9" rx="1.4" fill={C.ivory} />
        <circle cx="0" cy="-11.5" r="2.4" fill={C.champagne} />
        {anim && (
          <animateTransform
            attributeName="transform" type="translate" additive="sum"
            values="-10,0;10,0;-10,0" dur={params.pedBehavior === 'dash' ? '1.6s' : '4.6s'} repeatCount="indefinite"
          />
        )}
      </g>
      {/* approaching vehicle */}
      <g className={anim ? 'mm-car-approach' : undefined} style={anim ? { animationDuration: `${dur}s` } : { transform: 'translate(0,34px) scale(1.2)', transformOrigin: '120px 100px' }}>
        <ellipse cx="120" cy="104" rx="11" ry="2.4" fill="#000" opacity="0.45" />
        <rect x="112" y="84" width="16" height="20" rx="3" fill={tone ? statusHex(tone) : C.amber} />
        <rect x="114" y="87" width="12" height="6" rx="1.5" fill="#1a1512" />
        <rect x="113" y="102" width="3" height="2.6" fill="#EBC19C" />
        <rect x="124" y="102" width="3" height="2.6" fill="#EBC19C" />
      </g>
    </svg>
  );
}

/* ── Animated stopping-distance visualization (real numbers) ── */
export function StoppingDistanceViz({
  speedKmh,
  reactionDistM,
  brakingDistM,
  availableM,
  className = '',
}: {
  speedKmh: number;
  reactionDistM: number;
  brakingDistM: number;
  availableM: number; // distance from rider to crossing at moment hazard becomes visible
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const vehRef = useRef<SVGGElement>(null);
  const trailRef = useRef<SVGRectElement>(null);
  const [playing, setPlaying] = useState(true);
  const elapsed = useRef(0);
  const total = reactionDistM + brakingDistM;
  const scaleM = Math.max(total, availableM, 8) * 1.12;
  const X0 = 44;
  const W = 720;
  const px = (m: number) => X0 + (m / scaleM) * W;
  const safe = total <= availableM;

  useEffect(() => {
    const veh = vehRef.current;
    if (!veh) return;
    const v = speedKmh / 3.6;
    const tReact = reactionDistM / Math.max(v, 0.1);
    const tBrake = (2 * brakingDistM) / Math.max(v, 0.1);
    const hold = 1.4;
    const cycle = tReact + tBrake + hold + 0.6;
    // slow-motion factor so the motion is legible
    const slow = 2.2;
    const setPos = (m: number) => {
      veh.setAttribute('transform', `translate(${px(m).toFixed(1)},0)`);
      trailRef.current?.setAttribute('width', Math.max(0, px(m) - X0).toFixed(1));
    };
    if (reduced) {
      setPos(total);
      return;
    }
    if (!playing) {
      setPos(posAt(elapsed.current));
      return;
    }
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      elapsed.current += (now - last) / 1000 / slow;
      last = now;
      setPos(posAt(elapsed.current));
      raf = requestAnimationFrame(loop);
    };
    function posAt(raw: number) {
      const t = raw % cycle;
      let m: number;
      if (t < tReact) m = v * t;
      else if (t < tReact + tBrake) {
        const sec = t - tReact;
        m = reactionDistM + v * sec - (v * v * sec * sec) / (4 * Math.max(brakingDistM, 0.01));
        m = Math.min(m, total);
      } else m = total;
      return m;
    }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speedKmh, reactionDistM, brakingDistM, availableM, reduced, playing]);

  const crossX = px(Math.min(availableM, scaleM));
  const ticks = 5;
  return (
    <div className={`mm-persp-wrap ${className}`}>
      <svg viewBox="0 0 800 230" className="w-full h-auto" role="img"
        aria-label={`Stopping distance ${total.toFixed(1)} metres of ${availableM.toFixed(1)} metres available`}>
        <defs>
          <linearGradient id="sdv-react" x1="0" x2="1"><stop offset="0" stopColor={C.amber} stopOpacity="0.55" /><stop offset="1" stopColor={C.amber} stopOpacity="0.9" /></linearGradient>
          <linearGradient id="sdv-brake" x1="0" x2="1"><stop offset="0" stopColor="#b5603f" stopOpacity="0.8" /><stop offset="1" stopColor={C.red} stopOpacity="0.95" /></linearGradient>
        </defs>
        {/* road deck */}
        <g className="mm-road-tilt">
          <rect x="20" y="86" width="760" height="84" fill="#2a241f" stroke={C.edge} />
          <line x1="20" y1="128" x2="780" y2="128" stroke={C.champagne} strokeOpacity="0.4" strokeDasharray="14 12" className={reduced ? undefined : 'mm-dash-scroll-x'} />
          <rect ref={trailRef} x={X0} y="100" width="0" height="56" fill={C.ivory} opacity="0.05" />
          {/* zones */}
          <rect x={X0} y="176" width={px(reactionDistM) - X0} height="14" fill="url(#sdv-react)" />
          <rect x={px(reactionDistM)} y="176" width={px(total) - px(reactionDistM)} height="14" fill="url(#sdv-brake)" />
          {/* crossing */}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <rect key={i} x={crossX - 11} y={90 + i * 13} width="22" height="8" fill={C.ivory} opacity="0.85" />
          ))}
        </g>
        {/* pedestrian */}
        <g transform={`translate(${crossX},64)`}>
          <circle r="5" cy="-8" fill={C.champagne} />
          <rect x="-3" y="-4" width="6" height="16" rx="3" fill={C.ivory} />
          {!reduced && <animateTransform attributeName="transform" type="translate" additive="sum" values="0,0;0,6;0,0" dur="1.8s" repeatCount="indefinite" />}
        </g>
        {/* stop marker */}
        <line x1={px(total)} y1="80" x2={px(total)} y2="196" stroke={safe ? C.green : C.red} strokeWidth="2" strokeDasharray="4 4" />
        <g transform={`translate(${px(total)},76)`}>
          <rect x="-58" y="-20" width="116" height="18" fill={safe ? C.green : C.red} fillOpacity="0.18" stroke={safe ? C.green : C.red} />
          <text textAnchor="middle" y="-7" fontSize="11" fill={C.ivory} fontFamily="IBM Plex Mono, monospace">stops @ {total.toFixed(1)} m</text>
        </g>
        {/* vehicle */}
        <g ref={vehRef} transform={`translate(${X0},0)`}>
          <g transform="translate(-30,104)">
            <ellipse cx="30" cy="50" rx="30" ry="4" fill="#000" opacity="0.4" />
            <rect x="0" y="14" width="58" height="28" rx="7" fill={safe ? C.amber : C.red} />
            <rect x="34" y="18" width="18" height="20" rx="3" fill="#1a1512" />
            <rect x="52" y="22" width="6" height="12" fill={C.champagne} />
          </g>
        </g>
        {/* legend / axis */}
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const m = (scaleM / ticks) * i;
          return (
            <g key={i}>
              <line x1={px(m)} x2={px(m)} y1="196" y2="202" stroke={C.copper} />
              <text x={px(m)} y="216" textAnchor="middle" fontSize="10" fill={C.copper} fontFamily="IBM Plex Mono, monospace">{m.toFixed(0)}m</text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 pt-1 text-[11px]">
        <span className="inline-flex items-center gap-1.5 text-[#EBC19C]"><i className="w-3 h-2 inline-block" style={{ background: C.amber }} />Reaction {reactionDistM.toFixed(1)} m</span>
        <span className="inline-flex items-center gap-1.5 text-[#EBC19C]"><i className="w-3 h-2 inline-block" style={{ background: C.red }} />Braking {brakingDistM.toFixed(1)} m</span>
        <span className="inline-flex items-center gap-1.5 text-[#EBC19C]"><i className="w-3 h-2 inline-block bg-[#F4E9DD]/80" />Crossing seen at {availableM.toFixed(1)} m</span>
        <span className="inline-flex gap-1.5">
          <button type="button" onClick={() => setPlaying((p) => !p)} className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer">{playing ? 'Pause' : 'Play'}</button>
          <button type="button" onClick={() => { elapsed.current = 0; setPlaying(true); }} className="px-2 py-0.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer">Replay</button>
        </span>
        <span className="ml-auto font-medium" style={{ color: safe ? C.green : C.red }}>
          {safe ? `Stops ${(availableM - total).toFixed(1)} m short of the crossing` : `Short by ${(total - availableM).toFixed(1)} m`}
        </span>
      </div>
    </div>
  );
}

/* ── Before / After comparison with draggable divider ──────── */
export function BeforeAfter({
  before,
  after,
  beforeLabel = 'Before',
  afterLabel = 'After',
  beforeTone,
  afterTone,
}: {
  before: Partial<SimulationParams>;
  after: Partial<SimulationParams>;
  beforeLabel?: string;
  afterLabel?: string;
  beforeTone?: 'feasible' | 'marginal' | 'insufficient';
  afterTone?: 'feasible' | 'marginal' | 'insufficient';
}) {
  const [pos, setPos] = useState(50);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const update = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div
      ref={wrap}
      className="relative overflow-hidden border border-[#45352B] select-none touch-none cursor-ew-resize"
      onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); update(e.clientX); }}
      onPointerMove={(e) => drag.current && update(e.clientX)}
      onPointerUp={() => { drag.current = false; }}
    >
      <RoadThumb params={after} tone={afterTone} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <RoadThumb params={before} tone={beforeTone} />
      </div>
      <div className="absolute top-0 bottom-0 w-px bg-[#EBC19C]" style={{ left: `${pos}%` }}>
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#D99A65] border-2 border-[#100F0E] flex items-center justify-center text-[#100F0E] text-[10px] font-bold shadow-lg">⇆</div>
      </div>
      <span className="absolute left-2 top-2 px-2 py-0.5 text-[10px] bg-[#100F0E]/80 text-[#EBC19C] border border-[#45352B]">{beforeLabel}</span>
      <span className="absolute right-2 top-2 px-2 py-0.5 text-[10px] bg-[#100F0E]/80 text-[#8CA67B] border border-[#8CA67B]/50">{afterLabel}</span>
      <input
        type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Compare before and after" className="sr-only"
      />
    </div>
  );
}

/* ── Lightweight Three.js hero: moving traffic + crossing pedestrian ── */
export function HeroRoad3D({
  className = '',
  fallbackParams,
  riskTone = 'marginal',
}: {
  className?: string;
  fallbackParams?: Partial<SimulationParams>;
  riskTone?: 'feasible' | 'marginal' | 'insufficient';
}) {
  const mount = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block';

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x120f0d, 14, 46);
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 80);
    camera.position.set(6.2, 4.4, 9);
    camera.lookAt(0, 0.4, -6);

    scene.add(new THREE.HemisphereLight(0xebc19c, 0x2a1f18, 2.2));
    const sun = new THREE.DirectionalLight(0xffd7ad, 2.6);
    sun.position.set(-6, 9, 4);
    scene.add(sun);

    const mat = (c: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0.1 });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 120), mat(0x2b2521, 0.95));
    road.rotation.x = -Math.PI / 2;
    road.position.z = -30;
    scene.add(road);
    for (const s of [-1, 1]) {
      const verge = new THREE.Mesh(new THREE.PlaneGeometry(14, 120), mat(0x1c1714, 1));
      verge.rotation.x = -Math.PI / 2;
      verge.position.set(s * 10.5, -0.01, -30);
      scene.add(verge);
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 120), mat(0x6e5440));
      kerb.position.set(s * 3.6, 0.09, -30);
      scene.add(kerb);
    }
    // scrolling centre dashes
    const dashes: THREE.Mesh[] = [];
    const dashGeo = new THREE.BoxGeometry(0.12, 0.01, 1.6);
    const dashMat = mat(0xebc19c, 0.6);
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Mesh(dashGeo, dashMat);
      d.position.set(0, 0.01, 8 - i * 4);
      dashes.push(d);
      scene.add(d);
    }
    // zebra crossing
    const zebraZ = -3;
    for (let i = 0; i < 9; i++) {
      const z = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.012, 2.6), mat(0xf4e9dd, 0.7));
      z.position.set(-3 + i * 0.75, 0.012, zebraZ);
      scene.add(z);
    }
    // street lamps
    for (let i = 0; i < 5; i++) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4, 8), mat(0x6e5440));
      pole.position.set(4.2, 2, 4 - i * 9);
      scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), new THREE.MeshBasicMaterial({ color: 0xebc19c }));
      bulb.position.set(3.7, 4, 4 - i * 9);
      scene.add(bulb);
    }
    // vehicles
    const toneColor = riskTone === 'feasible' ? 0x8ca67b : riskTone === 'insufficient' ? 0xc75d4b : 0xd99a65;
    const makeCar = (color: number) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 2.4), mat(color, 0.45));
      body.position.y = 0.45;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 1.2), mat(0x1a1512, 0.3));
      cab.position.set(0, 0.9, 0.1);
      g.add(body, cab);
      for (const [x, z] of [[-0.62, -0.8], [0.62, -0.8], [-0.62, 0.8], [0.62, 0.8]]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12), mat(0x0e0c0b));
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.28, z);
        g.add(w);
      }
      return g;
    };
    const hero = makeCar(toneColor);
    hero.position.set(1.1, 0, 14);
    scene.add(hero);
    const other = makeCar(0x6e5440);
    other.rotation.y = Math.PI;
    other.position.set(-1.2, 0, -30);
    scene.add(other);
    const parked = makeCar(0x8a6a50);
    parked.position.set(2.9, 0, 1.6);
    parked.scale.setScalar(0.9);
    scene.add(parked);

    // pedestrian
    const ped = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.7, 4, 8), mat(0xf4e9dd, 0.6));
    torso.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), mat(0xebc19c, 0.6));
    head.position.y = 1.55;
    ped.add(torso, head);
    ped.position.set(-3.2, 0, zebraZ);
    scene.add(ped);

    // warning ring under pedestrian
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 28), new THREE.MeshBasicMaterial({ color: toneColor, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    scene.add(ring);

    const resize = () => {
      const w = el.clientWidth || 600;
      const h = el.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 });
    io.observe(el);
    const clock = new THREE.Clock();
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      const t = clock.getElapsedTime();
      const cyc = (t % 9) / 9;
      // hero car approaches, then brakes to a stop as the pedestrian crosses
      const eased = cyc < 0.5 ? cyc / 0.5 : 1;
      hero.position.z = 14 - (1 - Math.pow(1 - eased, 2)) * 13.6;
      hero.rotation.x = cyc > 0.3 && cyc < 0.5 ? 0.025 : 0; // nose-dip while braking
      other.position.z = -30 + ((t * 5) % 60);
      dashes.forEach((d, i) => { d.position.z = 8 - ((i * 4 + t * 6) % 64); });
      const pedPhase = (cyc - 0.15) / 0.7;
      ped.position.x = -3.2 + Math.max(0, Math.min(1, pedPhase)) * 6.4;
      ped.position.y = Math.abs(Math.sin(t * 7)) * 0.04;
      ring.position.x = ped.position.x;
      const s = 1 + Math.sin(t * 4) * 0.12;
      ring.scale.set(s, s, s);
      camera.position.x = 6.2 + Math.sin(t * 0.25) * 0.5;
      camera.lookAt(0, 0.4, -6);
      renderer.render(scene, camera);
    };
    if (reduced) {
      hero.position.z = 1.2;
      ped.position.x = 0.5;
      ring.position.x = 0.5;
      renderer.render(scene, camera);
    } else {
      raf = requestAnimationFrame(frame);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
        else mm?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reduced, riskTone]);

  if (failed) {
    return (
      <div className={`${className} flex items-center justify-center bg-[#191715]`}>
        <div className="w-full max-w-md"><RoadThumb params={fallbackParams ?? {}} /></div>
      </div>
    );
  }
  return <div ref={mount} className={className} aria-hidden />;
}

/* ── Small helpers ─────────────────────────────────────────── */
export function SectionCard({
  title,
  action,
  children,
  className = '',
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`mm-card ${className}`}>
      {(title || action) && (
        <div className="px-5 py-3.5 border-b border-[#45352B]/70 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
