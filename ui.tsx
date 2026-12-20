import React from 'react';
import { ProjectStatus } from '../firebase/types';

export function formatWorkspaceDate(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    return ts;
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  if (ts instanceof Date) {
    return ts.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return 'Recent';
}

export function statusTextColor(status: 'feasible' | 'marginal' | 'insufficient'): string {
  if (status === 'feasible') return 'text-[#8CA67B]';
  if (status === 'marginal') return 'text-[#D99A65]';
  return 'text-[#C75D4B]';
}

export function projectStatusLabel(status: ProjectStatus): string {
  if (status === 'planning') return 'Planning';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'analysis_complete') return 'Analysis Complete';
  return 'Archived';
}

export function projectStatusColor(status: ProjectStatus): string {
  if (status === 'analysis_complete') return 'text-[#8CA67B]';
  if (status === 'in_progress') return 'text-[#D99A65]';
  if (status === 'archived') return 'text-[#A47753]/70';
  return 'text-[#EBC19C]';
}

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#45352B]/70">
      <div className="space-y-1.5 min-w-0">
        {kicker && (
          <div className="text-[11px] font-medium tracking-[0.14em] text-[#D99A65]">
            {kicker}
          </div>
        )}
        <h1 className="font-display text-2xl md:text-3xl font-semibold text-[#F4E9DD] tracking-[-0.015em] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-[#A47753] max-w-[68ch] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function EmptyPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-[#191715] border border-[#45352B]/80 p-10 md:p-12 text-center space-y-3">
      <h3 className="font-display text-base font-semibold text-[#F4E9DD]">{title}</h3>
      <p className="text-xs md:text-sm text-[#A47753] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
