import React, { useState } from 'react';
import { statusHex } from '../visuals';

interface Run { id: string; name: string; results: { minClearanceM: number; combinedStatus: 'feasible' | 'marginal' | 'insufficient'; stoppingDistanceM: number; monteCarloFeasibleRate: number } }

/** Chronological run timeline: position = order, height = minimum clearance, ring = Monte-Carlo feasible rate. */
export function RunTimeline({ runs, selected = [], onSelect }: { runs: Run[]; selected?: string[]; onSelect?: (id: string) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = [...runs].reverse().slice(-30); // oldest → newest
  if (data.length < 2) return null;
  const W = 760, H = 190, L = 40, R = 16, T = 16, B = 26;
  const vals = data.map((d) => d.results.minClearanceM);
  const hi = Math.max(1, ...vals), lo = Math.min(-0.5, ...vals);
  const x = (i: number) => L + (i / (data.length - 1)) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.results.minClearanceM).toFixed(1)}`).join(' ');
  const h = hover != null ? data[hover] : null;
  return (
    <div className="mm-card p-4 space-y-2">
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Run timeline</h2>
        <span className="text-[11px] text-[#A47753]">Height: closest gap (m) · ring: feasible trials · click a run to compare</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Timeline of ${data.length} simulation runs by minimum clearance`}>
          <rect x={L} y={y(0)} width={W - L - R} height={H - B - y(0)} fill="#C75D4B" opacity="0.08" />
          {[Math.ceil(lo), 0, Math.floor(hi)].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#C75D4B' : '#2C251F'} strokeDasharray={v === 0 ? '' : '3 4'} strokeWidth={v === 0 ? 1.2 : 1} />
              <text x={L - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#A47753" fontFamily="IBM Plex Mono, monospace">{v}</text>
            </g>
          ))}
          <path d={path} fill="none" stroke="#6E5440" strokeWidth="1.4" />
          {data.map((d, i) => {
            const on = selected.includes(d.id);
            const r = 5 + (d.results.monteCarloFeasibleRate / 100) * 5;
            return (
              <g key={d.id} className="cursor-pointer" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(d.id)}>
                <line x1={x(i)} x2={x(i)} y1={y(d.results.minClearanceM)} y2={y(0)} stroke={statusHex(d.results.combinedStatus)} opacity="0.35" />
                <circle cx={x(i)} cy={y(d.results.minClearanceM)} r={r} fill="none" stroke={statusHex(d.results.combinedStatus)} strokeWidth="1" opacity="0.55" />
                <circle cx={x(i)} cy={y(d.results.minClearanceM)} r={on ? 5.5 : 3.6} fill={statusHex(d.results.combinedStatus)} stroke={on ? '#F4E9DD' : 'none'} strokeWidth="1.5" />
              </g>
            );
          })}
          <text x={L} y={H - 8} fontSize="10" fill="#A47753" fontFamily="IBM Plex Mono, monospace">oldest</text>
          <text x={W - R} y={H - 8} textAnchor="end" fontSize="10" fill="#A47753" fontFamily="IBM Plex Mono, monospace">latest</text>
        </svg>
        {h && hover != null && (
          <div className="absolute pointer-events-none px-2.5 py-1.5 bg-[#100F0E] border border-[#45352B] text-[11px] text-[#F4E9DD] font-mono-num"
            style={{ left: `${(x(hover) / W) * 100}%`, top: 0, transform: 'translateX(-50%)' }}>
            <div className="font-sans font-medium truncate max-w-[180px]">{h.name}</div>
            <div className="text-[#EBC19C]">{h.results.minClearanceM.toFixed(2)} m · stop {h.results.stoppingDistanceM.toFixed(1)} m · {Math.round(h.results.monteCarloFeasibleRate)}% ok</div>
          </div>
        )}
      </div>
    </div>
  );
}
