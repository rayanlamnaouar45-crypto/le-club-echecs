/**
 * Contrôles de la page « Échiquier local » : rendu, sélection, coups, refus.
 * Exécuter avec `npm run test:jouer`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import * as clubPieces from '../chess-pieces.mjs';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
// jsdom ne va pas chercher les scripts externes : on charge celui de la page à la main.
const app = await readFile(new URL('../jouer-app.js', import.meta.url), 'utf8');

// La page charge son script en fichier ; jsdom ne va pas le chercher, donc on
// le remet dans le document pour l'exécuter comme le ferait un navigateur.
const page = html.replace('<script src="/jouer-app.js"></script>', () => `<script>${app}</script>`);

const boot = async () => {
  const dom = new JSDOM(page, {
    url: 'https://leclub.test/jouer',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      // jsdom ne sait pas charger de module : on fournit le jeu de pièces déjà prêt.
      window.clubPieces = clubPieces;
    },
  });
  const { window } = dom;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  await new Promise((resolve) => setTimeout(resolve, 250));
  const document = window.document;
  const square = (name) => document.querySelector(`#board [data-square="${name}"]`);
  const click = (name) => {
    const target = square(name);
    assert.ok(target, `case ${name} introuvable`);
    target.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  };
  const press = (selector) =>
    document.querySelector(selector).dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  // Fermer la fenêtre libère ses minuteries : sans cela, le test ne rend pas la main.
  return { window, document, square, click, press, fermer: () => window.close() };
};

test('échiquier : le message de panne reste caché quand tout a démarré', async (t) => {
  const { window, document } = await boot();
  t.after(() => { try { window.close(); } catch {} });
  assert.equal(document.querySelector('#board-panne').hidden, true, 'pas de fausse alerte');
});

test('échiquier : 64 cases, coordonnées et pièces nommées', async (t) => {
  const { window, document, square } = await boot();
  t.after(() => { try { window.close(); } catch {} });
  try {
  assert.equal(document.querySelectorAll('#board .sq').length, 64);
  assert.equal(document.querySelectorAll('#board button.sq[data-square]').length, 64);
  assert.equal(document.querySelectorAll('#board .sq small.file').length, 8);
  assert.equal(document.querySelectorAll('#board .sq small.rank').length, 8);
  assert.equal(square('a1').querySelector('small.rank').textContent, '1');
  assert.match(square('e1').getAttribute('aria-label'), /roi \(blanc\)/);

  assert.equal(document.querySelectorAll('#board svg.piece').length, 32, 'les pièces sont vectorielles');
  assert.equal(square('e1').dataset.piece, 'wk');
  assert.equal(square('d8').dataset.piece, 'bq');
  assert.equal(document.querySelectorAll('#club-pieces-sprite symbol').length, 12);
  assert.ok(document.querySelector('#promotion .promo-choice[value="q"] svg.piece'), 'la promotion montre les pièces');

  const sounds = document.querySelector('#sound-toggle');
  assert.ok(sounds, 'le bouton son est présent');
  assert.equal(sounds.getAttribute('aria-pressed'), 'true');
  assert.match(sounds.getAttribute('title'), /sons/i);

  const promo = [...document.querySelectorAll('#promotion .promo-choice')];
  assert.equal(promo.length, 4);
  assert.equal(promo[0].value, 'q');
  assert.ok(promo.every((button) => button.querySelector('svg.piece')), 'chaque choix de promotion montre sa pièce');
  } finally {
    window.close();
  }
});

test('feuille d’interface : dédiée, servie et équilibrée', async (t) => {
  const [css, server] = await Promise.all([
    readFile(new URL('../jouer-ui.css', import.meta.url), 'utf8'),
    readFile(new URL('../online.mjs', import.meta.url), 'utf8')
  ]);
  assert.match(html, /<link rel="stylesheet" href="\/jouer-ui\.css">/, 'la feuille est liée après le style de la page');
  assert.ok(html.indexOf('/jouer-ui.css') > html.indexOf('</style>'), 'elle passe en dernier dans la cascade');
  assert.match(server, /'\/jouer-ui\.css':'jouer-ui\.css'/, 'le serveur sert la feuille');
  for (const token of ['.board-toolbar', '.clock', '#history', 'main#contenu .layout .panel', 'prefers-reduced-motion', '@media print']) {
    assert.ok(css.includes(token), `la feuille contient ${token}`);
  }
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, 'accolades équilibrées');
  assert.ok((css.match(/!important/g) || []).length <= 4, 'pas de !important en cascade');
  assert.match(html, /<div id="board"[^>]*aria-describedby="board-help"/, 'l’échiquier décrit son mode clavier');
  assert.match(html, /id="board-help"[^>]*>[^<]*Flèches/, 'l’aide clavier est présente pour les lecteurs d’écran');
});

test('interface : barre d’outils, horloges et historique numéroté', async (t) => {
  const { window, document, press } = await boot();
  t.after(() => { try { window.close(); } catch {} });
  try {
    const toolbar = document.querySelector('#board-toolbar');
    assert.ok(toolbar, 'la barre d’outils est sous l’échiquier');
    assert.deepEqual(
      [...toolbar.querySelectorAll('button')].map((button) => button.id),
      ['undo', 'flip', 'hint', 'sound-toggle']
    );
    assert.equal(document.querySelector('#sound-toggle').getAttribute('aria-pressed'), 'true');
    assert.match(document.querySelector('#sound-toggle').getAttribute('aria-label'), /sons/i);
    assert.equal(document.querySelector('#clocks').hidden, true, 'pas d’horloge sans cadence');
    assert.equal(document.querySelector('#status').dataset.turn, 'w');
    assert.equal(document.querySelector('#status').getAttribute('aria-live'), 'polite');

    const tempo = document.querySelector('#tempo');
    tempo.value = '5';
    tempo.dispatchEvent(new window.Event('change', { bubbles: true }));
    assert.equal(document.querySelector('#clocks').hidden, false);
    const clocks = [...document.querySelectorAll('#clocks .clock')];
    assert.deepEqual(clocks.map((clock) => clock.id), ['clock-w', 'clock-b']);
    assert.deepEqual(clocks.map((clock) => clock.querySelector('.clock-time').textContent), ['5:00', '5:00']);
    assert.equal(clocks[0].classList.contains('active'), true, 'le camp au trait est mis en avant');
    assert.equal(clocks[1].classList.contains('active'), false);
    assert.match(clocks[0].getAttribute('aria-label'), /Blancs : 5 minutes/);
    assert.ok(clocks[0].querySelector('.clock-bar i').style.width);

    press('#undo');
    assert.equal(document.querySelector('#undo').disabled, true, 'rien à annuler au départ');
  } finally {
    window.close();
  }
});

test('jeu : sélection, points de coup légal, refus secoué et capture', async (t) => {
  const { window, document, square, click, press } = await boot();
  t.after(() => { try { window.close(); } catch {} });
  const san = () => [...document.querySelectorAll('#history button')].map((button) => button.textContent);
  try {
    click('e2');
    assert.equal(document.querySelector('#board .selected')?.dataset.square, 'e2');
    assert.deepEqual(
      [...document.querySelectorAll('#board .target')].map((cell) => cell.dataset.square).sort(),
      ['e3', 'e4']
    );
    assert.equal(document.querySelectorAll('#board .target-empty').length, 2, 'les cases vides portent un point');

    click('e5');
    assert.equal(document.querySelectorAll('#board .invalid').length, 1, 'un coup illégal fait trembler la case');
    assert.equal(document.querySelector('#history').textContent.trim(), '', 'aucun coup enregistré');

    click('e2');
    click('e4');
    assert.deepEqual(san(), ['e4'], 'le coup est enregistré');
    assert.equal(document.querySelector('#history .num').textContent, '1.', 'chaque ligne porte son numéro');
    assert.deepEqual(
      [...document.querySelectorAll('#board .last')].map((cell) => cell.dataset.square).sort(),
      ['e2', 'e4']
    );
    assert.match(document.querySelector('#status').textContent, /noirs/i);
  assert.equal(document.querySelectorAll('#board svg.piece').length, 32, 'le rendu vectoriel survit aux coups');
  assert.equal(square('e4').dataset.piece, 'wp', 'la pièce déplacée garde son identité');

    click('d7');
    assert.equal(document.querySelector('#board .selected')?.dataset.square, 'd7', 'les noirs peuvent jouer');
    click('d5');
    assert.ok(san().includes('d5'), 'le coup des noirs est enregistré');

    click('e4');
    assert.equal(document.querySelector('#board .selected')?.dataset.square, 'e4');
    assert.ok(square('d5').classList.contains('target-capture'), 'la case occupée porte un anneau');
    click('d5');
    assert.ok(san().includes('exd5'), 'la capture est enregistrée');

    press('#undo');
    assert.equal(san().includes('exd5'), false, 'l’annulation retire le coup');
    press('#flip');
    assert.match(square('h1').getAttribute('aria-label'), /tour \(blanc\)/, 'l’échiquier retourné garde ses pièces');
  } finally {
    window.close();
  }
});

test('clavier : les flèches déplacent le curseur et Entrée joue le coup', async (t) => {
  const { window, document } = await boot();
  t.after(() => { try { window.close(); } catch {} });
  try {
    const squares = [...document.querySelectorAll('#board button.sq')];
    assert.equal(squares.filter((cell) => cell.tabIndex === 0).length, 1, 'une seule case dans l’ordre de tabulation');
    const key = (target, name) =>
      target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

    document.querySelector('[data-square="e2"]').focus();
    key(document.activeElement, 'Enter');
    assert.equal(document.querySelector('#board .selected')?.dataset.square, 'e2');
    assert.equal(document.activeElement.dataset.square, 'e2', 'le focus reste sur la case');

    key(document.activeElement, 'ArrowUp');
    assert.equal(document.activeElement.dataset.square, 'e3');
    key(document.activeElement, 'ArrowUp');
    assert.equal(document.activeElement.dataset.square, 'e4');

    key(document.activeElement, 'Enter');
    assert.equal(document.querySelector('#history button').textContent, 'e4');
    assert.equal(document.activeElement.dataset.square, 'e4');
  } finally {
    window.close();
  }
});
