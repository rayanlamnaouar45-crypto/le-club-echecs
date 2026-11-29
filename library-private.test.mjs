import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import pg from 'pg';
import { blankCabinet, blankStudy, changeCabinet, validateStudy } from '../library/personal.mjs';
import { createLibraryService } from '../library/service.mjs';
const slug = 'pawn-67024c05';
const fixture = { pgn: '1. e4 e5 2. Nf3 *', plies: 3 };

test('collections privées : réservée, idempotence, référence stable et limites', () => {
  let c = blankCabinet();
  const add = { action: 'file', on: true, game: slug, shelf: 'favoris' };
  c = changeCabinet(changeCabinet(c, add), add);
  assert.deepEqual(c.shelves[0].games, [slug]);
  c = changeCabinet(c, { action: 'create', shelf: 'mes-finales', name: 'Finales' });
  c = changeCabinet(c, { ...add, shelf: 'mes-finales' });
  const rm = changeCabinet(c, { action: 'delete', shelf: 'mes-finales' });
  assert.equal(rm.shelves.length, 1);
  assert.equal(c.shelves.length, 2);
  assert.throws(() => changeCabinet(c, { action: 'delete', shelf: 'favoris' }));
  assert.throws(() => changeCabinet(c, { action: 'completed', on: true, game: 'absente' }));
  assert.deepEqual(changeCabinet(c, { action: 'completed', on: true, game: slug }).done, [slug]);
  assert.throws(() =>
    changeCabinet({ ...c, shelves: [{ id: 'favoris', games: Array(200).fill('a') }] }, add)
  );
});
test('annotations et variantes : légalité depuis le bon demi-coup, bornes, suppression', () => {
  assert.deepEqual(
    validateStudy(
      { notes: { 0: '  idée ', 2: '' }, lines: [{ ply: 1, moves: ['c7c5', 'g1f3'] }] },
      fixture
    ),
    { notes: { 0: 'idée' }, lines: [{ ply: 1, moves: ['c7c5', 'g1f3'] }] }
  );
  for (const v of [
    { notes: { 4: 'non' }, lines: [] },
    { notes: {}, lines: [{ ply: 0, moves: ['c7c5'] }] },
    { notes: {}, lines: [{ ply: -1, moves: ['e2e4'] }] },
    { notes: { 0: 'a'.repeat(1001) }, lines: [] },
  ])
    assert.throws(() => validateStudy(v, fixture), { status: 400 });
});
async function server(t, { pool = null, auth = async () => null, read = () => fixture } = {}) {
  let handler;
  const srv = createServer((req, res) => handler(req, res));
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => new Promise((ok) => srv.close(ok)));
  const origin = 'http://127.0.0.1:' + srv.address().port;
  handler = createLibraryService({ pool, auth, origin, read });
  return (route, owner, x, overrides = {}) =>
    fetch(origin + '/api/library/' + route, {
      headers: { origin, 'content-type': 'application/json', 'x-test-owner': owner ?? '', ...overrides },
      ...(x ? { method: 'POST', body: JSON.stringify(x) } : {}),
    });
}
test('frontière des routes : données publiques, pas de données privées sans session, écritures même origine', async (t) => {
  const req = await server(t);
  assert.deepEqual(await (await req('me')).json(), { owner: null });
  assert.equal((await req('study?id=' + slug)).status, 401);
  assert.equal((await req('me', null, {})).status, 401);
  assert.equal((await req('me', null, {}, { origin: 'https://autre.invalid' })).status, 403);
  assert.equal((await req('me', null, {}, { 'content-type': 'text/plain' })).status, 403);
  assert.equal((await req('other')).status, 404);
  assert.equal((await req('game', null, {})).status, 405);
});
// An opt-in disposable PostgreSQL database, NEVER the application's DATABASE_URL.
test(
  'PostgreSQL : isolation de deux comptes, concurrence, carnet multi-appareil, session modifiée',
  { skip: !process.env.LIBRARY_TEST_DATABASE_URL },
  async (t) => {
    const pool = new pg.Pool({ connectionString: process.env.LIBRARY_TEST_DATABASE_URL, max: 3 });
    t.after(() => pool.end());
    const prefix = 'library-test-' + crypto.randomUUID(),
      A = prefix + '-a',
      B = prefix + '-b';
    const req = await server(t, {
      pool,
      auth: async (r) => r.headers['x-test-owner'] || null,
      read: async (op, x) => {
        if (op === 'validateStudy') return validateStudy(x.data, fixture);
        if (op === 'game' && x !== slug) throw Object.assign(Error('absente'), { status: 404 });
        return fixture;
      },
    });
    const action = { owner: A, rev: 0, action: 'file', game: slug, shelf: 'favoris', on: true };
    const a = await req('me', A);
    assert.deepEqual(await a.json(), { owner: A, rev: 0, data: blankCabinet() });
    assert.match(a.headers.get('cache-control'), /private/);
    try {
      assert.equal((await req('me', A, { ...action, game: 'introuvable' })).status, 404);
      assert.equal((await req('me', B, action)).status, 409);
      const race = await Promise.all([req('me', A, action), req('me', A, action)]);
      assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
      assert.deepEqual((await (await req('me', B)).json()).data, blankCabinet());
      assert.deepEqual((await (await req('me', A)).json()).data.shelves[0].games, [slug]);
      const study = {
        owner: A,
        rev: 0,
        game: slug,
        data: { notes: { 1: 'Ne pas précipiter la prise.' }, lines: [{ ply: 1, moves: ['c7c5'] }] },
      };
      assert.equal((await req('study', A, study)).status, 200);
      assert.deepEqual((await (await req('study?id=' + slug, A)).json()).data, study.data);
      assert.deepEqual((await (await req('study?id=' + slug, B)).json()).data, blankStudy());
      assert.equal(
        (
          await req('study', A, {
            ...study,
            rev: 1,
            data: { notes: {}, lines: [{ ply: 1, moves: ['a2a3'] }] },
          })
        ).status,
        400
      );
      assert.equal((await req('study', A, study)).status, 409);
      assert.equal((await req('study', null, study)).status, 401);
    } finally {
      await pool.query('DELETE FROM club_library_studies WHERE owner=$1', [A]);
      await pool.query('DELETE FROM club_library_cabinets WHERE owner=$1', [A]);
    }
  }
);
