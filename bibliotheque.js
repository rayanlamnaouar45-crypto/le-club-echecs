/**
 * Bibliothèque de parties — lecture statique.
 *
 * Tout vient de /bibliotheque.json : aucune base de données, aucun appel
 * serveur, aucune étape de préparation. Le PGN est rejoué localement avec
 * chess.js pour dessiner l'échiquier et vérifier la légalité des coups.
 */
import { Chess } from '/chess.js';
import { pieceMarkup, ensureSprite } from '/chess-pieces.mjs';
import {
  announce as announceSound,
  play as playSound,
  isEnabled as soundOn,
  unlock as unlockSound,
  toggle as toggleBoardSound,
} from '/board-sound.mjs';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const strip = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_NAME = { k: 'roi', q: 'dame', r: 'tour', b: 'fou', n: 'cavalier', p: 'pion' };
const ERAS = [
  ['anciens', 'Avant 1900'],
  ['classiques', '1900 – 1945'],
  ['modernes', '1946 – 1999'],
  ['contemporains', '2000 et après'],
];
const PAGE = 40;

const state = {
  data: null,
  view: 'catalogue',
  q: '',
  era: '',
  result: '',
  noted: false,
  theme: '',
  page: 1,
  list: [],
  game: null,
  moves: [],
  ply: 0,
  flip: false,
  free: null,
};

const message = (text) => {
  const box = $('#bib-message');
  box.textContent = text;
  box.hidden = !text;
};

/* ------------------------------------------------------------------ démarrage */

async function init() {
  ensureSprite(document);
  try {
    const res = await fetch('/bibliotheque.json', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
  } catch {
    message(
      'La bibliothèque n’a pas pu charger ses données. Vérifie ta connexion puis recharge la page.'
    );
    return;
  }
  hydrate();
  bind();
  route();
}

function hydrate() {
  const { stats, games, eras } = state.data;
  $('#bib-count').textContent = stats.games.toLocaleString('fr-FR');
  $('#bib-span').textContent = `${stats.first} – ${stats.last}`;
  $('#bib-noted').textContent = games.filter((g) => g.dossier).length;

  const era = $('#bib-era');
  for (const [key, label] of ERAS) {
    if (!eras[key]) continue;
    const option = document.createElement('option');
    option.value = key;
    option.textContent = label;
    era.append(option);
  }

  const feature = games.find((g) => g.id === state.data.featured?.[0]) ?? games[0];
  if (feature) {
    const card = $('#bib-feature');
    card.href = `/bibliotheque?jeu=${encodeURIComponent(feature.id)}`;
    card.innerHTML = `
      <span>À la une</span>
      <strong>${esc(feature.dossier?.title ?? `${feature.w} – ${feature.b}`)}</strong>
      <small>${esc(place(feature))} · Rejouer la partie →</small>`;
  }

  $('#bib-collections').innerHTML = state.data.themes
    .map(
      (theme) => `
      <article class="bib-card">
        <h3><i aria-hidden="true">${esc(theme.mark)}</i>${esc(theme.name)}</h3>
        <p>${esc(theme.desc)}</p>
        <small>${theme.keys.length} parties</small>
        <p><button type="button" class="bib-ghost" data-theme="${esc(theme.id)}">Ouvrir la collection</button></p>
      </article>`
    )
    .join('');

  $('#bib-parcours').innerHTML = state.data.guides
    .map(
      (guide) => `
      <article class="bib-card">
        <h3>${esc(guide.name)}</h3>
        <small>${esc(guide.years)} · ${esc(guide.focus)}</small>
        <p>${esc(guide.about)}</p>
        <ol class="bib-steps">
          ${guide.steps
            .map(([id], index) => {
              const game = games.find((g) => g.id === id);
              if (!game) return '';
              return `<li><button type="button" data-game="${esc(id)}">Étape ${index + 1} — ${esc(
                game.dossier?.title ?? `${game.w} – ${game.b}`
              )}</button><small>${esc(place(game))}</small></li>`;
            })
            .join('')}
        </ol>
      </article>`
    )
    .join('');

  $('#bib-sources').innerHTML = state.data.sources
    .map(
      (source) => `
      <li><b>${esc(source.name)}</b><br />${esc(source.credit)} · licence ${esc(
        source.licence
      )} · ${state.data.games.filter((g) => g.source === source.id).length} parties</li>`
    )
    .join('');
}

const place = (game) =>
  [game.site, String(game.year)].filter(Boolean).join(', ') || String(game.year);

/* ------------------------------------------------------------------- filtres */

function matches(game) {
  if (state.era) {
    const [from, to] = state.data.eras[state.era] ?? [];
    if (Number.isFinite(from) && (game.year < from || game.year > to)) return false;
  }
  if (state.result && game.result !== state.result) return false;
  if (state.noted && !game.dossier) return false;
  if (state.theme) {
    const theme = state.data.themes.find((item) => item.id === state.theme);
    if (!theme || !theme.keys.includes(game.id)) return false;
  }
  if (state.q) {
    const hay = strip(
      [
        game.w,
        game.b,
        game.event,
        game.site,
        game.opening,
        game.eco,
        game.year,
        game.dossier?.title,
        game.dossier?.place,
      ].join(' ')
    );
    for (const token of strip(state.q).split(/\s+/).filter(Boolean)) {
      if (!hay.includes(token)) return false;
    }
  }
  return true;
}

function renderList() {
  const games = state.data.games.filter(matches);
  state.list = games;
  const shown = games.slice(0, state.page * PAGE);

  $('#bib-list').innerHTML = shown
    .map(
      (game) => `
      <li><button type="button" class="bib-row" data-game="${esc(game.id)}">
        <span class="bib-year">${game.year}</span>
        <span class="bib-players"><b>${esc(game.w)}</b><small>${esc(game.b)}</small></span>
        <span class="bib-result">${esc(game.result)}</span>
        <span class="bib-opening">${esc(game.event || place(game))}<small>${esc(
          [game.eco, game.opening].filter(Boolean).join(' · ')
        )}</small></span>
        ${game.dossier ? '<span class="bib-tag">Commentée</span>' : '<span></span>'}
      </button></li>`
    )
    .join('');

  $('#bib-results').textContent =
    games.length === 0
      ? 'Aucune partie'
      : `${games.length.toLocaleString('fr-FR')} partie${games.length > 1 ? 's' : ''}` +
        (shown.length < games.length ? ` · ${shown.length} affichées` : '');
  $('#bib-empty').hidden = games.length !== 0;
  $('#bib-more').hidden = shown.length >= games.length;

  const theme = state.data.themes.find((item) => item.id === state.theme);
  $('#bib-theme').hidden = !theme;
  if (theme) $('#bib-theme-name').textContent = `Collection · ${theme.name}`;
  majAdresse();
}

// La recherche s'écrit dans l'adresse : le lien envoyé à un ami, ou simplement
// un rechargement de page, retrouve la même sélection. `replaceState` n'ajoute
// pas d'étape d'historique, et l'on ne touche à rien quand une partie est
// ouverte (l'adresse décrit alors la partie, pas le catalogue).
function majAdresse() {
  if (state.view !== 'catalogue') return;
  const url = new URL(location.href);
  const avant = url.searchParams.toString();
  if (state.q) url.searchParams.set('q', state.q);
  else url.searchParams.delete('q');
  if (url.searchParams.toString() === avant) return;
  history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);
}

function show(view) {
  state.view = view;
  $$('.bib-view').forEach((section) => {
    section.hidden = section.id !== `vue-${view}`;
  });
  $$('.bib-tabs button').forEach((button) => {
    const current = button.dataset.view === view;
    if (current) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
  if (view === 'catalogue') renderList();
}

/* ------------------------------------------------------------------- lecture */

function openGame(id, push = true) {
  const game = state.data.games.find((item) => item.id === id);
  if (!game) {
    message('Cette partie ne figure pas dans la sélection.');
    return;
  }
  let chess;
  try {
    chess = new Chess(game.fen ?? undefined);
    chess.loadPgn(`[Result "*"]\n\n${game.pgn}`);
  } catch {
    message('Cette partie n’a pas pu être relue : le PGN est incomplet.');
    return;
  }
  message('');
  state.game = game;
  state.free = null;
  state.moves = chess.history({ verbose: true });
  state.ply = 0;
  state.flip = false;

  $('#lecteur-meta').textContent = [
    place(game),
    game.event && game.event !== place(game) ? game.event : '',
    [game.eco, game.opening].filter(Boolean).join(' · '),
  ]
    .filter(Boolean)
    .join(' — ');
  $('#lecteur-titre').textContent = `${game.w} — ${game.b}`;
  $('#lecteur-sub').textContent = [
    `Résultat ${game.result}`,
    `${Math.ceil(state.moves.length / 2)} coups`,
    game.round ? `ronde ${game.round}` : '',
    game.dossier?.style ? `thème : ${game.dossier.style}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  document.title = `${game.w} – ${game.b} (${game.year}) · Bibliothèque du Club`;

  const dossier = game.dossier;
  if (dossier) {
    $('#dossier-title').textContent = dossier.title;
    $('#dossier-intro').textContent = dossier.intro;
  }

  $('#dossier-panel').hidden = !dossier;
  $('#moves').closest('.bib-panel').hidden = false;
  $('#copy-pgn').hidden = false;
  $('#download-pgn').hidden = false;
  $('#analyse').hidden = false;
  $('#slider').hidden = false;
  $('#lecteur-source').textContent = sourceLine(game);
  $('#flip').setAttribute('aria-pressed', 'false');

  renderMoves();
  update(0);
  show('lecteur');
  if (push) {
    const url = `/bibliotheque?jeu=${encodeURIComponent(game.id)}`;
    if (location.search !== `?jeu=${encodeURIComponent(game.id)}`) history.pushState({}, '', url);
  }
}

function sourceLine(game) {
  const source = state.data.sources.find((item) => item.id === game.source);
  const label = source ? `Source : ${source.name} — ${source.credit}` : '';
  return [label, game.date, game.site].filter(Boolean).join(' · ');
}

/** Position affichée : départ de la partie puis chaque demi-coup joué. */
function fenAt(ply) {
  if (state.free) return state.free;
  const game = state.game;
  if (ply === 0) return game?.fen ?? undefined;
  return state.moves[ply - 1]?.after;
}

function drawBoard() {
  const board = $('#board');
  const chess = new Chess(fenAt(state.ply));
  const last = state.ply > 0 ? state.moves[state.ply - 1] : null;
  const squares = [];
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const file = state.flip ? 7 - col : col;
      const rank = state.flip ? row + 1 : 8 - row;
      squares.push({ name: 'abcdefgh'[file] + rank, file, rank });
    }
  }
  board.replaceChildren(
    ...squares.map(({ name, file, rank }) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.tabIndex = -1;
      cell.dataset.square = name;
      const piece = chess.get(name);
      const light = (file + rank) % 2 === 0;
      cell.className = `sq ${light ? 'light' : 'dark'}${piece ? ` ${piece.color}` : ''}`;
      if (last && (last.from === name || last.to === name)) cell.classList.add('mark');
      if (piece) {
        cell.dataset.piece = piece.color + piece.type;
        cell.innerHTML = pieceMarkup(piece.type, piece.color);
      } else {
        cell.textContent = '';
      }
      cell.title = name;
      cell.setAttribute(
        'aria-label',
        `${name}${piece ? ` : ${PIECE_NAME[piece.type]} ${piece.color === 'w' ? 'blanc' : 'noir'}` : ' vide'}`
      );
      return cell;
    })
  );
  board.setAttribute(
    'aria-label',
    state.free ? 'Position importée' : `Échiquier, demi-coup ${state.ply} sur ${state.moves.length}`
  );
  if (last) animateLastMove(board, last);
}

/** La pièce qui vient de bouger glisse depuis sa case d'origine. */
function animateLastMove(board, move) {
  if (typeof move?.from !== 'string' || typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const from = board.querySelector(`[data-square="${move.from}"]`);
  const to = board.querySelector(`[data-square="${move.to}"]`);
  if (!from || !to || typeof to.animate !== 'function') return;
  const dx = from.getBoundingClientRect().left - to.getBoundingClientRect().left;
  const dy = from.getBoundingClientRect().top - to.getBoundingClientRect().top;
  if (!dx && !dy) return;
  const svg = to.querySelector('svg.piece');
  let wrap = svg;
  if (!wrap) {
    const glyph = [...to.childNodes].find((node) => node.nodeType === 3 && node.textContent.trim());
    if (!glyph) return;
    wrap = document.createElement('span');
    wrap.className = 'bib-piece';
    glyph.replaceWith(wrap);
    wrap.append(glyph);
  }
  wrap.animate(
    [
      { transform: `translate(${dx}px,${dy}px)` },
      { transform: 'translate(0,0)' },
    ],
    { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' }
  );
}

function renderMoves() {
  const rows = [];
  for (let index = 0; index < state.moves.length; index += 2) {
    rows.push([index / 2 + 1, state.moves[index], state.moves[index + 1]]);
  }
  const cell = (move, ply) =>
    move
      ? `<button type="button" data-ply="${ply}" aria-label="Aller au demi-coup ${ply}">${esc(move.san)}</button>`
      : '<span></span>';
  $('#moves').innerHTML = rows
    .map(
      ([number, white, black]) =>
        `<li><span class="num">${number}.</span>${cell(white, number * 2 - 1)}${cell(
          black,
          number * 2
        )}</li>`
    )
    .join('');
}

function update(ply, { silent = false } = {}) {
  const previous = state.ply;
  state.ply = Math.max(0, Math.min(ply, state.moves.length));
  if (!silent && state.ply !== previous) soundForStep(previous, state.ply);
  drawBoard();
  $('#ply-label').textContent = state.free
    ? 'Position importée'
    : `${state.ply} / ${state.moves.length}`;
  const slider = $('#slider');
  slider.max = String(state.moves.length);
  slider.value = String(state.ply);
  slider.disabled = Boolean(state.free);
  $('#ply-first').disabled = $('#ply-prev').disabled = state.ply === 0;
  $('#ply-last').disabled = $('#ply-next').disabled = state.ply >= state.moves.length;

  $$('#moves button').forEach((button) => {
    const active = Number(button.dataset.ply) === state.ply;
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });

  const note = state.game?.dossier?.notes?.[state.ply];
  $('#ply-note').hidden = !note;
  if (note) $('#ply-note-text').textContent = note;
}

/** Un bruit discret à chaque demi-coup parcouru. */
function soundForStep(previous, next) {
  if (!soundOn()) return;
  const forward = next > previous;
  const move = forward ? state.moves[next - 1] : state.moves[previous - 1];
  if (!move) return;
  if (forward) announceSound(move);
  else playSound('move');
}

/** Position FEN reçue d'une autre page (analyseur, par exemple). */
function openFen(fen) {
  try {
    new Chess(fen.trim());
  } catch {
    message('La position de ce lien n’est pas valide.');
    return false;
  }
  message('');
  state.free = fen.trim();
  state.game = null;
  state.moves = [];
  state.ply = 0;
  state.flip = false;
  document.title = 'Position importée · Bibliothèque du Club';
  $('#lecteur-meta').textContent = 'Position reçue de l’analyseur';
  $('#lecteur-titre').textContent = 'Position libre';
  $('#lecteur-sub').textContent = fen.trim();
  $('#dossier-panel').hidden = true;
  $('#ply-note').hidden = true;
  $('#moves').closest('.bib-panel').hidden = true;
  $('#copy-pgn').hidden = true;
  $('#download-pgn').hidden = true;
  $('#analyse').hidden = true;
  $('#slider').hidden = true;
  $('#lecteur-source').textContent = 'Cette position n’est pas une partie de la bibliothèque.';
  $('#ply-label').textContent = 'Position importée';
  update(0);
  show('lecteur');
}

/* ------------------------------------------------------------------ PGN, liens */

function fullPgn() {
  const game = state.game;
  if (!game) return '';
  const tag = (name, value) => (value ? `[${name} "${String(value).replace(/"/g, "'")}"]\n` : '');
  return (
    tag('Event', game.event) +
    tag('Site', game.site) +
    tag('Date', game.date || `${game.year}.??.??`) +
    tag('Round', game.round) +
    tag('White', game.w) +
    tag('Black', game.b) +
    tag('Result', game.result) +
    tag('ECO', game.eco) +
    tag('Opening', game.opening) +
    (game.fen ? `[FEN "${game.fen}"]\n[SetUp "1"]\n` : '') +
    `\n${game.pgn} ${game.result}\n`
  );
}

async function copyPgn() {
  const text = fullPgn();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    message('PGN copié dans le presse-papiers.');
  } catch {
    message('Copie impossible : utilise « Télécharger le PGN ».');
  }
}

function downloadPgn() {
  const game = state.game;
  if (!game) return;
  const blob = new Blob([fullPgn()], { type: 'application/x-chess-pgn' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${game.w} - ${game.b} (${game.year}).pgn`.replace(/[\\/:*?"<>|]+/g, '-');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function analyseGame() {
  if (!state.game) return;
  try {
    sessionStorage.setItem(
      'club-analysis-input',
      JSON.stringify({ pgn: fullPgn(), ply: state.ply })
    );
  } catch {
    /* le stockage peut être refusé : l'analyseur partira d'un échiquier vide */
  }
  location.href = '/analyse';
}

/* ------------------------------------------------------------------ navigation */

function route() {
  const params = new URLSearchParams(location.search);
  if (params.has('q')) {
    state.q = params.get('q') ?? '';
    $('#bib-q').value = state.q;
  }
  const jeu = params.get('jeu') ?? params.get('game');
  const fen = params.get('fen');
  if (jeu) {
    // Un lien partagé qui ne correspond à aucune partie ne doit pas laisser la
    // page sur « Chargement… » : on montre le catalogue, et on le dit.
    if (!state.data.games.some((item) => item.id === jeu)) {
      message('Cette partie ne figure pas dans la sélection. Le catalogue complet est affiché ci-dessous.');
      document.title = 'Bibliothèque de parties — Le Club';
      show(params.get('vue') ?? 'catalogue');
      return;
    }
    openGame(jeu, false);
    const ply = Number(params.get('ply'));
    if (Number.isInteger(ply) && ply > 0) update(ply);
    return;
  }
  if (fen) {
    if (openFen(fen) === false) {
      message('La position de ce lien n’est pas valide. Le catalogue complet est affiché ci-dessous.');
      document.title = 'Bibliothèque de parties — Le Club';
      show(params.get('vue') ?? 'catalogue');
    }
    return;
  }
  document.title = 'Bibliothèque de parties — Le Club';
  show(params.get('vue') ?? 'catalogue');
}

function backToCatalogue() {
  message('');
  show('catalogue');
  renderList();
  // Retour au catalogue : l'adresse ne décrit plus une partie, mais garde la recherche.
  const retour = state.q ? `/bibliotheque?q=${encodeURIComponent(state.q)}` : '/bibliotheque';
  if (location.pathname + location.search !== retour) history.pushState({}, '', retour);
  document.title = 'Bibliothèque de parties — Le Club';
  $('#contenu').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function bind() {
  $('#bib-filters').addEventListener('submit', (event) => event.preventDefault());

  let typing;
  $('#bib-q').addEventListener('input', (event) => {
    clearTimeout(typing);
    const value = event.target.value;
    typing = setTimeout(() => {
      state.q = value;
      state.page = 1;
      renderList();
    }, 140);
  });

  $('#bib-era').addEventListener('change', (event) => {
    state.era = event.target.value;
    state.page = 1;
    renderList();
  });
  $('#bib-result').addEventListener('change', (event) => {
    state.result = event.target.value;
    state.page = 1;
    renderList();
  });
  $('#bib-only-noted').addEventListener('change', (event) => {
    state.noted = event.target.checked;
    state.page = 1;
    renderList();
  });
  $('#bib-reset').addEventListener('click', () => {
    state.q = state.era = state.result = state.theme = '';
    state.noted = false;
    state.page = 1;
    $('#bib-q').value = '';
    $('#bib-era').value = '';
    $('#bib-result').value = '';
    $('#bib-only-noted').checked = false;
    renderList();
  });
  $('#bib-more').addEventListener('click', () => {
    state.page += 1;
    renderList();
  });

  document.addEventListener('click', (event) => {
    const tab = event.target.closest('.bib-tabs button');
    if (tab) {
      message('');
      show(tab.dataset.view);
      history.pushState({}, '', tab.dataset.view === 'catalogue' ? '/bibliotheque' : `/bibliotheque?vue=${tab.dataset.view}`);
      return;
    }
    const row = event.target.closest('[data-game]');
    if (row) {
      openGame(row.dataset.game);
      return;
    }
    const theme = event.target.closest('[data-theme]');
    if (theme) {
      state.theme = theme.dataset.theme;
      state.page = 1;
      show('catalogue');
      renderList();
      $('#titre-catalogue').scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    const ply = event.target.closest('#moves [data-ply]');
    if (ply) update(Number(ply.dataset.ply));
  });

  $('#bib-theme-clear').addEventListener('click', () => {
    state.theme = '';
    state.page = 1;
    renderList();
  });
  $('#bib-back').addEventListener('click', backToCatalogue);
  $('#ply-first').addEventListener('click', () => update(0));
  $('#ply-prev').addEventListener('click', () => update(state.ply - 1));
  $('#ply-next').addEventListener('click', () => update(state.ply + 1));
  $('#ply-last').addEventListener('click', () => update(state.moves.length));
  $('#slider').addEventListener('input', (event) => update(Number(event.target.value)));
  $('#flip').addEventListener('click', (event) => {
    state.flip = !state.flip;
    event.currentTarget.setAttribute('aria-pressed', String(state.flip));
    drawBoard();
  });
  const soundButton = $('#sound-toggle');
  const paintSound = () => {
    if (!soundButton) return;
    const on = soundOn();
    soundButton.setAttribute('aria-pressed', String(on));
    soundButton.textContent = on ? '🔊' : '🔇';
    soundButton.title = on ? 'Couper les sons de l’échiquier' : 'Activer les sons (coups et captures)';
  };
  soundButton?.addEventListener('click', () => {
    const on = toggleBoardSound();
    paintSound();
    if (on) playSound('select');
  });
  paintSound();
  document.addEventListener('pointerdown', () => { if (soundOn()) unlockSound(); }, { passive: true });
  document.addEventListener('keydown', () => { if (soundOn()) unlockSound(); }, { passive: true });
  $('#copy-pgn').addEventListener('click', copyPgn);
  $('#download-pgn').addEventListener('click', downloadPgn);
  $('#analyse').addEventListener('click', analyseGame);

  document.addEventListener('keydown', (event) => {
    if (state.view !== 'lecteur') return;
    if (event.target?.closest?.('input, textarea, select')) return;
    if (event.key === 'ArrowLeft') {
      update(state.ply - 1);
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      update(state.ply + 1);
      event.preventDefault();
    } else if (event.key === 'Home') {
      update(0);
      event.preventDefault();
    } else if (event.key === 'End') {
      update(state.moves.length);
      event.preventDefault();
    } else if (event.key === 'f' || event.key === 'F') {
      $('#flip').click();
      event.preventDefault();
    }
  });

  // « / » ramène à la recherche, « Échap » la vide : le réflexe des lecteurs.
  const recherche = $('#bib-q');
  document.addEventListener('keydown', (event) => {
    const dansUnChamp = event.target?.closest?.('input, textarea, select, [contenteditable="true"]');
    if (event.key === '/' && !dansUnChamp && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      recherche?.focus();
      recherche?.select?.();
    } else if (event.key === 'Escape' && event.target === recherche && recherche.value) {
      recherche.value = '';
      recherche.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  window.addEventListener('popstate', route);
}

init();
