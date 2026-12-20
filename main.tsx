import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { WorkspaceProvider } from './context/WorkspaceContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { WorkspaceLayout } from './workspace/WorkspaceLayout.tsx';
import { OverviewPage } from './workspace/pages/OverviewPage.tsx';
import { WorkspacesPage } from './workspace/pages/WorkspacesPage.tsx';
import { ProjectsPage } from './workspace/pages/ProjectsPage.tsx';
import { ScenariosPage } from './workspace/pages/ScenariosPage.tsx';
import { SimulationPage } from './workspace/pages/SimulationPage.tsx';
import { InterventionsPage } from './workspace/pages/InterventionsPage.tsx';
import { DossiersPage } from './workspace/pages/DossiersPage.tsx';
import { HistoryPage } from './workspace/pages/HistoryPage.tsx';
import { ReportsPage } from './workspace/pages/ReportsPage.tsx';
import { SettingsPage } from './workspace/pages/SettingsPage.tsx';
import './styles/index.css';

const win = window as unknown as { __mmBootTimer?: number };
if (typeof win.__mmBootTimer === 'number') {
  window.clearTimeout(win.__mmBootTimer);
  delete win.__mmBootTimer;
}

// Preserve direct /workspace/* HTTP bookmarks/refreshes when using HashRouter
if (
  window.location.protocol !== 'file:' &&
  window.location.pathname.startsWith('/workspace') &&
  !window.location.hash
) {
  window.history.replaceState(
    null,
    '',
    `/#${window.location.pathname}${window.location.search}`
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <WorkspaceProvider>
        <HashRouter>
          <Routes>
            {/* Standalone Full-Page Cinematic 3D Experience */}
            <Route path="/" element={<App />} />

            {/* Separate Full-Page Workspace Application Routes (NO 3D overlay bleed-through) */}
            <Route path="/workspace" element={<WorkspaceLayout />}>
              <Route index element={<Navigate to="/workspace/overview" replace />} />
              <Route path="overview" element={<OverviewPage />} />
              <Route path="workspaces" element={<WorkspacesPage />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route path="scenarios" element={<ScenariosPage />} />
              <Route path="simulation" element={<SimulationPage />} />
              <Route path="interventions" element={<InterventionsPage />} />
              <Route path="dossiers" element={<DossiersPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/workspace/overview" replace />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </WorkspaceProvider>
    </AuthProvider>
  </ErrorBoundary>
);
