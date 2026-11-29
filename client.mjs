// The catalogue and public collections do not need to load the chess engine or the notebook.
export async function api(path, body) {
  const [op, query] = path.split('?'),
    publicRead = !body && ['meta', 'search', 'game'].includes(op);
  const r = await fetch('/api/library/' + path, {
    credentials: publicRead ? 'omit' : 'same-origin',
    cache: publicRead && !new URLSearchParams(query).has('ids') ? 'default' : 'no-store',
    signal: AbortSignal.timeout(14000),
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const d = await r.json();
  if (!r.ok) throw Error(d.error ?? 'Lecture impossible.');
  return d;
}
export const $ = (s) => document.querySelector(s);
export const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
export function link(label, params, cls, hash = '') {
  const a = el('a', label, cls);
  a.href = '/bibliotheque?' + new URLSearchParams(params) + hash;
  return a;
}
export function button(label, fn, cls) {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = () => task(fn);
  return b;
}
export const fmt = (n) => Number(n).toLocaleString('fr-FR');
const eastern = new Set([
  'Ju',
  'Tan',
  'Ding',
  'Lei',
  'Wei',
  'Wang',
  'Zhu',
  'Hou',
  'Zhao',
  'Li',
  'Xu',
  'Shen',
  'Lu',
]);
export function player(s) {
  const [last, rest] = s.split(', ');
  return rest ? (eastern.has(last) ? last + ' ' + rest : rest + ' ' + last) : s;
}
export const dateLabel = (s) =>
  !s
    ? 'Non renseignée'
    : s.endsWith('.??.??')
      ? s.slice(0, 4)
      : new Intl.DateTimeFormat('fr-FR', {
          ...(s.endsWith('??') ? {} : { day: 'numeric' }),
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(s.replaceAll('.', '-').replace('??', '01') + 'T12:00:00Z'));
export function status(text, bad = false) {
  const r = $('#lib-message');
  r.textContent = text;
  r.classList.toggle('problem', bad);
  r.hidden = !text;
}
export async function task(fn) {
  try {
    await fn();
  } catch (e) {
    status(e.message || 'Action impossible. Réessaie.', true);
  }
}
const local = (k, f) => {
  const s = localStorage.getItem(k);
  return s ? JSON.parse(s) : { rev: 0, data: f() };
};
const guest = 'club-library:guest:v1';
export class Cabinet {
  async load() {
    const m = await api('me');
    this.owner = m.owner;
    this.helpers = await import('./personal.mjs');
    this.main = this.owner ? m : local(guest, this.helpers.blankCabinet);
    // A restored tab must not continue showing another member's notebook.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload();
    });
    let checking = false;
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden || checking) return;
      checking = true;
      try {
        if ((await api('me')).owner !== this.owner) location.reload();
      } catch {
        if (this.owner) location.reload();
      } finally {
        checking = false;
      }
    });
    return this;
  }
  async loadStudy(id) {
    const m = this.owner
      ? await api('study?id=' + encodeURIComponent(id))
      : local(guest + ':' + id, this.helpers.blankStudy);
    if (this.owner && m.owner !== this.owner) throw Error('Le compte actif a changé.');
    this.study = m;
  }
  async save(channel, action, record) {
    if (this.busy) throw Error('Un enregistrement est déjà en cours.');
    this.busy = true;
    try {
      const main = channel === 'me',
        prev = main ? this.main : this.study;
      let out;
      if (this.owner) out = await api(channel, { ...action, rev: prev.rev, owner: this.owner });
      else {
        if ((await api('me')).owner)
          throw Error('Un compte vient d’être connecté. Recharge la page avant d’enregistrer.');
        const key = guest + (main ? '' : ':' + record.slug);
        const { blankCabinet, blankStudy, changeCabinet, validateStudy } = this.helpers;
        if (local(key, main ? blankCabinet : blankStudy).rev !== prev.rev)
          throw Error('Le carnet local a changé dans un autre onglet. Recharge la page.');
        const data = main ? changeCabinet(prev.data, action) : validateStudy(action.data, record);
        out = { rev: prev.rev + 1, data };
        try {
          localStorage.setItem(key, JSON.stringify(out));
        } catch {
          throw Error('Stockage local indisponible ou plein. Rien n’a été enregistré.');
        }
      }
      if (main) this.main = out;
      else this.study = out;
      return out.data;
    } finally {
      this.busy = false;
    }
  }
}
