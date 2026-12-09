# AgriLYNX — système de design et responsive

Document de référence de la refonte « desktop d'abord ». Tout nouvel écran doit s'appuyer sur ces éléments
(`web/src/ui/kit.tsx`, `web/src/layouts/`, `web/src/index.css`) plutôt que de recréer ses propres styles.

## Identité

Vert forêt profond (confiance, agriculture) + accent orange « alerte » rare et signifiant. Fond d'application
vert-gris très clair, cartes blanches à ombre douce, texte vert très sombre (contrastes AA vérifiés sur les
combinaisons utilisées). Police Inter.

| Jeton (`index.css`, `@theme`) | Usage |
|---|---|
| `forest-950/900/800/700` | texte, menu latéral (900), boutons primaires (800), survols (700) |
| `leaf-500/100` | succès, barres de progression, fonds d'icônes |
| `canvas` (#f3f6f2) | fond de l'application |
| `cream`, `mist` | texte sur fond sombre, fonds de graphiques |
| `alert` (#e8710a) | bandeau démo, repère de l'entrée de menu active — jamais décoratif |
| `critical` | erreurs, actions destructrices |
| `shadow-card`, `shadow-lift` | repos / survol des cartes |

Rayons : cartes `rounded-2xl`, boutons et champs `rounded-lg`, badges `rounded-full`.

## Coque (`layouts/`)

- **Menu latéral** (≥ 768 px) : fond forêt, sections nommées (Pilotage / Terrain / Administration pour les
  administrateurs ; Mon exploitation / Outils / Compte pour l'agriculteur — `NavItem.group`), entrée active marquée
  par un repère orange. De 768 à 1023 px il reste **réduit aux icônes** ; à partir de 1024 px il est déployé (256 px)
  et l'utilisateur peut le **réduire** (bouton en bas, préférence mémorisée dans `localStorage`,
  clé `agrilynx.nav.collapsed`, jamais bloquante si le stockage est refusé). Les libellés restent présents pour les
  lecteurs d'écran (`sr-only`) même réduit ; `title` sert d'infobulle.
- **En-tête** discret (64 px, blanc translucide) : rôle et exploitation à gauche, langue et menu du compte à droite.
  Aucune cloche de notifications : il n'existe pas encore de système de notifications, le bouton serait décoratif.
- **Barre du bas** sur téléphone (< 768 px), 5 entrées au plus ; les autres rubriques sont dans le menu du compte.
- **Technicien** : pas de menu latéral (un seul espace) ; le logo reste dans l'en-tête.
- Contenu : `max-w-[1600px]`, marges `p-4 / sm:p-6 / xl:px-10`, donc fluide de 1280 à 1920 px sans grandes marges vides.

## Composants (`ui/kit.tsx`)

`PageHeader`, `Breadcrumbs`, `Panel` (bloc de tableau de bord avec titre), `StatCard` (avec icône facultative),
`DataTable`, `Badge` / `StatusBadge`, `EmptyState`, `ListSkeleton`, `ErrorBox`, `Loading`, `Field`, `inputCls`,
`btnPrimary` / `btnSecondary` / `btnDanger` / `btnDangerSolid` (+ `btnSm` pour les actions de tableau),
`card` / `cardInteractive` / `cardLink` / `formCard`, `toolbar`, `SecretReveal`.

### `DataTable` (listes d'administration)

Un seul balisage, deux présentations — pas de duplication dans le DOM :

- **≥ 768 px** : vrai `<table>` (légende, `<th scope="col">`, survol de ligne, actions alignées à droite).
  Les colonnes secondaires se masquent selon `hideBelow: 'lg' | 'xl' | '2xl'` pour rester lisibles.
- **< 768 px** : chaque ligne devient une carte « étiquette : valeur » (`data-label` + `::before`), actions en dessous,
  aucun défilement horizontal. La colonne `primary` sert de titre de carte.
- `expanded(row)` insère un panneau pleine largeur sous une ligne (formulaire d'action, historique d'un drone).

Utilisé par : drones, clients, exploitations, comptes.

### Tailles de cibles

Téléphone / tablette : boutons et champs de 44 px. Souris (≥ 1024 px) : 40 px, et 36 px pour les actions de tableau
(`btnSm`) — au-dessus du minimum WCAG 2.2 (24 px). Le focus clavier reste un contour orange de 3 px partout.

## Mises en page par rôle

- **Administrateur** : 4 indicateurs avec icône, puis « À traiter » + répartition des clients (2/3) et activité
  (1/3).
- **Agriculteur** : 3 indicateurs, alertes + photos des nouvelles observations (2/3), dernière mission + accès à la
  démonstration (1/3) ; listes (champs, missions, observations) en grilles de 2 à 4 colonnes ; fiche d'un champ =
  caractéristiques + carte côte à côte ; profil en deux colonnes.
- **Technicien** : « à installer » et « terminées » côte à côte ; assistant d'installation avec progression
  numérotée en 5 colonnes.
- Pages publiques (`/login`, `/demo`) : mêmes jetons ; la démonstration utilise toute la largeur jusqu'à 1600 px.

## Micro-interactions

Survol des cartes cliquables (ombre + léger relèvement), icônes de menu agrandies au survol, menu du compte avec
apparition de 140 ms, largeur du menu animée, zoom des photos au survol. Tout mouvement est désactivé avec
`prefers-reduced-motion` (classes `.anim-*` et `motion-safe:`).

## Barres de défilement

Masquées partout par une règle globale dans `index.css` (`scrollbar-width: none`, `-ms-overflow-style`, `::-webkit-scrollbar`),
sans jamais désactiver le défilement : molette, pavé tactile, tactile et clavier fonctionnent. Ne pas utiliser
`overflow: hidden` pour cacher une barre. Une zone qui défile seule (menu latéral, journaux, modale) prend `overflow-y-auto`
+ `.scroll-contain` (`overscroll-behavior: contain`) ; une zone de contenu qui défile doit aussi avoir `tabIndex={0}`
pour rester atteignable au clavier, puisque l'ascenseur n'est plus là pour la signaler.

## Images de référence de l'IA (`/ia`)

Quatre classes du modèle (Alternaria Leaf Spot, Rosette, Rust, Healthy) illustrées par des images réelles de la base
d'entraînement (dossier `img/`, 117 images, **jamais modifié ni servi tel quel**). Pour l'interface, 4 images par classe ont
été choisies et converties en WebP (1000×750 et 400×300) dans `web/public/ia/<classe>/<n>[-sm].webp` ; le catalogue est
`domain/diseaseClasses.ts` (`referenceImage()` tient compte de `BASE_URL`). Regénérer : recadrer/redimensionner depuis
`img/` avec Pillow, sans toucher aux originaux.

Règles : une image de référence porte toujours la pastille « Illustration » et n'est jamais présentée comme une photo
analysée ni comme un résultat de prédiction ; la fiche d'observation légende l'image réellement analysée (ou signale
l'image fictive de démonstration). `ui/ReferenceImage.tsx` charge en différé, réserve le ratio 4:3 et affiche un repli
lisible si le fichier manque. Les textes de symptômes décrivent uniquement ce qui est visible sur les images.

## Charte naturelle appliquée à tout le site

Inspirée de Weblium « Small Farm » : les jetons historiques `forest-*`, `leaf-*`, `cream`, `earth-*` ont été remappés vers des tons olive,
sable et terre dans `index.css` (donc toutes les pages suivent, sans changer les classes). Le fond de l'application est le sable `#f8f4f1`,
le menu latéral est olive très sombre avec un repère argile sur l'entrée active, l'en-tête est sable translucide. Les titres `h1`/`h2`
utilisent la serif système `font-display` (`PageHeader` ajoute un court filet argile au-dessus du titre, `StatCard` affiche ses chiffres en
serif). La connexion reprend la photo du hero ; la démo garde sa scène 3D et son bandeau « SIMULATION » (argile). Le logo reste inchangé.

## Page d'accueil publique (`/`)

Un visiteur non connecté arrive sur `pages/landing/LandingPage.tsx` (inspirée de la sensibilité « petite ferme » de Weblium : photos
immersives, serif élégante, filets argile, sections aérées) ; un utilisateur connecté est toujours redirigé vers son espace
(`RootRedirect`). Les actions sont celles qui existent : `/login`, `/demo`, sélecteur de langue. Sections : hero, vision, fonctionnalités
(avec statut Disponible / Simulation / En préparation), diagnostic IA, galerie des 4 classes, outils par rôle, avantages, appel final, pied.

- Jetons dédiés : `olive-500/700/800/950`, `sand`, `bark-600/700`, `clay`, police `font-display` (serif système, aucune police externe).
  Texte sur fond clair : `bark-700` (contraste ≥ 4,5:1) ; `bark-600` et `clay` seulement en décor.
- Images : `public/ia/landing/{hero,band,vision,cta}.webp` (feuilles saines de la base d'entraînement, recadrées et converties) ;
  le hero est chargé en priorité, les autres en différé. Le hero porte une mention de source ; aucune image n'est présentée comme analysée.
- Animations : `Reveal` (`pages/landing/useReveal.tsx`, classes `.rv`) au défilement, parallaxe léger du hero, entrées `.anim-rise` ; tout est
  désactivé avec `prefers-reduced-motion` (et `Reveal` affiche directement le contenu sans `IntersectionObserver`).
- Honnêteté : le modèle n'est pas branché sur les missions réelles, la page le dit (« en préparation ») ; l'arrosage est marqué « simulation » ;
  les chiffres affichés (4 classes, 117 images…) viennent de `domain/diseaseClasses.ts`.

## Vérification

Parcours automatisé dans Chrome (CDP) sur 1920×1080, 1600×900, 1440×900, 1366×800, 1280×720, tablette 820×1100 et
téléphone 390×844 : absence de débordement horizontal, de page vide, de champ sans libellé, d'erreur console ; les
cibles inférieures à 40 px sont les actions de tableau (36 px, voulu), le lien d'évitement, l'attribution Leaflet et
les champs fichier masqués. Tests : `ux.test.tsx` couvre le menu (sections, repli, mémorisation) et le tableau.
