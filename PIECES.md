# Pièces d’échecs du site

L’échiquier local (`/jouer`), l’analyse, l’entraînement, le lecteur de la
bibliothèque, l’aperçu des paramètres et, depuis les positions d’exemple du
lexique (`/lexique`, via `lexique-boards.mjs`), dessinent leurs pièces avec un
sprite SVG livré dans `chess-pieces.mjs` : douze symboles, un par pièce et par
couleur. Chaque case n’affiche qu’un `<use>`, le fichier complet pèse une
vingtaine de kilo-octets, et il remplace les caractères Unicode utilisés avant.

## Origine et licence

- Dessins : jeu « Standard », Wikimedia Commons —
  <https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard>
- Auteurs : Colin M. L. Burnett, Rfc1394
- Adaptation : Stefan Haack pour cm-chessboard —
  <https://github.com/shaack/cm-chessboard>
- Licence : Creative Commons Attribution – Partage à l’identique 3.0
  (CC BY-SA 3.0) — <https://creativecommons.org/licenses/by-sa/3.0/>

Les dessins des pièces restent sous CC BY-SA 3.0 : ils peuvent être réutilisés
avec la même attribution et le même partage à l’identique. Le reste du site
n’est pas concerné par cette licence.

Ce fichier est servi en texte brut à l’adresse `/pieces-license` (et sous son
ancien nom `/library-pieces-license`), pour que l’attribution accompagne les
pages concernées : le pied de page de `/bibliotheque`, de `/analyse` et de
`/lexique` y renvoie. Les pages `/`, `/entrainement` et `/parametres` dessinent
aussi des pièces mais n’ont pas encore de pied de page ; leur crédit reste à
ajouter le jour où elles en auront un.

Le jeu « Staunty » a été écarté : sa licence (CC BY-NC-SA 4.0) interdit un
usage commercial.

## Un fichier de licence à trier

`PIECES-LICENSE`, à la racine du dépôt, contient un texte **GPLv2** qui ne
correspond pas aux dessins : il vient de l’import initial, n’est référencé par
aucun code et n’est servi à aucune adresse. Aucune dépendance du projet n’est
sous GPLv2 (Stockfish est en GPLv3 et a sa propre page, `/stockfish-license`).
Le fichier est laissé en place, faute de savoir ce qu’il devait couvrir ;
c’est `PIECES.md` qui fait foi pour les pièces.

## Variantes de la préférence « pièces »

`club`, `classic`, `ink` et `silver` partagent le même dessin ; `ink` et
`silver` en changent la teinte par un filtre CSS (contraste, désaturation).
La couche des préférences applique le filtre à toutes les pièces de la page.

## Régénérer

```sh
npm pack cm-chessboard
tar -xzf cm-chessboard-*.tgz package/assets/pieces/standard.svg
node tools/build-pieces.mjs package/assets/pieces/standard.svg
npm run test:pieces
```

Le script ne conserve que les douze symboles, retire les identifiants internes,
vérifie que chaque pièce est présente et réécrit `chess-pieces.mjs`.

## Repli

Les pages qui n’ont pas encore adopté le sprite continuent d’afficher des
caractères Unicode : la couche des préférences reconnaît les deux formes, et
les tests couvrent les deux chemins.
