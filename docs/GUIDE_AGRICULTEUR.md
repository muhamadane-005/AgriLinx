# Guide de l'agriculteur — AgriLYNX (phase 4)

À destination des agriculteurs et de l'équipe qui les accompagne. L'espace s'ouvre sur `/app` après connexion avec un compte « Agriculteur ».

> **État actuel.** Les vols de drone, la synchronisation et l'analyse par intelligence artificielle n'existent pas encore (phases 5 et 6). En mode démonstration, les missions, observations et photos sont **fictives** et signalées comme telles (bandeau orange, « OBSERVATION SIMULÉE », « IMAGE FICTIVE — DÉMO »). En production, l'espace restera vide tant que des missions réelles n'auront pas été reçues.

## Navigation
Sept rubriques en bas de l'écran : **Accueil, Champs, Observations, Missions, Carte, Historique, Profil**. « Se déconnecter » est en haut de l'écran et dans le profil.

## Accueil
- Nombre de nouvelles observations, d'observations à suivre et de parcelles.
- **À savoir** : missions en échec, missions non traitées depuis plus de 24 h, missions à vérifier par l'équipe, observations à forte confiance du système (≥ 80 %), nouvelles observations. Chaque ligne mène à la page concernée.
- Dernière mission et photos des nouvelles observations.

## Champs
Liste de vos parcelles (culture, superficie, observations à suivre). Le détail montre la carte de la parcelle, ses observations et les missions qui l'ont survolée. La précision du relevé est un **ordre de grandeur**, pas une mesure cadastrale.

## Observations
Ce sont des **anomalies visibles repérées par le système**. Ce ne sont pas des diagnostics.
- La liste affiche par défaut les observations « À suivre » ; « Toutes » ajoute les réglées et non confirmées.
- La fiche présente : la photo, la parcelle, la date, la confiance du système, puis trois blocs distincts : *Ce qui est observé*, *Causes possibles (hypothèses)*, *Diagnostic* (toujours « aucun diagnostic posé »). Aucun produit de traitement n'est recommandé.
- La **confiance** dit à quel point le système est sûr de ce qu'il voit, pas la gravité.
- **Position** : « position estimée de la plante, à environ X m près » ou, si seule la position du drone est connue, « position approximative ». Ne cherchez pas un point exact : cherchez dans le cercle.
- **Même zone** : les observations précédentes au même endroit, avec comparaison avant / maintenant.
- **Actions** : *À revoir*, *Je surveille*, *C'est réglé* ; *Ajouter un commentaire* ; *Déclarer une intervention* (ce que vous avez fait) ; *Signaler une erreur de détection* (l'observation passe en « Non confirmée » et votre remarque est conservée). Le statut « Vérifiée » est réservé à l'équipe AgriLYNX ou au conseiller. Chaque action laisse une trace datée et **non modifiable** dans le suivi.

## Missions
Chaque vol avec son statut. Une mission en échec indique la raison ; une mission en cours d'analyse indique que les résultats arrivent.

## Carte
Parcelles et observations. Cercle plein = position de plante estimée (le rayon est la précision) ; cercle en pointillés = position approximative. Toucher un marqueur affiche la photo, la date, le statut et le lien vers la fiche. Les observations sans position ne sont pas affichées (leur nombre est indiqué).

## Historique
Frise des vols, observations et actions, du plus récent au plus ancien.

## Arrosage
Page « Arrosage » (menu du compte sur téléphone). En **mode démonstration**, la régulation est entièrement **simulée** : aucun capteur ni pompe réels. La pompe démarre sous 30 % d'humidité, s'arrête à 70 %, se bloque si elle tourne trop longtemps (sécurité contre un capteur figé) et peut être arrêtée à la main ; une panne de capteur peut être simulée pour montrer la sécurité. En **production**, tant qu'aucun capteur n'est connecté, la page l'indique et n'affiche aucune valeur.

## Démonstration 3D (sans compte)
Page publique `/demo` (lien sur la page de connexion, dans le menu du compte de tous les rôles et sur l'accueil agriculteur). Un drone survole un champ fictif de mil et d'arachide, repère des plantes, enregistre une position fictive, guide le cultivateur à la voix (synthèse vocale du navigateur) puis la plante est marquée comme traitée ; l'arrosage automatique tourne en parallèle. Tout est annoncé comme **simulation**. Une détection y est une observation « à vérifier », jamais un diagnostic.

## Profil
Langue et préférence vocale (voix enregistrée, synthèse ou aucune). L'assistant vocal n'étant pas encore livré, la préférence est enregistrée mais sans effet pour le moment. Le wolof, le sérère et le pulaar restent en français avec un avis tant que les traductions n'ont pas été validées par des locuteurs.

## Données de démonstration
Compte `agriculteur@demo.agrilynx.test` / `demo-agriculteur` : 2 parcelles, 4 missions (terminées, en cours, en échec), 6 observations dont une paire « même zone », une position de drone seule et une erreur signalée.
