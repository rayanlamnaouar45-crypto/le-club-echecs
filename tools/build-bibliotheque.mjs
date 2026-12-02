#!/usr/bin/env node
/**
 * Construit bibliotheque.json : la sélection de parties de la Bibliothèque du Club.
 *
 * Outil de développement uniquement. Le site lit ensuite uniquement
 * bibliotheque.json : pas de base de données, pas d'étape de préparation,
 * pas de dépendance à l'exécution.
 *
 *   node tools/build-bibliotheque.mjs                # télécharge les sources (cache temporaire)
 *   node tools/build-bibliotheque.mjs --sources=DIR  # réutilise des PGN déjà téléchargés
 *
 * Sources épinglées par commit, sous licence libre — voir DATA.md et les
 * fichiers *-LICENSE à la racine.
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, basename } from 'node:path';
import { promisify } from 'node:util';
import { Chess } from '../chess.js';

const run = promisify(execFile);
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const OUT = join(ROOT, 'bibliotheque.json');

/* ------------------------------------------------------------------ sources */

const PIN = {
  pawn: '72dd46bae8cd69795468983f8bf16ddd10bc4be9',
  chesspgn: 'd5931a52bb673bcf2f0bd22f1933f6a1fa773dc9',
  norway: '7609c81fb361baabbd0fadfacfe2e10eb73d01f1',
  delta: 'dd38fdda541cedb60fc6057658871e32bbba6d1e',
  ju: '753d84c833955302ed50c1a521c203ac4a3083b3',
};

const api = (repo, ref, path) =>
  `https://api.github.com/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`;

const NORWAY = [
  '2022-norway-chess_KeMXJB4g_2022_06_10',
  'norway-chess-2023_eHDUE77y_2023_06_09',
  'norway-chess-2024-open_qkY2yAcs_2024_06_07',
  'norway-chess-2025-open_PcsMbQ9J_2025_06_06',
  'norway-chess-2026-open_kDQUxYbE_2026_06_05',
];

const SOURCES = {
  releve: { file: 'releves.pgn', label: 'Relevés du Club', credit: 'Transcriptions du Club', licence: 'LICENSE' },
  pawn: {
    url: `https://codeload.github.com/thechessdog/pawn/tar.gz/${PIN.pawn}`,
    label: 'PAWN — parties historiques (1610-1899)',
    credit: 'thechessdog/pawn',
    licence: 'PAWN-LICENSE',
  },
  chesspgn: {
    label: 'Fischer, Mes 60 parties mémorables · Tal, sa vie et ses parties',
    credit: 'brianerdelyi/ChessPGN',
    licence: 'CHESSPGN-LICENSE',
    files: [
      ['fischer', api('brianerdelyi/ChessPGN', PIN.chesspgn, 'My Memorable 60.pgn')],
      ['tal', api('brianerdelyi/ChessPGN', PIN.chesspgn, 'Life and Games of Mikhail Tal.pgn')],
    ],
  },
  broadcast: {
    label: 'Diffusions Lichess — Norway Chess, championnat du monde féminin',
    credit: 'lichess.org · broadcasts CC0',
    licence: 'OPENING-DATA-LICENSE.md',
    files: [
      ...NORWAY.map((n) => [
        n,
        api('Musalimov/Norway-Chess-2026-Monte-Carlo', PIN.norway, `data/raw/lichess_broadcast_${n}.pgn`),
      ]),
      ...['BLA70Vds', 'xj4qM8Nw'].map((n) => [
        n,
        api('Delta18-Git/DBMS-Chess-State-Explorer', PIN.delta, `data/lichess/${n}.pgn`),
      ]),
      ['ju-wenjun', api('keluoke/china-chess-player-pgn', PIN.ju, 'docs/data/pgn/by-player/fide-8603006/adult.pgn')],
    ],
  },
};

/* ------------------------------------------------ contenu éditorial du Club
 * Titres, présentations et commentaires originaux du Club. Chaque entrée cible
 * une partie précise : les deux joueurs, l'année et le nombre de demi-coups
 * servent d'empreinte. `notes` compte les demi-coups déjà joués, `start` est la
 * position proposée au lecteur (ce n'est pas le coup à deviner).
 */
const DOSSIERS = [
  ['pawn-f72b8151', 'Anderssen, Adolf', 'Kieseritzky, Lionel', 1851, 45, {
    title: 'L’Immortelle',
    place: 'Londres',
    style: 'attaque',
    intro:
      'Dans cette partie amicale, Anderssen laisse entrer la dame noire sur sa première rangée. Compare le matériel gagné par les Noirs à celui qu’ils peuvent réellement mobiliser autour de leur roi. La fin est celle de la ligne traditionnellement publiée.',
    start: 40,
    notes: {
      36: 'Le fou noir vient de capturer la première tour. La dame noire menace maintenant la seconde. Compte aussi les pièces qui peuvent défendre le roi noir.',
      43: 'La dame se place en f6 avec échec. Observe la case que le cavalier noir va devoir abandonner.',
    },
  }],
  ['pawn-8d334139', 'Anderssen, Adolf', 'Dufresne, Jean', 1852, 47, {
    title: 'La Toujours Jeune',
    place: 'Berlin',
    style: 'attaque',
    intro:
      'Dans le gambit Evans, le pion b sert à gagner des temps de développement. Ici la tour et les deux fous blancs trouvent des lignes ouvertes avant que le roi noir ne puisse roquer.',
    start: 38,
    notes: {
      39: 'La tour prend en e7 avec échec. La suite se lit en suivant les diagonales des deux fous.',
    },
  }],
  ['pawn-67024c05', 'Morphy, Paul', 'Duc de Brunswick et comte Isouard', 1858, 33, {
    title: 'La partie de l’Opéra',
    place: 'Paris',
    style: 'attaque',
    intro:
      'Morphy joue les Blancs contre le duc de Brunswick et le comte Isouard, associés en consultation. Suis l’entrée en jeu de chaque pièce : les Blancs ouvrent des lignes pendant que l’aile roi noire reste à la maison.',
    start: 18,
    notes: {
      11: 'Le fou blanc vise f7. La dame pourra le rejoindre sans perdre un temps à défendre le pion e4.',
      23: 'Le grand roque met la tour en d1 et la relie immédiatement à l’attaque.',
      31: 'La dame force le cavalier à quitter d7. La tour restée en d1 peut alors atteindre la dernière rangée.',
    },
  }],
  ['pawn-b6db4e0c', 'Paulsen, Louis', 'Morphy, Paul', 1857, 56, {
    title: 'La dame contre les lignes ouvertes',
    place: 'New York',
    style: 'attaque',
    intro:
      'Au premier Congrès américain, Morphy mène les Noirs face à Louis Paulsen. Sur la colonne e, ses tours sont déjà doublées ; cherche ce qui leur manque pour atteindre le roi.',
    start: 33,
    notes: {
      34: 'La dame noire prend le fou f3. Après la reprise du pion g, la tour peut donner échec sur la colonne g.',
    },
  }],
  ['pawn-7ef273b4', 'Morphy, Paul', 'Anderssen, Adolf', 1858, 39, {
    title: 'Un centre qui s’ouvre',
    place: 'Paris',
    style: 'attaque',
    intro:
      'Face à Anderssen à Paris, Morphy ouvre le centre dans un gambit du roi. Repère les échecs qui empêchent le roi noir de rester derrière ses pions.',
    start: 16,
  }],
  ['pawn-6f23976a', 'Steinitz, William', 'Von Bardeleben, Curt', 1895, 49, {
    title: 'La combinaison de Hastings',
    place: 'Hastings',
    style: 'strategie',
    intro:
      'Steinitz sacrifie une pièce sans récupération immédiate : la tour noire reste enfermée en h8 tandis que les pièces blanches occupent toutes les cases utiles.',
    start: 44,
    notes: {
      46: 'La tour blanche arrive en e7. Cherche comment le roi noir peut être privé de la case de fuite f8.',
    },
  }],
  ['pawn-544f434e', 'Steinitz, William', 'Zukertort, Johannes Hermann', 1886, 37, {
    title: 'Le premier championnat du monde',
    place: 'New Orleans',
    style: 'strategie',
    intro:
      'Premier match pour le titre mondial. Steinitz cède du matériel pour garder l’initiative ; mesure ce que chaque camp peut réellement mettre en jeu.',
    start: 30,
  }],
  ['pawn-da89b389', 'Lasker, Emanuel', 'Bauer, Johann Hermann', 1889, 75, {
    title: 'Le double sacrifice de fous',
    place: 'Amsterdam',
    style: 'attaque',
    intro:
      'Sur les deux diagonales voisines, Lasker offre deux fous pour ouvrir le roque noir. Compte les pièces qui peuvent rejoindre l’attaque après chaque sacrifice.',
    start: 28,
  }],
  ['new-york-1924', 'José Raúl Capablanca', 'Savielly Tartakower', 1924, 103, {
    title: 'La finale de New York',
    place: 'New York',
    style: 'strategie',
    intro:
      'Restée célèbre pour son roi qui traverse l’échiquier, cette partie se gagne en finale. Compare l’activité du roi blanc à celle des pièces noires réduites à la défense.',
    start: 70,
  }],
  ['reykjavik-1972', 'Bobby Fischer', 'Boris Spassky', 1972, 81, {
    title: 'Reykjavík, sixième partie',
    place: 'Reykjavík',
    style: 'strategie',
    intro:
      'La partie que Spassky applaudit. Fischer installe une pression lente sur le gambit dame refusé ; cherche à quel moment les Noirs n’ont plus de plan actif.',
    start: 60,
  }],
  ['zandvoort-1935', 'Max Euwe', 'Alexander Alekhine', 1935, 93, {
    title: 'Euwe prend l’avantage',
    place: 'Zandvoort',
    style: 'strategie',
    intro:
      'Dans la défense hollandaise, Euwe accepte une position sans éclat pour accumuler les petits avantages. Repère les échanges qui laissent les Noirs sans contre-jeu.',
    start: 56,
  }],
  ['moscou-1985', 'Anatoly Karpov', 'Garry Kasparov', 1985, 80, {
    title: 'Moscou, seizième partie',
    place: 'Moscou',
    style: 'strategie',
    intro:
      'La variante Taïmanov de la sicilienne, jouée avec une énergie rare. Les Noirs attaquent pendant que les Blancs cherchent un contre-jeu : suis l’ordre des coups plutôt que le matériel.',
    start: 50,
  }],
  ['londres-2000', 'Garry Kasparov', 'Vladimir Kramnik', 2000, 106, {
    title: 'La Berlinoise de Londres',
    place: 'Londres',
    style: 'strategie',
    intro:
      'Kramnik neutralise la partie espagnole avec une finale réputée nulle. Cherche où les Blancs perdent l’espoir de jouer pour gagner.',
    start: 62,
  }],
  ['chennai-2013', 'Viswanathan Anand', 'Magnus Carlsen', 2013, 56, {
    title: 'Chennai, cinquième partie',
    place: 'Chennai',
    style: 'strategie',
    intro:
      'Carlsen accepte une position légèrement inférieure en apparence, puis exploite chaque détail. Compare les pièces qui restent utiles après les échanges.',
    start: 40,
  }],
  ['wijk-1999', 'Garry Kasparov', 'Veselin Topalov', 1999, 87, {
    title: 'Wijk aan Zee, l’attaque du siècle',
    place: 'Wijk aan Zee',
    style: 'attaque',
    intro:
      'Kasparov joue contre le roi avec un pion de moins, puis une pièce de moins. Vérifie à chaque étape combien de défenseurs noirs peuvent encore revenir.',
    start: 44,
  }],
  ['cc0-65606d0b1d916a6fcfc9', 'Robert James Fischer', 'Pal Benko', 1963, 41, {
    title: 'Couper une diagonale',
    place: 'New York',
    style: 'strategie',
    intro:
      'Fischer interrompt une diagonale avant de gagner du temps ailleurs. Repère les cases que les pièces noires ne contrôlent plus après l’échange.',
    start: 24,
  }],
  ['cc0-6c769debe5415766004b', 'Robert James Fischer', 'Bent Larsen', 1958, 61, {
    title: 'Deux attaques, deux vitesses',
    place: 'Portoroz',
    style: 'attaque',
    intro:
      'Dans l’attaque yougoslave du dragon, les deux camps attaquent sur des ailes opposées. Compte les temps : celui qui ouvre le roi adverse le premier gagne.',
    start: 30,
  }],
  ['live-9VkOw464', 'Ju, Wenjun', 'Goryachkina, Aleksandra', 2020, 89, {
    title: 'Créer deux menaces',
    place: 'Vladivostok',
    style: 'attaque',
    intro:
      'Troisième partie rapide du départage du championnat du monde féminin de 2020. Face à Aleksandra Goryachkina, Ju Wenjun modifie les pions du roque noir avant de pousser les siens.',
    start: 68,
    notes: {
      70: 'Le pion g noir a repris en f6. Le roi noir n’a plus de pion devant lui sur la colonne g : vérifie les cases d’entrée de la dame et de la tour.',
    },
  }],
  ['live-40nNyfSM', 'Ju, Wenjun', 'Tan, Zhongyi', 2025, 173, {
    title: 'Le titre en jeu à Shanghai',
    place: 'Shanghai',
    style: 'strategie',
    intro:
      'Troisième partie du championnat du monde féminin 2025, entre Ju Wenjun et Tan Zhongyi. À chaque échange, compare les pièces qui restent en jeu plutôt que le seul bilan matériel. Dans la finale, observe comment les pions c et h obligent les défenseurs à se partager entre les deux ailes.',
    start: 114,
    notes: {
      117: 'Le pion blanc atteint c5. Il faut compter non seulement les temps nécessaires à sa promotion, mais aussi la distance qui sépare les rois des deux ailes.',
    },
  }],
  ['live-6aW7WPcB', 'Carlsen, Magnus', 'Ding, Liren', 2024, 59, {
    title: 'Repérer le danger immédiat',
    place: 'Stavanger',
    style: 'strategie',
    intro:
      'Norway Chess 2024. Avant de construire, Carlsen règle la menace tactique la plus courte. Cherche ce que les Noirs voulaient jouer au coup suivant.',
    start: 34,
  }],
  ['live-3BmLduNX', 'Carlsen, Magnus', 'Nakamura, Hikaru', 2024, 99, {
    title: 'Activer le roi après un échange',
    place: 'Stavanger',
    style: 'strategie',
    intro:
      'Face à Hikaru Nakamura, Carlsen simplifie jusqu’à une finale où son roi entre le premier. Suis la route du roi blanc à partir du trentième coup.',
    start: 58,
  }],
  ['live-RBd3Ywpk', 'Carlsen, Magnus', 'Praggnanandhaa R', 2024, 133, {
    title: 'Roi, cavalier et pion passé',
    place: 'Stavanger',
    style: 'strategie',
    intro:
      'Contre Praggnanandhaa, la partie se décide sur la coordination du roi, du cavalier et du pion passé. Compare le nombre de cases que chaque roi peut atteindre.',
    start: 72,
  }],
  ['live-A9uTEuKP', 'Ju, Wenjun', 'Bivol, Alina', 2025, 75, {
    title: 'Soutenir un pion passé',
    place: 'Championnats du monde rapides',
    style: 'strategie',
    intro:
      'En rapide, Ju Wenjun avance un pion passé et cherche la pièce qui pourra l’accompagner jusqu’à la promotion.',
    start: 40,
  }],
  ['g-50e977c4', 'Mikhail Tal', 'Georgi Tringov', 1964, 33, {
    title: 'Le roi resté au centre',
    place: 'Amsterdam',
    style: 'attaque',
    intro:
      'Interzonal d’Amsterdam, 1964. Face à la défense moderne de Tringov, Tal laisse la dame noire prendre le pion b2 dès le sixième coup, puis offre un cavalier et un fou. Le roi noir ne roquera jamais : compte les pièces blanches qui visent la colonne e avant de juger le matériel.',
    start: 20,
    notes: {
      21: 'Le fou sort en f4 : il vise le pion d6 et surveille e5. Le roi noir est toujours en e8.',
      26: 'La dame noire prend le cavalier de c3. Les Blancs ont un cavalier et un pion de moins, mais toutes leurs pièces sont tournées vers le roi.',
      29: 'Le fou de c4 se donne en f7. Tringov prend du roi, qui se retrouve en f7, loin de son aile.',
    },
  }],
  ['g-a4998f2b', 'Mikhail Tal', 'Svetozar Gligoric', 1964, 79, {
    title: 'Une Ruy Lopez sans matière',
    place: 'Reykjavík',
    style: 'strategie',
    intro:
      'Reykjavík, 1964. Gligoric oppose à la Ruy Lopez de Tal la variante Tchigorine. Les deux rois ont roqué avant le dixième coup et, pendant trente coups, le matériel ne bouge presque pas : la partie se lit colonne par colonne, en cherchant où placer les pièces avant d’ouvrir le jeu.',
    start: 40,
  }],
  ['g-96243f0b', 'Vasily Smyslov', 'Mikhail Tal', 1964, 144, {
    title: 'Soixante-douze coups, deux rois en voyage',
    place: 'Moscou',
    style: 'finale',
    intro:
      'Coupe d’URSS par équipes, 1964. Smyslov joue l’anglaise, Tal répond par une structure inversée et la partie dure soixante-douze coups. Au soixante-quatrième demi-coup, plus une seule tour ni une seule dame ne reste sur l’échiquier : la fin se décide à la marche des rois, et le roi noir finit en e3, très loin de chez lui.',
    start: 64,
  }],
  ['g-c9698bef', 'Mikhail Botvinnik', 'Robert James Fischer', 1962, 135, {
    title: 'La Grünfeld de l’Olympiade',
    place: 'Varna',
    style: 'strategie',
    intro:
      'Olympiade de Varna, 1962. Botvinnik joue la Grünfeld avec les Blancs contre Fischer. Les Noirs roquent au sixième coup, les Blancs seulement au vingt-deuxième, et la partie s’étire sur plus de soixante coups avant la nulle.',
    start: 20,
    notes: {
      35: '17...Dxf4 prend un pion ; 18.Fxf4 prend la dame, et 18...Cxc5 rétablit le matériel en capturant la dame blanche.',
    },
  }],
  ['g-a9aaf456', 'Mikhail Botvinnik', 'Mikhail Tal', 1961, 65, {
    title: 'Le roi qui ne roque pas',
    place: 'Moscou',
    style: 'attaque',
    intro:
      'Match revanche de 1961. Les Noirs roquent long au dix-neuvième coup ; les Blancs, eux, ne roquent jamais et gardent leur roi au centre jusqu’au bout — et ils gagnent.',
    start: 28,
    notes: {
      49: '20.Dxe4 : les dames s’échangent au centre et la partie entre dans une finale de tours et de fous.',
    },
  }],
  ['g-0ede5c40', 'Mikhail Tal', 'Mikhail Botvinnik', 1960, 116, {
    title: 'La Caro-Kann qui tient',
    place: 'Moscou',
    style: 'finale',
    intro:
      'Match de 1960. Tal joue la Caro-Kann avec les Blancs et roque au dixième coup ; Botvinnik ne roque jamais et gagne pourtant, au terme d’une finale où il ne lui reste qu’un cavalier et deux pions contre trois pions blancs.',
    start: 30,
  }],
];

const THEMES = [
  { id: 'sans-roque', name: 'Les rois sans roque', mark: '♔', desc: 'Six vainqueurs qui n’ont jamais roqué : le roi reste au centre, et la partie se gagne quand même.', keys: ['pawn-f72b8151', 'pawn-544f434e', 'g-55626a48', 'g-8e35140f', 'g-a9aaf456', 'g-c802774e'] },
  { id: 'champions', name: 'Champions du monde', mark: '♚', desc: 'Comparer les décisions de joueuses et de joueurs qui ont porté le titre mondial.', keys: ['pawn-544f434e', 'new-york-1924', 'reykjavik-1972', 'live-40nNyfSM', 'live-6aW7WPcB'] },
  { id: 'finales', name: 'Finales célèbres', mark: '♙', desc: 'Quand le roi devient une pièce active et qu’un seul tempo décide du sort d’un pion.', keys: ['new-york-1924', 'londres-2000', 'live-RBd3Ywpk', 'live-3BmLduNX'] },
  { id: 'sacrifices', name: 'L’art du sacrifice', mark: '♞', desc: 'Distinguer le matériel offert des lignes, des cases et des temps obtenus en retour.', keys: ['pawn-f72b8151', 'pawn-da89b389', 'pawn-b6db4e0c', 'wijk-1999'] },
  { id: 'attaques', name: 'Attaques brillantes', mark: '♕', desc: 'Des pièces qui se coordonnent pour atteindre un roi avant l’arrivée des défenseurs.', keys: ['pawn-67024c05', 'pawn-8d334139', 'live-6aW7WPcB', 'cc0-6c769debe5415766004b'] },
  { id: 'strategie', name: 'Le jeu stratégique', mark: '♝', desc: 'Lire les structures de pions et préparer une transformation favorable de la position.', keys: ['zandvoort-1935', 'moscou-1985', 'reykjavik-1972', 'new-york-1924', 'live-40nNyfSM'] },
  { id: 'matchs', name: 'Grands matchs historiques', mark: '♜', desc: 'Des duels pour un titre : replacer chaque décision dans le contexte du match.', keys: ['pawn-544f434e', 'zandvoort-1935', 'reykjavik-1972', 'moscou-1985', 'londres-2000', 'chennai-2013', 'live-40nNyfSM'] },
];

const GUIDES = [
  {
    id: 'morphy',
    name: 'Paul Morphy',
    years: '1837 — 1884',
    focus: 'Le temps du développement',
    about:
      'Joueur américain du XIXᵉ siècle, vainqueur du premier Congrès américain en 1857. Dans ces trois parties, son avantage de développement lui permet d’ouvrir le jeu avant que le roi adverse ne soit à l’abri.',
    intro:
      'Chez Morphy, ouvrir une ligne permet souvent de faire jouer une pièce de plus. Commence par une colonne ouverte, puis calcule une suite où le matériel passe au second plan.',
    steps: [['pawn-67024c05', 'Compter les pièces actives'], ['pawn-7ef273b4', 'Ouvrir le centre avec tempo'], ['pawn-b6db4e0c', 'Calculer au-delà du sacrifice']],
  },
  {
    id: 'fischer',
    name: 'Bobby Fischer',
    years: '1943 — 2008',
    focus: 'De la précision à l’initiative',
    about:
      'Champion du monde à Reykjavík en 1972. Les trois parties retenues montrent des décisions très différentes : interrompre une diagonale, ouvrir une colonne et transformer une structure de pions.',
    intro:
      'Lis trois positions de Fischer à des échelles différentes : un obstacle tactique, une course entre deux attaques, puis un plan qui transforme le centre.',
    steps: [['cc0-65606d0b1d916a6fcfc9', 'Couper une diagonale'], ['cc0-6c769debe5415766004b', 'Comparer deux attaques'], ['reykjavik-1972', 'Construire une pression durable']],
  },
  {
    id: 'carlsen',
    name: 'Magnus Carlsen',
    years: 'Né en 1990',
    focus: 'Faire travailler le roi',
    about:
      'Le grand maître norvégien a conquis le titre mondial classique à Chennai en 2013. Dans la sélection de Stavanger, compare les cases d’entrée qu’il trouve pour ses pièces, puis pour son roi en finale.',
    intro:
      'À partir de trois parties de Stavanger, passe d’une cible immédiate à un avantage plus lent à exploiter. Dans les finales, dessine mentalement la route des deux rois.',
    steps: [['live-6aW7WPcB', 'Repérer le danger immédiat'], ['live-3BmLduNX', 'Activer le roi après un échange'], ['live-RBd3Ywpk', 'Combiner roi, cavalier et pion passé']],
  },
  {
    id: 'ju',
    name: 'Ju Wenjun',
    years: 'Née en 1991',
    focus: 'Transformer un avantage de pions',
    about:
      'La joueuse chinoise a remporté le championnat du monde féminin classique pour la première fois en 2018. Ces parties de match et de rapide invitent à suivre une même question : quel pion peut avancer, et quelle pièce peut l’accompagner ?',
    intro:
      'Commence par un pion passé et la tour qui le soutient. Étudie ensuite une prise qui transforme la couverture du roi, avant de combiner deux menaces de promotion sur des ailes opposées.',
    steps: [['live-A9uTEuKP', 'Soutenir un pion passé'], ['live-9VkOw464', 'Ouvrir une colonne par échange'], ['live-40nNyfSM', 'Éloigner les défenseurs']],
  },
  {
    id: 'tal',
    name: 'Mikhail Tal',
    years: '1936 — 1992',
    focus: 'L’attaque comme calcul',
    about:
      'Champion du monde en 1960 à Riga, Tal a bâti sa réputation sur des sacrifices vérifiés coup par coup plutôt que sur des intuitions. Les trois parties de 1964 réunies ici montrent trois usages du calcul : ouvrir des lignes contre un roi resté au centre, manœuvrer longuement avant de percer, puis défendre en contre-attaquant.',
    intro:
      'Dans chaque partie, compte le matériel avant de juger l’attaque : Tal donne souvent plus qu’il ne prend. Repère ensuite où se trouve le roi adverse et combien de pièces peuvent l’atteindre.',
    steps: [['g-50e977c4', 'Compter ce qui a été donné'], ['g-a4998f2b', 'Manœuvrer avant de percer'], ['g-96243f0b', 'Suivre les rois en finale']],
  },
  {
    id: 'botvinnik',
    name: 'Mikhaïl Botvinnik',
    years: '1911 — 1995',
    focus: 'La préparation et la patience',
    about:
      'Champion du monde de 1948 à 1957, puis de 1958 à 1960 et de 1961 à 1963, Botvinnik préparait chaque match comme un problème à résoudre. Les trois parties réunies ici montrent un joueur qui accepte de laisser son roi au centre et de jouer des finales longues plutôt que de forcer une attaque.',
    intro:
      'Dans ces trois parties, regarde d’abord les roques : ils arrivent tard, parfois jamais, et les rois n’en sont pas moins à l’abri. Compte ensuite le matériel après chaque échange : c’est là que se décide la suite.',
    steps: [['g-c9698bef', 'Repérer un roque très tardif'], ['g-a9aaf456', 'Jouer sans roquer'], ['g-0ede5c40', 'Gagner une finale avec moins de pions']],
  },
];

const FEATURED = ['pawn-f72b8151', 'new-york-1924', 'reykjavik-1972'];
const ERAS = { anciens: [1000, 1899], classiques: [1900, 1945], modernes: [1946, 1999], contemporains: [2000, 9999] };

/* Sélection du XIXᵉ siècle : joueurs de premier plan, une partie par
 * confrontation, en priorité dans les tournois et matchs qui ont compté. */
const GREAT = `anderssen morphy steinitz zukertort blackburne lasker chigorin tchigorin tarrasch pillsbury
schlechter janowski rubinstein nimzowitsch marshall staunton harrwitz lowenthal löwenthal paulsen
labourdonnais mcdonnell winawer gunsberg teichmann bird mason mackenzie kolisch alapin schiffers
englisch burn judd delmar hamppe marco showalter`.split(/\s+/).filter(Boolean);
const MILESTONES = [
  'world championship', 'wch', 'london', 'hastings', 'st petersburg', 'saint-petersburg', 'vienna',
  'paris', 'new york', 'baden-baden', 'amsterdam', 'breslau', 'berlin', 'carlsbad', 'monte carlo',
  'nuremberg', 'ostend', 'cambridge springs', 'nottingham', 'usa-01', 'usa-02',
];
const MAX_PER_PLAYER = 8;
const MAX_MODERN = 170;

/* ---------------------------------------------------------------- utilitaires */

const family = (name) => name.split(',')[0].trim().toLowerCase().replace(/[_.\s]+/g, ' ');
/** « Duc de Brunswick et comte Isouard » se retrouve malgré les variantes d'étiquette. */
const sameName = (raw, expected) => {
  const a = family(raw);
  const b = family(expected);
  if (a === b) return true;
  const words = (s) => s.split(/[^\p{L}]+/u).filter((w) => w.length > 4);
  return words(a).some((w) => words(b).includes(w));
};
const tidy = (s) => String(s ?? '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
const id8 = (s) => createHash('sha1').update(s).digest('hex').slice(0, 8);

/** Découpe un fichier PGN en parties. */
function splitPgn(text) {
  return text
    .split(/\r?\n(?=\[Event\s)/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.startsWith('[Event') && /\[Result\s/.test(chunk));
}

function tags(pgn) {
  const out = {};
  for (const m of pgn.matchAll(/^\[(\w+)\s+"([^"]*)"\]$/gm)) out[m[1]] = m[2];
  return out;
}

/** Movetext nettoyé : horloges, évaluations, NAG et suffixes décoratifs retirés. */
function cleanPgn(pgn) {
  return pgn
    .replace(/^\[[^\]]*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/([^\s{}]+?)[!?]+/g, '$1')
    // « 1. e4 1... e5 » : le numéro des Noirs n'est utile qu'après un commentaire.
    .replace(/(?:\d+)\.\.\.\s*/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function record(pgn, source) {
  const t = tags(pgn);
  const moves = cleanPgn(pgn);
  const setup = t.FEN ? `[FEN "${t.FEN}"]\n[SetUp "1"]\n` : '';
  const chess = new Chess();
  try {
    chess.loadPgn(`[Result "*"]\n${setup}\n${moves}`);
  } catch {
    return null;
  }
  const history = chess.history();
  if (history.length < 8) return null;
  const movetext = moves.replace(/\s*(?:1-0|0-1|1\/2-1\/2|\*)\s*$/, '').trim();
  if (!movetext) return null;
  const date = t.Date && !/^\?+$/.test(t.Date.slice(0, 4)) ? t.Date : '';
  const year = Number((date || t.Year || '').slice(0, 4)) || null;
  if (!year || year < 1475) return null;
  const elo = (v) => (Number(v) > 1000 ? Number(v) : undefined);
  return {
    id: 'g-' + id8(`${t.White}|${t.Black}|${date}|${t.Result}|${movetext.slice(0, 160)}`),
    w: tidy(t.White) || '?',
    b: tidy(t.Black) || '?',
    year,
    date,
    site: tidy(t.Site),
    event: tidy(t.BroadcastName || t.Event),
    round: tidy(t.Round),
    result: t.Result || '*',
    eco: tidy(t.ECO),
    opening: tidy(t.Opening),
    we: elo(t.WhiteElo),
    be: elo(t.BlackElo),
    plies: history.length,
    source,
    ...(t.FEN ? { fen: t.FEN } : {}),
    pgn: movetext,
  };
}

/* ------------------------------------------------------------------ sélection */

async function download(url, dest, headers = {}) {
  if (await stat(dest).then((s) => s.size > 1024, () => false)) return dest;
  const h = { 'User-Agent': 'le-club-echecs/bibliotheque', ...headers };
  try {
    const res = await fetch(url, { headers: h });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} pour ${url}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
  } catch (error) {
    // Certains réseaux d'entreprise interceptent TLS ; curl utilise le magasin du système.
    if (!/certificate|UNABLE_TO_VERIFY|self.signed/i.test(String(error?.cause ?? error))) throw error;
    await run('curl', ['-fsSL', '--retry', '3', '-o', dest, ...Object.entries(h).flatMap(([k, v]) => ['-H', `${k}: ${v}`]), url]);
  }
  return dest;
}

async function collectPawn(cache) {
  const archive = await download(SOURCES.pawn.url, join(cache, 'pawn.tar.gz'));
  const ext = join(cache, 'pawn');
  await rm(ext, { recursive: true, force: true });
  await mkdir(ext, { recursive: true });
  await run('tar', ['-xzf', archive, '-C', ext]);
  const files = (await readdir(ext, { recursive: true })).filter((f) => f.endsWith('.pgn'));
  const all = [];
  for (const rel of files) {
    const text = await readFile(join(ext, rel), 'utf8').catch(() => '');
    for (const chunk of splitPgn(text)) {
      const rec = record(chunk, 'pawn');
      if (rec) all.push(rec);
    }
  }
  return all;
}

async function collectFiles(sourceId, files, cache) {
  const out = [];
  for (const [label, url] of files) {
    const dest = await download(url, join(cache, `${sourceId}-${label.replace(/[^\w]+/g, '-')}.pgn`), {
      Accept: 'application/vnd.github.raw+json',
    });
    const text = await readFile(dest, 'utf8');
    for (const chunk of splitPgn(text)) {
      const rec = record(chunk, sourceId);
      if (rec) out.push(rec);
    }
  }
  return out;
}

function pickHistoric(games) {
  const known = new Set(GREAT);
  const candidates = games
    .filter((g) => known.has(family(g.w)) && known.has(family(g.b)) && g.year <= 1899)
    .filter((g) => MILESTONES.some((m) => g.event.toLowerCase().includes(m)))
    .sort((a, b) => a.year - b.year || b.plies - a.plies);

  const perPlayer = new Map();
  const pairs = new Set();
  const chosen = [];
  for (const g of candidates) {
    const pair = [family(g.w), family(g.b)].sort().join('|');
    if (pairs.has(pair)) continue;
    const a = perPlayer.get(family(g.w)) ?? 0;
    const b = perPlayer.get(family(g.b)) ?? 0;
    if (a >= MAX_PER_PLAYER || b >= MAX_PER_PLAYER) continue;
    pairs.add(pair);
    perPlayer.set(family(g.w), a + 1);
    perPlayer.set(family(g.b), b + 1);
    chosen.push(g);
  }
  return chosen;
}

/** Les diffusions modernes sont nombreuses : on garde les plus fortes. */
function pickModern(games, keepIds) {
  const avg = (g) => ((g.we ?? 0) + (g.be ?? 0)) / 2;
  return [...games]
    .sort((a, b) => Number(keepIds.has(b.id)) - Number(keepIds.has(a.id)) || avg(b) - avg(a) || b.year - a.year)
    .slice(0, MAX_MODERN);
}

function pickJuWenjun(games) {
  // Même règle que l'ancien import : uniquement les diffusions officielles citées.
  return games.filter((g) => /World Chess Championship|Norway Chess|World (?:Rapid|Blitz)/i.test(g.event));
}

/* --------------------------------------------------------------------- sortie */

function build(parts) {
  const byId = new Map();
  const add = (g) => {
    if (g && !byId.has(g.id)) byId.set(g.id, g);
  };

  // 1. Les parties éditoriales reçoivent leur clé stable et leur commentaire.
  const editorial = new Map();
  const pool = [...parts.releve, ...parts.pawn, ...parts.chesspgn, ...parts.broadcast];
  for (const [key, w, b, year, plies, content] of DOSSIERS) {
    const exact = (g) => sameName(g.w, w) && sameName(g.b, b) && g.year === year && Math.abs(g.plies - plies) <= 2;
    const found = pool.find(exact) || pool.find((g) => sameName(g.w, w) && sameName(g.b, b) && g.year === year);
    if (!found) {
      console.warn('⚠ partie éditoriale introuvable :', key, w, '-', b, year);
      continue;
    }
    if (Math.abs(found.plies - plies) > 2) console.warn('⚠ partie éditoriale approximative :', key, found.plies, '≠', plies);
    found.id = key;
    editorial.set(key, content);
    add(found);
  }

  // 2. Le reste : relevés du Club, Fischer/Tal, XIXᵉ siècle choisi, diffusions modernes.
  for (const g of parts.releve) add(g);
  for (const g of parts.chesspgn) add(g);
  for (const g of pickHistoric(parts.pawn)) add(g);
  for (const g of pickModern(parts.broadcast, new Set(editorial.keys()))) add(g);

  const games = [...byId.values()]
    .map((g) => {
      const dossier = editorial.get(g.id);
      return dossier ? { ...g, dossier } : g;
    })
    .sort((a, b) => b.year - a.year || a.w.localeCompare(b.w));

  const present = new Set(games.map((g) => g.id));
  const themes = THEMES.map((t) => ({ ...t, keys: t.keys.filter((k) => present.has(k)) }));
  const guides = GUIDES.map((g) => ({ ...g, steps: g.steps.filter(([k]) => present.has(k)) }));
  const years = games.map((g) => g.year);

  return {
    version: 2,
    generated: new Date().toISOString().slice(0, 10),
    sources: Object.entries(SOURCES).map(([id, s]) => ({ id, name: s.label, credit: s.credit, licence: s.licence })),
    stats: { games: games.length, first: Math.min(...years), last: Math.max(...years) },
    eras: ERAS,
    featured: FEATURED.filter((k) => present.has(k)),
    themes,
    guides,
    games,
  };
}

/* ----------------------------------------------------------------------- main */

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : fallback;
};

const cache = resolve(opt('sources', join(tmpdir(), 'le-club-bibliotheque')));
await mkdir(cache, { recursive: true });
console.log('Sources :', cache);

const releve = splitPgn(await readFile(join(ROOT, SOURCES.releve.file), 'utf8'))
  .map((c) => record(c, 'releve'))
  .filter(Boolean);
const pawn = await collectPawn(cache);
const chesspgn = await collectFiles('chesspgn', SOURCES.chesspgn.files, cache);
const norway = await collectFiles('broadcast', SOURCES.broadcast.files.slice(0, -1), cache);
const ju = await collectFiles('broadcast', SOURCES.broadcast.files.slice(-1), cache);
// Le fichier Ju Wenjun mêle des parties hors périmètre : même filtre que l'ancien import.
const broadcast = [...norway, ...pickJuWenjun(ju)];

console.log(
  `Lues — relevés ${releve.length} · pawn ${pawn.length} · chesspgn ${chesspgn.length} · diffusions ${norway.length}+${ju.length}`
);

const data = build({ releve, pawn, chesspgn, broadcast });
await writeFile(OUT, JSON.stringify(data) + '\n');

const bytes = (await readFile(OUT)).length;
const sources = data.games.reduce((acc, g) => ((acc[g.source] = (acc[g.source] ?? 0) + 1), acc), {});
console.log(
  `Bibliothèque : ${data.stats.games} parties (${data.stats.first}–${data.stats.last}), ${(bytes / 1024).toFixed(0)} Kio → ${basename(OUT)}`
);
console.log('Par source :', sources);
