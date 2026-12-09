import { Outlet } from 'react-router-dom';
import { AdminApiProvider } from '../data/AdminApiProvider';

/** Espace administrateur : la navigation est fournie par la coque (AppShell) d'après le rôle. */
export function AdminLayout() {
  return <AdminApiProvider><Outlet /></AdminApiProvider>;
}
