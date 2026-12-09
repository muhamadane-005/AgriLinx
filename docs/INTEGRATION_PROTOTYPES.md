# Intégration des deux prototypes HTML (assistant d'installation, espace agriculteur)

Fichiers de référence analysés : `agri_vision_assistant_configuration.html` et `agri_vision_espace_agriculteur.html`.
Ils ne sont **pas** copiés : leurs fonctions utiles ont été intégrées à l'architecture AgriLYNX (React, `AdminApi`, rôles, Cloud Functions). Leurs données (parcelles, missions, coordonnées, résultats IA) sont fictives et n'ont pas été reprises.

## Matrice des fonctionnalités

| Fonction du prototype | État avant | Décision | Où |
|---|---|---|---|
| Dossier client (nom, téléphone, exploitation, localité) | Présent | Conservé | `ClientForm`, `InstallWizard` |
| Région, langue préférée du client | Absent | **Ajouté** | `Client.region`, `Client.preferredLocale`, `createUser(locale)` |
| Parcelles (nom, culture, variété, date, notes, suppression confirmée) | Présent | Conservé (suppression réservée aux administrateurs, règle existante) | `ParcelEditor` |
| Délimitation GPS / manuelle, précision, fermeture, surface, annuler, effacer | Présent (plus complet : validation anti-croisement, import) | Conservé ; **distinction visuelle** GPS (rond vert) / manuel (carré ocre) ajoutée | `GpsWalk`, `DrawPanel`, `MapView.vertexKind` |
| Brouillon et reprise | Reprise par étapes (données serveur) | **Brouillon local de parcelle** ajouté (saisie + points) | `ParcelEditor` (`localStorage`, par client) |
| Association du drone | Présent (secret d'activation) | Conservé | `StepDrone` |
| Caméra, module GPS, horloge, état à la livraison | Absent | **Ajouté** (suivi administratif) | `Drone.config`, `saveDroneConfig`, `saveDroneConfigFn`, `DroneConfigForm` |
| Récapitulatif, validation, export | Présent (rapport serveur) | Conservé + configuration du drone dans le récapitulatif et le rapport | `StepSummary`, `core/installations.ts` |
| Tableau de bord agriculteur | Partiel | **Enrichi** : traitées, missions, cultures suivies, parcelles avec suivi, missions récentes, accès rapides | `farmer/Dashboard.tsx` |
| Observations + filtres (statut, parcelle, culture, date, catégorie) | Filtre ouvertes/toutes | **Ajouté** (filtres conservés pendant la navigation) | `ObservationsPage`, `domain/observations.ts` |
| Fiche d'observation, suivi, statut | Présent | Conservé ; ajout précédente/suivante, culture, classe prédite **si fournie**, source du résultat, lecture, guidage | `ObservationSheet` |
| « Marquer comme vérifiée » par l'agriculteur | Volontairement interdit (validation agronomique réservée au personnel, règles Firestore) | **Non repris** : l'agriculteur peut classer « réglée / à suivre / non confirmée » | — |
| Parcelles : variété, date, observations, alertes, suivi | Partiel | **Enrichi** (carte, historique de la parcelle) | `FieldsPage` |
| Carte : limites, observations, position, infos au clic | Partiel | **Ajouté** : parcelles cliquables, marqueurs colorés, « Ma position » | `FarmerMapPage`, `MapView.zones` |
| Missions et historique | Présent | **Amélioré** : filtre par état, parcelles, durée, résumé ; historique par parcelle | `MissionsPage`, `HistoryPage` |
| Guidage vers une observation | Absent | **Ajouté** (distance, direction générale) | `GuidancePage`, `geo/bearing.ts` |
| Assistant vocal | Synthèse dans la démo 3D seulement | **Ajouté** dans l'espace agriculteur | `assistant/*` |

## Règles d'honnêteté respectées
- **Aucun résultat IA inventé** : la « classe prédite » n'apparaît que si le champ `Observation.predictedClass` est fourni ; sinon l'interface dit que le modèle n'est pas connecté. Aucun diagnostic n'est posé.
- **Guidage** : direction et distance **à vol d'oiseau**, jamais un itinéraire. Observation sans position → indisponible. Observation de démonstration (`origin: demo`) → coordonnées déclarées fictives, seule une **simulation** étiquetée est proposée. Observation réelle → GPS de l'appareil uniquement.
- **« Ma position »** en démonstration : position simulée, bandeau explicite.
- **Configuration du drone** : relevé administratif ; l'interface répète qu'il ne prouve pas la liaison radio ni la synchronisation (non testée, comme avant).
- **Assistant vocal** : voix et reconnaissance du navigateur, réellement utilisées quand elles existent ; sinon l'interface affiche la limite (pas de voix installée, pas de reconnaissance, voix désactivée au profil). **Français et anglais seulement** ; wolof, sérère et pulaar sont signalés comme non pris en charge. Les demandes sont reconnues par mots-clés (pas de modèle de langage). La reconnaissance peut passer par le service du navigateur (mention affichée).

## Serveur
- Nouvelle Cloud Function `saveDroneConfigFn` (`functions/src/core/drones.ts`) : administrateurs sur tout drone ; technicien seulement sur un drone **associé** ; validation `normalizeDroneConfig` (copie dans `web/src/domain/droneConfig.ts`, vérifiée par test) ; audit `drone.config`.
- `createUser` accepte `locale` ; le rapport d'installation reprend `drone.config`.
- Aucune migration : champs optionnels. Les règles Firestore sont inchangées (écriture drone toujours refusée au client).

## Limites
- Le test d'émulateur du serveur (`phase3.test.ts › saveDroneConfig`) est écrit mais n'a pas pu être exécuté ici (JDK 8 ; l'émulateur demande JDK 21+). Les tests purs du serveur passent.
- Le brouillon de parcelle est local à l'appareil (pas de synchronisation entre appareils).
- Le guidage n'utilise pas la boussole de l'appareil : la direction est donnée par rapport au Nord.
- Pas de vraies missions ni observations tant que Sync et le modèle (phases 5 et 6 côté production) ne sont pas branchés.
