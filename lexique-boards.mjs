/**
 * Positions d'exemple du lexique : un petit échiquier dessiné à partir d'une
 * FEN, pour les notions qui se voient mieux qu'elles ne se racontent.
 * Les pièces viennent du sprite commun (`chess-pieces.mjs`).
 */
import { pieceMarkup, ensureSprite } from './chess-pieces.mjs';

const COLONNES = 'abcdefgh';
const TYPES = new Set(['k', 'q', 'r', 'b', 'n', 'p']);

/** Découpe une FEN en 64 cases, de a8 à h1. */
export function casesDepuisFen(fen) {
  const rangs = String(fen).trim().split(/\s+/)[0]?.split('/') ?? [];
  if (rangs.length !== 8) return null;
  const cases = [];
  for (const [index, rang] of rangs.entries()) {
    const ligne = [];
    for (const symbole of rang) {
      if (symbole >= '1' && symbole <= '8') {
        for (let vide = 0; vide < Number(symbole); vide += 1) ligne.push(null);
      } else if (TYPES.has(symbole.toLowerCase())) {
        ligne.push({ type: symbole.toLowerCase(), color: symbole === symbole.toUpperCase() ? 'w' : 'b' });
      } else {
        return null;
      }
    }
    if (ligne.length !== 8) return null;
    for (const [file, piece] of ligne.entries()) {
      cases.push({
        square: `${COLONNES[file]}${8 - index}`,
        clair: (index + file) % 2 === 0,
        piece,
      });
    }
  }
  return cases.length === 64 ? cases : null;
}

/** Dessine chaque figure `[data-fen]` de la page. Renvoie le nombre d'échiquiers. */
export function dessinerPositions(doc = document) {
  const figures = [...doc.querySelectorAll('[data-fen]')];
  if (!figures.length) return 0;
  ensureSprite(doc);
  let dessines = 0;
  for (const figure of figures) {
    const grille = figure.querySelector('.lex-board-grid');
    const cases = casesDepuisFen(figure.dataset.fen);
    if (!grille || !cases) continue;
    grille.replaceChildren();
    for (const c of cases) {
      const cellule = doc.createElement('span');
      cellule.className = `lex-sq${c.clair ? '' : ' dark'}`;
      cellule.dataset.square = c.square;
      if (c.piece) {
        cellule.dataset.piece = `${c.piece.color}${c.piece.type}`;
        cellule.innerHTML = pieceMarkup(c.piece.type, c.piece.color);
        cellule.setAttribute('aria-hidden', 'true');
      }
      grille.append(cellule);
    }
    dessines += 1;
  }
  return dessines;
}
