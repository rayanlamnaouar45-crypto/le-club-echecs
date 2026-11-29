# Fonds public de la bibliothèque

L’assemblage du catalogue diffusé par Le Club, et les données adaptées des diffusions de Lichess, sont proposés sous **[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)**. Conserver les crédits, liens de provenance, licence et indication des modifications lors d’une redistribution de ces données. Les fonds indépendants ci-dessous gardent leur propre régime. Les noms, résultats et coups ne confèrent pas de droit sur les notes éditoriales d’un livre, d’un diffuseur ou d’une base. Aucune affiliation avec ces organismes n’est revendiquée.

| Notices | Origine retenue | Droits et périmètre |
| ---: | --- | --- |
| 10 560 | [thechessdog/pawn, révision figée](https://github.com/thechessdog/pawn/tree/72dd46bae8cd69795468983f8bf16ddd10bc4be9) | Compilation de feuilles pré-1900 déclarée de sources du domaine public, publiée sous [Unlicense](PAWN-LICENSE). L’identifiant reprend le `HashCode` et la référence pointe vers le fichier, pas seulement vers l’accueil du projet. |
| 158 | [Brian Erdelyi, ChessPGN](https://github.com/brianerdelyi/ChessPGN/tree/d5931a52bb673bcf2f0bd22f1933f6a1fa773dc9) | [CC0 1.0](CHESSPGN-LICENSE) pour la compilation publiée. Deux fichiers, Tal et Fischer. La licence du déposant ne relicencie pas leurs livres : seuls les protagonistes, métadonnées factuelles et coups de la ligne principale sont retenus. |
| 7 | [Relevés individuels du Club](releves.pgn) | Mise en forme du relevé sous CC0 1.0 ; référence de la rencontre dans `Reference`. New York 1924, Zandvoort 1935, Reykjavík 1972, Moscou 1985, Wijk aan Zee 1999, Londres 2000, Chennai 2013. Vérification ponctuelle des suites publiées ([références par rencontre](https://github.com/twaclaw/ajedrez/tree/e061d4e0ca53789955533b9085ebc9bdddfcaea4/games)), sans importer leurs textes ni leur collection. Pour les quatre matchs ajoutés et Wijk aan Zee, comparaison exacte des coups à un second relevé et contrôle des Elo disponibles. Aucun fonds PGN Mentor importé ; la licence logicielle d’un miroir n’est pas une autorisation sur une base tierce. |
| 566 | [Diffusions officielles Lichess](https://database.lichess.org/#broadcasts) | **CC BY-SA 4.0**, pas CC0. Attribution par partie, `GameURL` individuel retenu comme `Source`. 291 échiquiers du Norway Chess Open 2022–2026, 112 des Candidats/Candidates 2026, 163 échiquiers de Ju Wenjun avec référence de diffusion officielle. |

Les copies utilisées pour reconstruire les **diffusions** proviennent de [Musalimov](https://github.com/Musalimov/Norway-Chess-2026-Monte-Carlo/tree/7609c81fb361baabbd0fadfacfe2e10eb73d01f1/data/raw), [Delta18-Git](https://github.com/Delta18-Git/DBMS-Chess-State-Explorer/tree/dd38fdda541cedb60fc6057658871e32bbba6d1e/data/lichess) et, pour la sélection féminine, de [keluoke](https://github.com/keluoke/china-chess-player-pgn/tree/753d84c833955302ed50c1a521c203ac4a3083b3/docs/data/pgn/by-player/fide-8603006). Ce dernier fichier est **mixte** : seuls les tournois explicitement retenus par le constructeur avec `GameURL` de diffusion Lichess sont importés. Pas de reprise en bloc d’une base de joueur, des commentaires de retransmission, des variantes secondaires, des photos ou des logos. Les changements portent sur la sélection, le nettoyage, la normalisation de notation et des métadonnées, les liens documentaires et l’indexation.

L’identification d’ouverture de secours réutilise **uniquement la table `theory`** du module Ouvertures ([nomenclature Lichess CC0](../OPENING-DATA-LICENSE.md)). Elle recherche les positions atteintes au début de la partie et respecte le code publié quand il est connu. Aucun fragment d’ouverture n’est complété par des coups supposés. Les pièces de Colin M. L. Burnett gardent [leur licence distincte](PIECES-LICENSE). L’illustration d’accueil est une nature morte générée. Les commentaires et les parcours français sont rédigés pour cette bibliothèque.

## Vérification et limites

- Partie standard depuis la position initiale, deux joueurs identifiés, résultat terminal explicite, ligne principale rejouée coup par coup. Vérification indépendante des jetons de notation, du nombre de demi-coups annoncé le cas échéant, de la cohérence du résultat en cas de mat/pat/matériel insuffisant. Le constructeur accepte 2 à 600 demi-coups. Refus des suites illégales, fragments détectés, analyses sans adversaire et doublons identifiés. Un abandon ou un accord peuvent naturellement terminer une partie sans mat. Une suite légale **n’authentifie pas** à elle seule l’attribution historique ; des transcriptions divergentes peuvent subsister.
- Index de position : quatre champs FEN (placement, trait, roques, en passant légal), SHA-256 tronqué à 128 bits ; une occurrence par partie, au premier demi-coup correspondant, y compris au départ et à la fin. Le dédoublonnage de feuilles par référence ou empreinte (année, noms, suite UCI) ne fusionne pas toutes les variantes de transcription.
- Pas de rétroclassement Elo. Les 1ers janvier conventionnels du fonds ancien sont réduits à l’année. Une date peut être partielle ; le lieu, la cadence, les Elo ou l’ouverture peuvent manquer. Les 47 substitutions de [rondes 2026](../tools/library/rounds.json) utilisent `rounds[].id`, `startsAt` en UTC et `tour.info.location` des trois fiches Lichess référencées dans le constructeur. La reconstruction les compare aux copies épinglées ; la fiche et le PGN indiquent cette base de datation. Sans meilleure source, un jour douteux reste inconnu.
- Cadences : discipline de la diffusion, pendule publiée ou, au Norway Chess, distinction longue/Armageddon corroborée par les temps initiaux observés des deux camps. `TimeControl` est exporté en notation PGN interprétable ; le texte source est conservé séparément dans `SourceTimeControl` s’il diffère. Pas de pendule symétrique inventée pour l’Armageddon. Le score au tableau n’est pas le barème de points du tournoi.
- Seuls les dossiers sélectionnés ont un style et des notes éditoriales ; ces étiquettes ne sont pas une classification de tous les joueurs. Les annotations et variantes du carnet sont des données privées, **hors du catalogue distribué**.

## Reconstruire hors ligne de production

Depuis la racine, avec Node 22, Python 3.10+ et un SQLite comprenant FTS5 :

```sh
python -m venv .venv
.venv/bin/pip install -r tools/library/requirements.txt
.venv/bin/python test/library_import_test.py
# Le constructeur télécharge les sources épinglées depuis GitHub. La sortie doit être neuve.
.venv/bin/python tools/library/rebuild.py --work /tmp/club-sources --output build/nouveau.sqlite
LIBRARY_DB=build/nouveau.sqlite npm run test:library
LIBRARY_DB=build/nouveau.sqlite npm run verify:library
```

`rebuild.py --pack` (avec les deux mêmes arguments et un **nouveau** fichier de sortie) effectue en plus l’empaquetage et met à jour `snapshot.json` après vérification d’intégrité et des effectifs attendus. Distribuer ensemble le gzip et son manifeste. La disposition interne des pages et le hash d’une reconstruction peuvent dépendre de la version de SQLite ; le manifeste contrôle l’artefact effectivement livré. Les sources brutes, y compris les éventuels commentaires non repris, ne sont **pas** à publier ni à placer dans Git. Pour étendre le fonds, vérifier les droits sur les données et sur chaque type de texte avant de modifier la sélection, les provenances et leurs notices. Le catalogue public n’est jamais constitué à partir des parties personnelles des membres.
