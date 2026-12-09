import { LOCALES, type LocaleCode } from '../i18n/types';
import { useI18n } from '../i18n/I18nProvider';

export function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="sr-only">{t('lang.label')}</span>
      <select
        value={locale}
        onChange={(e) => setLocale(e.target.value as LocaleCode)}
        className={`min-h-11 rounded-lg border px-3 py-2 font-medium transition lg:min-h-10 ${
          dark ? 'border-leaf-500 bg-forest-900 text-cream' : 'border-forest-900/10 bg-white text-forest-900 hover:border-forest-700/40'
        }`}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
