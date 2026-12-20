import { Download, FileSpreadsheet, FileText, Trash2 } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  exportComprehensivePDF,
  exportInterventionPDF,
  exportProjectSummaryPDF,
  exportSimulationRunsCSV,
} from '../../utils/exportReports';
import { TiltCard } from '../visuals';
import { PageHeader, EmptyPanel, formatWorkspaceDate } from '../ui';

export function ReportsPage() {
  const {
    isDemo,
    activeWorkspace,
    activeRole,
    projects,
    scenarios,
    runs,
    experiments,
    reports,
    logReport,
    deleteReport,
  } = useWorkspace();

  const canEdit = activeRole === 'owner' || activeRole === 'editor';

  if (!activeWorkspace) {
    return (
      <EmptyPanel
        title="No workspace selected"
        description="Select a workspace to generate downloadable PDF and CSV engineering reports."
      />
    );
  }

  const handleFullPdf = async () => {
    exportComprehensivePDF(activeWorkspace, projects, scenarios, runs, experiments, isDemo);
    await logReport({
      title: `${activeWorkspace.name} — Full Study Report`,
      format: 'pdf',
      scope: 'workspace',
      summary: `Included ${projects.length} projects, ${scenarios.length} scenarios, ${runs.length} runs, and ${experiments.length} intervention comparisons.`,
    });
  };

  const handleSummaryPdf = async () => {
    exportProjectSummaryPDF(activeWorkspace, projects, scenarios, runs);
    await logReport({
      title: `${activeWorkspace.name} — Executive Summary`,
      format: 'pdf',
      scope: 'workspace',
      summary: `Summary of ${projects.length} projects and ${runs.length} simulation runs.`,
    });
  };

  const handleRunsCsv = async () => {
    exportSimulationRunsCSV(runs, activeWorkspace.name);
    await logReport({
      title: `${activeWorkspace.name} — Simulation Runs CSV`,
      format: 'csv',
      scope: 'workspace',
      summary: `Tabular export of ${runs.length} simulation records.`,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`Reports & Exports · ${activeWorkspace.name}`}
        title="Engineering Reports"
        description="Pick a format, download in one click."
      />

      {/* Export Generators */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <TiltCard className="mm-card p-6 flex flex-col justify-between gap-4" max={4}>
          <div className="space-y-2">
            <span className="w-10 h-10 flex items-center justify-center bg-[#D99A65]/15 border border-[#D99A65]/40"><FileText className="w-5 h-5 text-[#D99A65]" /></span>
            <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
              Full Engineering Report (PDF)
            </h2>
            <p className="text-xs text-[#A47753] leading-relaxed">
              Counts, run results, comparison bars and limitations.
            </p>
          </div>
          <button
            onClick={handleFullPdf}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#D99A65] text-[#100F0E] font-display text-xs font-semibold hover:bg-[#EBC19C] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Full PDF</span>
          </button>
        </TiltCard>

        <TiltCard className="mm-card p-6 flex flex-col justify-between gap-4" max={4}>
          <div className="space-y-2">
            <span className="w-10 h-10 flex items-center justify-center bg-[#EBC19C]/10 border border-[#EBC19C]/30"><FileText className="w-5 h-5 text-[#EBC19C]" /></span>
            <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
              Workspace Summary (PDF)
            </h2>
            <p className="text-xs text-[#A47753] leading-relaxed">
              A one-page briefing of projects and recent runs.
            </p>
          </div>
          <button
            onClick={handleSummaryPdf}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#45352B] bg-[#100F0E] text-xs text-[#F4E9DD] hover:border-[#D99A65] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Summary PDF</span>
          </button>
        </TiltCard>

        <TiltCard className="mm-card p-6 flex flex-col justify-between gap-4" max={4}>
          <div className="space-y-2">
            <span className="w-10 h-10 flex items-center justify-center bg-[#8CA67B]/10 border border-[#8CA67B]/30"><FileSpreadsheet className="w-5 h-5 text-[#8CA67B]" /></span>
            <h2 className="font-display text-base font-semibold text-[#F4E9DD]">
              Simulation Data Table (CSV)
            </h2>
            <p className="text-xs text-[#A47753] leading-relaxed">
              {runs.length} run(s) as a spreadsheet.
            </p>
          </div>
          <button
            onClick={handleRunsCsv}
            disabled={runs.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#45352B] bg-[#100F0E] text-xs text-[#F4E9DD] hover:border-[#D99A65] cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Runs CSV</span>
          </button>
        </TiltCard>
      </div>

      {/* Individual Intervention PDFs */}
      {experiments.length > 0 && (
        <section className="mm-card">
          <div className="px-5 py-4 border-b border-[#45352B]/70">
            <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">
              Intervention Comparison Reports
            </h2>
          </div>
          <div className="divide-y divide-[#45352B]/45">
            {experiments.map((exp) => (
              <div key={exp.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-[#F4E9DD] font-medium">{exp.name}</div>
                  <div className="font-mono-num text-[11px] text-[#A47753]">
                    Feasible {exp.comparisonResults.baselineFeasiblePct}% → {exp.comparisonResults.modifiedFeasiblePct}%
                  </div>
                </div>
                <button
                  onClick={async () => {
                    exportInterventionPDF(activeWorkspace, exp);
                    await logReport({
                      title: `${exp.name} (PDF)`,
                      format: 'pdf',
                      scope: 'intervention',
                      summary: `Intervention comparison report exported.`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#45352B] text-[#EBC19C] hover:border-[#D99A65] cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>PDF</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Export History Log */}
      <section className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-[#F4E9DD]">Export Log</h2>
        {reports.length === 0 ? (
          <EmptyPanel
            title="No exports logged yet"
            description="Generated PDF and CSV reports will be tracked here for workspace auditability."
          />
        ) : (
          <div className="mm-card divide-y divide-[#45352B]/45">
            {reports.map((r) => (
              <div key={r.id} className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="text-[#F4E9DD] font-medium truncate">{r.title}</div>
                  <div className="text-[11px] text-[#A47753]">
                    {r.format.toUpperCase()} · {r.scope} · {formatWorkspaceDate(r.createdAt)}
                  </div>
                </div>
                {canEdit && (
                  <button
                    onClick={() => deleteReport(r.id)}
                    className="p-1.5 text-[#A47753] hover:text-[#C75D4B] cursor-pointer"
                    title="Remove log entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
