# AgriLYNX — Architecture (Phases 1 à 4)

## Organisation du dépôt
```
web/                 Frontend React + TypeScript + Vite + Tailwind
  src/brand/         Identité (logo SVG, palette dans index.css)
  src/geo/           Moteur géographique pur et testé (superficie, validation, relevé GPS, import GeoJSON/KML)
  src/map/           Carte Leaflet (chargée à la demande) et fournisseurs de tuiles/recherche de lieu
  src/components/    Formulaires et panneaux partagés (client, exploitation, parcelle, relevé GPS)
  src/pages/tech/    Assistant d'installation et rapport
  src/i18n/          Internationalisation (fr, en, wo, ser, ff) + tests de complétude
  src/auth/          Authentification : interface, Firebase, démonstration, rôles
  src/domain/        Modèle de données typé (voir MODELE_DONNEES.md)
  src/layouts/       Coque commune (bandeaux démo/langue, sélecteur de langue)
  src/pages/         Pages (une par fonctionnalité)
functions/           Cloud Functions (opérations sensibles : comptes, drones) + tests
  src/core/          Logique métier pure et transactions (testée sur l'émulateur)
  src/index.ts       Fonctions appelables (vérif. de rôle, conversion d'erreurs)
  src/bootstrap.ts   Création du premier super administrateur
firestore.rules      Isolation multi-clients
storage.rules        Accès aux fichiers de mission
docs/                Documentation
```
Les futurs services seront séparés : `services/sync` (AgriLYNX Sync) et `services/ai` (FastAPI).

## Modes démo / production
`VITE_AGRILYNX_MODE` vaut `demo` (défaut) ou `production`. Il n'y a **aucune bascule silencieuse** :
- `demo` : comptes fictifs locaux (`auth/demoAuth.ts`), bandeau orange permanent. Aucune sécurité réelle.
- `production` : Firebase Auth obligatoire. Sans variables `VITE_FIREBASE_*`, l'application affiche une erreur de configuration au lieu de retomber en démo.

## Rôles et sécurité
Rôles : `super_admin`, `admin`, `technician`, `farmer`, `advisor`. Le rôle et le `clientId` sont des **custom claims** du jeton Firebase, posés uniquement côté serveur (Cloud Function d'administration — Phase 2). Le frontend ne décide jamais d'un droit : les gardes de route ne font que l'ergonomie ; l'accès réel est imposé par `firestore.rules` et `storage.rules`.

## Internationalisation
Tous les textes sont dans `src/i18n/locales/*.json`. Une langue `pending_validation` n'affiche **aucune** traduction non relue : repli sur le français avec avis visible. Détails : `LINGUISTIQUE.md`.

## Données d'administration (phase 2)
`web/src/data/types.ts` définit le contrat `AdminApi`, avec deux implémentations :
- `demoApi.ts` : mémoire, données fictives, réinitialisées au rechargement. Applique les mêmes règles que le serveur mais ne prouve rien sur lui.
- `firebaseApi.ts` : lectures Firestore ; écritures de clients/exploitations directes (règles Firestore) ; **comptes et drones uniquement via Cloud Functions**.

**Règles dupliquées** : `functions/src/core/droneRules.ts` et `permissions.ts` ont une copie dans `web/src/domain/`. Toute modification doit être faite dans les deux ; les tests des deux côtés portent sur les mêmes scénarios.

## Activation et authentification des drones
À l'enregistrement, le serveur génère un secret de 256 bits (`AGLK-…`), n'en stocke que l'empreinte SHA-256 (`droneSecrets`, inaccessible à tout client) et l'affiche une seule fois. L'association et la réaffectation exigent ce secret (comparaison à temps constant). Un drone n'a qu'un propriétaire : il faut le désassocier ou le réaffecter (opération atomique) ; un client ne peut avoir qu'un drone. Chaque opération écrit un historique (`drones/{id}/history`) et un journal d'audit.
**Limite** : ceci prouve l'identité lors de l'installation. L'authentification des échanges du drone (signature des missions) dépend du matériel réel et sera définie en phase 5.

## Comptes
Créés uniquement par la fonction `createUser` (rôle + client dans les claims, profil, audit). Un super admin crée tous les rôles ; un admin crée technicien, agriculteur, conseiller ; un technicien crée des agriculteurs. Le mot de passe provisoire est montré une fois, jamais stocké. Premier super admin : `functions/src/bootstrap.ts` (voir GUIDE_ADMIN.md).

## Géométrie et parcelles (phase 3)
- **Superficie** : projection azimutale équivalente de Lambert sur l'ellipsoïde WGS84 (`geo/area.ts`) ; erreur testée < 0,2 % (100 m × 100 m, 1°×1° à l'équateur, haute latitude).
- **Validation** (`geo/validate.ts`) : ≥ 3 sommets distincts, pas de points confondus (< 0,5 m), coordonnées valides, **pas de croisement**, aire non nulle ; avertissements pour < 25 m² ou > 10 000 ha.
- **Relevé GPS** (`geo/survey.ts`) : précision ≤ 10 m = bonne ; 10–25 m = faible (confirmation exigée) ; > 25 m = refusée. La précision de chaque point est conservée ; l'incertitude de superficie affichée (périmètre × précision moyenne) est un **ordre de grandeur**, pas une garantie. Le GPS d'un smartphone n'est jamais présenté comme cadastral.
- **Stockage** : Firestore interdit les tableaux imbriqués ; un contour est donc stocké en `ring: [{lng, lat}, …]` (fermé). L'export produit du GeoJSON standard.
- **Le serveur est l'autorité** : les parcelles ne s'écrivent que par `saveParcelFn`/`deleteParcelFn` (les règles Firestore interdisent toute écriture client). Le serveur revalide la géométrie et **recalcule la superficie** ; la valeur envoyée par le navigateur n'est jamais stockée. `functions/src/core/geo/*` est une copie **identique octet pour octet** de `web/src/geo/{types,area,validate}.ts`, vérifiée par un test.
- **Validation d'installation** (`finalizeInstallationFn`) : exige client + exploitation, ≥ 1 parcelle, un drone associé à cette exploitation et la reconnaissance explicite que la synchronisation n'est pas testée ; le rapport est construit par le serveur (`installations/{clientId}`).

## Espace agriculteur (phase 4)
- **Routes** `/app/*` (rôles `farmer`, `advisor`) : accueil, champs (+ détail), observations (+ fiche), missions (+ détail), carte, historique, profil. Un seul `AdminApiProvider` et un `FarmerDataProvider` (parcelles, missions, observations) enveloppent toutes les pages (`layouts/FarmerLayout.tsx`, `pages/farmer/*`). Navigation en bas d'écran, pensée pour le téléphone.
- **Lecture** : toutes les requêtes filtrent par `clientId` (les règles Firestore l'exigent ; pas de `orderBy`, donc aucun index composite : le tri est fait côté client). L'API de démonstration applique la même contrainte (`scopeClient`).
- **Écritures autorisées à l'agriculteur** (règles + tests) : statut d'une observation parmi `to_review`, `monitoring`, `resolved`, `unconfirmed` (jamais `verified`, validation agronomique réservée au personnel/conseiller) ; création d'un suivi (`followups`, immuable ensuite) ; sa préférence de langue et de voix. Le changement de statut et sa trace de suivi sont écrits **dans un même lot** (`writeBatch`) : tout ou rien.
- **Observation ≠ diagnostic** : la fiche sépare « ce qui est observé », « causes possibles (hypothèses) » et « diagnostic » (toujours : aucun diagnostic posé). Aucun texte n'affirme une maladie ni ne recommande un produit (test sur tout le catalogue `symptom.*`). Les observations simulées portent un bandeau et leurs images fictives la mention « IMAGE FICTIVE — DÉMO ».
- **Position** (`domain/observations.ts`) : `plant_estimate` avec incertitude → cercle plein de ce rayon ; sinon position du drone seule → cercle en pointillés de 30 m et texte « position approximative ». Une position approximative n'est jamais présentée comme exacte. « Même zone » : même parcelle et distance ≤ 25 m + incertitudes ; une position absente exclut.
- **Alertes** (`buildAlerts`) : mission en échec, mission non traitée depuis > 24 h, mission à vérifier, observation nouvelle à confiance ≥ 80 %, nouvelles observations.
- **Images** : chemins Storage résolus à la demande (`resolveMedia`, URL signée par le SDK). Une image absente donne un message, jamais une erreur bloquante.
- **Pas encore là** : « Me guider » (phase 8), lecture vocale (phase 7), vraies missions/observations (phases 5-6 : le drone, la synchronisation et l'IA n'existent pas encore ; l'espace n'affiche donc, en démo, que des données fictives).

## Cartographie
`map/providers.ts` : OpenStreetMap par défaut. Le fond **satellite** n'existe que si `VITE_SATELLITE_TILES_URL` est défini : sa licence doit être vérifiée avant la production (OpenStreetMap n'est pas prévu pour un fort trafic ; prévoir un hébergeur de tuiles). Recherche de localité : Nominatim par défaut (`VITE_GEOCODER_URL` pour en changer), appelée uniquement sur action de l'utilisateur.

## Commandes
```
cd web
npm install
npm run dev        # http://localhost:5173 (mode démo)
npm run typecheck
npm test
npm run build
npm run test:rules # règles Firestore + API de production (émulateur, JDK 21+)

cd ../functions
npm install
npm test           # logique métier sur l'émulateur Firestore
npm run build
```
Les tests d'émulateur utilisent `firebase.test.json` (ports dédiés 8185/4415/9195) pour ne pas entrer en conflit avec d'autres émulateurs.

## Notes d'installation (Windows)
Si `npm test` signale « Cannot find native binding » (bug npm sur les dépendances optionnelles), installez `@rolldown/binding-win32-x64-msvc` à la version de `rolldown` (`npm i -D --no-save`). Les tests de règles demandent JDK 21+ (`JAVA_HOME`) puis `npm run test:rules`.
Les règles Storage (`storage.rules`) ne sont pas encore testées.

## Démonstration 3D et arrosage simulé (frontend uniquement)
- `web/src/sim/irrigation.ts` (régulation) et `guidance.ts` (consignes de guidage) : logique pure, testée (`irrigation.test.ts`), sans React ni three.js.
- `web/src/sim/FieldSimulation.ts` : moteur three.js adapté du prototype fourni ; il n'émet que des événements structurés (`SimEvent`, `SimSpeech`), l'interface les met en forme et les traduit (journal et bulle suivent la langue).
- `web/src/pages/demo/DemoPage.tsx` : route publique `/demo`, chargée à la demande (chunk séparé, `three` n'alourdit ni la connexion ni les espaces métier). `IrrigationPanel` est partagé avec `pages/farmer/IrrigationPage.tsx` (`/app/irrigation`).
- Aucune donnée ni fonction serveur : tout est fictif et annoncé « SIMULATION ». En production, la page Arrosage affiche « aucun capteur connecté ».
- Les tests jsdom remplacent le moteur par un faux (`demo.test.tsx`), jsdom n'ayant pas WebGL ; le rendu réel a été vérifié dans Chrome.

## Phase 5 — AgriLYNX Sync (frontend)
Voir `docs/SYNC.md` : manifeste versionné, SHA-256 incrémental, vérification, transfert reprenable via le contrat `UploadTarget`, serveur de démonstration en mémoire. La réception de production n'est pas encore développée.

## Intégration des prototypes (assistant d'installation, espace agriculteur)
Voir `docs/INTEGRATION_PROTOTYPES.md` : matrice des fonctions, région/langue du client, configuration matérielle du drone (`saveDroneConfigFn`, copie de validation `droneConfig.ts` dans `web/src/domain` et `functions/src/core`), brouillon de parcelle, filtres d'observations, carte interactive, guidage (`geo/bearing.ts`), assistant vocal (`web/src/assistant`).
