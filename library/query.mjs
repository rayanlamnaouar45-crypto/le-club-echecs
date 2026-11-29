import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadFen, posKey } from '../opening-core.mjs';
import { themes, dossiers, eras } from './editorial.mjs';
export const sources = JSON.parse(readFileSync(new URL('./sources.json', import.meta.url), 'utf8'));
export const httpError = (status, message) => Object.assign(Error(message), { status });
export const validSlug = (x) => typeof x === 'string' && /^[A-Za-z0-9-]{3,64}$/.test(x);
const fields =
  'g.slug,g.white,g.black,g.we,g.be,g.date,g.year,g.site,g.event,g.round,g.result,g.opening,g.eco,g.speed,g.plies';
const numeric = (p, key, lo, hi) => {
  const x = p.get(key);
  if (!x) return null;
  if (!/^\d{1,12}$/.test(x) || +x < lo || +x > hi) throw httpError(400, `Valeur incorrecte : ${key}.`);
  return +x;
};
const filter = (p, key, list) => {
  const x = p.get(key);
  if (x && !list.includes(x)) throw httpError(400, `Filtre inconnu : ${key}.`);
  return x;
};
export function searchQuery(p, db) {
  const args = [],
    where = [],
    fts = [];
  let from = 'games g',
    order = 'g.id',
    at = 'NULL';
  const add = (s, ...a) => {
    where.push(s);
    args.push(...a);
  };
  let dictionary;
  const term = (w) => {
    // Broad prefix scans can rebuild a posting list even for rowid=? probes.
    // Substitute exact terms only when we have ALL completions. An ASCII
    // prefix has an unambiguous binary upper bound in the normalized FTS lexicon.
    if (db && /^[a-z0-9]+$/i.test(w)) {
      const lo = w.toLowerCase(),
        hi = lo.slice(0, -1) + String.fromCharCode(lo.charCodeAt(lo.length - 1) + 1);
      const matches = (dictionary ??= db.prepare(
        'SELECT term FROM lexicon WHERE term>=? AND term<? ORDER BY term LIMIT 5'
      )).all(lo, hi);
      if (matches.length && matches.length < 5) {
        const terms = matches.map((m) => '"' + m.term.replaceAll('"', '""') + '"');
        return terms.length === 1 ? terms[0] : '(' + terms.join(' OR ') + ')';
      }
    }
    return `"${w}"*`;
  };
  for (const [key, col] of [
    ['q', ''],
    ['player', 'players'],
    ['event', 'event'],
    ['opening', 'opening'],
  ]) {
    const s = p.get(key)?.trim();
    if (!s) continue;
    const words = s.normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];
    if (s.length > 120 || !words.length || words.length > 12)
      throw httpError(400, 'Utilise entre 1 et 12 mots par champ.');
    const terms = words.map(term).join(' AND ');
    fts.push(
      col === 'players'
        ? `(white : (${terms}) OR black : (${terms}))`
        : col
          ? `${col} : (${terms})`
          : `(${terms})`
    );
  }
  const fen = p.get('fen');
  let hash;
  if (fen) {
    try {
      if (fen.length > 160) throw Error();
      hash = createHash('sha256')
        .update(posKey(loadFen(fen.trim())))
        .digest()
        .subarray(0, 16);
    } catch {
      throw httpError(400, 'Position FEN invalide. Colle les six champs d’une position légale.');
    }
  }
  // Drive the join from the ordered posting list, not from a scan of all games.
  if (fts.length) {
    from = 'words CROSS JOIN games g ON g.id=words.rowid';
    order = 'words.rowid';
    add('words MATCH ?', fts.join(' AND '));
  }
  if (hash) {
    // Endgame positions are usually rare. Bound this probe to 65 index entries:
    // a rare FEN + a very common name must not walk millions of FTS postings.
    const sparse =
      fts.length && db && !db.prepare('SELECT 1 FROM positions WHERE pos=? LIMIT 1 OFFSET 64').get(hash);
    if (sparse) {
      from = 'positions v CROSS JOIN games g ON g.id=v.game CROSS JOIN words ON words.rowid=v.game';
      order = 'v.game';
    } else if (fts.length) {
      from += ' CROSS JOIN positions v ON v.game=g.id';
    } else {
      from = 'positions v CROSS JOIN games g ON g.id=v.game';
      order = 'v.game';
    }
    add('v.pos=?', hash);
    at = 'v.ply';
  }
  const eco = p.get('eco')?.toUpperCase();
  if (eco) {
    if (!/^[A-E]\d{2}$/.test(eco)) throw httpError(400, 'Code ECO attendu : A00 à E99.');
    add('g.eco=?', eco);
  }
  for (const [key, allowed] of [
    ['speed', ['classique', 'rapide', 'blitz', 'bullet', 'armageddon', 'unknown']],
    ['result', ['1-0', '0-1', '1/2-1/2']],
  ]) {
    const x = filter(p, key, allowed);
    if (x === 'unknown') add('g.speed IS NULL');
    else if (x) add(`g.${key}=?`, x);
  }
  const era = filter(p, 'era', Object.keys(eras));
  if (era) add('g.year BETWEEN ? AND ?', ...eras[era]);
  const a = numeric(p, 'from', 1000, 9999),
    b = numeric(p, 'to', 1000, 9999),
    min = numeric(p, 'min', 0, 4000),
    max = numeric(p, 'max', 0, 4000);
  if ((a !== null && b !== null && a > b) || (min !== null && max !== null && min > max))
    throw httpError(400, 'Les bornes du filtre sont inversées.');
  if (a !== null) add('g.year>=?', a);
  if (b !== null) add('g.year<=?', b);
  if (min !== null) add('min(g.we,g.be)>=?', min);
  if (max !== null) add('max(g.we,g.be)<=?', max);
  const list = (ids) => add(`g.slug IN (${ids.map(() => '?').join(',')})`, ...ids);
  const theme = filter(
    p,
    'theme',
    themes.map((t) => t.id)
  );
  if (theme) list(themes.find((t) => t.id === theme).keys);
  const style = filter(p, 'style', ['attaque', 'finale', 'stratégie', 'tactique']);
  if (style) list(Object.keys(dossiers).filter((k) => dossiers[k].style === style));
  if (p.has('ids')) {
    const ids = p.get('ids').split(',');
    if (ids.length > 200 || !ids.every(validSlug)) throw httpError(400, 'Liste de parties invalide.');
    list(ids);
  }
  // A range-only query walks the range index itself, including on deep pages.
  // Keeping id as a tiebreaker avoids OFFSET and a global sort of matching years/ratings.
  let pivot = null,
    tag = '';
  if (
    !hash &&
    !fts.length &&
    !p.has('ids') &&
    !theme &&
    !style &&
    !eco &&
    !p.get('result') &&
    !p.get('speed')
  ) {
    if (min !== null) {
      pivot = 'min(g.we,g.be)';
      tag = 'lo';
    } else if (max !== null) {
      pivot = 'max(g.we,g.be)';
      tag = 'hi';
    } else if (a !== null || b !== null || era) {
      pivot = 'g.year';
      tag = 'y';
    }
  }
  if (p.get('after')) {
    if (pivot) {
      const m = p.get('after').match(/^(lo|hi|y):(\d{1,4}):([1-9]\d{0,11})$/);
      if (!m || m[1] !== tag) throw httpError(400, 'Curseur incompatible avec les filtres.');
      add(`(${pivot},g.id)<(?,?)`, +m[2], +m[3]);
    } else add(`${order}<?`, numeric(p, 'after', 1, 999999999999));
  }
  const size = numeric(p, 'limit', 1, 48) ?? 24;
  return {
    sql: `SELECT ${fields},g.id AS cursor,${pivot ?? 'NULL'} AS pivot,${at} AS atPly FROM ${from} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${pivot ? pivot + ' DESC, ' : ''}${order} DESC LIMIT ?`,
    args: [...args, size + 1],
    size,
    tag,
  };
}
const esc = (s) =>
  String(s)
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replace(/[\r\n]/g, ' ');
// PGN clocks are in seconds. Some broadcasts put prose or minutes+seconds
// shorthand in this tag. Preserve the source text but do not export a false clock.
function exportClock(raw, speed) {
  if (!raw || speed === 'armageddon') return null;
  const compact = raw.replaceAll(' ', '');
  if (speed === 'blitz' && compact === '3+2') return '180+2';
  if (speed === 'rapide' && compact === '15+10') return '900+10';
  const prose = raw.match(/^(\d+)\s*mins?\.?\s*\+\s*(\d+)\s*(?:secs?|s)\.?\s*(?:increment|per move)$/i);
  if (prose) return `${Number(prose[1]) * 60}+${Number(prose[2])}`;
  return /^(?:(?:\d+\/)?\d+(?:\+\d+)?)(?::(?:\d+\/)?\d+(?:\+\d+)?)*$/.test(raw) ? raw : null;
}
export function detail(db, slug) {
  if (!validSlug(slug)) throw httpError(400, 'Référence de partie invalide.');
  const g = db
    .prepare(`SELECT ${fields},g.control,g.source,g.url,g.date_basis,g.score FROM games g WHERE slug=?`)
    .get(slug);
  if (!g) throw httpError(404, 'Partie absente de ce catalogue.');
  const clock = exportClock(g.control, g.speed),
    src = sources[g.source],
    tags = {
      Event: g.event ?? '?',
      Site: g.site ?? '?',
      Date: g.date ?? '????.??.??',
      Round: g.round ?? '?',
      White: g.white,
      Black: g.black,
      Result: g.result,
      WhiteElo: g.we,
      BlackElo: g.be,
      ECO: g.eco,
      Opening: g.opening,
      TimeControl: clock,
      SourceTimeControl: clock !== g.control ? g.control : null,
      TimeClass: g.speed,
      DateSource: g.date_basis,
      Source: g.url,
      SourceCredit: src.name,
      SourceLicense: src.license + ' · ' + src.licenseUrl,
      Adaptation: 'Le Club : métadonnées normalisées ; ligne principale seule',
    };
  const pgn =
    Object.entries(tags)
      .filter(([, v]) => v != null)
      .map(([k, v]) => `[${k} "${esc(v)}"]`)
      .join('\n') +
    '\n\n' +
    g.score;
  const { score, ...row } = g;
  return { ...row, credit: src, pgn };
}
export function lookup(db, op, input) {
  if (op === 'meta')
    return JSON.parse(db.prepare("SELECT value FROM metadata WHERE key='summary'").get().value);
  if (op === 'game') return detail(db, input);
  const q = searchQuery(new URLSearchParams(input), db),
    rows = db.prepare(q.sql).all(...q.args);
  const more = rows.length > q.size;
  if (more) rows.pop();
  const last = rows.at(-1);
  return {
    rows: rows.map(({ cursor, pivot, ...r }) => r),
    next: more ? (q.tag ? `${q.tag}:${last.pivot}:${last.cursor}` : last.cursor) : null,
  };
}
