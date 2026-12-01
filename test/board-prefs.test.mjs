/**
 * Contrôles de la couche des échiquiers : cases, coordonnées, sons, glisser.
 * Exécuter avec `npm run test:prefs`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { initial } from '../preferences-core.mjs';

/* ---------------------------------------------------- navigateur simulé */

const glyphs = { r: '♜', n: '♞', b: '♝', q: '♛', k: '♚', p: '♟' };
const setup = [
  'rnbqkbnr',
  'pppppppp',
  '........',
  '........',
  '........',
  '........',
  'PPPPPPPP',
  'RNBQKBNR',
];

const dom = new JSDOM(
  '<!doctype html><html><body><div id="board" aria-label="Échiquier"></div></body></html>',
  { url: 'https://leclub.test/jouer', pretendToBeVisual: true }
);
const { window } = dom;
const document = window.document;

const nodes = { oscillators: 0, buffers: 0, gains: 0 };
class FakeContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.sampleRate = 8000;
    this.destination = {};
  }
  createGain() {
    nodes.gains += 1;
    return {
      gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
      connect: (node) => node,
    };
  }
  createOscillator() {
    nodes.oscillators += 1;
    return {
      type: 'sine',
      frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: (node) => node,
      start() {},
      stop() {},
    };
  }
  createBufferSource() {
    nodes.buffers += 1;
    return { buffer: null, connect: (node) => node, start() {}, stop() {} };
  }
  createBiquadFilter() {
    return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: (node) => node };
  }
  createBuffer(_c, length) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
}

// Préférences invité : coordonnées dans les cases, glisser + clic, sons actifs.
const config = initial();
config.profiles[0].options = {
  ...config.profiles[0].options,
  coordinates: 'inside',
  move: 'both',
  sounds: true,
  animations: true,
};
window.localStorage.setItem('club-guest-preferences-v1', JSON.stringify(config));

Object.assign(globalThis, {
  window,
  document,
  localStorage: window.localStorage,
  MutationObserver: window.MutationObserver,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  Event: window.Event,
  CustomEvent: window.CustomEvent,
  AudioContext: FakeContext,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  fetch: () => Promise.reject(new Error('hors ligne')),
  setInterval: () => 0,
});
window.matchMedia = globalThis.matchMedia;
window.AudioContext = FakeContext;

Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', { get: () => 48 });
Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { get: () => 48 });

let animations = 0;
window.Element.prototype.animate = function animate() {
  animations += 1;
  return { finished: Promise.resolve(), cancel() {}, play() {}, pause() {} };
};

/* ------------------------------------------------------------ l'échiquier */

const board = document.querySelector('#board');
const squares = [];
for (let row = 0; row < 8; row += 1) {
  for (let col = 0; col < 8; col += 1) {
    const name = `${'abcdefgh'[col]}${8 - row}`;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `sq ${(row + col) % 2 ? 'dark' : 'light'}`;
    cell.dataset.square = name;
    const letter = setup[row][col];
    if (letter !== '.') {
      cell.textContent = glyphs[letter.toLowerCase()];
      const white = letter === letter.toUpperCase();
      if (white) cell.classList.add('white');
      cell.dataset.color = white ? 'w' : 'b';
    }
    cell.dataset.prefDraggable = String(Boolean(cell.textContent) && cell.dataset.color === 'w');
    board.append(cell);
    squares.push(cell);
  }
}
const cell = (name) => squares.find((square) => square.dataset.square === name);
const clicks = [];
for (const square of squares) square.addEventListener('click', () => clicks.push(square.dataset.square));

const prefsUI = await import('../preferences-ui.mjs');
prefsUI.registerBoard(board);
await prefsUI.ready;
await new Promise((resolve) => setTimeout(resolve, 20));

/* ------------------------------------------------------------------ tests */

test('l’échiquier est enregistré et les coordonnées suivent les préférences', () => {
  assert.ok(board.classList.contains('prefs-board'));
  assert.ok(document.body.hasAttribute('data-preferences'), 'les préférences enregistrées sont appliquées');
  assert.equal(document.querySelectorAll('.pref-file').length, 8);
  assert.equal(document.querySelectorAll('.pref-rank').length, 8);
  assert.equal(document.querySelector('.pref-file').textContent, 'a');
  assert.equal(prefsUI.prefs().sounds, true);
});

const repaint = async () => {
  board.replaceChildren(...squares);
  await new Promise((resolve) => setTimeout(resolve, 20));
};

test('un coup joué déclenche le son du moteur audio', async () => {
  const before = nodes.oscillators + nodes.buffers;
  cell('e2').textContent = '';
  cell('e2').classList.remove('white', 'occupied');
  cell('e4').textContent = glyphs.p;
  cell('e4').classList.add('white', 'occupied');
  await repaint();
  assert.ok(nodes.oscillators + nodes.buffers > before, 'le moteur audio produit un son');
});

test('boardMoved rejoue le son du coup et laisse l’animation au dessinateur', async () => {
  await new Promise((resolve) => setTimeout(resolve, 60));
  const before = nodes.oscillators + nodes.buffers;
  prefsUI.boardMoved(board, { from: 'g1', to: 'f3', flags: 'n' }, { check: false, over: false });
  assert.ok(nodes.oscillators + nodes.buffers > before);
  assert.equal(prefsUI.soundState(), true);
  await repaint();
});

test('glisser une pièce : fantôme qui suit le doigt, dépôt sur la case visée', () => {
  const from = cell('d2');
  const to = cell('d4');
  board.setPointerCapture = () => {};
  document.elementFromPoint = () => to;
  const pointer = (type, target, x, y) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(event, {
      pointerId: { value: 7 },
      isPrimary: { value: true },
      button: { value: 0 },
      clientX: { value: x },
      clientY: { value: y },
    });
    target.dispatchEvent(event);
  };
  clicks.length = 0;
  pointer('pointerdown', from, 100, 100);
  pointer('pointermove', board, 130, 140);
  const ghost = document.querySelector('.pref-drag-ghost');
  assert.ok(ghost, 'une pièce flottante suit le pointeur');
  assert.equal(ghost.textContent, glyphs.p);
  assert.equal(from.style.opacity, '0.22');
  pointer('pointerup', board, 130, 140);
  assert.equal(document.querySelector('.pref-drag-ghost'), null, 'le fantôme disparaît au dépôt');
  assert.equal(from.style.opacity, '');
  assert.deepEqual(clicks, ['d2', 'd4'], 'le dépôt rejoue le clic de départ puis la case visée');
});

test('le bouton son bascule et retient le choix', () => {
  assert.equal(prefsUI.soundState(), true);
  assert.equal(prefsUI.toggleSound(), false);
  assert.equal(prefsUI.soundState(), false);
  const stored = JSON.parse(window.localStorage.getItem('club-guest-preferences-v1'));
  assert.equal(stored.profiles[0].options.sounds, false);
  assert.equal(prefsUI.toggleSound(), true);
  assert.equal(window.localStorage.getItem('le-club-board-sound'), 'on');
});

test('une capture est animée : glissement et disparition de la pièce prise', async () => {
  cell('d5').textContent = glyphs.p;
  cell('d5').classList.remove('white');
  await repaint();
  const before = animations;
  cell('e4').textContent = '';
  cell('e4').classList.remove('white');
  cell('d5').textContent = glyphs.p;
  cell('d5').classList.add('white');
  await repaint();
  assert.ok(animations >= before + 2, 'la pièce glisse et la pièce capturée s’efface');
  assert.ok(document.querySelectorAll('.pref-piece').length >= 1, 'la pièce qui bouge est enveloppée');
});
