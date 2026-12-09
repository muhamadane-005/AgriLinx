# Guide technicien (phase 3)

L'espace technicien (`/tech`) liste les clients et permet de **démarrer ou reprendre** une installation. L'assistant est reprenable à tout moment : chaque étape est « faite » d'après les données enregistrées, pas d'après l'écran. On ne saute pas d'étape.

## Les 5 étapes
1. **Client** : création ou correction du client ; création du compte agriculteur (e-mail ; le mot de passe provisoire s'affiche **une seule fois**, à transmettre de façon sûre).
2. **Exploitation** : nom, propriétaire, localisation ; bouton « Utiliser ma position actuelle » (position approximative).
3. **Parcelles** : une ou plusieurs (une seule grande parcelle est possible). Trois méthodes :
   - **Relevé GPS à pied** : « Démarrer », marcher le long de la limite, « Enregistrer ce point » à chaque sommet. La précision est affichée à chaque point : un point à plus de 25 m est refusé, entre 10 et 25 m il faut confirmer. Pause, reprise, annulation du dernier point, suppression d'un point, correction en faisant glisser un sommet, « Fermer le contour ».
   - **Dessin sur la carte** : rechercher la localité, toucher la carte pour chaque sommet, glisser pour ajuster.
   - **Importation** GeoJSON ou KML (WGS84) — recommandée avec un relevé GNSS professionnel pour les grandes exploitations.
   Le contrôle du contour s'affiche en direct (superficie, croisements, points confondus). Un contour invalide ne s'enregistre pas. **Le GPS d'un smartphone n'est pas cadastral.**
4. **Drone** : choisir un drone en stock et saisir son **secret d'activation** (étiquette de la boîte). Un mauvais secret est refusé. Le **test de synchronisation n'est pas réalisable** avant la phase 5 : il n'est pas simulé.
5. **Validation** : récapitulatif ; cocher la reconnaissance « synchronisation non testée » ; « Valider l'installation ». Le client passe à « Installation terminée » et ses parcelles sont visibles dans son espace.

## Rapport d'installation
`/tech/report/<client>` : consultable, **imprimable / PDF** (impression du navigateur), export **JSON** et export des parcelles en **GeoJSON**.

## Mode démonstration
En démo, le relevé GPS est une **SIMULATION** (bandeau orange, bouton « Avancer au point suivant ») et le rapport porte la mention « DÉMONSTRATION ». Parcours conseillé : client « Jardin Ndiaye » → parcelles → drone AGL-000002, secret `AGLK-DEMO-0002`.

## Synchronisation des drones (AgriLYNX Sync)
Page **Synchroniser un drone** (accueil technicien) : importer le dossier d'une mission depuis une carte mémoire, une clé ou un dossier ; l'application vérifie le manifeste, les fichiers, leurs empreintes SHA-256, le drone et la cohérence des dates et positions, puis permet l'envoi (pause et reprise possibles). **Ne supprimez jamais les fichiers du drone avant d'avoir vu « Reçue et vérifiée ».** Pour l'instant la réception serveur est simulée (mode démonstration) ou absente (production) : voir `SYNC.md`.
