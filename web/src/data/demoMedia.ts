import { referenceImage, type DiseaseSlug } from '../domain/diseaseClasses';
import type { SymptomCode } from '../domain/types';

/** Images de la base d'entraînement choisies pour ressembler au symptôme affiché (classe, numéros d'image disponibles). */
const LOOK: Record<SymptomCode, [DiseaseSlug, number[]]> = {
  yellowing: ['rosette', [2, 4]],
  discoloration: ['rosette', [1]],
  leaf_spots: ['alternaria', [1, 2, 3, 4]],
  wilting: ['rosette', [3]],
  necrosis: ['rust', [3, 4]],
  deformation: ['rosette', [2]],
  growth_anomaly: ['rosette', [4]],
  other: ['healthy', [1]],
};

/**
 * Photo des observations de DÉMONSTRATION : une vraie image de la base d'entraînement, choisie d'après le symptôme.
 * Ce n'est pas une capture de drone ni le résultat d'une analyse : la fiche le précise dans la légende de l'image.
 * En production, la photo vient de Cloud Storage (voir resolveMedia de l'API réelle).
 */
export function demoImage(symptom: SymptomCode, seed = 0): string {
  const [slug, shots] = LOOK[symptom];
  return referenceImage(slug, shots[Math.abs(seed) % shots.length]);
}
