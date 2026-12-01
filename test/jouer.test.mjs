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

const boot = async () => {
  const dom = new JSDOM(html, {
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
  return { window, document, square, click, press };
};

test('échiquier : 64 cases, coordonnées et pièces nommées', async () => {
  const { window, document, square } = await boot();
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

test('jeu : sélection, points de coup légal, refus secoué et capture', async () => {
  const { window, document, square, click, press } = await boot();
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
    assert.equal(document.querySelector('#history').textContent.trim(), 'e4');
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
    assert.match(document.querySelector('#history').textContent, /d5/);

    click('e4');
    assert.equal(document.querySelector('#board .selected')?.dataset.square, 'e4');
    assert.ok(square('d5').classList.contains('target-capture'), 'la case occupée porte un anneau');
    click('d5');
    assert.match(document.querySelector('#history').textContent, /exd5/);

    press('#undo');
    assert.doesNotMatch(document.querySelector('#history').textContent, /exd5/);
    press('#flip');
    assert.match(square('h1').getAttribute('aria-label'), /tour \(blanc\)/, 'l’échiquier retourné garde ses pièces');
  } finally {
    window.close();
  }
});

test('clavier : les flèches déplacent le curseur et Entrée joue le coup', async () => {
  const { window, document } = await boot();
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
    assert.equal(document.querySelector('#history').textContent.trim(), 'e4');
    assert.equal(document.activeElement.dataset.square, 'e4');
  } finally {
    window.close();
  }
});
