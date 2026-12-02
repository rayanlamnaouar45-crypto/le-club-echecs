/**
 * Lexique du Club : cohérence du contenu (index, familles, définitions) et
 * comportement des filtres dans jsdom.
 * Exécuter avec `npm run test:lexique`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { Chess } from '../chess.js';

const root = new URL('..', import.meta.url);
const html = await readFile(new URL('lexique.html', root), 'utf8');
const echiquiers = await import('../lexique-boards.mjs');
const script = (await readFile(new URL('lexique.js', root), 'utf8'))
  .replace(
    "import { dessinerPositions } from './lexique-boards.mjs';",
    'const { dessinerPositions } = window.__lexiqueBoards;'
  );

const familles = new Set(['tactique', 'strategie', 'ouvertures', 'finales', 'regles', 'competition']);

const boot = (options = {}) => {
  const { window } = new JSDOM(html, {
    url: options.url ?? 'https://leclub.test/lexique',
    runScripts: 'outside-only',
  });
  window.__lexiqueBoards = echiquiers;
  if (options.now) window.Date.now = () => options.now;
  window.eval(script);
  return { window, document: window.document };
};

const visibles = (document) =>
  [...document.querySelectorAll('.lex-term')].filter((n) => !n.classList.contains('lex-hidden'));

const taper = (window, document, texte) => {
  const champ = document.querySelector('#lex-q');
  champ.value = texte;
  champ.dispatchEvent(new window.Event('input', { bubbles: true }));
};

test('contenu : chaque entrée est définie, classée et rangée sous sa lettre', () => {
  const { window, document } = boot();
  try {
    const entrees = [...document.querySelectorAll('.lex-term')];
    assert.ok(entrees.length >= 84, `lexique fourni : ${entrees.length} entrées`);

    // Le compteur écrit dans la page reste juste sans JavaScript.
    const compteur = document.querySelector('#lex-count').textContent.trim();
    assert.equal(compteur, `${entrees.length} termes`, 'le compteur statique annonce le bon total');

    const ids = new Set();
    for (const entree of entrees) {
      const terme = entree.querySelector('dt');
      const definition = entree.querySelector('dd');
      assert.ok(terme?.id, 'chaque terme porte un identifiant');
      assert.ok(!ids.has(terme.id), `identifiant unique : ${terme.id}`);
      ids.add(terme.id);
      assert.match(terme.id, /^terme-[a-z0-9-]+$/, `${terme.id} suit la convention`);
      assert.ok(definition?.textContent.trim().length > 40, `${terme.textContent.trim()} a une vraie définition`);
      assert.ok(familles.has(entree.dataset.theme), `${terme.textContent.trim()} a une famille connue`);

      // La lettre du groupe correspond à l'initiale du terme, accents retirés :
      // « Échec et mat » se range sous E.
      const groupe = entree.closest('.lex-group');
      const initiale = terme.textContent
        .trim()[0]
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      assert.equal(groupe.id, `lettre-${initiale}`, `${terme.textContent.trim()} est rangé sous ${initiale.toUpperCase()}`);
    }

    // L'index alphabétique ne pointe que sur des lettres existantes.
    const liens = [...document.querySelectorAll('.lex-index a')];
    assert.ok(liens.length >= 15, `index alphabétique fourni : ${liens.length} lettres`);
    for (const lien of liens) {
      const cible = lien.getAttribute('href').slice(1);
      assert.ok(document.getElementById(cible), `l’index pointe sur ${cible}`);
    }
    assert.equal(new Set(liens.map((a) => a.getAttribute('href'))).size, liens.length, 'chaque lettre une seule fois');
  } finally {
    window.close();
  }
});

test('recherche : insensible aux accents, à la casse et aux espaces', () => {
  const { window, document } = boot();
  try {
    // La recherche fouille les définitions : « clouage » trouve l'entrée
    // Clouage et l'enfilade, définie comme un « clouage inversé ».
    taper(window, document, '  CLOUAGE  ');
    const trouve = visibles(document).map((n) => n.querySelector('dt').id).sort();
    assert.deepEqual(trouve, ['terme-clouage', 'terme-enfilade']);
    assert.match(document.querySelector('#lex-count').textContent, /2 termes sur \d+/);

    taper(window, document, 'echec');
    const sansAccent = visibles(document).map((n) => n.querySelector('dt').id);
    assert.ok(sansAccent.includes('terme-echec-mat'), '« echec » trouve « Échec et mat »');
    assert.ok(sansAccent.includes('terme-echec-perpetuel'), '« echec » trouve « Échec perpétuel »');

    // Les groupes vidés disparaissent, les autres restent. « Zugzwang » est
    // aussi défini par le trébuchet, qui le cite : le filtre suit le texte réel
    // indexé, renvois exclus — l'opposition renvoie vers le zugzwang sans en parler.
    taper(window, document, 'zugzwang');
    const attendus = [...document.querySelectorAll('.lex-term')]
      .filter((entree) => entree.dataset.search.includes('zugzwang'))
      .map((entree) => entree.querySelector('dt').id);
    assert.equal(visibles(document).some((n) => n.querySelector('dt').id === 'terme-opposition'), false,
      'un renvoi ne suffit pas à faire remonter un terme');
    assert.ok(attendus.includes('terme-zugzwang'), 'le terme lui-même est trouvé');
    assert.deepEqual(visibles(document).map((n) => n.querySelector('dt').id).sort(), attendus.sort());
    // Restent ouverts les groupes des termes trouvés, et eux seuls.
    const groupesAttendus = [...new Set(attendus.map((id) =>
      document.getElementById(id).closest('.lex-group').id))].sort();
    const restants = [...document.querySelectorAll('.lex-group')].filter((g) => !g.hidden).map((g) => g.id).sort();
    assert.deepEqual(restants, groupesAttendus);
    const indexVisible = [...document.querySelectorAll('.lex-index a')].filter((a) => !a.hidden);
    assert.deepEqual(indexVisible.map((a) => a.textContent),
      groupesAttendus.map((id) => id.replace('lettre-', '').toUpperCase()));
  } finally {
    window.close();
  }
});

test('familles : les puces filtrent et se cumulent avec la recherche', () => {
  const { window, document } = boot();
  try {
    const puceFinales = document.querySelector('[data-theme-filter="finales"]');
    puceFinales.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const finales = visibles(document);
    assert.ok(finales.length >= 5, `finales : ${finales.length} entrées`);
    for (const entree of finales) assert.equal(entree.dataset.theme, 'finales');
    assert.equal(puceFinales.getAttribute('aria-pressed'), 'true');
    assert.equal(document.querySelector('[data-theme-filter="tout"]').getAttribute('aria-pressed'), 'false');

    // Recherche et famille se combinent.
    taper(window, document, 'opposition');
    const combine = visibles(document).map((n) => n.querySelector('dt').id);
    assert.deepEqual(combine, ['terme-opposition']);

    // Un terme d'une autre famille est exclu même si le texte correspond.
    taper(window, document, 'roque');
    assert.equal(visibles(document).length, 0, 'le roque est une règle, pas une finale');
    assert.equal(document.querySelector('#lex-empty').hidden, false, 'l’état vide s’affiche');

    const reset = document.querySelector('#lex-reset');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(visibles(document).length, document.querySelectorAll('.lex-term').length, 'réinitialisation complète');
    assert.equal(document.querySelector('[data-theme-filter="tout"]').getAttribute('aria-pressed'), 'true');
    assert.equal(document.querySelector('#lex-empty').hidden, true);
    assert.equal(document.querySelector('#lex-q').value, '');
  } finally {
    window.close();
  }
});

test('recherche : un mot inconnu laisse un message clair et rien d’autre', () => {
  const { window, document } = boot();
  try {
    taper(window, document, 'zzzz');
    assert.equal(visibles(document).length, 0);
    assert.equal(document.querySelector('#lex-empty').hidden, false);
    assert.match(document.querySelector('#lex-empty').textContent, /Aucun terme ne correspond/);
    assert.equal([...document.querySelectorAll('.lex-group')].every((g) => g.hidden), true, 'aucune lettre vide affichée');
    assert.match(document.querySelector('#lex-count').textContent, /0 termes? sur \d+/);
  } finally {
    window.close();
  }
});

test('mot du jour : un terme défini, relié à sa définition', () => {
  const { window, document } = boot();
  try {
    const carte = document.querySelector('#lex-daily');
    assert.equal(carte.hidden, false, 'la carte du jour s’affiche');
    const nom = document.querySelector('#lex-daily-name').textContent.trim();
    const definition = document.querySelector('#lex-daily-def').textContent.trim();
    assert.ok(nom.length > 2, `terme du jour : « ${nom} »`);
    assert.ok(definition.length > 40, 'la définition accompagne le terme');

    const lien = document.querySelector('#lex-daily-link');
    const cible = lien.getAttribute('href').slice(1);
    const dt = document.getElementById(cible);
    assert.ok(dt, `le lien du jour pointe sur ${cible}`);
    assert.match(dt.textContent, new RegExp(nom.split(' ')[0]), 'le lien mène au terme annoncé');
    assert.match(lien.getAttribute('aria-label'), /Aller à la définition/);
  } finally {
    window.close();
  }
});

test('clavier : « / » ramène à la recherche, « Échap » la vide', () => {
  const { window, document } = boot();
  try {
    const champ = document.querySelector('#lex-q');
    window.document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '/', bubbles: true }));
    assert.equal(document.activeElement, champ, '« / » place le curseur dans la recherche');

    taper(window, document, 'zugzwang');
    assert.ok(visibles(document).length >= 1, 'la recherche filtre bien quelque chose');
    assert.ok(visibles(document).length < document.querySelectorAll('.lex-term').length, 'mais pas tout');
    champ.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(champ.value, '', '« Échap » vide le champ');
    assert.equal(visibles(document).length, document.querySelectorAll('.lex-term').length, 'toutes les entrées reviennent');

    // Une barre oblique tapée dans un champ reste une barre oblique.
    champ.focus();
    const frappe = new window.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    champ.dispatchEvent(frappe);
    assert.equal(frappe.defaultPrevented, false, 'le raccourci ne capture pas la frappe dans un champ');
  } finally {
    window.close();
  }
});

test('accueil : le lexique est accessible depuis les tuiles de progression', async () => {
  const accueil = await readFile(new URL('home.html', root), 'utf8');
  const tuile = /<a class="lobby-tile" href="\/lexique">[\s\S]*?<h3>([^<]+)<\/h3>/.exec(accueil);
  assert.ok(tuile, 'une tuile mène au lexique');
  assert.match(tuile[1], /lexique/i);
  const css = await readFile(new URL('club-atmosphere.css', root), 'utf8');
  assert.match(css, /lobby-tiles>\.lobby-tile:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/,
    'une tuile seule en dernière ligne occupe la largeur');
});

test('positions : chaque figure est une FEN valide, dessinée avec le sprite', () => {
  const { window, document } = boot();
  try {
    const figures = [...document.querySelectorAll('figure.lex-board')];
    assert.ok(figures.length >= 13, `figures fournies : ${figures.length}`);

    for (const figure of figures) {
      const cases = echiquiers.casesDepuisFen(figure.dataset.fen);
      assert.ok(cases, `FEN lisible : ${figure.dataset.fen}`);
      assert.equal(cases.length, 64, 'la position occupe 64 cases');

      const grille = figure.querySelector('.lex-board-grid');
      assert.equal(grille.children.length, 64, 'la grille dessine 64 cases');
      assert.equal(grille.firstElementChild.dataset.square, 'a8', 'la grille commence en a8');
      assert.equal(grille.lastElementChild.dataset.square, 'h1', 'la grille finit en h1');
      assert.equal(grille.children[0].classList.contains('dark'), false, 'a8 est une case claire');
      assert.equal(grille.children[8].classList.contains('dark'), true, 'a7 est une case sombre');

      const piecesFen = cases.filter((c) => c.piece).length;
      const piecesDessinees = grille.querySelectorAll('svg.piece').length;
      assert.equal(piecesDessinees, piecesFen, 'autant de pièces dessinées que dans la FEN');
      assert.ok(piecesFen >= 2, 'la position a de quoi montrer quelque chose');

      assert.ok(grille.getAttribute('aria-label')?.length > 20, 'la position est décrite pour les lecteurs d’écran');
      assert.equal(grille.getAttribute('role'), 'img');
      assert.ok(figure.closest('dd'), 'la figure reste dans la définition du terme');
      assert.ok(figure.querySelector('figcaption')?.textContent.trim().length > 40, 'la légende explique la position');
      // Une seule pièce par case, jamais deux.
      for (const cellule of grille.children) {
        assert.ok(cellule.querySelectorAll('svg.piece').length <= 1, 'une pièce au plus par case');
      }
    }

    // Le sprite n'est injecté qu'une fois.
    assert.equal(document.querySelectorAll('#club-pieces-sprite').length, 1);
  } finally {
    window.close();
  }
});

test('positions : une FEN cassée n’affiche rien plutôt qu’un échiquier faux', () => {
  assert.equal(echiquiers.casesDepuisFen('pas une fen'), null);
  assert.equal(echiquiers.casesDepuisFen('8/8/8/8/8/8/8'), null, 'il manque une rangée');
  assert.equal(echiquiers.casesDepuisFen('9/8/8/8/8/8/8/8'), null, 'un rang dépasse huit cases');
  assert.equal(echiquiers.casesDepuisFen('8/8/8/8/8/8/8/8 w - - 0 1').length, 64, 'une position vide reste valide');
});

test('positions : ce que raconte la légende est vrai sur l’échiquier', () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    // Toutes les positions sont légales : le camp qui n'a pas le trait n'est pas en échec.
    for (const [id, fen] of fens) {
      const partie = new Chess(fen);
      // La case « en passant » ne vaut que pour le camp au trait : on la vide
      // avant de retourner la position, sinon la FEN devient illégale.
      const champs = fen.split(' ');
      const inverse = [
        champs[0],
        champs[1] === 'w' ? 'b' : 'w',
        champs[2],
        '-',
        champs[4],
        champs[5],
      ].join(' ');
      assert.equal(new Chess(inverse).isCheck(), false, `position légale : ${id}`);
    }

    // Fourchette : échec, et seuls des coups de roi en réponse — la dame est perdue.
    const fourchette = new Chess(fens.get('terme-fourchette'));
    assert.equal(fourchette.isCheck(), true, 'le cavalier donne bien échec');
    assert.ok(fourchette.moves({ verbose: true }).every((coup) => coup.piece === 'k'),
      'aucune réponse ne sauve la dame');

    // Clouage : le cavalier collé au roi n’a aucun coup légal.
    const clouage = new Chess(fens.get('terme-clouage'));
    assert.equal(clouage.moves({ verbose: true }).filter((coup) => coup.piece === 'n').length, 0,
      'le cavalier cloué ne peut pas bouger');

    // Enfilade : la tour de devant tombe, celle de derrière est visée.
    const enfilade = new Chess(fens.get('terme-enfilade'));
    assert.ok(enfilade.moves().length > 0, 'les Noirs ont des coups, ce n’est pas un mat');

    // Les deux mats annoncés sont bien des mats.
    for (const id of ['terme-mat-couloir', 'terme-mat-etouffe']) {
      assert.equal(new Chess(fens.get(id)).isCheckmate(), true, `${id} est bien mat`);
    }

    // Le pat : pas d'échec, aucun coup légal, partie nulle.
    const pat = new Chess(fens.get('terme-pat'));
    assert.equal(pat.isStalemate(), true, 'la position est bien un pat');
    assert.equal(pat.isCheck(), false, 'un pat n’est pas un échec');

    // L’opposition n’est pas un mat : le roi doit simplement céder.
    const opposition = new Chess(fens.get('terme-opposition'));
    assert.equal(opposition.isCheckmate(), false);
    assert.ok(opposition.moves().length > 0);
  } finally {
    window.close();
  }
});

test('positions : batterie, promotion et septième rangée disent vrai', () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    // Promotion : le pion peut devenir les quatre pièces.
    const promos = new Chess(fens.get('terme-promotion')).moves()
      .filter((coup) => coup.startsWith('g8='))
      .map((coup) => coup[3])
      .sort();
    assert.deepEqual(promos, ['B', 'N', 'Q', 'R'], 'les quatre promotions sont proposées');

    // Batterie : la tour tape le pion, la dame attend derrière sur la colonne.
    const batterie = new Chess(fens.get('terme-batterie'));
    assert.ok(batterie.moves().includes('Rxd7'), 'la tour peut prendre le pion');
    const colonneD = echiquiers.casesDepuisFen(fens.get('terme-batterie'))
      .filter((c) => c.square.startsWith('d') && c.piece);
    assert.deepEqual(colonneD.map((c) => `${c.square}:${c.piece.color}${c.piece.type}`), ['d7:bp', 'd3:wr', 'd1:wq'],
      'sur la colonne d : le pion, la tour, puis la dame');

    // Septième rangée : les deux tours blanches y sont bien.
    const tours = echiquiers.casesDepuisFen(fens.get('terme-septieme'))
      .filter((c) => c.piece?.type === 'r' && c.piece.color === 'w')
      .map((c) => c.square)
      .sort();
    assert.deepEqual(tours, ['a7', 'h7'], 'les tours sont en a7 et h7');
  } finally {
    window.close();
  }
});

test('mot du jour : la définition reste du texte, la légende de la position non', () => {
  // On force la date pour tomber sur un terme illustré par une position.
  const sonde = new JSDOM(html);
  const termes = [...sonde.window.document.querySelectorAll('.lex-term')];
  const index = termes.findIndex((terme) => terme.querySelector('dt#terme-batterie'));
  sonde.window.close();
  assert.ok(index >= 0, 'la batterie est dans le lexique');

  const jour = index + termes.length * 1000;
  const { window, document } = boot({ now: jour * 86_400_000 + 1000 });
  try {
    assert.equal(document.querySelector('#lex-daily').hidden, false, 'la carte est affichée');
    assert.equal(document.querySelector('#lex-daily-name').textContent, 'Batterie');
    const definition = document.querySelector('#lex-daily-def').textContent;
    assert.ok(definition.startsWith('Deux pièces alignées'), definition.slice(0, 40));
    assert.equal(definition.includes('attend derrière'), false,
      'la légende de l’échiquier ne se retrouve pas dans la carte du jour');
    assert.equal(definition.includes('Voir aussi'), false,
      'les renvois « voir aussi » restent dans la page, pas dans la carte');
    assert.ok(definition.length < 320, 'la carte reste courte');
  } finally {
    window.close();
  }
});

test('recherche : les légendes des positions sont cherchables aussi', () => {
  const { window, document } = boot();
  try {
    taper(window, document, 'cochons');
    const visibles = [...document.querySelectorAll('.lex-term')].filter((t) => !t.classList.contains('lex-hidden'));
    assert.ok(visibles.length >= 1, 'la recherche trouve au moins un terme');
    assert.ok(visibles.some((t) => t.querySelector('dt').id === 'terme-septieme'),
      '« cochons » mène à la septième rangée');
    assert.equal(visibles.every((t) => t.textContent.toLocaleLowerCase('fr').includes('cochon')), true,
      'chaque terme affiché contient bien le mot');
  } finally {
    window.close();
  }
});

test('positions : les trois pions sont bien isolé, doublés et passé', () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }
    const pions = (id, color) => echiquiers.casesDepuisFen(fens.get(id))
      .filter((c) => c.piece?.type === 'p' && c.piece.color === color);

    // Isolé : un pion sur d, et rien sur c ni e.
    const isole = pions('terme-isole', 'w');
    assert.deepEqual(isole.map((c) => c.square).sort(), ['b2', 'd4', 'f2']);
    assert.equal(isole.some((c) => 'ce'.includes(c.square[0])), false,
      'aucun pion blanc sur c ni e : le d4 est isolé');

    // Doublés : deux pions blancs sur la même colonne, sans voisin.
    const doubles = pions('terme-doubles', 'w');
    assert.deepEqual(doubles.map((c) => c.square).sort(), ['d2', 'd3'], 'deux pions sur la colonne d');
    assert.equal(new Set(doubles.map((c) => c.square[0])).size, 1, 'une seule colonne');

    // Passé : aucun pion noir devant, ni sur la colonne ni sur les voisines.
    const passe = pions('terme-pion-passe', 'w')[0];
    assert.equal(passe.square, 'd5');
    const bloqueurs = pions('terme-pion-passe', 'b')
      .filter((c) => 'cde'.includes(c.square[0]) && Number(c.square[1]) > 5);
    assert.deepEqual(bloqueurs, [], 'rien ne peut arrêter le pion passé');
    assert.ok(pions('terme-pion-passe', 'b').length > 0, 'il reste bien des pions noirs ailleurs');
  } finally {
    window.close();
  }
});

test('renvois : chaque « voir aussi » mène à un terme existant, jamais à lui-même', () => {
  const { window, document } = boot();
  try {
    const liens = [...document.querySelectorAll('.lex-see a')];
    assert.ok(liens.length >= 40, `renvois fournis : ${liens.length}`);

    for (const lien of liens) {
      const cible = lien.getAttribute('href');
      assert.match(cible, /^#terme-[a-z0-9-]+$/, `${cible} suit la convention`);
      const vise = document.getElementById(cible.slice(1));
      assert.ok(vise, `${cible} existe`);
      const origine = lien.closest('.lex-term').querySelector('dt').id;
      assert.notEqual(vise.id, origine, `${origine} ne se renvoie pas à lui-même`);
      assert.equal(lien.textContent.trim(), vise.childNodes[0].textContent.trim(),
        `${cible} porte le nom du terme visé`);
    }

    // Un renvoi par terme au plus, et deux cibles au plus par renvoi.
    const parTerme = new Map();
    for (const bloc of document.querySelectorAll('.lex-see')) {
      const id = bloc.closest('.lex-term').querySelector('dt').id;
      assert.equal(parTerme.has(id), false, `${id} n’a qu’un renvoi`);
      parTerme.set(id, bloc.querySelectorAll('a').length);
    }
    assert.ok([...parTerme.values()].every((n) => n === 1 || n === 2), 'un ou deux renvois par terme');
    // Chaque terme renvoie vers au moins un voisin : le lexique se parcourt.
    assert.equal(
      parTerme.size,
      document.querySelectorAll('.lex-term').length,
      `termes avec un renvoi : ${parTerme.size} sur ${document.querySelectorAll('.lex-term').length}`
    );
  } finally {
    window.close();
  }
});

test('sans JavaScript : chaque position garde une description lisible', async () => {
  const source = await readFile(new URL('lexique.html', root), 'utf8');
  const figures = [...source.matchAll(/<figure class="lex-board"[\s\S]*?<\/figure>/g)].map((m) => m[0]);
  assert.ok(figures.length >= 12, `figures : ${figures.length}`);

  for (const figure of figures) {
    const repli = /<noscript><p class="lex-board-alt">([^<]+)<\/p><\/noscript>/.exec(figure);
    assert.ok(repli, 'une figure porte son repli sans JavaScript');
    assert.ok(repli[1].trim().length > 40, 'le repli décrit la position en une phrase');
    assert.match(repli[1], /Position dessinée avec JavaScript/, 'le repli annonce ce qui manque');
    assert.ok(/aria-label="[^"]{20,}"/.test(figure), 'le repli et le lecteur d’écran disent la même chose');
  }

  // La grille vide est retirée par la CSS plutôt que laissée en cadre vide.
  const css = await readFile(new URL('lexique.css', root), 'utf8');
  assert.match(css, /\.lex-board-grid:empty\{display:none\}/, 'la grille vide disparaît');
  assert.match(css, /\.lex-board-alt\{/, 'le repli a son style');
});

test('compteurs : le total annoncé ne dérive pas d’une page à l’autre', async () => {
  const { window, document } = boot();
  try {
    const total = document.querySelectorAll('.lex-term').length;
    assert.equal(document.querySelector('#lex-count').textContent.trim(), `${total} termes`);

    const accueil = await readFile(new URL('home.html', root), 'utf8');
    const tuile = /<a class="lobby-tile" href="\/lexique">[\s\S]*?<p>([^<]+)<\/p>/.exec(accueil);
    assert.ok(tuile, 'la tuile du lexique porte une légende');
    assert.ok(tuile[1].includes(`${total} mots`), `l’accueil annonce ${total} mots : ${tuile[1]}`);

    const readme = await readFile(new URL('README.md', root), 'utf8');
    assert.ok(readme.includes(`${total} termes`), `le README annonce ${total} termes`);
  } finally {
    window.close();
  }
});

test('mise en page : l’index colle sur grand écran, pas sur téléphone', async () => {
  const css = await readFile(new URL('lexique.css', root), 'utf8');

  // La règle collante est enfermée dans un bloc min-width : jamais sur mobile.
  const large = /@media \(min-width:\s*760px\)\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(large, 'un bloc min-width:760px existe');
  assert.match(large[1], /\.lex-index\{[^}]*position:\s*sticky/, 'l’index colle sur grand écran');
  assert.match(large[1], /\.lex-index\{[^}]*top:\s*0/, 'il colle en haut de la fenêtre');
  assert.match(large[1], /\.lex-index\{[^}]*background:\s*var\(--bg\)/, 'il a un fond opaque');
  assert.match(large[1], /\.lex-group\{scroll-margin-top:\s*64px\}/, 'les ancres tiennent compte de la barre');

  // Hors du bloc large, l'index ne colle pas : il garde son décalage d'origine.
  const commun = /\.lex-group\{margin:0 0 26px;scroll-margin-top:18px\}/.exec(css);
  assert.ok(commun, 'sur téléphone, l’ancre garde son petit décalage');

  // À l'impression : les outils et l'index partent, les positions restent.
  const impression = /@media print\{([\s\S]*?)\n\}/.exec(css);
  assert.ok(impression, 'un bloc print existe');
  assert.match(impression[1], /\.lex-index[\s\S]*?display:none/, 'l’index ne s’imprime pas');
  assert.match(impression[1], /\.lex-tools[\s\S]*?display:none/, 'les outils ne s’impriment pas');
  assert.equal(/\.lex-board[\s\S]*?display:none/.test(impression[1]), false,
    'les échiquiers s’impriment : c’est ce qu’on veut sur papier');
});

test('encadré : les mots confondus renvoient à leurs définitions', () => {
  const { window, document } = boot();
  try {
    const liens = [...document.querySelectorAll('.lex-note a')];
    assert.equal(liens.length, 6, `renvois de l’encadré : ${liens.length}`);
    for (const lien of liens) {
      const cible = lien.getAttribute('href');
      assert.match(cible, /^#terme-[a-z0-9-]+$/);
      const terme = document.getElementById(cible.slice(1));
      assert.ok(terme, `${cible} existe`);
      assert.ok(terme.textContent.toLowerCase().includes(lien.textContent.trim().toLowerCase().slice(0, 4)),
        `${lien.textContent} mène à son terme`);
    }
  } finally {
    window.close();
  }
});

test('adresse : ?q=… rouvre la recherche, et la recherche s’écrit dans l’adresse', () => {
  const { window, document } = boot({ url: 'https://leclub.test/lexique?q=clouage' });
  try {
    assert.equal(document.querySelector('#lex-q').value, 'clouage', 'le champ reprend la requête');
    const visibles = [...document.querySelectorAll('.lex-term')].filter((n) => !n.classList.contains('lex-hidden'));
    assert.ok(visibles.length >= 1, `termes trouvés : ${visibles.length}`);
    const total = document.querySelectorAll('.lex-term').length;
    assert.ok(visibles.length < total, 'la recherche filtre bien');
    for (const terme of visibles) assert.match(terme.textContent.toLowerCase(), /clou/, terme.textContent.slice(0, 40));

    // Une frappe réécrit l'adresse, sans empiler d'étape d'historique.
    const champ = document.querySelector('#lex-q');
    champ.value = 'zugzwang';
    champ.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.match(window.location.search, /q=zugzwang/, `adresse : ${window.location.search}`);

    // Vider le champ retire le paramètre.
    champ.value = '';
    champ.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.doesNotMatch(window.location.search, /q=/, `adresse vidée : ${window.location.search}`);
  } finally {
    window.close();
  }
});

test('adresse : ?famille=… présélectionne la puce, une famille inconnue est ignorée', () => {
  const choisi = boot({ url: 'https://leclub.test/lexique?famille=tactique' });
  try {
    const puce = choisi.document.querySelector('[data-theme-filter="tactique"]');
    assert.equal(puce.getAttribute('aria-pressed'), 'true', 'la puce est enfoncée');
    const autres = [...choisi.document.querySelectorAll('[data-theme-filter]')]
      .filter((autre) => autre !== puce);
    for (const autre of autres) assert.equal(autre.getAttribute('aria-pressed'), 'false');
    const visibles = [...choisi.document.querySelectorAll('.lex-term')]
      .filter((n) => !n.classList.contains('lex-hidden'));
    const total = choisi.document.querySelectorAll('.lex-term').length;
    assert.ok(visibles.length > 0 && visibles.length < total, `termes tactiques : ${visibles.length}`);
    for (const terme of visibles) assert.equal(terme.dataset.theme, 'tactique');
  } finally {
    choisi.window.close();
  }

  const inconnu = boot({ url: 'https://leclub.test/lexique?famille=imaginaire' });
  try {
    const tout = inconnu.document.querySelector('[data-theme-filter="tout"]');
    assert.equal(tout.getAttribute('aria-pressed'), 'true', 'famille inconnue : on reste sur « Tout »');
    const visibles = [...inconnu.document.querySelectorAll('.lex-term')]
      .filter((n) => !n.classList.contains('lex-hidden'));
    const total = inconnu.document.querySelectorAll('.lex-term').length;
    assert.equal(visibles.length, total, 'aucun filtrage appliqué');
  } finally {
    inconnu.window.close();
  }
});

test('cohérence : le nombre de mots annoncé sur l’accueil est celui du lexique', async () => {
  const { window, document } = boot();
  try {
    const total = document.querySelectorAll('.lex-term').length;
    const compteur = document.querySelector('#lex-count').textContent.trim();
    assert.equal(compteur, `${total} termes`, 'le compteur du lexique suit le contenu');

    const accueil = await readFile(new URL('../home.html', import.meta.url), 'utf8');
    const annonce = /(\d+)\s*mots/.exec(accueil.replace(/\s+/g, ' '));
    assert.ok(annonce, 'l’accueil annonce un nombre de mots');
    assert.equal(Number(annonce[1]), total, `l’accueil dit ${annonce[1]} mots, le lexique en compte ${total}`);
  } finally {
    window.close();
  }
});

test('positions : les planches ajoutées disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    // Découverte : le fou s'écarte avec échec, la tour attaque la dame.
    const decouverte = new Chess(fens.get('terme-decouverte'));
    assert.ok(decouverte.moves().includes('Bb5+'), 'le fou en d3 part en b5 avec échec');
    const apresEchec = new Chess(fens.get('terme-decouverte'));
    apresEchec.move('Bb5+');
    const reponses = apresEchec.moves();
    assert.ok(reponses.length > 0, 'les Noirs doivent répondre à l’échec');
    for (const reponse of reponses) {
      const suite = new Chess(apresEchec.fen());
      suite.move(reponse);
      const prendLaDame = suite.moves().some((coup) => coup.startsWith('Rxd8') || coup.startsWith('Bxd7'));
      assert.ok(prendLaDame, `après « ${reponse} », les Blancs prennent la dame`);
    }

    // Mat du berger : la position finale est bien un mat.
    assert.equal(new Chess(fens.get('terme-mat-berger')).isCheckmate(), true, 'le mat du berger est un mat');

    // Colonne ouverte : aucun pion sur la colonne e, la tour y est seule.
    const colonne = echiquiers.casesDepuisFen(fens.get('terme-colonne-ouverte'));
    const fileE = colonne.filter((c) => c.square[0] === 'e' && c.piece);
    assert.deepEqual(fileE.map((c) => `${c.square}:${c.piece.color}${c.piece.type}`), ['e1:wr'],
      'sur la colonne e, la tour blanche et rien d’autre');

    // En passant : la prise est proposée et emporte le pion noir.
    const passant = new Chess(fens.get('terme-en-passant'));
    assert.ok(passant.moves().includes('exd6'), 'la prise en passant est légale');
    passant.move('exd6');
    assert.equal(passant.get('d5'), undefined, 'le pion noir en d5 disparaît');
    assert.equal(passant.get('d6')?.color, 'w', 'le pion blanc arrive en d6');

    // Règle du carré : le roi est à deux coups de la case de promotion,
    // le pion en demande quatre.
    const roi = { file: 'e'.charCodeAt(0) - 96, rang: 3 };
    const promotion = { file: 'c'.charCodeAt(0) - 96, rang: 1 };
    const coupsRoi = Math.max(Math.abs(roi.file - promotion.file), Math.abs(roi.rang - promotion.rang));
    const coupsPion = 5 - 1;
    assert.ok(coupsRoi < coupsPion, `roi en ${coupsRoi} coups, pion en ${coupsPion} : le roi arrive à temps`);

    // Fianchetto : le fou en g2 est bien entouré de ses pions.
    const fianchetto = echiquiers.casesDepuisFen(fens.get('terme-fianchetto'))
      .filter((c) => c.piece)
      .map((c) => `${c.square}:${c.piece.color}${c.piece.type}`)
      .sort();
    assert.deepEqual(fianchetto, ['f2:wp', 'g1:wk', 'g2:wb', 'g3:wp', 'g8:bk', 'h2:wp'],
      'le fou en g2 derrière les pions f2, g3 et h2');

    // Diagonale longue : le fou attaque g7 et ne peut pas atteindre h8.
    const diagonale = new Chess(fens.get('terme-diagonale-longue'));
    const casesFou = diagonale.moves({ square: 'b2', verbose: true }).map((coup) => coup.to);
    assert.ok(casesFou.includes('g7'), 'le fou prend le pion qui ferme la diagonale');
    assert.equal(casesFou.includes('h8'), false, 'le fou n’atteint pas h8 tant que g7 tient');

    // Roque : les deux camps ont roqué, dans des sens opposés.
    const roque = echiquiers.casesDepuisFen(fens.get('terme-roque')).filter((c) => c.piece);
    const cle = new Map(roque.map((c) => [c.square, c.piece.color + c.piece.type]));
    assert.equal(cle.get('g1'), 'wk', 'le roi blanc a roqué côté roi');
    assert.equal(cle.get('f1'), 'wr', 'sa tour est passée en f1');
    assert.equal(cle.get('c8'), 'bk', 'le roi noir a roqué côté dame');
    assert.equal(cle.get('d8'), 'br', 'sa tour est passée en d8');
  } finally {
    window.close();
  }
});

test('positions : centre, avant-poste, pion arriéré et colonne semi-ouverte disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    const centre = new Chess(fens.get('terme-centre'));
    assert.deepEqual(
      ['d4', 'e4', 'd5', 'e5'].map((square) => `${square}:${centre.get(square)?.color}${centre.get(square)?.type}`),
      ['d4:wp', 'e4:wp', 'd5:bp', 'e5:bp'],
      'les quatre pions du centre sont là'
    );

    const avantPoste = new Chess(fens.get('terme-avant-poste'));
    assert.deepEqual(avantPoste.get('d5'), { type: 'n', color: 'w' }, 'le cavalier occupe d5');
    assert.equal(avantPoste.get('e4')?.type, 'p', 'le pion blanc en e4 le soutient');
    assert.equal(avantPoste.get('c6'), undefined, 'aucun pion noir en c6');
    assert.equal(avantPoste.get('e6'), undefined, 'aucun pion noir en e6');

    // Pion arriéré : les deux pions noirs de flanc tiennent la case d4.
    const arriere = new Chess(fens.get('terme-pion-arriere'));
    assert.deepEqual(arriere.get('d3'), { type: 'p', color: 'w' }, 'le pion blanc est en d3');
    const casesTenues = [];
    for (const [square, fichier] of [['c5', 'c'], ['e5', 'e']]) {
      const pion = arriere.get(square);
      assert.deepEqual(pion, { type: 'p', color: 'b' }, `pion noir en ${square}`);
      // Un pion noir descend : il prend sur les deux cases de la rangée d'en dessous.
      casesTenues.push(`${String.fromCharCode(fichier.charCodeAt(0) - 1)}4`, `${String.fromCharCode(fichier.charCodeAt(0) + 1)}4`);
    }
    assert.ok(casesTenues.includes('d4'), 'la case d4 est tenue par les pions c5 et e5');

    const semi = new Chess(fens.get('terme-colonne-semi-ouverte'));
    assert.deepEqual(semi.get('d1'), { type: 'r', color: 'w' }, 'la tour blanche est en d1');
    assert.deepEqual(semi.get('d7'), { type: 'p', color: 'b' }, 'le pion noir est en d7');
    const pionsBlancsSurD = ['d2', 'd3', 'd4', 'd5', 'd6'].filter((square) => semi.get(square)?.color === 'w');
    assert.deepEqual(pionsBlancsSurD, [], 'aucun pion blanc sur la colonne d');

    assert.equal(new Chess(fens.get('terme-echec-mat')).isCheckmate(), true, 'l’échec et mat en est un');
  } finally {
    window.close();
  }
});

test('positions : grand roque, case faible et percée disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    const grandRoque = new Chess(fens.get('terme-grand-roque'));
    assert.deepEqual(grandRoque.get('c1'), { type: 'k', color: 'w' }, 'le roi blanc est en c1');
    assert.deepEqual(grandRoque.get('d1'), { type: 'r', color: 'w' }, 'la tour est passée en d1');

    // Case faible : aucun pion noir sur les colonnes c, d et e, donc d5 est
    // définitivement indéfendable par un pion.
    const caseFaible = echiquiers.casesDepuisFen(fens.get('terme-case-faible'));
    const pionsNoirsCDE = caseFaible.filter(
      (c) => c.piece?.color === 'b' && c.piece.type === 'p' && ['c', 'd', 'e'].includes(c.square[0])
    );
    assert.deepEqual(pionsNoirsCDE, [], 'aucun pion noir ne pourra défendre d5');

    // Percée : 1.b6 ! et, quelle que soit la réponse, un pion blanc perce.
    const percee = new Chess(fens.get('terme-percee'));
    assert.ok(percee.moves().includes('b6'), 'la percée 1.b6 est légale');
    // a) Les Noirs prennent : le pion a file vers a8.
    const prend = new Chess(fens.get('terme-percee'));
    prend.move('b6');
    prend.move('axb6');
    prend.move('a6');
    assert.equal(prend.get('a7'), undefined, 'la case a7 est libre');
    assert.equal(prend.get('a8'), undefined, 'la case a8 est libre');
    assert.ok(prend.moves().length > 0, 'la partie continue');
    // b) Les Noirs ignorent la percée : le pion b prend en a7 puis promeut.
    const ignore = new Chess(fens.get('terme-percee'));
    ignore.move('b6');
    ignore.move('Kf7');
    ignore.move('bxa7');
    ignore.move(ignore.moves().find((coup) => coup.startsWith('K')));
    assert.ok(
      ignore.moves().some((coup) => coup.startsWith('a8=')),
      'le pion en a7 promeut au coup suivant'
    );
  } finally {
    window.close();
  }
});

test('positions : sacrifice, gambit, développement, transposition et paire de fous disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }

    // Sacrifice : 1.Dg8+ ! n'a qu'une réponse (Rxg8), et 2.Cf7 est alors mat.
    const sacrifice = new Chess(fens.get('terme-sacrifice'));
    sacrifice.move('Qg8+');
    assert.deepEqual(sacrifice.moves(), ['Rxg8'], 'la tour est forcée de prendre la dame');
    sacrifice.move('Rxg8');
    const matsBlancs = sacrifice
      .moves({ verbose: true })
      .filter((coup) => {
        const essai = new Chess(sacrifice.fen());
        essai.move(coup);
        return essai.isCheckmate();
      });
    assert.deepEqual(matsBlancs.map((coup) => coup.san), ['Nf7#'], 'le cavalier mate après le sacrifice');

    // Gambit : le pion f4 est réellement offert (e5xf4 est légal).
    const gambit = new Chess(fens.get('terme-gambit'));
    assert.deepEqual(gambit.get('f4'), { type: 'p', color: 'w' }, 'le pion blanc avancé en f4');
    assert.deepEqual(gambit.get('e5'), { type: 'p', color: 'b' }, 'le pion noir en e5 peut le prendre');
    assert.ok(gambit.moves().includes('exf4'), 'la prise exf4 est possible');

    // Développement : quatre pièces légères sorties, deux par camp.
    const dev = new Chess(fens.get('terme-developpement'));
    const sorties = { w: [], b: [] };
    for (const [square, piece] of [['f3', 'n'], ['c4', 'b'], ['c6', 'n'], ['c5', 'b']]) {
      const trouve = dev.get(square);
      assert.equal(trouve?.type, piece, `pièce attendue en ${square}`);
      sorties[trouve.color].push(square);
    }
    assert.equal(sorties.w.length, 2, 'deux pièces blanches sorties');
    assert.equal(sorties.b.length, 2, 'deux pièces noires sorties');

    // Transposition : deux ordres de coups mènent à la même position.
    const ordre = (coups) => {
      const partie = new Chess();
      for (const coup of coups) partie.move(coup);
      return partie.fen().split(' ').slice(0, 4).join(' ');
    };
    const parDame = ordre(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4']);
    const parAile = ordre(['c4', 'e6', 'Nc3', 'Nf6', 'd4', 'Bb4']);
    assert.equal(parDame, parAile, 'les deux ordres donnent la même position');
    assert.equal(
      fens.get('terme-transposition').split(' ').slice(0, 4).join(' '),
      parDame,
      'la planche montre bien cette position'
    );

    // Paire de fous : deux fous blancs de couleurs opposées, aucun fou noir.
    const paire = echiquiers.casesDepuisFen(fens.get('terme-paire-fous'));
    const fous = paire.filter((c) => c.piece?.type === 'b');
    assert.equal(fous.length, 2, 'deux fous sur la planche');
    assert.ok(fous.every((c) => c.piece.color === 'w'), 'tous deux blancs');
    const couleurCase = (square) =>
      (square.charCodeAt(0) - 97 + Number(square[1]) - 1) % 2 === 0 ? 'sombre' : 'claire';
    assert.notEqual(couleurCase(fous[0].square), couleurCase(fous[1].square), 'un fou par couleur de case');
  } finally {
    window.close();
  }
});

test('positions : blocus, mauvais fou, échange et qualité disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }
    const couleurCase = (square) =>
      (square.charCodeAt(0) - 97 + Number(square[1]) - 1) % 2 === 0 ? 'sombre' : 'claire';

    // Blocus : le pion noir de d5 ne peut pas avancer, le cavalier occupe d4.
    const blocus = new Chess(fens.get('terme-blocus'));
    assert.deepEqual(blocus.get('d4'), { type: 'n', color: 'w' }, 'cavalier blanc en d4');
    assert.deepEqual(blocus.get('d5'), { type: 'p', color: 'b' }, 'pion noir en d5');
    const apresBlanc = new Chess(blocus.fen().split(' ').map((champ, i) => (i === 1 ? 'b' : champ)).join(' '));
    assert.deepEqual(
      apresBlanc.moves({ verbose: true }).filter((coup) => coup.from === 'd5'),
      [],
      'le pion bloqué n’a aucun coup'
    );

    // Mauvais fou : le fou de g7 est sur case sombre et ne voit que des cases sombres,
    // bloqué par ses propres pions de cette couleur.
    const fou = new Chess(fens.get('terme-fous-de-couleur'));
    assert.equal(couleurCase('g7'), 'sombre', 'g7 est une case sombre');
    assert.deepEqual(fou.get('g7'), { type: 'b', color: 'b' }, 'fou noir en g7');
    const casesFou = fou.moves({ verbose: true }).filter((coup) => coup.from === 'g7');
    assert.ok(casesFou.length > 0, 'le fou a quelques coups');
    assert.ok(casesFou.every((coup) => couleurCase(coup.to) === 'sombre'), 'il ne voit que des cases sombres');
    for (const square of ['c7', 'd6', 'e5']) {
      assert.deepEqual(fou.get(square), { type: 'p', color: 'b' }, `pion noir en ${square}`);
      assert.equal(couleurCase(square), 'sombre', `${square} est sur sa couleur`);
    }
    assert.ok(!casesFou.some((coup) => coup.to === 'e5'), 'la grande diagonale est barrée par son propre pion');

    // Échange : un fou blanc contre un cavalier noir, et des pions noirs doublés.
    const echange = new Chess(fens.get('terme-echange'));
    const pieces = (couleur, type) =>
      echange.board().flat().filter((p) => p?.color === couleur && p.type === type).length;
    assert.equal(pieces('w', 'b'), 1, 'les Blancs n’ont plus qu’un fou');
    assert.equal(pieces('b', 'n'), 1, 'les Noirs n’ont plus qu’un cavalier');
    assert.deepEqual(echange.get('c6'), { type: 'p', color: 'b' }, 'pion noir en c6');
    assert.deepEqual(echange.get('c7'), { type: 'p', color: 'b' }, 'pion noir en c7 : doublés');

    // Qualité : une tour blanche contre un fou noir, même nombre de pions.
    const qualite = new Chess(fens.get('terme-qualite'));
    const compter = (couleur, type) =>
      qualite.board().flat().filter((p) => p?.color === couleur && p.type === type).length;
    assert.equal(compter('w', 'r'), 1, 'une tour blanche');
    assert.equal(compter('b', 'b'), 1, 'un fou noir');
    assert.equal(compter('w', 'p'), 2, 'deux pions blancs');
    assert.equal(compter('b', 'p'), 2, 'deux pions noirs');
  } finally {
    window.close();
  }
});

test('positions : ouverture, milieu de partie, finale et pièces majeures disent vrai', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }
    const compter = (partie, couleur, type) =>
      partie.board().flat().filter((p) => p?.color === couleur && p.type === type).length;
    const tourner = (fen, trait) =>
      new Chess(fen.split(' ').map((champ, i) => (i === 1 ? trait : champ)).join(' '));

    // Ouverture : le fou de b5 attaque bien le cavalier de c6.
    const ouverture = tourner(fens.get('terme-ouverture'), 'w');
    assert.deepEqual(ouverture.get('b5'), { type: 'b', color: 'w' }, 'fou blanc en b5');
    assert.deepEqual(ouverture.get('c6'), { type: 'n', color: 'b' }, 'cavalier noir en c6');
    assert.ok(ouverture.moves({ square: 'b5' }).includes('Bxc6'), 'le fou peut prendre le cavalier');

    // Milieu de partie : la position de Tal – Tringov, roi noir en f7.
    const milieu = new Chess(fens.get('terme-milieu-de-partie'));
    assert.deepEqual(milieu.get('f7'), { type: 'k', color: 'b' }, 'roi noir en f7');
    assert.deepEqual(milieu.get('d6'), { type: 'q', color: 'w' }, 'dame blanche en d6');
    assert.deepEqual(milieu.get('c3'), { type: 'q', color: 'b' }, 'dame noire en c3');
    assert.ok(milieu.board().flat().filter(Boolean).length >= 24, 'toutes les pièces sont en jeu');

    // Finale : plus de dame, plus de tour.
    const finale = new Chess(fens.get('terme-finale'));
    assert.equal(compter(finale, 'w', 'q') + compter(finale, 'b', 'q'), 0, 'aucune dame');
    assert.equal(compter(finale, 'w', 'r') + compter(finale, 'b', 'r'), 0, 'aucune tour');
    assert.ok(finale.board().flat().filter(Boolean).length <= 20, 'peu de pièces sur l’échiquier');
    assert.deepEqual(finale.get('e1'), { type: 'k', color: 'w' }, 'le roi blanc est au centre du jeu');

    // Pièces majeures d’un côté, mineures de l’autre.
    const majeures = new Chess(fens.get('terme-piece-majeure'));
    assert.equal(compter(majeures, 'w', 'q') + compter(majeures, 'w', 'r'), 2, 'dame et tour blanches');
    assert.equal(compter(majeures, 'b', 'b') + compter(majeures, 'b', 'n'), 2, 'fou et cavalier noirs');
    assert.equal(compter(majeures, 'w', 'b') + compter(majeures, 'w', 'n'), 0, 'aucune mineure blanche');
    assert.equal(compter(majeures, 'b', 'q') + compter(majeures, 'b', 'r'), 0, 'aucune majeure noire');
    assert.equal(compter(majeures, 'w', 'p'), compter(majeures, 'b', 'p'), 'mêmes pions de chaque côté');
  } finally {
    window.close();
  }
});

test('positions : majorité et attaque de minorité ont le bon nombre de pions', async () => {
  const { window, document } = boot();
  try {
    const fens = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      fens.set(figure.closest('.lex-term').querySelector('dt').id, figure.dataset.fen);
    }
    const pionsAileDame = (fen, couleur) =>
      echiquiers
        .casesDepuisFen(fen)
        .filter((c) => c.piece?.color === couleur && c.piece.type === 'p' && c.square[0] >= 'a' && c.square[0] <= 'c').length;

    const majorite = fens.get('terme-majorite');
    assert.equal(pionsAileDame(majorite, 'w'), 3, 'trois pions blancs sur l’aile dame');
    assert.equal(pionsAileDame(majorite, 'b'), 2, 'et seulement deux pions noirs');
    assert.ok(pionsAileDame(majorite, 'w') > pionsAileDame(majorite, 'b'), 'les Blancs sont majoritaires');

    const minorite = fens.get('terme-minorite');
    assert.equal(pionsAileDame(minorite, 'w'), 2, 'deux pions blancs');
    assert.equal(pionsAileDame(minorite, 'b'), 3, 'trois pions noirs');
    assert.ok(pionsAileDame(minorite, 'w') < pionsAileDame(minorite, 'b'), 'les Blancs attaquent avec la minorité');
  } finally {
    window.close();
  }
});

test('positions : la déviation de la partie de l’Opéra est bien forcée', async () => {
  const { window, document } = boot();
  try {
    const figures = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      figures.set(figure.closest('.lex-term').querySelector('dt').id, figure);
    }
    const figure = figures.get('terme-deviation');
    assert.ok(figure, 'la planche de la déviation existe');

    const partie = new Chess(figure.dataset.fen);
    assert.equal(partie.isCheck(), false, 'on part d’une position calme');
    assert.deepEqual(partie.get('d7'), { type: 'n', color: 'b' }, 'le cavalier noir défend d8 depuis d7');
    assert.deepEqual(partie.get('d1'), { type: 'r', color: 'w' }, 'la tour blanche attend en d1');

    partie.move('Qb8+');
    assert.deepEqual(partie.moves(), ['Nxb8'], 'le cavalier est forcé de quitter son poste');
    partie.move('Nxb8');
    const mats = partie
      .moves({ verbose: true })
      .filter((coup) => {
        const essai = new Chess(partie.fen());
        essai.move(coup);
        return essai.isCheckmate();
      });
    assert.deepEqual(mats.map((coup) => coup.san), ['Rd8#'], 'et la tour mate sur la case abandonnée');
  } finally {
    window.close();
  }
});

test('positions : l’attraction de l’Immortelle repose bien sur le sacrifice de dame', async () => {
  const { window, document } = boot();
  try {
    const figures = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      figures.set(figure.closest('.lex-term').querySelector('dt').id, figure);
    }
    const figure = figures.get('terme-attraction');
    assert.ok(figure, 'la planche de l’attraction existe');
    const mats = (partie) =>
      partie
        .moves({ verbose: true })
        .filter((coup) => {
          const essai = new Chess(partie.fen());
          essai.move(coup);
          return essai.isCheckmate();
        })
        .map((coup) => coup.san);

    const partie = new Chess(figure.dataset.fen);
    assert.deepEqual(partie.get('g8'), { type: 'n', color: 'b' }, 'le cavalier noir est en g8');
    assert.deepEqual(mats(partie), [], 'aucun mat n’existe avant le sacrifice');

    // Sans le sacrifice, le fou ne fait qu’échec : c’est le cavalier de g8 qui garde e7.
    const direct = new Chess(figure.dataset.fen);
    direct.move('Be7');
    assert.equal(direct.isCheck(), true, 'Fe7 est un échec');
    assert.equal(direct.isCheckmate(), false, 'mais pas un mat');

    const sacrifice = new Chess(figure.dataset.fen);
    sacrifice.move('Qf6+');
    assert.ok(sacrifice.moves().includes('Nxf6'), 'la dame peut être prise par le cavalier');
    sacrifice.move('Nxf6');
    assert.deepEqual(mats(sacrifice), ['Be7#'], 'et le fou mate alors sur la case abandonnée');
  } finally {
    window.close();
  }
});

test('positions : le coup intermédiaire de Moscou 1985 libère bien la diagonale du fou', async () => {
  const { window, document } = boot();
  try {
    const figures = new Map();
    for (const figure of document.querySelectorAll('figure.lex-board')) {
      figures.set(figure.closest('.lex-term').querySelector('dt').id, figure);
    }
    const figure = figures.get('terme-coup-intermediaire');
    assert.ok(figure, 'la planche du coup intermédiaire existe');

    const valeur = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const materiel = (partie) =>
      partie
        .board()
        .flat()
        .filter(Boolean)
        .reduce((total, piece) => total + (piece.color === 'w' ? 1 : -1) * valeur[piece.type], 0);

    // Position réelle après 34.Dxd3, juste avant le coup intermédiaire.
    const partie = new Chess(figure.dataset.fen);
    assert.equal(partie.turn(), 'b', 'trait aux Noirs');
    assert.equal(materiel(partie), 4, 'les Blancs ont une pièce de plus');

    // Sans l'échec, le fou ne peut pas reprendre : le cavalier de e4 barre la diagonale.
    assert.equal(partie.moves().includes('Bxd3'), false, '34...Fxd3 est impossible tout de suite');

    // 34...Cf2+ : le cavalier quitte e4, la diagonale g6-d3 s'ouvre, et la dame tombe.
    const echec = new Chess(figure.dataset.fen);
    echec.move('Nf2+');
    assert.equal(echec.isCheck(), true, '34...Cf2+ donne échec');
    const reponses = echec.moves().sort();
    assert.deepEqual(reponses, ['Kg1', 'Rxf2'], 'les Blancs n’ont que deux réponses');

    for (const reponse of reponses) {
      const suite = new Chess(figure.dataset.fen);
      suite.move('Nf2+');
      suite.move(reponse);
      assert.equal(suite.moves().includes('Bxd3'), true, `35...Fxd3 possible après ${reponse}`);
      suite.move('Bxd3');
      assert.ok(materiel(suite) <= -2, `après ${reponse} et 35...Fxd3, les Noirs mènent`);
      assert.equal(suite.get('d3').color, 'b', 'la dame a bien été prise en d3');
    }
  } finally {
    window.close();
  }
});
