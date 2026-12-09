import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ROUTE_ROLES } from './auth/roles';
import { useI18n } from './i18n/I18nProvider';
import { ToastProvider } from './ui/Toast';
import { AdminLayout } from './layouts/AdminLayout';
import { TechLayout } from './layouts/TechLayout';
import { AppShell } from './layouts/AppShell';
import { RequireRole } from './lib/RequireRole';
import { FarmerLayout } from './layouts/FarmerLayout';
import { Dashboard as FarmerDashboard } from './pages/farmer/Dashboard';
import { FieldDetail, FieldsPage } from './pages/farmer/FieldsPage';
import { FarmerMapPage } from './pages/farmer/FarmerMapPage';
import { IrrigationPage } from './pages/farmer/IrrigationPage';
import { GuidancePage } from './pages/farmer/GuidancePage';
import { HistoryPage } from './pages/farmer/HistoryPage';
import { MissionDetail, MissionsPage } from './pages/farmer/MissionsPage';
import { ObservationSheet } from './pages/farmer/ObservationSheet';
import { ObservationsPage } from './pages/farmer/ObservationsPage';
import { ProfilePage } from './pages/farmer/ProfilePage';
import { LoginPage } from './pages/LoginPage';
import { Forbidden, NotFound, RootRedirect } from './pages/Misc';
import { SyncPage } from './pages/sync/SyncPage';
import { InstallWizard } from './pages/tech/InstallWizard';
import { ReportPage } from './pages/tech/ReportPage';
import { TechHome } from './pages/tech/TechHome';
import { ClientsPage } from './pages/admin/ClientsPage';
import { Dashboard } from './pages/admin/Dashboard';
import { DronesPage } from './pages/admin/DronesPage';
import { FarmsPage } from './pages/admin/FarmsPage';
import { UsersPage } from './pages/admin/UsersPage';
import { DiseasesPage } from './pages/ai/DiseasesPage';

// La démonstration 3D (three.js) est chargée à la demande : elle n'alourdit ni la connexion ni les espaces métier.
const DemoPage = lazy(() => import('./pages/demo/DemoPage'));

function DemoRoute() {
  const { t } = useI18n();
  return <Suspense fallback={<p role="status" className="p-8">{t('demo.stage.loading')}</p>}><DemoPage /></Suspense>;
}

export function App() {
  return (
    <ToastProvider>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/demo" element={<DemoRoute />} />
      <Route path="/" element={<RootRedirect />} />
      <Route element={<AppShell />}>
        <Route path="/admin" element={<RequireRole roles={ROUTE_ROLES.admin}><AdminLayout /></RequireRole>}>
          <Route index element={<Dashboard />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="drones" element={<DronesPage />} />
          <Route path="farms" element={<FarmsPage />} />
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route path="/tech" element={<RequireRole roles={ROUTE_ROLES.tech}><TechLayout /></RequireRole>}>
          <Route index element={<TechHome />} />
          <Route path="install/:clientId?" element={<InstallWizard />} />
          <Route path="report/:clientId" element={<ReportPage />} />
        </Route>
        <Route path="/sync" element={<RequireRole roles={ROUTE_ROLES.tech}><TechLayout /></RequireRole>}>
          <Route index element={<SyncPage />} />
        </Route>
        <Route path="/app" element={<RequireRole roles={ROUTE_ROLES.app}><FarmerLayout /></RequireRole>}>
          <Route index element={<FarmerDashboard />} />
          <Route path="fields" element={<FieldsPage />} />
          <Route path="fields/:id" element={<FieldDetail />} />
          <Route path="observations" element={<ObservationsPage />} />
          <Route path="observations/:id" element={<ObservationSheet />} />
          <Route path="observations/:id/guide" element={<GuidancePage />} />
          <Route path="missions" element={<MissionsPage />} />
          <Route path="missions/:id" element={<MissionDetail />} />
          <Route path="map" element={<FarmerMapPage />} />
          <Route path="irrigation" element={<IrrigationPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="/ia" element={<RequireRole roles={ROUTE_ROLES.any}><DiseasesPage /></RequireRole>} />
        <Route path="/forbidden" element={<Forbidden />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </ToastProvider>
  );
}
