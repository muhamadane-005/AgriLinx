# Documentation linguistique

| Langue | Code | Statut |
|---|---|---|
| Français | `fr` | référence |
| Anglais | `en` | complet (test de complétude automatique) |
| Wolof | `wo` | en attente de validation — aucune traduction livrée |
| Sérère | `ser` | en attente de validation — aucune traduction livrée |
| Pulaar | `ff` | en attente de validation — aucune traduction livrée |

Les fichiers `wo.json`, `ser.json`, `ff.json` sont volontairement vides : les traductions ne seront ajoutées qu'après relecture par des locuteurs compétents. En attendant, l'interface s'affiche en français avec un avis explicite.

## Valider une langue
1. Faire traduire et relire `fr.json` (mêmes clés, mêmes paramètres `{x}`).
2. Faire valider par un locuteur, y compris la variante retenue (sérère, pulaar).
3. Remplir le fichier JSON, puis passer la langue à `complete` dans `src/i18n/types.ts`.
4. Le test `i18n.test.ts` vérifiera alors la complétude (à étendre : retirer l'exigence « catalogue vide » pour cette langue).

Codes à confirmer : `ser` (sérère) et `ff` (pulaar/fulfulde) selon la variante finale (BCP 47).
Voix : aucune voix navigateur fiable n'est supposée pour wo/ser/ff ; l'assistant vocal (Phase 7) s'appuiera sur un catalogue d'enregistrements validés.
