# Publier Le Club sur Render

1. Décompresse cette archive. Dans GitHub, crée un dépôt et ajoute **le contenu** du dossier, avec `render.yaml` à la racine. Ne publie jamais un fichier `rooms.json` : il contient les jetons d’accès aux salons.
2. Connecte-toi à https://dashboard.render.com. Sélectionne **New → Blueprint**, connecte GitHub, sélectionne le dépôt et valide le déploiement. Si tu préfères **New → Web Service**, choisis Node, indique `node --check online.mjs` comme commande de build, `node online.mjs` comme commande de démarrage, puis sélectionne l’offre Free.
3. Une fois le service indiqué **Live**, copie l’adresse HTTPS `onrender.com` affichée par Render. Elle sert d’adresse publique du site. Dans « Jouer en ligne », crée un salon et ouvre le lien dans un autre navigateur ou sur un autre appareil pour tester.

Le plan gratuit peut mettre le serveur en veille. Les salons sont en mémoire et disparaissent si le service redémarre. Pour les conserver, déploie sur une instance avec stockage persistant, monte un disque et définis `ROOMS_FILE` vers un fichier sur ce disque. Les parties locales restent stockées dans le navigateur.
