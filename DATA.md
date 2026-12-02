# Bibliothèque de parties — sources, licences et méthode

La Bibliothèque du Club (`/bibliotheque`) contient **441 parties** (1846–2026) livrées dans un
seul fichier : `bibliotheque.json`. Aucune base de données, aucun service à interroger, aucune
étape de préparation au déploiement.

## Sources

Chaque source est épinglée par commit. `node tools/build-bibliotheque.mjs` les télécharge dans un
cache temporaire ; le résultat est versionné dans le dépôt.

| Source | Parties | Contenu | Licence |
| --- | ---: | --- | --- |
| Relevés du Club (`releves.pgn`) | 7 | Championnats du monde (New York 1924, Reykjavík 1972, Zandvoort 1935, Moscou 1985, Londres 2000, Chennai 2013, Wijk aan Zee 1999), transcrits et présentés par le Club | `LICENSE` |
| PAWN — `thechessdog/pawn` @ `72dd46b` | 116 | Parties historiques, 1610–1899 | `PAWN-LICENSE` |
| ChessPGN — `brianerdelyi/ChessPGN` @ `d5931a5` | 148 | « My Memorable 60 » (Fischer) et « Life and Games of Mikhail Tal » | `CHESSPGN-LICENSE` |
| Diffusions Lichess (`Musalimov/Norway-Chess-2026-Monte-Carlo`, `Delta18-Git/DBMS-Chess-State-Explorer`, `keluoke/china-chess-player-pgn`) | 170 | Norway Chess 2022–2026, championnat du monde féminin, championnats du monde rapides et blitz | `OPENING-DATA-LICENSE.md` |

Les licences complètes sont à la racine du dépôt. Les crédits sont aussi affichés sur la page,
onglet **Sources**, et repris sous chaque partie.

## Sélection

- **XIXᵉ siècle** : parties dont les deux joueurs figurent parmi les grands noms de l’époque, une
  seule partie par confrontation (au plus huit par joueur), dans les tournois et matchs qui ont
  compté (championnats du monde, Londres, Hastings, Vienne, Paris, New York, Baden-Baden, etc.).
- **Fischer et Tal** : l’intégralité des deux recueils, moins les parties dont le PGN ne se
  rejoue pas.
- **Tournois récents** : 170 parties choisies par force moyenne des joueurs, en gardant toujours
  les parties commentées par le Club.
- **Parties commentées** : 29 parties portent un titre, une présentation et, pour certaines, des
  notes position par position. Ces textes sont écrits par le Club ; ils décrivent la position et la
  ligne jouée, jamais les intentions supposées des joueurs.

Chaque partie est identifiée par les deux joueurs, l’année et le nombre de demi-coups : c’est cette
empreinte qui rattache un commentaire à la bonne partie, et non le seul nom des joueurs.

## Méthode de construction

`node tools/build-bibliotheque.mjs` (Node 22, développement uniquement) :

1. télécharge les sources épinglées (curl est utilisé si le réseau intercepte TLS) ;
2. découpe les fichiers PGN et rejoue chaque partie avec `chess.js` — une partie illégale, trop
   courte ou sans année est écartée ;
3. nettoie le movetext : commentaires d’horloge et d’évaluation, NAG et suffixes décoratifs
   retirés, numérotation des Noirs inutile supprimée ; le PGN reste exportable tel quel ;
4. rattache les commentaires éditoriaux par empreinte et applique la sélection ;
5. écrit `bibliotheque.json` (environ 360 Kio) : parties, collections, parcours, sources.

`npm run test:bibliotheque` vérifie ensuite que chaque PGN livré se rejoue, que les collections et
les parcours ne pointent que sur des parties présentes, que les commentaires portent sur la bonne
partie, et que la page fonctionne (jsdom).

## Limites

- La période 1900–1945 est mal couverte par ces sources libres ; la bibliothèque ne prétend pas
  être exhaustive.
- Les commentaires restent des repères de lecture : ce ne sont ni des analyses moteur certifiées,
  ni des notes d’auteur originales.
- Aucun Elo n’est déduit de ces parties et rien n’y est noté. Les parties de la bibliothèque ne
  modifient ni les comptes, ni les classements, ni les statistiques du site.

## Les exercices tactiques (`training-puzzles.json`)

Cent trente-cinq positions tactiques, jouées sur `/entrainement`, tirées de
parties réelles de Lichess et datées par leur `source`. Trois niveaux de
difficulté les séparent (de 887 à 2 361 points Elo), et les thèmes officiels
— fourchette, clouage, sacrifice, finale de pions, coup calme… — servent à
filtrer les exercices proposés.

Chaque ligne a été **vérifiée moteur** avant publication par
`verify-training.mjs` : Stockfish, à profondeur 9, doit jouer chaque coup de la
solution ; les exercices annoncés « mat en n » doivent réellement finir par un
mat. Le fichier garde ensuite sa forme minimale : position de départ, ligne en
notation universelle, niveau, thèmes et lien vers la partie.

Les tests (`npm run test:entrainement`) rejouent les cent trente-cinq lignes :
position de départ lisible, coups légaux, nombre pair de demi-coups, solveur
jamais bloqué après le coup d'attente, et fin sur un coup qui compte (mat,
échec, prise, ou finale et avantage déjà acquis). Aucun exercice n'est livré
deux fois.

## Le défi du jour (`club-daily.json`)

Trente-sept positions de « mat en un coup », jouées une par jour sur la page
d'accueil. Onze viennent de parties réelles et gardent le lien de la partie
(`source`). Vingt-six ont été **composées pour le Club** (`origine`), sans lien de
partie : le lien « Partie source » est alors masqué. Les dernières mélangent les
motifs : mat du couloir, dame qui s'aventure en e8 et se fait prendre, cavalier
étouffant le roi contre ses propres pièces.

Chaque entrée est vérifiée par les tests (`npm run test:quotidien`) : position
légale, coup préparatoire rejouable, et surtout **une seule** solution de mat —
celle qui est annoncée. La rotation ne ramène donc pas la même position avant
un mois.

## Les idées générales des ouvertures (`opening-notes.mjs`)

Sous le nom d'une ouverture, l'explorateur affiche une phrase de plan général.
Le texte vient d'une table écrite pour le Club : chaque entrée associe un motif
(`sicilian`, `ruy lopez`, `nimzo-indian`…) au nom anglais du catalogue ECO, et la
**première famille reconnue** dans le nom donne la note. Cinquante-huit familles
couvrent 3 723 des 3 865 ouvertures livrées, soit 96 % ; les autres n'affichent rien
plutôt qu'une phrase approximative.

Les tests (`npm run test:ouverture-notes`) vérifient que chaque motif retrouve au
moins une ouverture réelle, que les grandes familles reçoivent bien la note
attendue, et qu'une ouverture inconnue ne reçoit aucun texte.
