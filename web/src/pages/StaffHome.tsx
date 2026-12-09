import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n/I18nProvider';

export function StaffHome() {
  const { user } = useAuth();
  const { t } = useI18n();
  if (!user) return null;
  return (
    <section>
      <h1 className="text-3xl font-extrabold text-forest-900">{t('staff.title', { role: t(`role.${user.role}`) })}</h1>
      <p className="mt-1 text-lg text-forest-700">{t('staff.welcome', { name: user.displayName })}</p>
      <div className="mt-8 rounded-2xl border-2 border-dashed border-earth-500 bg-white p-6">
        <h2 className="text-xl font-bold text-forest-900">{t('staff.phase.title')}</h2>
        <p className="mt-2">{t('staff.phase.body')}</p>
      </div>
    </section>
  );
}
