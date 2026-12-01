#!/usr/bin/env node
/**
 * Génère `chess-pieces.mjs` à partir du sprite SVG livré avec cm-chessboard.
 *
 *   npm pack cm-chessboard
 *   tar -xzf cm-chessboard-*.tgz package/assets/pieces/standard.svg
 *   node tools/build-pieces.mjs package/assets/pieces/standard.svg
 *
 * Les dessins restent sous leur licence d'origine (CC BY-SA 3.0) :
 * voir PIECES.md. Ce script ne fait que les mettre en forme pour le site.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const TYPES = ['k', 'q', 'r', 'b', 'n', 'p'];

/** Extrait chaque `<g id="XX">…</g>` de premier niveau, y compris ses enfants. */
function topGroups(svg) {
  const groups = new Map();
  for (const match of svg.matchAll(/<g id="([a-z]{2})"[^>]*>/g)) {
    const id = match[1];
    if (groups.has(id)) continue;
    const start = match.index;
    let cursor = svg.indexOf('>', start) + 1;
    let depth = 1;
    while (depth > 0) {
      const open = svg.indexOf('<g', cursor);
      const close = svg.indexOf('</g>', cursor);
      if (close === -1) break;
      if (open !== -1 && open < close) {
        depth += 1;
        cursor = open + 2;
      } else {
        depth -= 1;
        cursor = close + 4;
      }
    }
    groups.set(id, svg.slice(start, cursor));
  }
  return groups;
}

const clean = (markup) => markup.replace(/\s*id="[^"]*"/g, '').replace(/\s+/g, ' ').trim();

const header = `/**
 * Pièces d'échecs vectorielles — un sprite SVG de douze symboles.
 *
 * Les dessins viennent de Wikimedia Commons (Colin M. L. Burnett, Rfc1394),
 * adaptés par Stefan Haack pour cm-chessboard. Licence CC BY-SA 3.0 :
 * attribution et partage à l'identique, voir PIECES.md.
 *
 * Chaque case n'affiche qu'un <use> : le coût par pièce reste minime.
 * Fichier généré par \`node tools/build-pieces.mjs <standard.svg>\`.
 */

/** Jeu utilisé pour chaque variante de la préférence « pièces ». */
export const SET_FOR = { club: 'standard', classic: 'standard', ink: 'standard', silver: 'standard' };

export const GLYPH_TO_TYPE = { '\\u265f': 'p', '\\u265c': 'r', '\\u265e': 'n', '\\u265d': 'b', '\\u265b': 'q', '\\u265a': 'k' };

const TYPES = ['k', 'q', 'r', 'b', 'n', 'p'];

const SPRITE = `;

const footer = `;

/** Le sprite n'est injecté qu'une fois par page. */
export function ensureSprite(doc = document) {
  if (!doc) return null;
  const existing = doc.getElementById('club-pieces-sprite');
  if (existing) return existing;
  const holder = doc.createElement('div');
  holder.innerHTML = SPRITE;
  const sprite = holder.firstElementChild;
  if (!sprite) return null;
  sprite.setAttribute('id', 'club-pieces-sprite');
  (doc.body ?? doc.documentElement).prepend(sprite);
  return sprite;
}

/** Vrai si la pièce demandée existe dans le sprite. */
export function hasPiece(color, type) {
  return SPRITE.includes(\`id="pc-standard-\${pieceKey(color, type)}"\`);
}

/** Balisage d'une pièce : \`pieceMarkup('q', 'w', 'club')\`. */
export function pieceMarkup(type, color, variant = 'club') {
  const set = SET_FOR[variant] ?? 'standard';
  const kind = TYPES.includes(type) ? type : 'p';
  const side = color === 'b' ? 'b' : 'w';
  return \`<svg class="piece piece-\${variant}" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><use href="#pc-\${set}-\${side}\${kind}"/></svg>\`;
}

export function pieceKey(color, type) {
  return \`\${color === 'b' ? 'b' : 'w'}\${TYPES.includes(type) ? type : 'p'}\`;
}
`;

const spritePath = process.argv[2];
if (!spritePath) {
  console.error('Usage : node tools/build-pieces.mjs <chemin/vers/standard.svg>');
  process.exit(1);
}

const svg = await readFile(spritePath, 'utf8');
const groups = topGroups(svg);
const symbols = [];
for (const color of ['w', 'b']) {
  for (const type of TYPES) {
    const group = groups.get(color + type);
    if (!group) throw new Error(`symbole ${color}${type} absent du sprite`);
    symbols.push(`<symbol id="pc-standard-${color}${type}" viewBox="0 0 40 40">${clean(group)}</symbol>`);
  }
}

const sprite =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ' +
  'style="position:absolute;width:0;height:0;overflow:hidden">' +
  symbols.join('') +
  '</svg>';

const escaped = sprite.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const target = fileURLToPath(new URL('../chess-pieces.mjs', import.meta.url));
await writeFile(target, header + '`' + escaped + '`' + footer);
console.log(`chess-pieces.mjs écrit : ${symbols.length} symboles, ${Math.round(escaped.length / 1024)} Kio`);
