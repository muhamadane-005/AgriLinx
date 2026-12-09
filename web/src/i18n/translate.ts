import { DEFAULT_LOCALE, LOCALES, type LocaleCode, type Messages } from './types';

import fr from './locales/fr.json';
import en from './locales/en.json';
import wo from './locales/wo.json';
import ser from './locales/ser.json';
import ff from './locales/ff.json';

export const CATALOGS: Record<LocaleCode, Messages> = { fr, en, wo, ser, ff };

export function isLocaleCode(value: unknown): value is LocaleCode {
  return LOCALES.some((l) => l.code === value);
}

/** Une langue non validée n'est jamais utilisée pour l'affichage. */
export function isUsable(code: LocaleCode): boolean {
  const info = LOCALES.find((l) => l.code === code);
  return !!info && info.status !== 'pending_validation';
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/**
 * Traduit une clé. Chaîne de repli : langue demandée (si validée) → français → clé brute.
 * Une clé absente est visible (la clé est renvoyée) afin d'être détectée en test.
 */
export function translate(
  locale: LocaleCode,
  key: string,
  params?: Record<string, string | number>,
): string {
  const primary = isUsable(locale) ? CATALOGS[locale][key] : undefined;
  const text = primary ?? CATALOGS[DEFAULT_LOCALE][key] ?? key;
  return interpolate(text, params);
}
