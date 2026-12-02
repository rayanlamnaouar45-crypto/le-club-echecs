/**
 * Le défi du jour : chaque position doit être un vrai « mat en un coup », avec
 * une seule solution, et la rotation ne doit pas ramener la même position
 * toutes les deux semaines.
 * Exécuter avec `npm run test:quotidien`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Chess } from '../chess.js';

const root = new URL('..', import.meta.url);
const positions = JSON.parse(await readFile(new URL('club-daily.json', root), 'utf8'));

/** Tous les coups qui matent dans la position donnée. */
const mats = (chess) =>
  chess.moves({ verbose: true }).filter((coup) => {
    const essai = new Chess(chess.fen());
    essai.move({ from: coup.from, to: coup.to, promotion: coup.promotion });
    return essai.isCheckmate();
  });

/** Rejoue une entrée et renvoie la position juste avant le coup à trouver. */
const rejouer = (entree) => {
  const partie = new Chess(entree.fen);
  partie.move({ from: entree.moves[0].slice(0, 2), to: entree.moves[0].slice(2, 4) });
  return partie;
};

test('quotidien : la rotation couvre plus d’un mois sans répétition', () => {
  assert.ok(positions.length >= 30, `positions : ${positions.length}`);
  const ids = new Set(positions.map((entree) => entree.id));
  assert.equal(ids.size, positions.length, 'chaque position a un identifiant unique');
  const fens = new Set(positions.map((entree) => entree.fen));
  assert.equal(fens.size, positions.length, 'aucune position en double');
  // La page choisit la position du jour par `jour % longueur`.
  const tour = new Set(Array.from({ length: positions.length }, (_, i) => positions[i % positions.length].id));
  assert.equal(tour.size, positions.length, 'un mois de jours donne un mois de positions');
});

test('quotidien : chaque position a un coup préparatoire légal', () => {
  for (const entree of positions) {
    assert.equal(entree.moves.length, 2, `${entree.id} : deux coups (préparation puis mat)`);
    const partie = new Chess(entree.fen);
    // La préparation peut être jouée par les blancs ou par les noirs : la page
    // demande ensuite à celui qui a le trait de mater.
    assert.match(partie.turn(), /^[wb]$/, `${entree.id} : un camp a le trait`);
    assert.doesNotThrow(
      () => partie.move({ from: entree.moves[0].slice(0, 2), to: entree.moves[0].slice(2, 4) }),
      `${entree.id} : le coup préparatoire est légal`
    );
  }
});

test('quotidien : une seule solution, et c’est bien un mat', () => {
  for (const entree of positions) {
    const partie = rejouer(entree);
    assert.equal(partie.isCheck(), false, `${entree.id} : on ne mate pas en étant en échec`);
    const solutions = mats(partie);
    assert.equal(solutions.length, 1, `${entree.id} : une seule solution (${solutions.length})`);
    assert.equal(
      `${solutions[0].from}${solutions[0].to}`,
      entree.moves[1],
      `${entree.id} : la solution annoncée est la bonne`
    );
    const fin = new Chess(partie.fen());
    fin.move({ from: entree.moves[1].slice(0, 2), to: entree.moves[1].slice(2, 4) });
    assert.equal(fin.isCheckmate(), true, `${entree.id} : la solution mate`);
  }
});

test('quotidien : chaque position dit d’où elle vient', async () => {
  const composees = positions.filter((entree) => !entree.source);
  for (const entree of positions) {
    if (entree.source) {
      assert.match(entree.source, /^https:\/\/lichess\.org\/game\/[A-Za-z0-9]+/, `${entree.id} : lien de partie`);
    } else {
      assert.match(String(entree.origine), /composition/i, `${entree.id} : origine de la composition`);
    }
  }
  assert.ok(composees.length >= 15, `positions composées : ${composees.length}`);

  // La page ne doit pas afficher « Partie source » quand il n'y a pas de partie.
  const page = await readFile(new URL('club-lobby.mjs', root), 'utf8');
  assert.match(page, /if\(position\.source\)[\s\S]{0,120}else\{source\.hidden=true/, 'le lien est masqué sans source');
});
