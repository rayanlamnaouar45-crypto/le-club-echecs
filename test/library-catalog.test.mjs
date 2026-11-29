import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { Chess, DEFAULT_POSITION } from '../chess.js';
import { catalogPath } from '../tools/prepare-library.mjs';
import { lookup, searchQuery, detail } from '../library/query.mjs';
import { dossiers, themes, guides } from '../library/editorial.mjs';
import { lessonText } from '../library/lesson.mjs';
const db = new DatabaseSync(await catalogPath(), { readOnly: true });
const search = (params) => lookup(db, 'search', new URLSearchParams(params).toString());
const plan = (params) => {
  const q = searchQuery(new URLSearchParams(params), db);
  return db
    .prepare('EXPLAIN QUERY PLAN ' + q.sql)
    .all(...q.args)
    .map((x) => x.detail)
    .join('\n');
};

test('fonds réel, bornes, quatre provenances et feuilles complètes', () => {
  const summary = lookup(db, 'meta');
  assert.equal(summary.total, db.prepare('select count(*) n from games').get().n);
  assert.ok(summary.total > 10000);
  assert.deepEqual([summary.first, summary.last], [1610, 2026]);
  assert.equal(
    Object.values(summary.sources).reduce((a, b) => a + b, 0),
    summary.total
  );
  const immortal = detail(db, 'pawn-f72b8151');
  assert.equal(immortal.we, null);
  assert.equal(immortal.date, '1851.06.??');
  assert.match(immortal.pgn, /23\. Be7# 1-0$/);
  assert.match(immortal.pgn, /\[SourceLicense "Unlicense/);
  const classical = detail(db, 'londres-2000');
  assert.equal(classical.we, 2849);
  assert.equal(classical.result, '1/2-1/2');
  const blitz = detail(
    db,
    db.prepare("select slug from games where control='3+2' and speed='blitz' limit 1").get().slug
  );
  assert.match(blitz.pgn, /\[TimeControl "180\+2"\]/);
  assert.match(blitz.pgn, /\[SourceTimeControl "3\+2"\]/);
  const pro = detail(db, 'live-40nNyfSM');
  assert.ok(pro.we > 2400 && pro.be > 2400);
  assert.match(pro.url, /^https:\/\/lichess.org\/broadcast\//);
  assert.match(pro.pgn, /CC BY-SA 4.0/);
  assert.doesNotMatch(pro.pgn, /\[%eval|\[%clk|\{.*?\}/);
  assert.equal(pro.plies, 173);
});
test('collections et parcours sans lien mort ; points de départ et commentaires sur des demi-coups existants', () => {
  assert.equal(themes.length, 6);
  for (const id of new Set([
    ...Object.keys(dossiers),
    ...themes.flatMap((x) => x.keys),
    ...guides.flatMap((x) => x.steps.map(([k]) => k)),
  ])) {
    const r = detail(db, id),
      g = new Chess();
    g.loadPgn(r.pgn, { strict: true });
    assert.equal(g.history().length, r.plies, id);
    assert.ok(dossiers[id].start < r.plies, id);
    for (const k of Object.keys(dossiers[id].notes ?? {})) assert.ok(+k >= 0 && +k <= r.plies);
  }
  for (const t of themes)
    assert.deepEqual(
      search({ theme: t.id })
        .rows.map((g) => g.slug)
        .sort(),
      [...t.keys].sort()
    );
});
test('filtres combinés, accents, alias, couleur, métadonnées et styles manquants', () => {
  const r = search({
    player: 'Bobby Fischer',
    from: 1950,
    to: 1965,
    opening: 'sicilienne',
    result: '1-0',
    eco: 'B76',
  });
  assert.ok(r.rows.some((x) => x.slug === 'cc0-6c769debe5415766004b'));
  assert.ok(
    search({
      player: 'magnus carl',
      era: 'contemporains',
      speed: 'classique',
      min: 2700,
      event: 'Norway',
      result: '1-0',
    }).rows.length > 0
  );
  assert.equal(search({ player: 'Magnus Nakamura' }).rows.length, 0);
  assert.ok(
    search({ player: 'Fischer', style: 'stratégie' }).rows.some((g) => g.slug === 'reykjavik-1972')
  );
  assert.equal(search({ min: 1000, player: 'Morphy', to: 1890 }).rows.length, 0);
  assert.ok(search({ q: 'reykjavik' }).rows.some((g) => g.slug === 'reykjavik-1972'));
  for (const q of [
    { era: 'xx' },
    { from: 1990, to: 1900 },
    { after: '-1' },
    { limit: 1000 },
    { eco: 'X00' },
    { fen: 'invalid' },
    { min: 3000, max: 10 },
    { theme: 'toString' },
    { player: '"***"' },
  ])
    assert.throws(() => search(q), { status: 400 });
});
test('FEN : finale après 40 demi-coups, compteurs ignorés, trait et roque distingués', () => {
  const r = detail(db, 'new-york-1924'),
    g = new Chess();
  g.loadPgn(r.pgn);
  const fen = g.fen().replace(/ \d+ \d+$/, ' 0 300');
  const rows = search({ fen, player: 'Capablanca' }).rows;
  assert.equal(rows.find((v) => v.slug === r.slug)?.atPly, r.plies);
  assert.equal(search({ fen: fen.replace(' b ', ' w '), ids: r.slug }).rows.length, 0);
  assert.equal(search({ fen: DEFAULT_POSITION.replace('KQkq', '-'), ids: r.slug }).rows.length, 0);
  const ep = '8/6k1/6p1/P2R1p2/6Pp/5P1P/7K/r7 b - g3 0 48';
  assert.equal(search({ fen: ep, ids: 'live-Hs174UEX' }).rows[0].atPly, 95);
  assert.equal(search({ fen: ep.replace(' g3 ', ' - '), ids: 'live-Hs174UEX' }).rows.length, 0);
  assert.match(plan({ fen }), /SEARCH v USING PRIMARY KEY/);
  assert.match(plan({ fen, player: 'Capablanca' }), /^SEARCH v USING PRIMARY KEY/);
  assert.doesNotMatch(plan({ fen }), /TEMP B-TREE/);
});
test('pagination par clef, sans doublons, y compris sur les index de plage', () => {
  for (const params of [
    {},
    { player: 'Morphy' },
    { from: 1890, to: 1899 },
    { min: 2500 },
    { max: 2800 },
    { fen: DEFAULT_POSITION },
  ]) {
    const first = search({ ...params, limit: 5 }),
      second = search({ ...params, after: first.next, limit: 5 });
    assert.equal(first.rows.length, 5);
    assert.equal(second.rows.length, 5);
    assert.equal(new Set([...first.rows, ...second.rows].map((g) => g.slug)).size, 10);
    assert.ok(first.rows.every((g) => !Object.hasOwn(g, 'pgn') && !Object.hasOwn(g, 'score')));
  }
  assert.match(plan({ player: 'Morphy' }), /VIRTUAL TABLE INDEX/);
  assert.match(plan({ min: 2600 }), /game_elo/);
  assert.match(plan({ from: 1897, to: 1899 }), /game_year/);
  assert.doesNotMatch(plan({ from: 1897, to: 1899 }), /TEMP B-TREE/);
});
test('étude : jugement du moteur, pas identité avec le coup historique ; profondeurs compatibles', () => {
  const g = new Chess(),
    best = { type: 'cp', n: 18, depth: 10, line: ['e2e4', 'e7e5'] },
    alt = { type: 'cp', n: 11, depth: 10, line: ['d2d4', 'd7d5'] };
  const r = lessonText(g, best, alt, 'd2d4', 'Débutant');
  assert.match(r.verdict, /alternative proche/);
  assert.equal(r.compared, true);
  assert.match(r.line.san, /e4/);
  assert.match(lessonText(g, best, { ...alt, depth: 8 }, 'd2d4', 'Avancé').verdict, /insuffisante/);
  assert.match(lessonText(g, best, best, 'e2e4', 'Avancé').verdict, /premier choix/);
  assert.notDeepEqual(lessonText(g, best, alt, 'd2d4', 'Avancé').reading.coach, r.reading.coach);
});

test('le lexique optimisé conserve la sémantique des préfixes FTS5', () => {
  for (const p of [
    { q: 'fi' },
    { player: 'Paul Mor' },
    { player: 'magnus carl' },
    { q: 'Sicilienne 2025' },
    { opening: 'française' },
    { q: 'opéra' },
    { player: 'ju wen' },
    { event: 'champion', min: 2000 },
    { q: 'AbsentDuLexique' },
  ]) {
    const rows = (q) =>
      db
        .prepare(q.sql)
        .all(...q.args)
        .map((g) => g.slug);
    assert.deepEqual(
      rows(searchQuery(new URLSearchParams(p), db)),
      rows(searchQuery(new URLSearchParams(p))),
      JSON.stringify(p)
    );
  }
});
