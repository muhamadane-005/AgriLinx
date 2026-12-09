export type Intent = 'observations' | 'parcels' | 'missions' | 'map' | 'history' | 'explain' | 'help' | 'unknown';

const strip = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Règles simples (mots-clés français et anglais) : l'ordre compte, la première qui correspond gagne.
 * Ce n'est PAS de la compréhension du langage : une phrase hors de ces mots donne `unknown`.
 */
const RULES: Array<[Intent, RegExp]> = [
  ['help', /\b(aide|aider|help|que peux|what can|quoi faire)\b/],
  ['explain', /\b(explique|expliquer|explain|lis|lire|read|detail|decris|describe)\b/],
  ['map', /\b(carte|map|ou se trouv|where|position|localis|location)/],
  ['missions', /\b(mission|missions|drone|vol|vols|flight|flights)\b/],
  ['history', /\b(historique|history|chronolog)\b/],
  ['parcels', /\b(parcelle|parcelles|champ|champs|culture|cultures|field|fields|plot|plots|crop|crops)\b/],
  ['observations', /\b(observation|observations|photo|photos|anomalie|anomalies|alerte|alertes|alert|alerts|plante|plantes|feuille|feuilles|symptom|symptome|symptomes)\b/],
];

export function parseIntent(text: string): Intent {
  const s = strip(text);
  for (const [intent, re] of RULES) if (re.test(s)) return intent;
  return 'unknown';
}
