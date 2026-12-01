/**
 * Contrôles de la page d'analyse : navigation clavier et repères de position.
 * Exécuter avec `npm run test:analyse` (jsdom, développement uniquement).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { Chess, DEFAULT_POSITION } from '../chess.js';
import * as clubPieces from '../chess-pieces.mjs';

const html = await readFile(new URL('../analyse.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../analysis.js', import.meta.url), 'utf8');

const script = source
  .replace("import {ensureSprite,pieceMarkup} from '/chess-pieces.mjs';", 'const {ensureSprite,pieceMarkup}=window.__pieces;')
  .replace("import {prefs,facing,flipFacing} from '/preferences-ui.mjs';", 'const {prefs,facing,flipFacing}=window.__prefs;')
  .replace("import {coachOwner,setCoachOwner} from '/coach-core.mjs';", 'const {coachOwner,setCoachOwner}=window.__coachCore;')
  .replace("import {connectCoach} from '/coach-chat.mjs';", 'const {connectCoach}=window.__coachChat;')
  .replace("import {Chess, DEFAULT_POSITION} from '/chess.js';", 'const {Chess,DEFAULT_POSITION}=window.__chess;');

const boot = async () => {
  const dom = new JSDOM(html, { url: 'https://leclub.test/analyse', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.__pieces = { ensureSprite() {}, pieceMarkup: clubPieces.pieceMarkup };
  window.__prefs = {
    prefs: () => ({ pieces: 'club', orientation: 'native', animations: false }),
    facing: (orientation) => orientation,
    flipFacing() {}
  };
  window.__coachCore = { coachOwner: () => null, setCoachOwner() {} };
  window.__coachChat = { connectCoach: () => ({ stop() {}, changed() {}, reset() {}, open: false, scrollIntoView() {} }) };
  window.__chess = { Chess, DEFAULT_POSITION };
  window.fetch = async () => ({ ok: true, json: async () => ({}) });
  window.eval(script);
  const document = window.document;
  document.querySelector('#pgn').value = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6';
  document.querySelector('#load-pgn').click();
  await new Promise((resolve) => setTimeout(resolve, 80));
  return { window, document };
};

test('analyse : la partie chargée se parcourt au clavier', async () => {
  const { window, document } = await boot();
  try {
    const position = () => document.querySelector('#position').textContent;
    assert.equal(position(), '0 / 6 demi-coups');
    const press = (key, target = document) =>
      target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));

    press('ArrowRight');
    assert.equal(position(), '1 / 6 demi-coups', '→ avance d’un demi-coup');
    press('End');
    assert.equal(position(), '6 / 6 demi-coups', 'Fin va à la dernière position');
    press('ArrowLeft');
    assert.equal(position(), '5 / 6 demi-coups', '← recule d’un demi-coup');
    press('Home');
    assert.equal(position(), '0 / 6 demi-coups', 'Début revient à la position initiale');
    press('ArrowLeft');
    assert.equal(position(), '0 / 6 demi-coups', '← ne dépasse pas le début');
    press('End');
    press('ArrowRight');
    assert.equal(position(), '6 / 6 demi-coups', '→ ne dépasse pas la fin');
  } finally {
    window.close();
  }
});

test('analyse : F retourne l’échiquier, la saisie garde ses flèches', async () => {
  const { window, document } = await boot();
  try {
    const first = () => document.querySelector('#board button').getAttribute('aria-label');
    assert.match(first(), /^a8/, 'vue des blancs au départ');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    assert.match(first(), /^h1/, 'F retourne l’échiquier');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    assert.match(first(), /^a8/, 'F revient à la vue des blancs');

    document.querySelector('#pgn').value = '1. e4 e5';
    document.querySelector('#pgn').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(document.querySelector('#position').textContent, '0 / 6 demi-coups', 'les flèches restent au texte');
  } finally {
    window.close();
  }
});
