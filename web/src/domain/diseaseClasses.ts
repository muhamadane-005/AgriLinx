/**
 * Les quatre classes reconnues par le modèle AgriLYNX, avec les images de RÉFÉRENCE tirées de la base d'entraînement.
 * Ces images illustrent les classes : elles ne sont JAMAIS des photos analysées ni des résultats de prédiction.
 * Les originaux restent dans `img/` ; seules des copies optimisées (WebP) sont servies, depuis `public/ia/<classe>/`.
 */
export type DiseaseSlug = 'alternaria' | 'rosette' | 'rust' | 'healthy';

export interface DiseaseClass {
  slug: DiseaseSlug;
  /** Nom exact de la classe côté modèle. */
  modelClass: string;
  kind: 'disease' | 'healthy';
  /** Nombre d'images de cette classe dans la base fournie (dossier `img/`). */
  datasetCount: number;
  /** Nombre d'images de référence sélectionnées pour l'interface (1.webp … n.webp). */
  shown: number;
}

export const DISEASE_CLASSES: DiseaseClass[] = [
  { slug: 'alternaria', modelClass: 'Alternaria Leaf Spot', kind: 'disease', datasetCount: 40, shown: 4 },
  { slug: 'rosette', modelClass: 'Rosette', kind: 'disease', datasetCount: 18, shown: 4 },
  { slug: 'rust', modelClass: 'Rust', kind: 'disease', datasetCount: 40, shown: 4 },
  { slug: 'healthy', modelClass: 'Healthy', kind: 'healthy', datasetCount: 19, shown: 4 },
];

export const DATASET_TOTAL = DISEASE_CLASSES.reduce((n, c) => n + c.datasetCount, 0);

/** Chemin d'une image de référence (n de 1 à `shown`), compatible avec un déploiement sous un sous-dossier. */
export function referenceImage(slug: DiseaseSlug, n: number, size: 'full' | 'sm' = 'full'): string {
  return `${import.meta.env.BASE_URL}ia/${slug}/${n}${size === 'sm' ? '-sm' : ''}.webp`;
}
