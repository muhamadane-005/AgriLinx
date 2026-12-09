# Modèle de données (v3, Phases 1-4)

Types : `web/src/domain/types.ts`. Collections Firestore : `users`, `clients`, `drones`, `farms`, `parcels`, `missions`, `observations`, `followups`, `auditLogs`.

Principes
- Chaque document « métier » porte `clientId` : c'est la clé d'isolation utilisée par les règles.
- Chaque document porte `origin: 'demo' | 'production'`.
- Géométries : WGS84. Stockées en `ring: [{lng, lat}]` (anneau fermé, Firestore n'accepte pas les tableaux imbriqués) ; export GeoJSON standard. Superficie calculée par le serveur (méthode géodésique).
- Aucune vidéo ni image dans Firestore : uniquement des chemins Storage `missions/{clientId}/{missionId}/…`.
- Une observation précise si sa position est celle d'une plante estimée (`plant_estimate`, avec incertitude) ou seulement celle du drone (`drone_position`, approximative). `simulated: true` signale un résultat de modèle simulé.
- Statuts de mission : recorded → transferring → uploaded → validating → processing → review_required → completed, ou failed.

## Ajouts de la phase 2
- `drones/{id}` : `status` (in_stock, sold, associated, suspended, retired), `clientId`/`farmId` (un seul propriétaire), `statusBeforeSuspension`, `activationKeyFingerprint`. Écriture : Cloud Functions uniquement.
- `drones/{id}/history/*` : `{at, by, action, from, to, note?}`, lecture personnel.
- `droneSecrets/{id}` : `{hash}` — **aucun accès client**. `droneSerials/{serial}` : unicité des numéros de série. `counters/drones` : numérotation `AGL-000001`.
- `clients/{id}.droneId` : drone actif du client (maintenu par les fonctions).
- `users/{uid}` : `disabled`, créé par `createUser` ; claims `{role, clientId?}`.
- `auditLogs/*` : `{at, actorUid, actorRole, action, target, details}` — écriture serveur seulement.

## Ajouts de la phase 3
- `parcels/{id}` : `{clientId, farmId, name, crop, variety?, plantedAt?, ring, areaSquareMeters, surveyMethod (gps_walk|map_draw|import), surveyAccuracyMeters?, areaUncertaintySquareMeters?, notes?, createdBy, updatedBy, origin}`. **Écriture : Cloud Functions uniquement.** `clientId`/`farmId` ne changent jamais.
- `farms/{id}.center` : position générale approximative.
- `installations/{clientId}` : `{status:'completed', completedAt, completedBy, report}` ; le rapport (version 1) contient client, exploitation, parcelles, superficie totale, drone (identifiant, modèle, série, empreinte d'activation — jamais le secret), technicien et `syncTest: 'not_tested'`. Lecture personnel ; écriture serveur.
- Audit : `parcel.create|update|delete`, `installation.finalize`.

## Ajouts de la phase 4
- `observations/{id}.symptom` : `yellowing | discoloration | leaf_spots | wilting | necrosis | deformation | growth_anomaly | other`. Les textes (nom, explication, causes possibles) sont dans les catalogues de langue (`symptom.<code>.*`), pas dans les données.
- `observations/{id}.status` : `new`, `to_review`, `verified`, `monitoring`, `resolved`, `unconfirmed`. L'agriculteur ne peut appliquer que `to_review`, `monitoring`, `resolved`, `unconfirmed` (règles Firestore + `FARMER_STATUSES`).
- `followups/{id}` : `{clientId, observationId, authorId, kind (comment|intervention|error_report|status_change), comment, statusTo?, origin, createdAt}`. Création par le client propriétaire (le `clientId` doit être celui de l'observation, vérifié par `get()`), **modification et suppression interdites** : c'est une trace.
- `users/{uid}` : un utilisateur peut modifier lui-même `locale` (`fr|en|wo|ser|ff`) et `voice` (`recorded_audio|synthesis|off`) uniquement.
- Requêtes de l'espace agriculteur : `where clientId == …` (+ `missionId`, `parcelId` ou `observationId` en égalité). Aucun `orderBy`.
