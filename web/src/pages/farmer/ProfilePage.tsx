import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { useAdminApi } from '../../data/AdminApiProvider';
import { useLoad } from '../../data/useLoad';
import type { LanguageVoicePreference } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { LOCALES, type LocaleCode } from '../../i18n/types';
import { btnPrimary, btnSecondary, card, ErrorBox, Field, inputCls, PageHeader } from '../../ui/kit';

const VOICES: LanguageVoicePreference[] = ['recorded_audio', 'synthesis', 'off'];

export function ProfilePage() {
  const { user, service } = useAuth();
  const { t, locale, setLocale } = useI18n();
  const api = useAdminApi();
  const uid = user?.uid ?? '';
  const { data: profile, loading, error: loadError } = useLoad(() => api.getProfile(uid), [api, uid]);
  const [lang, setLang] = useState<LocaleCode>(locale);
  const [voice, setVoice] = useState<LanguageVoicePreference>('synthesis');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { if (profile) { setVoice(profile.voice); setLang(profile.locale); } }, [profile]);
  if (!user) return null;

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSaved(false);
    try {
      await api.updateProfile(uid, { locale: lang, voice });
      setLocale(lang);
      setSaved(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <PageHeader title={t('profile.title')} />
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6 xl:max-w-5xl">
      <div className={`${card} space-y-1`}>
        <p><span className="font-semibold">{t('profile.name')} : </span>{user.displayName}</p>
        <p><span className="font-semibold">{t('profile.email')} : </span>{user.email}</p>
        {user.farmName && <p><span className="font-semibold">{t('profile.farm')} : </span>{user.farmName}</p>}
        <p><span className="font-semibold">{t('profile.role')} : </span>{t(`role.${user.role}`)}</p>
      </div>
      <div>
      <ErrorBox error={loadError} />
      {!loading && !profile && !loadError && <p role="alert">{t('profile.unavailable')}</p>}
      {profile && (
        <form onSubmit={(e) => void save(e)} className={`${card} space-y-4`}>
          <Field label={t('profile.language')}>
            <select className={inputCls} value={lang} onChange={(e) => setLang(e.target.value as LocaleCode)}>
              {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.nativeName}</option>)}
            </select>
          </Field>
          <Field label={t('profile.voice')} hint={t('profile.voice.note')}>
            <select className={inputCls} value={voice} onChange={(e) => setVoice(e.target.value as LanguageVoicePreference)}>
              {VOICES.map((v) => <option key={v} value={v}>{t(`profile.voice.${v}`)}</option>)}
            </select>
          </Field>
          <button type="submit" className={btnPrimary} disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
          <div aria-live="polite">
            <ErrorBox error={error} />
            {saved && <p role="status" className="font-semibold text-forest-800">{t('profile.saved')}</p>}
          </div>
        </form>
      )}
      </div>
      </div>
      <p className="mt-6"><button type="button" className={btnSecondary} onClick={() => void service.signOut()}>{t('auth.logout')}</button></p>
    </section>
  );
}
