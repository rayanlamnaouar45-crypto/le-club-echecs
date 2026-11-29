// Release verification with the browser's chess.js, independent of the Python importer.
// Intentionally offline/streaming. Run this against every new public snapshot before deployment.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Chess, DEFAULT_POSITION } from '../../chess.js';
import { posKey } from '../../opening-core.mjs';
import { catalogPath } from '../prepare-library.mjs';
import { detail } from '../../library/query.mjs';
const db = new DatabaseSync(await catalogPath(), { readOnly: true });
try {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  const getPly = db.prepare('SELECT ply FROM positions WHERE pos=? AND game=?');
  let games = 0,
    positions = 0;
  for (const { id, slug } of db.prepare('SELECT id,slug FROM games ORDER BY id').iterate()) {
    const r = detail(db, slug),
      g = new Chess();
    g.loadPgn(r.pgn, { strict: true });
    const path = g.history({ verbose: true });
    assert.equal(path.length, r.plies, slug);
    assert.equal(g.getHeaders().Result, r.result, slug);
    const seen = new Set();
    for (const [ply, fen] of [DEFAULT_POSITION, ...path.map((m) => m.after)].entries()) {
      const key = posKey(fen);
      if (seen.has(key)) continue;
      seen.add(key);
      const hash = createHash('sha256').update(key).digest().subarray(0, 16);
      assert.equal(getPly.get(hash, id)?.ply, ply, slug + ' · ' + fen);
    }
    games++;
    positions += seen.size;
  }
  assert.equal(positions, db.prepare('SELECT count(*) n FROM positions').get().n);
  console.log(`${games} PGN complets rejoués ; ${positions} entrées de position vérifiées, sans écart.`);
} finally {
  db.close();
}
