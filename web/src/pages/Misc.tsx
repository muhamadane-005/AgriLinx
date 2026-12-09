import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { homePathFor } from '../auth/roles';
import { useI18n } from '../i18n/I18nProvider';
import { LandingPage } from './landing/LandingPage';

const btn = 'mt-6 inline-flex min-h-12 items-center rounded-xl bg-forest-800 px-6 font-bold text-cream hover:bg-forest-700';

export function Forbidden() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section>
      <h1 className="text-3xl font-extrabold text-critical">{t('forbidden.title')}</h1>
      <p className="mt-2 text-lg">{t('forbidden.body')}</p>
      <Link className={btn} to={user ? homePathFor(user.role) : '/login'}>{t('forbidden.back')}</Link>
    </section>
  );
}

export function NotFound() {
  const { t } = useI18n();
  return (
    <section>
      <h1 className="text-3xl font-extrabold text-forest-900">{t('notfound.title')}</h1>
      <Link className={btn} to="/">{t('notfound.back')}</Link>
    </section>
  );
}

/** « / » : chacun est envoyé vers son espace ; un visiteur non connecté voit la page d'accueil (connexion et démonstration en un clic). */
export function RootRedirect() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p className="p-8">{t('common.loading')}</p>;
  if (!user) return <LandingPage />;
  return <Navigate to={homePathFor(user.role)} replace />;
}

export function ConfigMissing() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-extrabold text-critical">{t('config.missing.title')}</h1>
      <p className="mt-3 text-lg">{t('config.missing.body')}</p>
    </div>
  );
}
