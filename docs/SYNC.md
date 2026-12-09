# AgriLYNX Sync — liaison drone → plateforme (phase 5)

> **État.** Le **frontend** de la phase 5 est réalisé et testé : import manuel, vérification complète, transfert reprenable, confirmation. La **réception côté serveur** (téléversement réel, fonction de validation, création de la mission, déclenchement de l'IA) n'est **pas développée** : le mode démonstration utilise un serveur simulé en mémoire, clairement annoncé ; le mode production permet d'importer et de vérifier, pas d'envoyer. Aucun protocole Wi-Fi de drone n'est supposé.

## Règles de sécurité des données
- AgriLYNX Sync **ne supprime ni ne modifie jamais** les fichiers d'origine (test automatisé : contenu identique avant/après un transfert).
- Une mission n'est « Reçue » qu'après **confirmation du serveur ET revérification des tailles et des empreintes SHA-256 côté serveur**. Un début de transfert ne suffit pas.
- Une mission déjà reçue ne peut pas l'être deux fois (refus « conflit »).

## Format d'une mission (manifeste v1, version 1.x)
Dossier : `manifest.json`, `video/…`, `telemetry/…`, `metadata/…`. Les chemins du manifeste sont relatifs au dossier de mission (jamais absolus, jamais `..`, pas de `\`).

```json
{
  "format": "agrilynx-mission",
  "version": "1.0",
  "missionId": "MIS-20261207-001",
  "droneId": "AGL-000001",
  "startedAt": "2026-12-07T08:00:00Z",
  "endedAt": "2026-12-07T08:20:00Z",
  "status": "recorded",
  "camera": { "model": "…", "resolution": "1920x1080", "fps": 30 },
  "time": { "reference": "UTC", "cameraClockOffsetMs": 0, "gpsSynchronised": true },
  "files": [
    { "path": "video/vol.mp4", "role": "video", "sizeBytes": 123456, "sha256": "<64 hex>" },
    { "path": "telemetry/track.jsonl", "role": "telemetry", "sizeBytes": 4096, "sha256": "<64 hex>" }
  ]
}
```
- `missionId` : 6 à 64 caractères (lettres, chiffres, `_`, `-`). `droneId` : identifiant AgriLYNX du drone (`AGL-…`).
- Dates ISO 8601 avec fuseau, de préférence UTC ; fin strictement après début.
- `role` : `video`, `telemetry` ou `metadata` ; au moins une vidéo et une télémétrie.
- Un **numéro de version mineure plus récent** est accepté avec avertissement ; une **version majeure différente** est refusée.
- Ce format est la **cible de la plateforme** : le drone réel, ou son adaptateur, devra le produire (ou convertir vers lui). Il ne décrit aucun protocole matériel.

### Télémétrie v1 (JSON Lines)
Une position par ligne : `{"t":"2026-12-07T08:00:01Z","lat":14.1,"lng":-15.55,"alt":42.5,"heading":90,"accuracy":2.1}`. `accuracy` (mètres) est recommandée ; son absence est signalée (la précision des observations ne pourra pas être estimée). Les temps doivent être en UTC et dans la période de la mission (tolérance 60 s).

## Vérifications avant envoi (`web/src/sync/verify.ts`)
1. Manifeste lisible et valide (toutes les erreurs listées d'un coup).
2. Fichiers présents et de la taille annoncée (un fichier tronqué est détecté ici).
3. Intégrité : SHA-256 de chaque fichier, calculé **par morceaux de 1 Mo** (les vidéos peuvent peser plusieurs Go) avec barre de progression.
4. Identité du drone (existe dans l'inventaire, statut « associé »).
5. Propriétaire du drone (client).
6. Cohérence temporelle : télémétrie ordonnée et dans la période ; mission pas dans le futur ; avertissement au-delà de 6 h.
7. Cohérence de position : trajectoire à plus de 5 km des parcelles du client = **avertissement** (pas un blocage).
Un seul échec bloque l'envoi ; les avertissements l'autorisent. **Ces contrôles n'engagent pas le serveur** : il refera les siens.

## Architecture
- Sources (adaptateurs) : `sync/package.ts` (import manuel : dossier, plusieurs missions, ou sélection de fichiers à plat), `sync/simulated.ts` (missions de démonstration : valide, fichier altéré, heures incohérentes, drone inconnu — marquées SIMULÉE). L'adaptateur **Wi-Fi du drone est affiché « indisponible »** : son protocole dépend du matériel choisi.
- Réception : contrat `UploadTarget` (`sync/transfer.ts`) — `begin` (reprise : octets déjà reçus par fichier), `putChunk` (octet suivant uniquement), `complete` (revérification serveur). `runTransfer` : morceaux de 256 Ko, 2 tentatives automatiques par morceau en cas de coupure, pause, reprise **sans renvoyer ce qui est déjà reçu**.
- `sync/demoTarget.ts` : serveur de **démonstration** en mémoire (vérifie réellement taille et SHA-256, rien n'est envoyé ; disparaît au rechargement). Permet d'injecter des coupures pour montrer la reprise.
- Statuts affichés (mêmes valeurs que le serveur futur) : `recorded`, `transferring`, `uploaded`, `validating`, `processing`, `review_required`, `completed`, `failed`. La phase 5 n'atteint que `uploaded` ou `failed` ; l'analyse (`processing`…) relève de la phase 6.

## Page
`/sync` (techniciens et administrateurs ; lien sur l'accueil technicien et dans le menu administrateur). Étapes : source → vérification → envoi → historique de la session.

## Reste à faire (hors frontend)
- Implémentation de production de `UploadTarget` : téléversement vers Cloud Storage (sessions reprenables), règles Storage, fonction de validation serveur (identité, propriétaire, manifeste, intégrité, cohérence), création du document mission (`status`), journalisation des erreurs, déclenchement du service IA.
- Authentification des échanges du drone (signature des missions) : dépend du matériel réel.
- Adaptateur Wi-Fi propre au drone choisi ; agent local ou application bureau pour la détection automatique (un navigateur ne peut pas parcourir librement le réseau local).
- Reprise après fermeture de la page (les octets envoyés ne sont conservés que côté « serveur » ; la démonstration les perd au rechargement).
