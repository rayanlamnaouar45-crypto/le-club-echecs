// Notices et commentaires originaux du Club. Les clés pointent sur une transcription précise.
// `start` est le nombre de demi-coups déjà joués, jamais le numéro du coup à deviner.
export const dossiers = {
  'g-c9698bef': {
    title: 'La Grünfeld de l’Olympiade',
    place: 'Varna',
    year: 1962,
    start: 20,
    style: 'strategie',
    intro:
      'Olympiade de Varna, 1962. Botvinnik joue la Grünfeld avec les Blancs contre Fischer. Les Noirs roquent au sixième coup, les Blancs seulement au vingt-deuxième, et la partie s’étire sur plus de soixante coups avant la nulle.',
    notes: {
      35: '17...Dxf4 prend un pion ; 18.Fxf4 prend la dame, et 18...Cxc5 rétablit le matériel en capturant la dame blanche.',
    },
  },
  'g-a9aaf456': {
    title: 'Le roi qui ne roque pas',
    place: 'Moscou',
    year: 1961,
    start: 28,
    style: 'attaque',
    intro:
      'Match revanche de 1961. Les Noirs roquent long au dix-neuvième coup ; les Blancs, eux, ne roquent jamais et gardent leur roi au centre jusqu’au bout — et ils gagnent.',
    notes: {
      49: '20.Dxe4 : les dames s’échangent au centre et la partie entre dans une finale de tours et de fous.',
    },
  },
  'g-0ede5c40': {
    title: 'La Caro-Kann qui tient',
    place: 'Moscou',
    year: 1960,
    start: 30,
    style: 'finale',
    intro:
      'Match de 1960. Tal joue la Caro-Kann avec les Blancs et roque au dixième coup ; Botvinnik ne roque jamais et gagne pourtant, au terme d’une finale où il ne lui reste qu’un cavalier et deux pions contre trois pions blancs.',
  },
  'g-50e977c4': {
    title: 'Le roi resté au centre',
    place: 'Amsterdam',
    year: 1964,
    start: 20,
    style: 'attaque',
    intro:
      'Interzonal d’Amsterdam, 1964. Face à la défense moderne de Tringov, Tal laisse la dame noire prendre le pion b2 dès le sixième coup, puis offre un cavalier et un fou. Le roi noir ne roquera jamais : compte les pièces blanches qui visent la colonne e avant de juger le matériel.',
    notes: {
      21: 'Le fou sort en f4 : il vise le pion d6 et surveille e5. Le roi noir est toujours en e8.',
      26: 'La dame noire prend le cavalier de c3. Les Blancs ont un cavalier et un pion de moins, mais toutes leurs pièces sont tournées vers le roi.',
      29: 'Le fou de c4 se donne en f7. Tringov prend du roi, qui se retrouve en f7, loin de son aile.',
    },
  },
  'g-a4998f2b': {
    title: 'Une Ruy Lopez sans matière',
    place: 'Reykjavík',
    year: 1964,
    start: 40,
    style: 'strategie',
    intro:
      'Reykjavík, 1964. Gligoric oppose à la Ruy Lopez de Tal la variante Tchigorine. Les deux rois ont roqué avant le dixième coup et, pendant trente coups, le matériel ne bouge presque pas : la partie se lit colonne par colonne, en cherchant où placer les pièces avant d’ouvrir le jeu.',
  },
  'g-96243f0b': {
    title: 'Soixante-douze coups, deux rois en voyage',
    place: 'Moscou',
    year: 1964,
    start: 64,
    style: 'finale',
    intro:
      'Coupe d’URSS par équipes, 1964. Smyslov joue l’anglaise, Tal répond par une structure inversée et la partie dure soixante-douze coups. Au soixante-quatrième demi-coup, plus une seule tour ni une seule dame ne reste sur l’échiquier : la fin se décide à la marche des rois, et le roi noir finit en e3, très loin de chez lui.',
  },
  'pawn-f72b8151': {
    title: 'L’Immortelle',
    place: 'Londres',
    year: 1851,
    start: 40,
    style: 'attaque',
    intro:
      'Dans cette partie amicale, Anderssen laisse entrer la dame noire sur sa première rangée. Compare le matériel gagné par les Noirs à celui qu’ils peuvent réellement mobiliser autour de leur roi. La fin est celle de la ligne traditionnellement publiée.',
    notes: {
      36: 'Le fou noir vient de capturer la première tour. La dame noire menace maintenant la seconde. Compte aussi les pièces qui peuvent défendre le roi noir.',
      43: 'La dame se place en f6 avec échec. Observe la case que le cavalier noir va devoir abandonner.',
    },
  },
  'pawn-8d334139': {
    title: 'La Toujours Jeune',
    place: 'Berlin',
    year: 1852,
    start: 38,
    style: 'attaque',
    intro:
      'Dans le gambit Evans, le pion b sert à gagner des temps de développement. Ici la tour et les deux fous blancs trouvent des lignes ouvertes avant que le roi noir ne puisse roquer.',
    notes: {
      39: 'La tour prend en e7 avec échec. La suite se lit en suivant les diagonales des deux fous.',
    },
  },
  'pawn-67024c05': {
    title: 'La partie de l’Opéra',
    place: 'Paris',
    year: 1858,
    start: 18,
    style: 'attaque',
    intro:
      'Morphy joue les Blancs contre le duc de Brunswick et le comte Isouard, associés en consultation. Suis l’entrée en jeu de chaque pièce : les Blancs ouvrent des lignes pendant que l’aile roi noire reste à la maison.',
    notes: {
      11: 'Le fou blanc vise f7. La dame pourra le rejoindre sans perdre un temps à défendre le pion e4.',
      23: 'Le grand roque met la tour en d1 et la relie immédiatement à l’attaque.',
      31: 'La dame force le cavalier à quitter d7. La tour restée en d1 peut alors atteindre la dernière rangée.',
    },
  },
  'pawn-b6db4e0c': {
    title: 'La dame contre les lignes ouvertes',
    start: 33,
    style: 'attaque',
    intro:
      'Au premier Congrès américain, Morphy mène les Noirs face à Louis Paulsen. Sur la colonne e, ses tours sont déjà doublées ; cherche ce qui leur manque pour atteindre le roi.',
    notes: {
      34: 'La dame noire prend le fou f3. Après la reprise du pion g, la tour peut donner échec sur la colonne g.',
    },
  },
  'pawn-7ef273b4': {
    title: 'Un centre qui s’ouvre',
    start: 16,
    style: 'attaque',
    intro:
      'Face à Anderssen à Paris, Morphy ouvre le centre dans un gambit du roi. Repère les échecs qui empêchent le roi noir de rester derrière ses pions.',
  },
  'pawn-6f23976a': {
    title: 'La tour insaisissable',
    start: 42,
    style: 'tactique',
    intro:
      'À Hastings, Steinitz exploite la position du roi noir et la pression sur la colonne e. La fiche s’arrête à 25.Rxh7+, dernier coup effectivement joué, plutôt que de prolonger la partie par une analyse de mat.',
  },
  'pawn-da89b389': {
    title: 'Les deux fous de Lasker',
    start: 28,
    style: 'attaque',
    intro:
      'À Amsterdam, Emanuel Lasker ouvre successivement les deux diagonales qui mènent au roque de Bauer. Avant chaque sacrifice, cherche quelle pièce lourde peut prendre le relais.',
  },
  'pawn-544f434e': {
    title: 'Le premier titre mondial',
    start: 10,
    style: 'tactique',
    intro:
      'Dernière partie du match Steinitz–Zukertort de 1886, à La Nouvelle-Orléans. Le roi blanc quitte très tôt sa case initiale. Vérifie les cases disponibles plutôt que de juger sa sécurité sur sa seule apparence.',
  },
  'new-york-1924': {
    title: 'Un roi pour un pion',
    place: 'New York',
    year: 1924,
    start: 68,
    style: 'finale',
    intro:
      'Contre Tartakower, Capablanca aborde une finale de tours où l’activité du roi compte davantage que le décompte immédiat des pions. Suis le trajet de son roi jusqu’à la sixième rangée.',
    notes: {
      59: 'La tour blanche s’installe sur la septième rangée.',
      69: 'En g3, le roi rejoint son pion de l’aile roi. Regarde si les prises de pions adverses freinent vraiment sa marche.',
    },
  },
  'cc0-65606d0b1d916a6fcfc9': {
    title: 'La case d’interception',
    start: 36,
    style: 'tactique',
    intro:
      'Au championnat des États-Unis, Fischer doit empêcher le fou en g7 de défendre son roi. Cherche un coup qui change les lignes sans donner échec.',
    notes: { 37: 'La tour sur f6 fait écran sur la diagonale du fou g7.' },
  },
  'cc0-6c769debe5415766004b': {
    title: 'Les roques opposés',
    start: 42,
    style: 'attaque',
    intro:
      'À Portorož, Fischer et Larsen placent leurs rois sur des ailes opposées. Compare le temps nécessaire à chaque camp pour ouvrir une colonne vers le roi adverse.',
  },
  'reykjavik-1972': {
    title: 'Le fou de Reykjavík',
    place: 'Reykjavík',
    year: 1972,
    start: 38,
    style: 'stratégie',
    intro:
      'Sixième partie du match Fischer–Spassky. Un début anglais transpose dans le gambit dame refusé. Observe comment les poussées centrales blanches donnent de l’espace au fou et aux tours.',
    notes: {
      39: 'Le pion e avance et met la structure noire à l’épreuve.',
      55: 'Les tours doublent sur la colonne f : la pression ne dépend plus d’une seule pièce.',
    },
  },
  'wijk-1999': {
    title: 'La chasse au roi',
    start: 46,
    style: 'tactique',
    intro:
      'À Wijk aan Zee, Kasparov ouvre une voie vers le roi de Topalov. Repère le moment où les échecs cessent : il faut alors trouver un coup calme pour maintenir l’attaque.',
  },
  'live-6aW7WPcB': {
    title: 'Un filet autour du roi',
    start: 56,
    style: 'tactique',
    intro:
      'À Stavanger, Carlsen et Ding ont tous deux roqué court. Les Blancs amènent dame, fou et tour près du roi noir ; examine la dernière poussée de l’attaque sans supposer que chaque échec est bon.',
  },
  'live-3BmLduNX': {
    title: 'L’activité avant les pions',
    start: 64,
    style: 'finale',
    intro:
      'Carlsen et Nakamura échangent les dames au 32e coup. Compare la route des rois et les cases accessibles aux pièces mineures dans la position simplifiée.',
  },
  'live-RBd3Ywpk': {
    title: 'La longue marche du roi',
    start: 78,
    style: 'finale',
    intro:
      'Contre Praggnanandhaa, Carlsen joue une finale de cavalier contre fou. Le trajet de son roi et la création d’un pion passé forment deux problèmes que les Noirs doivent résoudre à la fois.',
  },
  'zandvoort-1935': {
    title: 'Les pions contre la pièce',
    start: 40,
    style: 'stratégie',
    intro:
      'Dans la vingt-sixième partie du match pour le titre, Euwe donne un cavalier et obtient plusieurs pions centraux. À chaque poussée, repère la pièce noire qui doit renoncer à une case.',
    notes: {
      55: 'Le pion e arrive en e6. Même sans donner échec, il menace de gagner du temps sur le cavalier d7.',
    },
  },
  'moscou-1985': {
    title: 'Un cavalier dans le camp adverse',
    start: 31,
    style: 'stratégie',
    intro:
      'Seizième partie de Karpov–Kasparov. Regarde les cases de la première rangée blanche que le cavalier noir peut contrôler depuis d3, puis les pièces blanches qui ont encore un chemin pour sortir.',
    notes: {
      32: 'Depuis d3, le cavalier attaque notamment b2, c1, e1 et f2. Il ne donne pas échec, mais réduit les choix des pièces lourdes.',
    },
  },
  'londres-2000': {
    title: 'Vivre sans les dames',
    start: 16,
    style: 'finale',
    intro:
      'Troisième partie du match Kasparov–Kramnik. Après l’échange des dames, le roi noir a perdu le droit de roquer. Compare cette contrainte à la valeur de sa paire de fous.',
    notes: {
      16: 'Les deux dames ont quitté le jeu. Les Noirs gardent deux fous ; les Blancs ont un pion avancé en e5.',
    },
  },
  'chennai-2013': {
    title: 'La course sur deux ailes',
    start: 53,
    style: 'tactique',
    intro:
      'Neuvième partie du match Anand–Carlsen. Les Blancs rassemblent dame et tour devant le roi noir, tandis que le pion b noir menace de devenir une dame. Compare les menaces en comptant les coups forcés.',
    notes: {
      54: 'La promotion en b1 donne échec au roi g1 par la première rangée. Les Blancs ne peuvent pas l’ignorer.',
    },
  },
  'live-A9uTEuKP': {
    title: 'Une tour derrière le pion passé',
    start: 66,
    style: 'finale',
    intro:
      'Au mondial rapide féminin de 2025, observe le pion d de Ju Wenjun contre Alina Bivol. Il est soutenu par une tour : compare le rôle de cette tour à celui de la tour noire qui tente de bloquer le pion.',
    notes: {
      69: 'En d7, le pion se trouve à une case de la promotion. La menace compte même quand le pion ne peut pas encore avancer.',
    },
  },
  'live-9VkOw464': {
    title: 'Créer deux menaces',
    start: 68,
    style: 'attaque',
    intro:
      'Troisième partie rapide du départage du championnat du monde féminin de 2020. Face à Aleksandra Goryachkina, Ju Wenjun modifie les pions du roque noir avant de pousser les siens.',
    notes: {
      70: 'Le pion g noir a repris en f6. Le roi noir n’a plus de pion devant lui sur la colonne g : vérifie les cases d’entrée de la dame et de la tour.',
    },
  },
  'live-40nNyfSM': {
    title: 'Le titre en jeu à Shanghai',
    start: 114,
    style: 'stratégie',
    intro:
      'Troisième partie du championnat du monde féminin 2025, entre Ju Wenjun et Tan Zhongyi. À chaque échange, compare les pièces qui restent en jeu plutôt que le seul bilan matériel. Dans la finale, observe comment les pions c et h obligent les défenseurs à se partager entre les deux ailes.',
    notes: {
      117: 'Le pion blanc atteint c5. Il faut compter non seulement les temps nécessaires à sa promotion, mais aussi la distance qui sépare les rois des deux ailes.',
    },
  },
};
export const themes = [
  {
    id: 'champions',
    name: 'Champions du monde',
    mark: '♚',
    tone: 'forest',
    desc: 'Comparer les décisions de joueuses et de joueurs qui ont porté le titre mondial.',
    keys: ['pawn-544f434e', 'new-york-1924', 'reykjavik-1972', 'live-40nNyfSM', 'live-6aW7WPcB'],
  },
  {
    id: 'finales',
    name: 'Finales célèbres',
    mark: '♙',
    tone: 'blue',
    desc: 'Quand le roi devient une pièce active et qu’un seul tempo décide du sort d’un pion.',
    keys: ['new-york-1924', 'londres-2000', 'live-RBd3Ywpk', 'live-3BmLduNX'],
  },
  {
    id: 'sacrifices',
    name: 'L’art du sacrifice',
    mark: '♞',
    tone: 'rust',
    desc: 'Distinguer le matériel offert des lignes, des cases et des temps obtenus en retour.',
    keys: ['pawn-f72b8151', 'pawn-da89b389', 'pawn-b6db4e0c', 'wijk-1999'],
  },
  {
    id: 'attaques',
    name: 'Attaques brillantes',
    mark: '♕',
    tone: 'plum',
    desc: 'Des pièces qui se coordonnent pour atteindre un roi avant l’arrivée des défenseurs.',
    keys: ['pawn-67024c05', 'pawn-8d334139', 'live-6aW7WPcB', 'cc0-6c769debe5415766004b'],
  },
  {
    id: 'strategie',
    name: 'Le jeu stratégique',
    mark: '♝',
    tone: 'olive',
    desc: 'Lire les structures de pions et préparer une transformation favorable de la position.',
    keys: ['zandvoort-1935', 'moscou-1985', 'reykjavik-1972', 'new-york-1924', 'live-40nNyfSM'],
  },
  {
    id: 'matchs',
    name: 'Grands matchs historiques',
    mark: '♜',
    tone: 'steel',
    desc: 'Des duels pour un titre : replacer chaque décision dans le contexte du match.',
    keys: [
      'pawn-544f434e',
      'zandvoort-1935',
      'reykjavik-1972',
      'moscou-1985',
      'londres-2000',
      'chennai-2013',
      'live-40nNyfSM',
    ],
  },
];
export const guides = [
  {
    id: 'morphy',
    name: 'Paul Morphy',
    query: 'Paul Morphy',
    about:
      'Joueur américain du XIXᵉ siècle, vainqueur du premier Congrès américain en 1857. Dans ces trois parties, son avantage de développement lui permet d’ouvrir le jeu avant que le roi adverse ne soit à l’abri.',
    years: '1837 — 1884',
    tone: 'forest',
    focus: 'Le temps du développement',
    intro:
      'Chez Morphy, ouvrir une ligne permet souvent de faire jouer une pièce de plus. Commence par une colonne ouverte, puis calcule une suite où le matériel passe au second plan.',
    steps: [
      ['pawn-67024c05', 'Compter les pièces actives'],
      ['pawn-7ef273b4', 'Ouvrir le centre avec tempo'],
      ['pawn-b6db4e0c', 'Calculer au-delà du sacrifice'],
    ],
  },
  {
    id: 'fischer',
    name: 'Bobby Fischer',
    query: 'Bobby Fischer',
    about:
      'Champion du monde à Reykjavík en 1972. Les trois feuilles retenues ici montrent des décisions très différentes : interrompre une diagonale, ouvrir une colonne et transformer une structure de pions.',
    years: '1943 — 2008',
    tone: 'rust',
    focus: 'De la précision à l’initiative',
    intro:
      'Lis trois positions de Fischer à des échelles différentes : un obstacle tactique, une course entre deux attaques, puis un plan qui transforme le centre.',
    steps: [
      ['cc0-65606d0b1d916a6fcfc9', 'Couper une diagonale'],
      ['cc0-6c769debe5415766004b', 'Comparer deux attaques'],
      ['reykjavik-1972', 'Construire une pression durable'],
    ],
  },
  {
    id: 'carlsen',
    name: 'Magnus Carlsen',
    query: 'Magnus Carlsen',
    about:
      'Le grand maître norvégien a conquis le titre mondial classique à Chennai en 2013. Dans la sélection de Stavanger, compare les cases d’entrée qu’il trouve pour ses pièces, puis pour son roi en finale.',
    years: 'Né en 1990',
    tone: 'blue',
    focus: 'Faire travailler le roi',
    intro:
      'À partir de trois parties de Stavanger, passe d’une cible immédiate à un avantage plus lent à exploiter. Dans les finales, dessine mentalement la route des deux rois.',
    steps: [
      ['live-6aW7WPcB', 'Repérer le danger immédiat'],
      ['live-3BmLduNX', 'Activer le roi après un échange'],
      ['live-RBd3Ywpk', 'Combiner roi, cavalier et pion passé'],
    ],
  },
  {
    id: 'ju',
    name: 'Ju Wenjun',
    query: 'Ju Wenjun',
    years: 'Née en 1991',
    tone: 'plum',
    focus: 'Transformer un avantage de pions',
    about:
      'La joueuse chinoise a remporté le championnat du monde féminin classique pour la première fois en 2018. Ces parties de match et de rapide invitent à suivre une même question : quel pion peut avancer, et quelle pièce peut l’accompagner ?',
    intro:
      'Commence par un pion passé et la tour qui le soutient. Étudie ensuite une prise qui transforme la couverture du roi, avant de combiner deux menaces de promotion sur des ailes opposées.',
    steps: [
      ['live-A9uTEuKP', 'Soutenir un pion passé'],
      ['live-9VkOw464', 'Ouvrir une colonne par échange'],
      ['live-40nNyfSM', 'Éloigner les défenseurs'],
    ],
  },
  {
    id: 'tal',
    name: 'Mikhail Tal',
    query: 'Mikhail Tal',
    years: '1936 — 1992',
    tone: 'olive',
    focus: 'L’attaque comme calcul',
    about:
      'Champion du monde en 1960 à Riga, Tal a bâti sa réputation sur des sacrifices vérifiés coup par coup plutôt que sur des intuitions. Les trois parties de 1964 réunies ici montrent trois usages du calcul : ouvrir des lignes contre un roi resté au centre, manœuvrer longuement avant de percer, puis défendre en contre-attaquant.',
    intro:
      'Dans chaque partie, compte le matériel avant de juger l’attaque : Tal donne souvent plus qu’il ne prend. Repère ensuite où se trouve le roi adverse et combien de pièces peuvent l’atteindre.',
    steps: [
      ['g-50e977c4', 'Compter ce qui a été donné'],
      ['g-a4998f2b', 'Manœuvrer avant de percer'],
      ['g-96243f0b', 'Suivre les rois en finale'],
    ],
  },
  {
    id: 'botvinnik',
    name: 'Mikhaïl Botvinnik',
    query: 'Mikhail Botvinnik',
    years: '1911 — 1995',
    tone: 'steel',
    focus: 'La préparation et la patience',
    about:
      'Champion du monde de 1948 à 1957, puis de 1958 à 1960 et de 1961 à 1963, Botvinnik préparait chaque match comme un problème à résoudre. Les trois parties réunies ici montrent un joueur qui accepte de laisser son roi au centre et de jouer des finales longues plutôt que de forcer une attaque.',
    intro:
      'Dans ces trois parties, regarde d’abord les roques : ils arrivent tard, parfois jamais, et les rois n’en sont pas moins à l’abri. Compte ensuite le matériel après chaque échange : c’est là que se décide la suite.',
    steps: [
      ['g-c9698bef', 'Repérer un roque très tardif'],
      ['g-a9aaf456', 'Jouer sans roquer'],
      ['g-0ede5c40', 'Gagner une finale avec moins de pions'],
    ],
  },
];
export const featured = ['pawn-f72b8151', 'new-york-1924', 'reykjavik-1972'];
export const eras = {
  anciens: [1000, 1899],
  modernes: [1900, 1945],
  apresguerre: [1946, 1999],
  contemporains: [2000, 9999],
};

// Link only identified masters to editorial portraits, never to a member with a similar handle.
export function portraitFor(name) {
  const words = name.toLowerCase().split(/[^\p{L}]+/u);
  return guides.find((g) =>
    g.id === 'fischer'
      ? words.includes('fischer') && words.some((w) => w === 'bobby' || w === 'robert')
      : g.query
          .toLowerCase()
          .split(' ')
          .every((w) => words.includes(w))
  );
}
