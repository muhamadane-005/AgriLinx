import { useI18n } from '../i18n/I18nProvider';

/** Formatage selon la langue réellement affichée (le français si la langue choisie n'est pas validée). */
export function useFormat() {
  const { locale, usesFallback } = useI18n();
  const tag = usesFallback ? 'fr' : locale;
  const num = (n: number, digits = 0) => new Intl.NumberFormat(tag, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
  return {
    num,
    /** « 1,20 ha (12 000 m²) » */
    area: (m2: number) => `${num(m2 / 10000, m2 >= 100000 ? 1 : 2)} ha (${num(m2)} m²)`,
  };
}
