# Modifier le site sans le casser

Ce fichier s'adresse à qui tient le dépôt, pas aux visiteurs. Le README décrit ce que fait le site ; ici, on explique **où se trouve quoi** et **comment vérifier avant de publier**.

---

## 1. Une page = trois fichiers

Chaque adresse a son HTML, sa feuille de style et son script. Le tableau ci-dessous les recense : si tu ajoutes une page, ajoute-la aussi ici, un test refuse l'oubli.

Le HTML reste court : la page `/jouer` (`index.html`, 23 Ko) charge son programme à part, dans `jouer-app.js` (135 Ko, le moteur d'échecs et l'interface). C'est volontaire — le fichier est mis en cache une heure, alors qu'une page ne l'est jamais. Si ce fichier n'arrive pas, la page affiche `#board-panne` au lieu d'un échiquier vide.

| Adresse | Fichier HTML | Ce qu'on y trouve |
|---|---|---|
| `/` | `home.html` | l'accueil, la carte du jour |
| `/jouer` | `index.html` | l'échiquier local, les bots, les fichiers PGN |
| `/analyse` | `analyse.html` | Stockfish dans le navigateur |
| `/matchmaking` | `matchmaking.html` | la recherche de partie en ligne |
| `/salon` | `online.html` | le salon privé et son adresse d'invitation |
| `/correspondance` | `correspondance.html` | les parties à la journée |
| `/entrainement` | `entrainement.html` | les exercices tactiques |
| `/ouvertures` | `ouvertures.html` | l'explorateur et les répertoires ; la position affichée s'écrit dans l'adresse (voir `opening-link.mjs`) |
| `/bibliotheque` | `bibliotheque.html` | les parties commentées du Club |
| `/lexique` | `lexique.html` | les 84 termes et leurs positions ; recherche et filtres dans l'adresse (`?q=`, `?famille=`) |
| `/defis` | `defis.html` | XP, badges, succès |
| `/coach` | `coach.html` | le coach et son plan de travail |
| `/clubs` | `clubs.html` | les clubs et les interclubs |
| `/communaute` | `communaute.html` | les échanges entre membres |
| `/tournois` | `tournois.html` | les tournois du Club |
| `/classements` | `classements.html` | les ligues et le Elo |
| `/joueurs` | `joueurs.html` | les fiches des joueurs |
| `/statistiques` | `statistiques.html` | le bilan personnel |
| `/direct` | `direct.html` | les retransmissions |
| `/compte` | `compte.html` | la connexion, l'inscription |
| `/parametres` | `parametres.html` | les préférences d'affichage |

Les feuilles de style portent le nom de leur page (`lexique.css`, `jouer-ui.css`…) sauf `club-ui.css` et `club-atmosphere.css`, qui s'appliquent partout. Les scripts aussi : `lexique.js`, `training.js`, `preferences-page.mjs`…

**Le serveur** est `online.mjs`. C'est lui qui décide, pour chaque adresse, quel fichier envoyer : la table `pages` en haut du fichier en fait la liste. Une page absente de cette table répond 404 même si son fichier existe — c'est l'erreur qui a coûté le plus cher dans l'histoire du projet.

---

## 2. Où changer quoi

| Je veux… | Je touche à… |
|---|---|
| corriger un texte | le `.html` de la page |
| changer une couleur, un espacement | la `.css` de la page, ou `club-atmosphere.css` pour tout le site |
| ajouter un mot au lexique | `lexique.html`, puis `npm run maj-jsonld` — les compteurs et les données structurées sont testés |
| ajouter une position illustrée | `lexique.html` (`figure.lex-board`) — le test rejoue la FEN |
| changer le titre ou la description d'une page | `<title>` et `<meta name="description">` du `.html` |
| modifier le menu | dans **chaque** page : barre large **et** menu mobile. Un test compare les 21 navigations |
| toucher aux ouvertures, aux exercices | les `.json`, avec `npm test` derrière |
| changer une règle du jeu en ligne | `online.mjs` (les routes `/create`, `/move`…) |
| modifier l'échiquier local (coups légaux, bots, PGN) | `jouer-app.js` — `index.html` ne contient que la page |

---

## 3. Vérifier avant de publier

```sh
npm test              # toute la suite hors ligne, une vingtaine de secondes
npm run test:serveur  # routes, compression, cache et en-têtes, avec le vrai serveur
npm run maj-jsonld    # régénère les données structurées du lexique (fait par le test si besoin)
```

**Lance-les avant chaque publication.** Ils attrapent ce que l'œil ne voit pas : un lien mort, une ressource servie sans compression, une page qui perd son crédit de licence, un bouton qui soumet par accident, une page absente de la navigation.

Un test rouge n'est pas un détail à contourner : c'est presque toujours un vrai défaut, et le message dit lequel.

## 4. Publier

```sh
git add -A
git commit -m "ce que tu as changé"
git push
```

Render reconstruit et redéploie tout seul sur la branche `main`. Le site peut répondre 502 pendant une à deux minutes : c'est normal, pas une panne.

Deux règles apprises à la dure :

- **une seule publication à la fois**, avec les tests au vert ;
- **ne pas publier pendant qu'un moteur parcourt le site** : un `robots.txt` illisible lui fait considérer tout le site comme interdit pendant 24 h. La sonde `/ping` et une surveillance externe évitent le gros du problème.

## 4 bis. Les suites de tests, une par sujet

`npm test` lance tout hors ligne. Une commande par sujet permet de n'en lancer
qu'une quand on touche un seul coin du site :

| Commande | Ce qu'elle protège |
|---|---|
| `npm run test:serveur` | les routes, la compression, le cache et les en-têtes, avec le vrai serveur |
| `npm run test:ui` | la structure commune des pages : titres, partage, accessibilité |
| `npm run test:references` | chaque lien, ressource et import vise une adresse réellement servie |
| `npm run test:lexique` | les définitions, les positions illustrées et les filtres du lexique |
| `npm run test:structuration` | les données structurées du lexique et les balises de partage |
| `npm run test:bibliotheque` | les parties, le lecteur et la recherche de la bibliothèque |
| `npm run test:jouer` | l'échiquier local, les règles et les fins de partie |
| `npm run test:analyse` | le laboratoire Stockfish et la relecture d'une partie |
| `npm run test:pieces` | le dessin des pièces et son crédit de licence |
| `npm run test:palette` | les couleurs et les surfaces communes aux pages |
| `npm run test:prefs` | les préférences d'affichage (thème, plateau, pièces) |
| `npm run test:sons` | les sons de l'échiquier et leur coupure |
| `npm run test:annuaire` | la recherche de l'annuaire des joueurs |
| `npm run test:communaute` | les espaces de la communauté et leur adresse |
| `npm run test:ouverture-lien` | le format d'adresse d'une position d'ouverture |
| `npm run test:ouverture-notes` | les idées générales affichées sous le nom d'une ouverture |
| `npm run test:image` | l'image Docker de déploiement |
| `npm run test:langage` | les textes de panne ne parlent pas d'infrastructure |
| `npm run test:chargement` | une page qui attend des données le dit, et ne reste pas muette |
| `npm run test:quotidien` | le défi du jour : un vrai mat en un coup, une seule solution |
| `npm run test:entrainement` | les 135 exercices tactiques se rejouent jusqu’au bout |
| `npm run test:clavier` | la touche « / » mène à la recherche partout, sans voler une frappe |
| `npm run test:inscription` | la règle du mot de passe est dite, et la suite est proposée après l'inscription |
| `npm run test:contraste` | les textes restent lisibles sur les fonds (4,5:1 minimum) |
| `npm run test:guide` | ce guide lui-même reste vrai |

Ajouter un fichier de test sans l'inscrire dans `npm test` ne servirait à rien :
un test le refuse.

## 5. Ce qui n'est pas dans le dépôt

- **La base de données** : les comptes, les tournois, la communauté et les classements vivent dans Postgres (Neon), via `DATABASE_URL`. Sans elle, ces pages répondent 503 avec un message commun, écrit dans `messages.mjs` (« la mémoire du Club est momentanément indisponible, réessaie ») — le reste du site fonctionne.
- **Les parties Stockfish** : `node_modules`, réinstallé au déploiement.
- **Les secrets** : aucun mot de passe ni jeton ne doit entrer dans le dépôt.

## 6. Les pièges déjà payés

1. **`<button>` sans `type`** dans un formulaire envoie le formulaire. Les 267 boutons du site déclarent leur type ; un test y veille.
2. **Le HTML est servi en `no-cache`** : c'est voulu, pour qu'une correction soit visible tout de suite. Les étiquettes `ETag` évitent de renvoyer la page entière.
3. **La compression ne touche jamais les images**, et les flux du Direct restent en clair.
4. **L'adresse publique du site est écrite en dur** à deux endroits : les balises de partage (`og:url`, `og:image`) des 21 pages, et `ADRESSE` dans `outils/lexique-jsonld.mjs`. Si le domaine change, ces deux endroits se mettent à jour ensemble — un test compare les deux et signale l'oubli.

---

*Guide vérifié par les tests : chaque page du tableau doit exister dans le dépôt, et chaque page du dépôt doit figurer dans le tableau.*
