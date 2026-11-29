import { catalog } from './catalog.mjs';
import { httpError, validSlug } from './query.mjs';
import { blankCabinet, blankStudy, changeCabinet } from './personal.mjs';
const schema = `CREATE TABLE IF NOT EXISTS club_library_cabinets(owner text PRIMARY KEY,rev integer NOT NULL,data jsonb NOT NULL);
  CREATE TABLE IF NOT EXISTS club_library_studies(owner text NOT NULL,game text NOT NULL,rev integer NOT NULL,data jsonb NOT NULL,PRIMARY KEY(owner,game));`;
async function body(req) {
  let bytes = 0;
  const chunks = [];
  for await (const b of req) {
    bytes += b.length;
    if (bytes > 110000) throw httpError(413, 'Carnet trop volumineux.');
    chunks.push(b);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks));
    if (!v || Array.isArray(v) || typeof v !== 'object') throw Error();
    return v;
  } catch {
    throw httpError(400, 'Objet JSON attendu.');
  }
}
const cabinet = async (db, u) =>
  (await db.query('SELECT rev,data FROM club_library_cabinets WHERE owner=$1', [u])).rows[0] ?? {
    rev: 0,
    data: blankCabinet(),
  };
const study = async (db, u, id) =>
  (await db.query('SELECT rev,data FROM club_library_studies WHERE owner=$1 AND game=$2', [u, id]))
    .rows[0] ?? { rev: 0, data: blankStudy() };
export function createLibraryService({ pool, auth, origin, read = catalog }) {
  let init;
  const ensure = () =>
    (init ??= pool.query(schema).catch((e) => {
      init = null;
      throw e;
    }));
  return async (req, res) => {
    const send = (code, data, cache = false) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': cache ? 'public, max-age=120' : 'private, no-store',
      });
      res.end(JSON.stringify(data));
    };
    try {
      const { pathname, searchParams: p } = new URL(req.url, 'http://local'),
        op = pathname.slice('/api/library/'.length);
      if (['meta', 'search', 'game'].includes(op)) {
        if (req.method !== 'GET') throw httpError(405, 'Lecture seule.');
        return send(200, await read(op, op === 'game' ? p.get('id') : p.toString()), !p.has('ids'));
      }
      if (!['me', 'study'].includes(op)) throw httpError(404, 'Ressource inconnue.');
      if (
        req.method === 'POST' &&
        (!origin ||
          req.headers.origin !== new URL(origin).origin ||
          !/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''))
      )
        throw httpError(403, 'Origine ou format refusé.');
      if (!['GET', 'POST'].includes(req.method)) throw httpError(405, 'Méthode non autorisée.');
      const u = await auth(req, false, true);
      if (!u) {
        if (op === 'me' && req.method === 'GET') return send(200, { owner: null });
        throw httpError(401, 'Session expirée. Reconnecte-toi avant d’enregistrer.');
      }
      if (!pool) throw httpError(503, 'Stockage privé indisponible.');
      await ensure();
      if (req.method === 'GET') {
        if (op === 'me') return send(200, { owner: u, ...(await cabinet(pool, u)) });
        if (!validSlug(p.get('id'))) throw httpError(400, 'Partie invalide.');
        return send(200, { owner: u, ...(await study(pool, u, p.get('id'))) });
      }
      const x = await body(req);
      if (x.owner !== u) throw httpError(409, 'Le compte actif a changé. Recharge la page.');
      if (!Number.isSafeInteger(x.rev) || x.rev < 0) throw httpError(400, 'Révision manquante.');
      let clean;
      if (op === 'study') clean = await read('validateStudy', { data: x.data, game: x.game });
      else if (x.action === 'file' && x.on === true) await read('game', x.game);
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['library:' + u]);
        const prev = op === 'me' ? await cabinet(c, u) : await study(c, u, x.game);
        if (prev.rev !== x.rev)
          throw httpError(409, 'Ce carnet a changé. Recharge la page avant de modifier.');
        const rev = prev.rev + 1,
          data = op === 'me' ? changeCabinet(prev.data, x) : clean;
        if (op === 'me')
          await c.query(
            'INSERT INTO club_library_cabinets(owner,rev,data) VALUES($1,$2,$3) ON CONFLICT(owner) DO UPDATE SET rev=excluded.rev,data=excluded.data',
            [u, rev, JSON.stringify(data)]
          );
        else {
          if (
            !prev.rev &&
            (await c.query('SELECT count(*)::int n FROM club_library_studies WHERE owner=$1', [u]))
              .rows[0].n >= 500
          )
            throw httpError(409, 'Limite de 500 fiches personnelles.');
          await c.query(
            'INSERT INTO club_library_studies(owner,game,rev,data) VALUES($1,$2,$3,$4) ON CONFLICT(owner,game) DO UPDATE SET rev=excluded.rev,data=excluded.data',
            [u, x.game, rev, JSON.stringify(data)]
          );
        }
        await c.query('COMMIT');
        return send(200, { owner: u, rev, data });
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    } catch (e) {
      if (!e.status) console.error('Bibliothèque :', e.code ?? e.name, e.message);
      return send(e.status ?? 503, {
        error: e.status ? e.message : 'Bibliothèque momentanément indisponible.',
      });
    }
  };
}
