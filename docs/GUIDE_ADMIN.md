# Guide administrateur (phase 2)

## Mise en route en production (non déployé à ce jour)
1. Créer le projet Firebase (Auth e-mail/mot de passe, Firestore, Storage ; **formule Blaze** requise pour les Cloud Functions).
2. Déployer règles et fonctions : `firebase deploy --only firestore:rules,storage,functions`.
3. Créer le premier super administrateur depuis un poste de confiance, avec un compte de service **hors dépôt** :
   `cd functions && npm run build && node lib/bootstrap.js admin@exemple.com "Nom"` (refuse de s'exécuter si un super admin existe).
4. Construire le frontend avec `VITE_AGRILYNX_MODE=production` et les variables `VITE_FIREBASE_*`.

## Espace administrateur (`/admin`)
- **Tableau de bord** : indicateurs clients/drones/exploitations, clients par étape, dernières activités. Parcelles, missions et observations restent à 0 jusqu'aux phases 3 à 6.
- **Clients** : création/modification, recherche, filtre par statut, technicien responsable, bouton « Créer son compte » (agriculteur).
- **Drones** : enregistrement (le **secret d'activation** s'affiche une seule fois : à inscrire sur l'étiquette du drone), association (exige client + exploitation + secret), désassociation, réaffectation, suspension (motif), réactivation, retrait, historique.
- **Exploitations** : création/modification, rattachées à un client. Les parcelles viendront avec l'assistant d'installation (phase 3).
- **Comptes et techniciens** : création (mot de passe provisoire affiché une fois, à transmettre de façon sûre), désactivation/réactivation. Un compte désactivé ne peut plus se reconnecter ; ses jetons de rafraîchissement sont révoqués, mais une session déjà ouverte peut rester valide jusqu'à 1 h (limite connue).

## Décisions à confirmer
- Identifiant de connexion : e-mail + mot de passe provisoire. Si des agriculteurs n'ont pas d'e-mail, prévoir une autre méthode (identifiant + code PIN, comme pour d'autres projets LYNAQE).
- Changement obligatoire du mot de passe à la première connexion : non implémenté.
- Pas de modèle d'incident technique encore : la tuile « incidents » du tableau de bord n'existe pas.
