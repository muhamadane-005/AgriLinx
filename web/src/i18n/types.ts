export type LocaleCode = 'fr' | 'en' | 'wo' | 'ser' | 'ff';

/**
 * - reference : langue source (français).
 * - complete  : toutes les clés traduites et relues.
 * - pending_validation : traduction non validée par des locuteurs compétents.
 *   L'interface n'affiche JAMAIS une traduction incertaine : elle retombe sur le français
 *   et l'indique clairement (voir docs/LINGUISTIQUE.md).
 */
export type LocaleStatus = 'reference' | 'complete' | 'pending_validation';

export interface LocaleInfo {
  code: LocaleCode;
  /** Nom de la langue dans la langue elle-même. */
  nativeName: string;
  status: LocaleStatus;
}

export const LOCALES: LocaleInfo[] = [
  { code: 'fr', nativeName: 'Français', status: 'reference' },
  { code: 'en', nativeName: 'English', status: 'complete' },
  { code: 'wo', nativeName: 'Wolof', status: 'pending_validation' },
  { code: 'ser', nativeName: 'Seereer', status: 'pending_validation' },
  { code: 'ff', nativeName: 'Pulaar', status: 'pending_validation' },
];

export const DEFAULT_LOCALE: LocaleCode = 'fr';
export type Messages = Record<string, string>;
