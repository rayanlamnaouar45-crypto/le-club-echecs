# Données de l’explorateur

## Parties de tournoi et statistiques locales

Source : **Lichess, diffusions officielles**, [Lichess open database — broadcasts](https://database.lichess.org/#broadcasts).

Archives : [export 2024-12](https://database.lichess.org/broadcast/lichess_db_broadcast_2024-12.pgn.zst) et [export 2025-01](https://database.lichess.org/broadcast/lichess_db_broadcast_2025-01.pgn.zst).

Les données dérivées dans `opening-broadcasts.sqlite` (tables `games`, `visits` et `metadata`) sont distribuées sous [Creative Commons Attribution – Partage dans les mêmes conditions 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/). Changements : échantillonnage déterministe, dédoublonnage par URL, suppression des commentaires et variantes, extraction du début des parties standard terminées (40 demi-coups), normalisation de certaines métadonnées et index des positions. Les sources ne soutiennent ni ne certifient cette adaptation.

## Catalogue ECO

Les tables `theory` et `paths` proviennent du dépôt [Lichess chess-openings](https://github.com/lichess-org/chess-openings), CC0, avec ajout d’alias de recherche et indexation des positions. Voir aussi `OPENINGS-LICENSE`.

## Source interactive séparée

Le mode Masters interroge [Lichess Opening Explorer](https://explorer.lichess.ovh/masters) à la demande. Ces agrégats ne sont pas incorporés au fichier SQLite et ne sont pas combinés avec l’échantillon local.
