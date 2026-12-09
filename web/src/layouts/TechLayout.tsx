import { Outlet } from 'react-router-dom';
import { AdminApiProvider } from '../data/AdminApiProvider';

/** Espace technicien : méthodique, une tâche à la fois. */
export function TechLayout() {
  return (
    <AdminApiProvider>
      <Outlet />
    </AdminApiProvider>
  );
}
