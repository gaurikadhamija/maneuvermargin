import { jsPDF } from 'jspdf';
import {
  DossierRecord,
  InterventionExperimentRecord,
  ProjectRecord,
  ScenarioRecord,
  SimulationRunRecord,
  WorkspaceRecord,
} from '../firebase/types';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportScenarioJSON(scenario: ScenarioRecord, workspaceName: string) {
  const payload = {
    application: 'ManeuverMargin',
    exportedAt: new Date().toISOString(),
    workspace: workspaceName,
    scenario: {
      id: scenario.id,
      name: scenario.name,
      description: scenario.description || '',
      configuration: scenario.configuration,
    },
    disclaimer:
      'Simulation outputs reflect idealized 2D planar two-wheeler kinematics and should be validated with field observations before physical road engineering deployment.',
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const safeName = scenario.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `maneuvermargin-scenario-${safeName}.json`);
}

export function exportSimulationRunsCSV(runs: SimulationRunRecord[], workspaceName: string) {
  const headers = [
    'Run Name',
    'Manoeuvre',
    'Speed (km/h)',
    'Friction (mu)',
    'Reaction Time (s)',
    'Braking Status',
    'Steering Status',
    'Combined Status',
    'Min Clearance (m)',
    'Stopping Dist (m)',
    'Longitudinal Margin (m)',
    'BTN',
    'STN',
    'Monte Carlo Feasible (%)',
    'Sight Distance (m)',
  ];
  const rows = runs.map((r) => [
    `"${r.name.replace(/"/g, '""')}"`,
    r.manoeuvreType,
    r.inputParameters.riderSpeedKmh,
    r.inputParameters.friction,
    r.inputParameters.reactionTimeS,
    r.results.brakingStatus,
    r.results.steeringStatus,
    r.results.combinedStatus,
    r.results.minClearanceM,
    r.results.stoppingDistanceM,
    r.results.longitudinalMarginM,
    r.results.btn,
    r.results.stn,
    r.results.monteCarloFeasibleRate,
    r.results.sightDistanceM,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const safeWs = workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `maneuvermargin-runs-${safeWs}.csv`);
}

export function exportProjectSummaryPDF(
  workspace: WorkspaceRecord,
  projects: ProjectRecord[],
  scenarios: ScenarioRecord[],
  runs: SimulationRunRecord[]
) {
  const docPdf = new jsPDF();
  docPdf.setFillColor(16, 15, 14);
  docPdf.rect(0, 0, 210, 32, 'F');
  docPdf.setTextColor(217, 154, 101);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(16);
  docPdf.text('MANEUVERMARGIN', 16, 16);
  docPdf.setTextColor(244, 233, 221);
  docPdf.setFontSize(10);
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(`Workspace Summary Report  |  ${workspace.name}`, 16, 24);

  let y = 44;
  docPdf.setTextColor(25, 23, 21);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text('Overview', 16, y);
  y += 7;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);
  docPdf.text(`Category: ${workspace.category || 'Urban Road Safety'}   |   Visibility: ${workspace.visibility}`, 16, y);
  y += 6;
  docPdf.text(`Generated: ${new Date().toLocaleString()}   |   Projects: ${projects.length}   |   Scenarios: ${scenarios.length}   |   Runs: ${runs.length}`, 16, y);
  y += 12;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('Projects', 16, y);
  y += 6;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  if (projects.length === 0) {
    docPdf.text('No projects recorded in this workspace yet.', 18, y);
    y += 7;
  } else {
    projects.slice(0, 12).forEach((p) => {
      docPdf.text(`- ${p.title} [${p.status.replace('_', ' ')}] ${p.location ? `(${p.location})` : ''}`, 18, y);
      y += 6;
      if (y > 260) { docPdf.addPage(); y = 20; }
    });
  }

  y += 6;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('Recent Simulation Runs', 16, y);
  y += 6;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9);
  if (runs.length === 0) {
    docPdf.text('No saved simulation runs recorded yet.', 18, y);
    y += 7;
  } else {
    runs.slice(0, 14).forEach((r) => {
      docPdf.text(
        `- ${r.name} | ${r.manoeuvreType} | Clear: ${r.results.minClearanceM}m | Stop: ${r.results.stoppingDistanceM}m | BTN: ${r.results.btn} | MC: ${r.results.monteCarloFeasibleRate}%`,
        18,
        y
      );
      y += 6;
      if (y > 260) { docPdf.addPage(); y = 20; }
    });
  }

  y += 10;
  if (y > 250) { docPdf.addPage(); y = 20; }
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(9.5);
  docPdf.text('Engineering Assumptions & Disclaimer', 16, y);
  y += 5;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.5);
  const disclaimer = docPdf.splitTextToSize(
    'Calculations apply 2D planar kinematics, friction-circle coupling ((ax/ug)^2 + (ay/ug)^2 <= 1), a 0.78*mu*g roll-angle stability cap for two-wheelers, geometric ray-occlusion sightlines, and seeded 320-trial Monte Carlo perturbations. Intended for research, hackathon prototyping, and educational evaluation—not certified road design sign-off.',
    178
  );
  docPdf.text(disclaimer, 16, y);

  const safeWs = workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  docPdf.save(`maneuvermargin-summary-${safeWs}.pdf`);
}

export function exportInterventionPDF(
  workspace: WorkspaceRecord,
  exp: InterventionExperimentRecord
) {
  const docPdf = new jsPDF();
  docPdf.setFillColor(16, 15, 14);
  docPdf.rect(0, 0, 210, 32, 'F');
  docPdf.setTextColor(217, 154, 101);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(16);
  docPdf.text('MANEUVERMARGIN', 16, 16);
  docPdf.setTextColor(244, 233, 221);
  docPdf.setFontSize(10);
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(`Intervention Comparison Report  |  ${workspace.name}`, 16, 24);

  let y = 46;
  docPdf.setTextColor(25, 23, 21);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(13);
  docPdf.text(exp.name, 16, y);
  y += 9;

  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);
  const c = exp.comparisonResults;
  const rows = [
    ['Stopping Distance', `${c.baselineStopDistM} m`, `${c.modifiedStopDistM} m`],
    ['Sight Distance', `${c.baselineSightDistM} m`, `${c.modifiedSightDistM} m`],
    ['Manoeuvre Margin', `${c.baselineMarginM} m`, `${c.modifiedMarginM} m`],
    ['Combined Min Clearance', `${c.baselineClearanceM} m`, `${c.modifiedClearanceM} m`],
    ['Monte Carlo Feasible Rate', `${c.baselineFeasiblePct}%`, `${c.modifiedFeasiblePct}%`],
  ];

  docPdf.setFont('helvetica', 'bold');
  docPdf.text('Metric', 16, y);
  docPdf.text('Baseline', 100, y);
  docPdf.text('Modified', 148, y);
  y += 4;
  docPdf.line(16, y, 192, y);
  y += 7;
  docPdf.setFont('helvetica', 'normal');
  rows.forEach(([m, b, mod]) => {
    docPdf.text(m, 16, y);
    docPdf.text(b, 100, y);
    docPdf.text(mod, 148, y);
    y += 8;
  });

  y += 6;
  docPdf.setFont('helvetica', 'bold');
  docPdf.text('Assumptions', 16, y);
  y += 6;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9);
  const lines = docPdf.splitTextToSize(exp.assumptions || 'Standard ManeuverMargin 2D physics solver.', 176);
  docPdf.text(lines, 16, y);

  const safeExp = exp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  docPdf.save(`maneuvermargin-intervention-${safeExp}.pdf`);
}

export function exportDossierPDF(
  workspace: WorkspaceRecord,
  dossier: DossierRecord,
  scenarios: ScenarioRecord[],
  runs: SimulationRunRecord[],
  isDemo = false
) {
  const docPdf = new jsPDF();
  docPdf.setFillColor(16, 15, 14);
  docPdf.rect(0, 0, 210, 34, 'F');
  docPdf.setTextColor(217, 154, 101);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(16);
  docPdf.text('MANEUVERMARGIN', 16, 16);
  docPdf.setTextColor(244, 233, 221);
  docPdf.setFontSize(10);
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(`Engineering Dossier  |  ${workspace.name}${isDemo ? '  [DEMO MODE]' : ''}`, 16, 25);

  let y = 46;
  const writeSection = (heading: string, body: string) => {
    if (y > 250) {
      docPdf.addPage();
      y = 20;
    }
    docPdf.setTextColor(164, 119, 83);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(10);
    docPdf.text(heading, 16, y);
    y += 6;
    docPdf.setTextColor(25, 23, 21);
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(9.5);
    const wrapped = docPdf.splitTextToSize(body || '—', 178);
    docPdf.text(wrapped, 16, y);
    y += wrapped.length * 4.8 + 6;
  };

  docPdf.setTextColor(25, 23, 21);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(14);
  docPdf.text(dossier.title, 16, y);
  y += 10;

  writeSection('Executive Summary', dossier.summary);
  writeSection('Engineering Assumptions', dossier.assumptions);
  writeSection('Parameter Sources', dossier.parameterSources || 'Model defaults & user-supplied geometry.');
  writeSection('Limitations & Scope', dossier.limitations);

  const linkedScenarios = scenarios.filter((s) => dossier.linkedScenarioIds.includes(s.id));
  if (linkedScenarios.length > 0) {
    writeSection(
      'Linked Scenarios',
      linkedScenarios
        .map(
          (s) =>
            `• ${s.name}: v0=${s.configuration.params.riderSpeedKmh} km/h, μ=${s.configuration.params.friction}, t_r=${s.configuration.params.reactionTimeS}s, lat=${s.configuration.params.lateralSpaceM}m`
        )
        .join('\n')
    );
  }

  const linkedRuns = runs.filter((r) => dossier.linkedRunIds.includes(r.id));
  if (linkedRuns.length > 0) {
    writeSection(
      'Linked Simulation Runs',
      linkedRuns
        .map(
          (r) =>
            `• ${r.name} [${r.manoeuvreType}] — Clear: ${r.results.minClearanceM}m, Stop: ${r.results.stoppingDistanceM}m, BTN: ${r.results.btn}, STN: ${r.results.stn}, MC Feasible: ${r.results.monteCarloFeasibleRate}%`
        )
        .join('\n')
    );
  }

  const safeTitle = dossier.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  docPdf.save(`maneuvermargin-dossier-${safeTitle}.pdf`);
}

export function exportComprehensivePDF(
  workspace: WorkspaceRecord,
  projects: ProjectRecord[],
  scenarios: ScenarioRecord[],
  runs: SimulationRunRecord[],
  experiments: InterventionExperimentRecord[],
  isDemo = false
) {
  const docPdf = new jsPDF();
  docPdf.setFillColor(16, 15, 14);
  docPdf.rect(0, 0, 210, 34, 'F');
  docPdf.setTextColor(217, 154, 101);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(16);
  docPdf.text('MANEUVERMARGIN', 16, 16);
  docPdf.setTextColor(244, 233, 221);
  docPdf.setFontSize(10);
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(
    `Full Engineering Study Report  |  ${workspace.name}${isDemo ? '  [ILLUSTRATIVE DEMO]' : ''}`,
    16,
    25
  );

  let y = 46;
  docPdf.setTextColor(25, 23, 21);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(11);
  docPdf.text('Workspace Overview', 16, y);
  y += 6;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(9.5);
  docPdf.text(
    `Projects: ${projects.length}   |   Scenarios: ${scenarios.length}   |   Simulation Runs: ${runs.length}   |   Interventions: ${experiments.length}`,
    16,
    y
  );
  y += 5.5;
  docPdf.text(`Generated: ${new Date().toLocaleString()}   |   Category: ${workspace.category || 'Road Safety Study'}`, 16, y);
  y += 10;

  if (runs.length > 0) {
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(11);
    docPdf.text('Simulation Results Summary', 16, y);
    y += 7;
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(8.5);
    runs.slice(0, 12).forEach((r) => {
      if (y > 265) {
        docPdf.addPage();
        y = 20;
      }
      docPdf.text(
        `${r.name.slice(0, 28)} | ${r.inputParameters.riderSpeedKmh}km/h | μ=${r.inputParameters.friction} | Stop:${r.results.stoppingDistanceM}m | Clr:${r.results.minClearanceM}m | BTN:${r.results.btn} | MC:${r.results.monteCarloFeasibleRate}%`,
        16,
        y
      );
      y += 5.5;
    });
    y += 6;
  }

  if (experiments.length > 0) {
    if (y > 220) {
      docPdf.addPage();
      y = 20;
    }
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(11);
    docPdf.text('Intervention Comparisons (Baseline vs Modified)', 16, y);
    y += 7;
    experiments.slice(0, 5).forEach((exp) => {
      if (y > 245) {
        docPdf.addPage();
        y = 20;
      }
      const c = exp.comparisonResults;
      docPdf.setFont('helvetica', 'bold');
      docPdf.setFontSize(9);
      docPdf.text(exp.name, 16, y);
      y += 5;
      // Draw mini horizontal comparison bars for feasible rate
      const barBaseW = Math.max(2, (c.baselineFeasiblePct / 100) * 65);
      const barModW = Math.max(2, (c.modifiedFeasiblePct / 100) * 65);
      docPdf.setFont('helvetica', 'normal');
      docPdf.setFontSize(8);
      docPdf.text(`Base (${c.baselineFeasiblePct}%)`, 16, y + 3);
      docPdf.setFillColor(120, 95, 75);
      docPdf.rect(42, y, barBaseW, 3.5, 'F');
      y += 5;
      docPdf.text(`Mod (${c.modifiedFeasiblePct}%)`, 16, y + 3);
      docPdf.setFillColor(217, 154, 101);
      docPdf.rect(42, y, barModW, 3.5, 'F');
      docPdf.text(
        `Stop: ${c.baselineStopDistM}m → ${c.modifiedStopDistM}m  |  Sight: ${c.baselineSightDistM}m → ${c.modifiedSightDistM}m`,
        112,
        y + 2
      );
      y += 9;
    });
  }

  if (y > 240) {
    docPdf.addPage();
    y = 20;
  }
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(10);
  docPdf.text('Model Assumptions & Limitations', 16, y);
  y += 5.5;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.5);
  const note = docPdf.splitTextToSize(
    (isDemo
      ? 'NOTICE: This report was generated in DEMO MODE using illustrative scenario configurations. Metrics are computed by the ManeuverMargin physics solver for demonstration and do not represent measured crash statistics.\n\n'
      : '') +
      'Physics solver models idealized 2D planar kinematics, friction-circle coupling ((ax/μg)² + (ay/μg)² ≤ 1), a 0.78·μ·g two-wheeler roll-angle cap, ray-cast kerbside sightline occlusion, and seeded 320-trial Monte Carlo sweeps. Intended for research and preliminary engineering exploration—field validation is required prior to physical road modifications.',
    178
  );
  docPdf.text(note, 16, y);

  const safeWs = workspace.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  docPdf.save(`maneuvermargin-report-${safeWs}.pdf`);
}

