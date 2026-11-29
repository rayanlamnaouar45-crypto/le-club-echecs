import { api, $, el, link, button, fmt, player, status, task, Cabinet } from './client.mjs';
import { icon, piece } from './icons.mjs';
import { themes, guides, dossiers, featured } from './editorial.mjs';
const p = new URLSearchParams(location.search),
  id = p.get('game');
const requested = p.get('theme') ? 'collections' : p.get('guide') ? 'parcours' : p.get('tab');
const tab = ['collections', 'parcours', 'carnet'].includes(requested) ? requested : 'catalogue';
for (const n of document.querySelectorAll('[data-icon]')) n.replaceWith(icon(n.dataset.icon));
for (const a of document.querySelectorAll('[data-tab]'))
  if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
const num = (i) => String(i).padStart(2, '0');
const title = (small, large) => {
  const box = el('div', null, 'lib-section-head'),
    inner = el('div'),
    tag = el('p', null, 'lib-overline');
  tag.append(el('i'), small);
  inner.append(tag, el('h2', large));
  box.append(inner);
  return box;
};
const names = [
  ['Anderssen', 'Kieseritzky'],
  ['Capablanca', 'Tartakower'],
  ['Fischer', 'Spassky'],
];
function cover({ to, label, heading, sub, foot, tone, mark }) {
  const a = link('', to, 'cover ' + tone),
    art = el('span', null, 'piece-print');
  art.setAttribute('aria-hidden', 'true');
  art.append(piece(mark));
  const text = el('div');
  text.append(el('span', label, 'vol'), el('strong', heading), el('small', sub));
  const bottom = el('span', null, 'cover-bottom');
  bottom.append(foot, icon('arrow'));
  a.append(art, text, bottom);
  return a;
}
function table(rows, extra) {
  const table = el('table', null, 'archive-table'),
    head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const [label, cls] of [
    ['Année', 'yr'],
    ['Blancs / Noirs', 'duel'],
    ['Compétition', 'ev'],
    ['Ouverture', 'op'],
    ['Résultat', 'res'],
  ]) {
    const h = el('th', label, cls);
    h.scope = 'col';
    head.append(h);
  }
  for (const g of rows) {
    const tr = body.insertRow();
    tr.insertCell().textContent = g.year ?? 'Inconnue';
    const duel = tr.insertCell(),
      a = link('', { game: g.slug, ...(g.atPly != null ? { ply: g.atPly } : {}) });
    a.append(player(g.white), el('small', 'contre ' + player(g.black)));
    duel.append(a);
    if (g.atPly != null) duel.append(el('small', 'Position trouvée · demi-coup ' + g.atPly));
    const ev = tr.insertCell();
    ev.textContent = g.event ?? 'Non renseignée';
    ev.append(el('small', g.site ?? 'Lieu non renseigné'));
    const op = tr.insertCell();
    if (g.eco) op.append(el('small', g.eco + ' · '));
    op.append(g.opening ?? 'Non renseignée');
    const res = tr.insertCell();
    res.append(el('span', g.result === '1/2-1/2' ? '½–½' : g.result, 'result-seal'));
    extra?.(g, res);
  }
  return table;
}
async function catalogView() {
  const form = $('#lib-search'),
    filters = $('#advanced'),
    toggle = $('#more-filters'),
    params = new URLSearchParams();
  for (const input of form.elements)
    if (input.name && p.get(input.name)) {
      input.value = p.get(input.name);
      params.set(input.name, input.value);
    }
  const setFilters = (open) => {
    filters.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  setFilters([...params.keys()].some((k) => k !== 'q'));
  toggle.onclick = () => setFilters(filters.hidden);
  form.onsubmit = (e) => {
    e.preventDefault();
    const q = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (v.trim()) q.set(k, v.trim());
    location.assign('/bibliotheque' + (q.size ? '?' + q : ''));
  };
  $('#reset-search').hidden = !params.size;
  $('#spotlight').hidden = !!params.size;
  if (!params.size) {
    $('#featured-cards').append(
      ...featured.map((slug, i) => {
        const g = dossiers[slug];
        return cover({
          to: { game: slug },
          label: 'Fiche N° ' + num(i + 1),
          heading: g.title,
          sub: names[i].join(' — '),
          foot: g.place + ' · ' + g.year,
          tone: ['forest', 'rust', 'blue'][i],
          mark: ['wN', 'wR', 'wB'][i],
        });
      })
    );
  } else $('#results-title').textContent = 'Résultats de recherche';
  let next = null,
    pageIndex = 0;
  const cursors = [null],
    more = $('#load-more'),
    back = $('#page-back');
  async function page(index) {
    more.disabled = back.disabled = true;
    try {
      const cursor = cursors[index];
      if (cursor) params.set('after', cursor);
      else params.delete('after');
      const data = await api('search?' + params),
        rows = data.rows;
      next = data.next;
      pageIndex = index;
      $('#results-label').textContent = rows.length
        ? `Page ${index + 1} · ${fmt(rows.length)} notice${rows.length === 1 ? '' : 's'} affichée${rows.length === 1 ? '' : 's'}.`
        : '0 notice affichée.';
      $('#result-rows').replaceChildren(
        rows.length
          ? table(rows)
          : el(
              'p',
              'Aucune partie ne correspond à ces critères. Essaie un nom de famille seul, ou élargis la période.',
              'empty'
            )
      );
      more.hidden = !next;
      back.hidden = index === 0;
    } catch (e) {
      $('#results-label').textContent = 'Recherche interrompue.';
      throw e;
    } finally {
      more.disabled = back.disabled = false;
    }
  }
  more.onclick = () =>
    task(async () => {
      cursors[pageIndex + 1] = next;
      await page(pageIndex + 1);
      $('#results').scrollIntoView();
    });
  back.onclick = () =>
    task(async () => {
      await page(pageIndex - 1);
      $('#results').scrollIntoView();
    });
  await page(0);
}
async function collectionView(box) {
  const theme = themes.find((t) => t.id === p.get('theme'));
  if (p.has('theme') && !theme) throw Error('Collection inconnue.');
  if (!theme) {
    box.append(
      title('Rayonnages thématiques', 'Les collections'),
      el(
        'p',
        'Six portes d’entrée dans le fonds. Chaque sélection privilégie une idée à observer sur l’échiquier.',
        'shelf-intro'
      )
    );
    const grid = el('div', null, 'theme-grid');
    themes.forEach((t, i) =>
      grid.append(
        cover({
          to: { theme: t.id },
          label: 'Collection N° ' + num(i + 1),
          heading: t.name,
          sub: t.keys.length + ' parties présentées',
          foot: 'Ouvrir la collection',
          tone: t.tone,
          mark: ['wK', 'wP', 'wN', 'wQ', 'wB', 'wR'][i],
        })
      )
    );
    box.append(grid);
    return;
  }
  box.append(
    link('← Toutes les collections', { tab: 'collections' }, 'sub-link'),
    title('Collection thématique', theme.name),
    el('p', theme.desc, 'shelf-intro')
  );
  const data = await api('search?' + new URLSearchParams({ theme: theme.id }));
  const grid = el('div', null, 'guide-grid');
  for (const key of theme.keys) {
    const g = data.rows.find((r) => r.slug === key);
    if (!g) continue;
    const d = dossiers[key],
      a = link('', { game: key }, 'guide-card ' + theme.tone);
    a.append(
      el('small', `${g.year} · ${player(g.white)} / ${player(g.black)}`),
      el('strong', d.title),
      el('p', d.intro),
      el('span', 'Consulter la fiche →', 'sub-link')
    );
    grid.append(a);
  }
  box.append(grid);
}
async function guideView(box, cab) {
  const selected = guides.find((g) => g.id === p.get('guide')),
    done = cab?.main?.data.done ?? [];
  if (p.has('guide') && !selected) throw Error('Parcours inconnu.');
  if (!selected) {
    box.append(
      title('École des maîtres', 'Parcours guidés'),
      el(
        'p',
        'Trois parties par maître, du premier motif à un plan plus difficile. Rejoue une étape, puis essaie-la à l’aveugle.',
        'shelf-intro'
      )
    );
    const grid = el('div', null, 'guide-grid');
    for (const [i, g] of guides.entries()) {
      const a = link('', { guide: g.id }, 'guide-card ' + g.tone);
      a.append(
        el('small', 'PARCOURS ' + num(i + 1) + '  /  ' + g.years),
        el('strong', g.name),
        el('b', g.focus),
        el('p', g.intro),
        el(
          'small',
          `${g.steps.filter(([id]) => done.includes(id)).length} / ${g.steps.length} étapes étudiées →`
        )
      );
      grid.append(a);
    }
    box.append(grid);
    return;
  }
  box.append(
    link('← Tous les parcours', { tab: 'parcours' }, 'sub-link'),
    title(selected.name, selected.focus),
    el('p', selected.intro, 'shelf-intro')
  );
  const portrait = el('a', 'Lire le portrait de ' + selected.name + ' →', 'sub-link');
  portrait.href = '/joueurs?maitre=' + selected.id;
  box.append(portrait);
  const ol = el('ol', null, 'step-list');
  selected.steps.forEach(([slug, focus], i) => {
    const d = dossiers[slug],
      li = el('li'),
      labels = el('div');
    labels.append(
      el(
        'small',
        ['Observer', 'Appliquer', 'Approfondir'][i] + (done.includes(slug) ? ' · étudiée ✓' : '')
      ),
      el('strong', focus),
      el('span', d.title)
    );
    li.append(
      labels,
      link(
        'Étudier cette position →',
        { game: slug, guide: selected.id, study: '1', ply: d.start },
        'lib-btn light'
      )
    );
    ol.append(li);
  });
  box.append(ol);
}
async function cabinetView(box, cab) {
  let active = cab.main.data.shelves.find((s) => s.id === p.get('shelf'))?.id ?? 'favoris',
    version = 0;
  function formLabel(labelText, submit, fn, value = '') {
    const form = el('form', null, 'lib-actions'),
      label = el('label', labelText, 'field'),
      input = el('input');
    input.maxLength = 60;
    input.required = true;
    input.value = value;
    input.placeholder = 'Ex. Mes finales de tours';
    label.append(input);
    const b = el('button', submit, 'lib-btn light');
    form.append(label, b);
    form.onsubmit = (e) => {
      e.preventDefault();
      void task(async () => {
        b.disabled = true;
        try {
          await fn(input.value);
        } finally {
          b.disabled = false;
        }
      });
    };
    return form;
  }
  async function render() {
    const rev = ++version,
      c = cab.main.data,
      s = c.shelves.find((s) => s.id === active) ?? c.shelves[0];
    box.replaceChildren(
      title('Bibliothèque personnelle', 'Mon carnet'),
      el(
        'p',
        cab.owner
          ? 'Tes collections, annotations et variantes sont privées et synchronisées avec ton compte Le Club.'
          : 'Carnet invité : les collections et les notes restent sur ce navigateur. Connecte-toi pour utiliser un carnet de compte distinct.',
        'shelf-intro'
      )
    );
    const grid = el('div', null, 'shelf-grid'),
      menu = el('div', null, 'shelf-menu'),
      pane = el('div', null, 'shelf-card');
    for (const v of c.shelves) {
      const b = button(
        v.name,
        () => {
          active = v.id;
          return render();
        },
        'lib-btn light'
      );
      b.setAttribute('aria-pressed', String(v.id === s.id));
      b.append(el('small', String(v.games.length)));
      menu.append(b);
    }
    grid.append(menu, pane);
    box.append(grid);
    pane.append(
      el('h3', s.name),
      el('p', `${s.games.length} partie(s) classée(s) dans cette collection.`, 'small-print')
    );
    const list = el('div');
    pane.append(list);
    if (!s.games.length)
      list.append(
        el(
          'p',
          'Cette étagère est vide. Ouvre une fiche du catalogue, puis choisis « Enregistrer dans une collection ».',
          'empty'
        ),
        link('Parcourir le catalogue →', {}, 'sub-link')
      );
    if (s.id !== 'favoris') {
      const manage = el('details', null, 'lib-panel');
      manage.append(
        el('summary', 'Gérer cette collection'),
        formLabel(
          'Nouveau nom',
          'Renommer',
          async (n) => {
            await cab.save('me', { action: 'rename', shelf: s.id, name: n });
            await render();
          },
          s.name
        ),
        button(
          'Supprimer la collection',
          async () => {
            if (
              !confirm(
                'Supprimer cette collection ? Les fiches publiques et tes notes ne sont pas supprimées.'
              )
            )
              return;
            await cab.save('me', { action: 'delete', shelf: s.id });
            active = 'favoris';
            await render();
          },
          'lib-btn light'
        )
      );
      pane.append(manage);
    }
    box.append(
      formLabel('Créer une bibliothèque personnelle', 'Créer', async (name) => {
        const shelf = crypto.randomUUID();
        await cab.save('me', { action: 'create', shelf, name });
        active = shelf;
        await render();
      })
    );
    box.append(
      el('p', `${c.done.length} étape(s) de parcours marquée(s) comme étudiée(s).`, 'small-print'),
      link('Retrouver mes parcours →', { tab: 'parcours' }, 'sub-link')
    );
    if (!s.games.length) return;
    let offset = 0,
      rows = [];
    const next = button('Afficher la suite', page, 'lib-btn light more');
    list.after(next);
    async function page() {
      next.disabled = true;
      try {
        const batch = s.games.slice(offset, offset + 24);
        if (!batch.length) return;
        const data = await api('search?' + new URLSearchParams({ ids: batch.join(','), limit: 24 }));
        if (version !== rev) return;
        const bySlug = new Map(data.rows.map((g) => [g.slug, g]));
        rows.push(...batch.map((id) => bySlug.get(id)).filter(Boolean));
        offset += batch.length;
        list.replaceChildren(
          table(rows, (g, td) => {
            td.append(
              button(
                'Retirer',
                async () => {
                  await cab.save('me', { action: 'file', shelf: s.id, game: g.slug, on: false });
                  await render();
                },
                'sub-action'
              )
            );
          })
        );
        next.hidden = offset >= s.games.length;
      } finally {
        next.disabled = false;
      }
    }
    await page();
  }
  await render();
}
async function run() {
  const container = $(id ? '#reader' : '#' + tab);
  container.hidden = false;
  if (id) {
    $('#archive-hero').hidden = true;
    document.body.classList.add('reader-mode');
    const { openReader } = await import('./reader.mjs');
    return openReader(container, p);
  }
  void api('meta')
    .then((m) => {
      $('#lib-count').textContent = fmt(m.total) + ' parties indexées';
      $('#lib-span').textContent = m.first + ' — ' + m.last;
    })
    .catch(() => {});
  if (tab === 'catalogue') return catalogView();
  if (tab === 'collections') return collectionView(container);
  let cab;
  try {
    cab = await new Cabinet().load();
  } catch {
    status('Carnet privé indisponible. Les parties publiques restent accessibles.', true);
  }
  if (tab === 'parcours') return guideView(container, cab);
  if (cab) return cabinetView(container, cab);
}
void task(run);
