/**
 * Contrôles du jeu de pièces vectorielles.
 * Exécuter avec `npm run test:pieces`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import {
  SET_FOR,
  GLYPH_TO_TYPE,
  ensureSprite,
  hasPiece,
  pieceKey,
  pieceMarkup,
} from '../chess-pieces.mjs';

const types = ['k', 'q', 'r', 'b', 'n', 'p'];
const dom = new JSDOM('<!doctype html><html><body></body></html>');
const { document } = dom.window;

test('sprite : douze pièces dessinées une fois', () => {
  const sprite = ensureSprite(document);
  assert.ok(sprite, 'le sprite est injecté');
  assert.equal(sprite.id, 'club-pieces-sprite');
  assert.equal(sprite.querySelectorAll('symbol').length, 12);
  for (const color of ['w', 'b']) {
    for (const type of types) {
      assert.ok(hasPiece(color, type), `pièce ${color}${type} présente`);
      assert.ok(sprite.querySelector(`#pc-standard-${color}${type}`), `symbole ${color}${type}`);
    }
  }
  assert.equal(document.querySelector('#club-pieces-sprite script'), null, 'aucun script dans le sprite');
});

test('sprite : injecté une seule fois même en appelant plusieurs fois', () => {
  ensureSprite(document);
  ensureSprite(document);
  assert.equal(document.querySelectorAll('#club-pieces-sprite').length, 1);
});

test('balisage : chaque pièce référence un symbole existant et reste accessible', () => {
  const sprite = ensureSprite(document);
  for (const variant of Object.keys(SET_FOR)) {
    for (const color of ['w', 'b']) {
      for (const type of types) {
        const markup = pieceMarkup(type, color, variant);
        assert.match(markup, /^<svg class="piece /, 'balisage svg');
        assert.match(markup, /aria-hidden="true"/, 'la pièce est décorative');
        const id = markup.match(/href="#([^"]+)"/)?.[1];
        assert.ok(id, 'la pièce utilise un symbole');
        assert.ok(sprite.querySelector(`#${id}`), `${variant} ${color}${type} → ${id}`);
        assert.equal(markup.includes('<script'), false);
      }
    }
  }
});

test('variantes : chaque préférence de pièces a un jeu', () => {
  assert.deepEqual(Object.keys(SET_FOR).sort(), ['classic', 'club', 'ink', 'silver']);
  assert.equal(SET_FOR.club, 'standard');
  assert.equal(SET_FOR.silver, 'standard', 'les variantes partagent le même dessin, la teinte change');
  assert.equal(pieceMarkup('q', 'w', 'inconnu').includes('pc-standard-wq'), true);
  assert.equal(pieceKey('b', 'x'), 'bp', 'un type inconnu retombe sur le pion');
  assert.equal(GLYPH_TO_TYPE['♜'], 'r');
  assert.equal(GLYPH_TO_TYPE['♟'], 'p');
});

test('les échiquiers du site utilisent le sprite et non les caractères Unicode', async () => {
  const pages = ['jouer-app.js', 'bibliotheque.js', 'analysis.js', 'training.js', 'preferences-page.mjs'];
  for (const page of pages) {
    const source = await readFile(new URL(`../${page}`, import.meta.url), 'utf8');
    assert.ok(source.includes('chess-pieces.mjs'), `${page} importe le sprite`);
    assert.ok(source.includes('pieceMarkup('), `${page} dessine les pièces avec pieceMarkup`);
    assert.equal(/textContent\s*=\s*p\s*\?\s*icons\[/.test(source), false, `${page} n'écrit plus de glyphe`);
  }
  const jouer = await readFile(new URL('../jouer-app.js', import.meta.url), 'utf8');
  assert.ok(jouer.includes('b.dataset.piece'), 'les cases portent leur pièce dans un attribut');
});
