import { useI18n } from '../i18n/I18nProvider';

export function FallbackNotice() {
  const { usesFallback, info, t } = useI18n();
  if (!usesFallback) return null;
  return (
    <div role="status" className="bg-earth-300 px-4 py-2 text-center text-sm text-forest-900">
      {t('lang.fallbackNotice', { language: info.nativeName })}
    </div>
  );
}
