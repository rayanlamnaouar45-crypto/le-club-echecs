import { Chess } from '../chess.js';
import { guides } from './editorial.mjs';
export const blankCabinet = () => ({
  shelves: [{ id: 'favoris', name: 'Mes favoris', games: [] }],
  done: [],
});
export const blankStudy = () => ({ notes: {}, lines: [] });
const invalid = (m) => {
  throw Object.assign(Error(m), { status: 400 });
};
const name = (v) =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 60
    ? v.trim()
    : invalid('Le nom doit faire entre 1 et 60 caractères.');
const isSlug = (s) => typeof s === 'string' && /^[a-zA-Z0-9-]{3,64}$/.test(s);
export const guidedGames = [...new Set(guides.flatMap((g) => g.steps.map(([id]) => id)))];
export function changeCabinet(old, x) {
  const c = structuredClone(old),
    s = c.shelves.find((v) => v.id === x.shelf);
  if (x.action === 'completed') {
    if (!guidedGames.includes(x.game) || typeof x.on !== 'boolean') invalid('Étape inconnue.');
    c.done = c.done.filter((id) => id !== x.game);
    if (x.on) c.done.push(x.game);
  } else if (x.action === 'create') {
    if (!isSlug(x.shelf) || s || c.shelves.length >= 20)
      invalid('Collection invalide ou limite de 20 collections atteinte.');
    c.shelves.push({ id: x.shelf, name: name(x.name), games: [] });
  } else {
    if (!s) invalid('Collection introuvable.');
    if (x.action === 'file') {
      if (!isSlug(x.game) || typeof x.on !== 'boolean') invalid('Référence invalide.');
      s.games = s.games.filter((id) => id !== x.game);
      if (x.on) {
        if (s.games.length >= 200) invalid('200 parties maximum par collection.');
        s.games.unshift(x.game);
      }
    } else if (x.action === 'rename' && s.id !== 'favoris') s.name = name(x.name);
    else if (x.action === 'delete' && s.id !== 'favoris') c.shelves = c.shelves.filter((v) => v !== s);
    else invalid('Modification non autorisée.');
  }
  return c;
}
export function validateStudy(x, record) {
  if (
    !x ||
    typeof x.notes !== 'object' ||
    !x.notes ||
    Array.isArray(x.notes) ||
    Object.keys(x.notes).length > 80 ||
    !Array.isArray(x.lines) ||
    x.lines.length > 24
  )
    invalid('Limite : 80 annotations et 24 variantes par partie.');
  const notes = {};
  for (const [p, s] of Object.entries(x.notes)) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p) || +p > record.plies || typeof s !== 'string' || s.length > 1000)
      invalid('Annotation invalide (1 000 caractères maximum).');
    if (s.trim()) notes[p] = s.trim();
  }
  let positions;
  if (x.lines.length) {
    const g = new Chess();
    g.loadPgn(record.pgn);
    const moves = g.history({ verbose: true });
    positions = [moves[0].before, ...moves.map((m) => m.after)];
  }
  const lines = x.lines.map((l) => {
    if (
      !l ||
      !Number.isInteger(l.ply) ||
      l.ply < 0 ||
      l.ply > record.plies ||
      !Array.isArray(l.moves) ||
      !l.moves.length ||
      l.moves.length > 40
    )
      invalid('Variante invalide (40 demi-coups maximum).');
    const g = new Chess(positions[l.ply]);
    for (const u of l.moves) {
      if (typeof u !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u))
        invalid('Coup de variante invalide.');
      try {
        g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      } catch {
        invalid('Variante illégale depuis cette position.');
      }
    }
    return { ply: l.ply, moves: [...l.moves] };
  });
  return { notes, lines };
}
