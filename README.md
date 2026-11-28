# Publier Le Club sur Render

1. Décompresse cette archive. Dans GitHub, crée un dépôt et ajoute **le contenu** du dossier, avec `render.yaml` à la racine. Ne publie jamais un fichier `rooms.json` : il contient les jetons d’accès aux salons.
2. Connecte-toi à https://dashboard.render.com. Sélectionne **New → Blueprint**, connecte GitHub, sélectionne le dépôt et valide le déploiement. Si tu préfères **New → Web Service**, choisis Node, indique `node --check online.mjs` comme commande de build, `node online.mjs` comme commande de démarrage, puis sélectionne l’offre Free.
3. Une fois le service indiqué **Live**, copie l’adresse HTTPS `onrender.com` affichée par Render. Elle sert d’adresse publique du site. Dans « Jouer en ligne », crée un salon et ouvre le lien dans un autre navigateur ou sur un autre appareil pour tester.

Le plan gratuit peut mettre le serveur en veille. Les salons sont en mémoire et disparaissent si le service redémarre. Pour les conserver, déploie sur une instance avec stockage persistant, monte un disque et définis `ROOMS_FILE` vers un fichier sur ce disque. Les parties locales restent stockées dans le navigateur.

## Tournois

La section `/tournois` réutilise `DATABASE_URL`. Les tables `club_tournaments` et `club_tournament_rooms` sont créées automatiquement. Le serveur conserve les appariements, résultats, présences confirmées et positions des parties de tournoi dans PostgreSQL. Les files Arena non encore appariées sont éphémères. En cas de redémarrage, la page du tournoi permet de reprendre une partie depuis sa dernière sauvegarde serveur.

Déployer une seule instance Node : l’ordonnanceur, les files et les connexions live résident en mémoire. Les limites actuelles sont 128 inscrits par Arena et 64 par Suisse/élimination, trois événements actifs par organisateur et 80 événements actifs sur l’instance. Render Free peut suspendre le serveur ; les contrôles de dates reprennent à son réveil. La durée est ferme pour l’entrée en file Arena et indicative pour les rondes suisses et l’élimination. Les notifications sont internes à la page tournoi. Ce n’est pas un système homologué FIDE ou prévu pour des prix monétaires.

## Communauté

La page `/communaute` utilise le même `DATABASE_URL`, les mêmes sessions et les mêmes salons que le reste du site. Au premier accès, le serveur crée les tables `club_social_*` dans Neon. Les conversations sont privées entre participants, sauf le message spécifique qu’un participant signale à la modération. Transport HTTPS sur Render, contrôle des permissions et textes rendus sans HTML ; pas de chiffrement de bout en bout. Ne stocke pas de données sensibles dans les messages.

Pour ouvrir la file de modération, configure `COMMUNITY_MODERATOR_IDS` dans Render avec les identifiants internes (pas les adresses e-mail) des comptes de confiance, séparés par des virgules. Vérifie le compte en te connectant toi-même et en ouvrant `/api/user/me` dans le même navigateur : la valeur `user.id` est l’identifiant, non le cookie de session. N’ajoute pas un compte sur la seule foi de son pseudo. Sans modérateur configuré, les signalements sont conservés mais personne ne peut les traiter depuis le site.

Les notifications internes et la présence sont synchronisées par requêtes longues. La présence indique une activité récente sur la communauté ou le jeu en ligne ; elle peut être masquée. Les notifications par e-mail, push et le chiffrement de bout en bout ne sont pas inclus. Les files et les défis amicaux actifs restent attachés à une seule instance Node ; les messages, clubs, demandes, résultats et réglages sont persistants en base.
