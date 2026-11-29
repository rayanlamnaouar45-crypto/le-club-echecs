/** Local query-plan/latency probe. Optional synthetic scale test, never touches the real corpus. */
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { catalogPath } from '../prepare-library.mjs';
import { lookup, searchQuery } from '../../library/query.mjs';
import { Chess, DEFAULT_POSITION, posKey } from '../../opening-core.mjs';
const size = Number(process.argv[2] ?? 0);
if (!Number.isInteger(size) || size < 0 || size > 5000000)
  throw Error('Taille synthétique : 0 à 5 000 000.');
const dir = size ? mkdtempSync(join(tmpdir(), 'club-archive-bench-')) : null;
const db = new DatabaseSync(dir ? join(dir, 'test.sqlite') : await catalogPath(), { readOnly: !dir });
const game = new Chess();
game.move('e4');
const later = new Chess(game.fen());
later.move('c5');
later.move('Nf3');
try {
  db.exec('PRAGMA cache_size=-16000; PRAGMA temp_store=FILE');
  if (size) {
    // Storage IO and real FTS/B-tree indexes, but intentionally NOT a simulation of 80 plies/game.
    db.exec('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;');
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
    db.exec(
      `CREATE TEMP TABLE nums(n INTEGER PRIMARY KEY); WITH RECURSIVE v(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM v WHERE n<10000) INSERT INTO nums SELECT n FROM v;`
    );
    const fill = db.prepare(
      `INSERT INTO games(id,slug,fingerprint,white,black,we,be,year,eco,event,result,speed,plies,source,url,score) SELECT n+$base,'test-'||(n+$base),randomblob(20),'White '||(n%997),'Black '||(n%983),2000+n%800,2050+n%740,1800+n%227,'B'||printf('%02d',n%100),'Event '||(n%121),'1-0','classique',4,'releve','https://example.invalid','1. e4 e5 2. Nf3 Nc6 1-0' FROM nums WHERE n<=$limit`
    );
    for (let base = 0; base < size; base += 10000) {
      db.exec('BEGIN');
      fill.run({ base, limit: Math.min(10000, size - base) });
      db.exec('COMMIT');
    }
    db.exec(
      `INSERT INTO words(rowid,white,black,event,details) SELECT id,white,black,event,year FROM games; INSERT INTO words(words) VALUES('optimize'); CREATE VIRTUAL TABLE temp.vocab USING fts5vocab(main,words,row); INSERT INTO lexicon SELECT term FROM vocab;`
    );
    const insert = db.prepare('INSERT INTO positions SELECT ?,id,? FROM games WHERE id%?=0');
    for (const [fen, ply, div] of [
      [DEFAULT_POSITION, 0, 1],
      [game.fen(), 1, 7],
      [later.fen(), 3, 100001],
    ])
      insert.run(createHash('sha256').update(posKey(fen)).digest().subarray(0, 16), ply, div);
    db.exec('INSERT INTO positions SELECT randomblob(16),id,4 FROM games; ANALYZE;');
  }
  const n = db.prepare('SELECT COUNT(*) n FROM games').get().n,
    positions = db.prepare('SELECT COUNT(*) n FROM positions').get().n;
  console.log(
    JSON.stringify({ synthetic: !!size, games: n, positionEntries: positions, cacheMiB: 16, runs: 40 })
  );
  for (const [kind, params] of Object.entries({
    page: { after: Math.floor(n / 2) },
    player: { player: size ? 'White 127' : 'Carlsen' },
    opening: { eco: 'B30' },
    period: { from: 1890, to: 1899 },
    elo: { min: 2650 },
    position: { fen: game.fen() },
    combined: { player: size ? 'Black 99' : 'Carlsen', result: '1-0', min: 2300, fen: game.fen() },
    sparsePosition: { q: size ? 'White' : 'Gambit', fen: later.fen() },
  })) {
    const q = new URLSearchParams(params).toString(),
      plan = searchQuery(new URLSearchParams(q), db),
      times = [];
    let rows;
    for (let i = 0; i < 41; i++) {
      const at = performance.now();
      rows = lookup(db, 'search', q).rows.length;
      const ms = performance.now() - at;
      if (i) times.push(ms);
    }
    times.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        kind,
        rows,
        p50ms: +times[19].toFixed(2),
        p95ms: +times[37].toFixed(2),
        plan: db
          .prepare('EXPLAIN QUERY PLAN ' + plan.sql)
          .all(...plan.args)
          .map((x) => x.detail),
      })
    );
  }
} finally {
  db.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
}
