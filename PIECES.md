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
pages concernées. **Six pages dessinent ces pièces et portent le crédit** :
`/jouer`, `/entrainement`, `/parametres`, `/analyse`, `/bibliotheque` et
`/lexique`. Un test suit les imports de chaque page jusqu’à `chess-pieces.mjs`
et refuse qu’une page qui s’en sert n’ait pas de lien vers sa licence.

Les pages `/`, `/direct` et les autres n’affichent que des caractères d’échecs
(♞, ♛), pris dans la police du système : aucune attribution n’est requise.

Le jeu « Staunty » a été écarté : sa licence (CC BY-NC-SA 4.0) interdit un
usage commercial.

## Le texte GPLv2 a été retiré

Un fichier `PIECES-LICENSE` traînait à la racine : un texte **GPLv2** complet,
sans un mot sur ce qu’il couvrait. Il venait de l’import initial, n’était
référencé par aucun code et n’était servi à aucune adresse. Aucune dépendance
du projet n’est sous GPLv2 — Stockfish est en GPLv3 et a sa propre page,
`/stockfish-license`.

Un fichier de licence qui ne couvre rien est pire que pas de fichier : il
laisse croire qu’une partie du dépôt est sous GPLv2. Il a donc été supprimé.
Il reste récupérable dans l’historique si un besoin apparaissait :

```sh
git show a0d8a82:PIECES-LICENSE > PIECES-LICENSE
```

C’est ce fichier-ci, `PIECES.md`, qui fait foi pour les pièces.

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
