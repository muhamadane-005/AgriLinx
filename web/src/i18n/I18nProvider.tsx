import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_LOCALE, LOCALES, type LocaleCode, type LocaleInfo } from './types';
import { isLocaleCode, isUsable, translate } from './translate';

const STORAGE_KEY = 'agrilynx.locale';

interface I18nValue {
  locale: LocaleCode;
  setLocale: (code: LocaleCode) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  /** Vrai si la langue choisie n'est pas encore validée : l'affichage est alors en français. */
  usesFallback: boolean;
  info: LocaleInfo;
}

const I18nContext = createContext<I18nValue | null>(null);

function initialLocale(): LocaleCode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLocaleCode(stored)) return stored;
  } catch {
    /* stockage indisponible : on garde la langue par défaut */
  }
  return DEFAULT_LOCALE;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);

  const setLocale = useCallback((code: LocaleCode) => {
    setLocaleState(code);
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* ignoré */
    }
  }, []);

  const usesFallback = !isUsable(locale);

  useEffect(() => {
    // La langue du document reflète la langue réellement affichée.
    document.documentElement.lang = usesFallback ? DEFAULT_LOCALE : locale;
  }, [locale, usesFallback]);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      usesFallback,
      info: LOCALES.find((l) => l.code === locale)!,
      t: (key, params) => translate(locale, key, params),
    }),
    [locale, setLocale, usesFallback],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n doit être utilisé dans <I18nProvider>');
  return ctx;
}
