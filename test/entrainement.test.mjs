/**
 * Contrôles des exercices tactiques livrés sur /entrainement.
 * Exécuter avec `npm run test:entrainement`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Chess } from '../chess.js';

const root = new URL('..', import.meta.url);
const puzzles = JSON.parse(await readFile(new URL('training-puzzles.json', root), 'utf8'));

const jouer = (partie, uci) =>
  partie.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

/** Rejoue la ligne complète d'un exercice et rend la position finale. */
const rejouer = (puzzle) => {
  const partie = new Chess(puzzle.fen);
  let dernier = null;
  for (const uci of puzzle.moves) dernier = jouer(partie, uci);
  return { partie, dernier };
};

test('les exercices tactiques sont tous identifiables', () => {
  assert.equal(puzzles.length, 135, '135 exercices livrés');
  const ids = puzzles.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'aucun identifiant en double');
  const valides = ids.filter((id) => !/^[A-Za-z0-9]{5}$/.test(id));
  assert.deepEqual(valides, [], 'chaque identifiant fait cinq caractères');
});

test('chaque exercice se rejoue de bout en bout', () => {
  const fautifs = [];
  for (const puzzle of puzzles) {
    const partie = new Chess(puzzle.fen);
    if (partie.fen() !== puzzle.fen) {
      fautifs.push(`${puzzle.id} : position de départ invalide`);
      continue;
    }
    if (puzzle.moves.length < 2 || puzzle.moves.length % 2 !== 0) {
      fautifs.push(`${puzzle.id} : ${puzzle.moves.length} coups`);
      continue;
    }
    for (const uci of puzzle.moves) {
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
        fautifs.push(`${puzzle.id} : notation ${uci}`);
        break;
      }
      try {
        jouer(partie, uci);
      } catch {
        fautifs.push(`${puzzle.id} : coup illégal ${uci}`);
        break;
      }
    }
  }
  assert.deepEqual(fautifs, [], 'toutes les lignes sont jouables');
});

test('le solveur a toujours un coup à jouer après le coup d’attente', () => {
  const bloques = [];
  for (const puzzle of puzzles) {
    const partie = new Chess(puzzle.fen);
    jouer(partie, puzzle.moves[0]);
    if (partie.isCheckmate() || partie.isStalemate() || partie.moves().length === 0) {
      bloques.push(puzzle.id);
    }
  }
  assert.deepEqual(bloques, [], 'aucun exercice ne s’arrête avant de commencer');
});

test('chaque exercice se termine sur un coup qui compte', () => {
  const mous = [];
  for (const puzzle of puzzles) {
    const { partie, dernier } = rejouer(puzzle);
    const mat = partie.isCheckmate();
    const prise = Boolean(dernier && dernier.captured);
    const echec = partie.isCheck();
    // Deux cas légitimes de coup calme : la finale (promotion, zugzwang) et
    // la position déjà avantageuse, où le dernier coup consolide le gain.
    const calmeJustifie =
      puzzle.themes.includes('endgame') || puzzle.themes.includes('advantage');
    if (!mat && !prise && !echec && !calmeJustifie) mous.push(puzzle.id);
  }
  assert.deepEqual(mous, [], 'mat, prise, échec, finale ou avantage déjà acquis');
});

test('chaque exercice cite la partie dont il provient', () => {
  const fautifs = [];
  for (const puzzle of puzzles) {
    if (!Number.isInteger(puzzle.rating) || puzzle.rating < 800 || puzzle.rating > 2500) {
      fautifs.push(`${puzzle.id} : niveau ${puzzle.rating}`);
    }
    if (!Array.isArray(puzzle.themes) || puzzle.themes.length === 0) {
      fautifs.push(`${puzzle.id} : aucun thème`);
    }
    if (!/^https:\/\/lichess\.org\/game\/[A-Za-z0-9]{8,12}(\/(white|black))?#\d+$/.test(puzzle.source)) {
      fautifs.push(`${puzzle.id} : source ${puzzle.source}`);
    }
  }
  assert.deepEqual(fautifs, [], 'niveau, thème et source renseignés');
});

test('aucun exercice n’est livré deux fois', () => {
  const signatures = puzzles.map((p) => `${p.fen}|${p.moves.join(',')}`);
  assert.equal(new Set(signatures).size, signatures.length, 'pas de doublon de position et de ligne');
});
