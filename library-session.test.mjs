// Opt-in HTTP integration: REAL Club registration/login cookies + the read-only catalogue worker.
// Uses its own PostgreSQL schema. Do not set LIBRARY_TEST_DATABASE_URL to a production database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createLibraryService } from '../library/service.mjs';

test(
  'session du Club : le même compte retrouve sa fiche après reconnexion, pas un autre compte',
  { skip: !process.env.LIBRARY_TEST_DATABASE_URL },
  async () => {
    const admin = new pg.Client({ connectionString: process.env.LIBRARY_TEST_DATABASE_URL });
    await admin.connect();
    const schema = 'libsession_' + randomUUID().replaceAll('-', '');
    const endpoint = new URL(process.env.LIBRARY_TEST_DATABASE_URL);
    endpoint.searchParams.set('options', '-csearch_path=' + schema);
    let server, appPool;
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      let route;
      server = createServer((req, res) => route(req, res));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const origin = 'http://127.0.0.1:' + server.address().port;
      // node --test runs this file in a separate process. Never import application accounts before this point.
      process.env.DATABASE_URL = endpoint.href;
      process.env.PUBLIC_URL = origin;
      delete process.env.ACCOUNTS_FILE;
      const { pool, accounts, ratedUser } = await import('../accounts.mjs');
      appPool = pool;
      const library = createLibraryService({ pool, auth: ratedUser, origin });
      route = (req, res) =>
        req.url.startsWith('/api/user/')
          ? accounts(req, res, new URL(req.url, origin).pathname)
          : library(req, res);
      const send = (path, cookie, body) =>
        fetch(origin + path, {
          headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
          ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
        });
      const creds = (n) => ({
        name: 'Lecteur ' + n,
        email: `${n}@example.invalid`,
        password: 'Lecture-' + schema,
      });
      const session = async (op, n) => {
        const r = await send('/api/user/' + op, null, creds(n));
        assert.equal(r.status, 200);
        const cookie = r.headers.get('set-cookie').split(';')[0],
          { user } = await r.json();
        return { cookie, owner: user.id };
      };
      const a = await session('register', 'a'),
        b = await session('register', 'b');
      const game = 'new-york-1924';
      const data = {
        notes: { 0: 'Suivre le roi en finale.' },
        lines: [{ ply: 0, moves: ['e2e4', 'c7c5'] }],
      };
      const file = await send('/api/library/me', a.cookie, {
        owner: a.owner,
        rev: 0,
        action: 'file',
        shelf: 'favoris',
        on: true,
        game,
      });
      assert.equal(file.status, 200);
      assert.equal(
        (await send('/api/library/study', a.cookie, { owner: a.owner, rev: 0, game, data })).status,
        200
      );
      const study = async (s) => (await send('/api/library/study?id=' + game, s.cookie)).json();
      assert.deepEqual((await study(b)).data, { notes: {}, lines: [] });
      assert.equal(
        (await send('/api/library/study', b.cookie, { owner: a.owner, rev: 1, game, data })).status,
        409
      );
      assert.equal((await send('/api/user/logout', a.cookie, {})).status, 200);
      assert.equal((await send('/api/library/study?id=' + game, a.cookie)).status, 401);
      const again = await session('login', 'a');
      assert.equal(again.owner, a.owner);
      assert.deepEqual((await study(again)).data, data);
      assert.deepEqual(
        (await (await send('/api/library/me', again.cookie)).json()).data.shelves[0].games,
        [game]
      );
    } finally {
      if (server) await new Promise((resolve) => server.close(resolve));
      if (appPool) await appPool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  }
);
