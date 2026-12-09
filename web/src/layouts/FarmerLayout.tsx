import { Outlet } from 'react-router-dom';
import { AssistantProvider } from '../assistant/AssistantProvider';
import { AdminApiProvider } from '../data/AdminApiProvider';
import { FarmerDataProvider } from '../pages/farmer/FarmerData';

/** Espace agriculteur : données de l'exploitation chargées une fois ; la navigation vient de la coque (AppShell). */
export function FarmerLayout() {
  return (
    <AdminApiProvider>
      <FarmerDataProvider><AssistantProvider><Outlet /></AssistantProvider></FarmerDataProvider>
    </AdminApiProvider>
  );
}
