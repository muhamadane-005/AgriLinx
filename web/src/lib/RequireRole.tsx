import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import type { Role } from '../domain/types';
import { useI18n } from '../i18n/I18nProvider';

/** Garde de route : redirige vers la connexion, ou affiche « accès non autorisé » si le rôle ne convient pas. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (loading) return <p className="p-8 text-forest-800">{t('common.loading')}</p>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!roles.includes(user.role)) return <Navigate to="/forbidden" replace />;
  return <>{children}</>;
}
