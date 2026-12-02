/**
 * Adresse d'une position d'ouverture : le format écrit par la page doit être
 * exactement celui qu'elle relit au chargement.
 * Exécuter avec `npm run test:ouverture-lien`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { adresseOuverture, adresseAJour } from '../opening-link.mjs';
import { DEFAULT_POSITION } from '../chess.js';

test('position de départ : adresse nue', () => {
  assert.equal(adresseOuverture(), '/ouvertures');
  assert.equal(adresseOuverture({ fen: DEFAULT_POSITION, moves: [] }), '/ouvertures');
  assert.equal(adresseOuverture({ tab: 'explore' }), '/ouvertures', 'l’onglet par défaut ne s’écrit pas');
});

test('une ligne s’écrit avec ses coups, relisible telle quelle', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const adresse = adresseOuverture({ fen, moves: ['e2e4', 'e7e5', 'g1f3'] });
  assert.equal(adresse, '/ouvertures?moves=e2e4+e7e5+g1f3');

  // Ce que la page relit : `preset.split(' ')`.
  const relu = new URL(adresse, 'https://leclub.test').searchParams.get('moves');
  assert.deepEqual(relu.split(' '), ['e2e4', 'e7e5', 'g1f3']);
});

test('une position libre passe sa FEN, dans l’ordre fen puis moves puis tab', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
  const adresse = adresseOuverture({ fen, moves: ['e1g1'], tab: 'repertoire' });
  const url = new URL(adresse, 'https://leclub.test');
  assert.equal(url.pathname, '/ouvertures');
  assert.equal(url.searchParams.get('fen'), fen);
  assert.equal(url.searchParams.get('moves'), 'e1g1');
  assert.equal(url.searchParams.get('tab'), 'repertoire');
  assert.deepEqual([...url.searchParams.keys()], ['fen', 'moves', 'tab']);
});

test('adresseAJour compare chemin et requête, pas le domaine', () => {
  assert.equal(adresseAJour('/ouvertures', { pathname: '/ouvertures', search: '' }), true);
  assert.equal(adresseAJour('/ouvertures?tab=repertoire', { pathname: '/ouvertures', search: '' }), false);
  assert.equal(
    adresseAJour('/ouvertures?tab=repertoire', { pathname: '/ouvertures', search: '?tab=repertoire' }),
    true
  );
});
