/**
 * Contrôles de la bibliothèque statique : données livrées, page et lecteur.
 * Exécuter avec `npm run test:bibliotheque` (jsdom, développement uniquement).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { Chess } from '../chess.js';
import { guides as portraits, dossiers as portraitDossiers } from '../editorial.mjs';

const root = new URL('..', import.meta.url);
const data = JSON.parse(await readFile(new URL('bibliotheque.json', root), 'utf8'));
const page = await readFile(new URL('bibliotheque.html', root), 'utf8');
const piecesImport = `import { pieceMarkup, ensureSprite } from '/chess-pieces.mjs';`;
const soundImport = `import {
  announce as announceSound,
  play as playSound,
  isEnabled as soundOn,
  unlock as unlockSound,
  toggle as toggleBoardSound,
} from '/board-sound.mjs';`;
const script = (await readFile(new URL('bibliotheque.js', root), 'utf8'))
  .replace("import { Chess } from '/chess.js';", 'const Chess = window.Chess;')
  .replace(
    piecesImport,
    'const { pieceMarkup, ensureSprite } = window.__clubPieces;'
  )
  .replace(
    soundImport,
    'const { announce: announceSound, play: playSound, isEnabled: soundOn, unlock: unlockSound, toggle: toggleBoardSound } = window.__boardSound;'
  );

const byId = new Map(data.games.map((game) => [game.id, game]));

/* ---------------------------------------------------------------- les données */

test('données : identifiants uniques, années cohérentes et sources connues', () => {
  assert.equal(byId.size, data.games.length, 'un identifiant est utilisé deux fois');
  assert.equal(data.stats.games, data.games.length);
  const sources = new Set(data.sources.map((source) => source.id));
  for (const game of data.games) {
    assert.ok(sources.has(game.source), `source inconnue pour ${game.id}`);
    assert.ok(Number.isInteger(game.year) && game.year >= 1475 && game.year <= 2100, game.id);
    assert.match(game.result, /^(1-0|0-1|1\/2-1\/2|\*)$/, game.id);
    assert.ok(game.w && game.b, game.id);
  }
  assert.equal(Math.min(...data.games.map((g) => g.year)), data.stats.first);
  assert.equal(Math.max(...data.games.map((g) => g.year)), data.stats.last);
});

test('données : chaque PGN se rejoue légalement et le nombre de demi-coups est juste', () => {
  for (const game of data.games) {
    const chess = new Chess(game.fen ?? undefined);
    chess.loadPgn(`[Result "*"]\n\n${game.pgn}`);
    assert.equal(chess.history().length, game.plies, `demi-coups de ${game.id}`);
    assert.ok(!/\[%|\{\s*$/.test(game.pgn), `le movetext de ${game.id} garde des annotations`);
  }
});

test('données : collections et parcours ne pointent que sur des parties livrées', () => {
  assert.ok(data.themes.length >= 4);
  for (const theme of data.themes) {
    assert.ok(theme.keys.length >= 3, `collection ${theme.id} trop courte`);
    for (const key of theme.keys) assert.ok(byId.has(key), `clé absente ${key}`);
  }
  for (const guide of data.guides) {
    assert.equal(guide.steps.length, 3, `parcours ${guide.id}`);
    for (const [key] of guide.steps) assert.ok(byId.has(key), `étape absente ${key}`);
  }
  for (const key of data.featured) assert.ok(byId.has(key), `à la une ${key}`);
});

test('données : les commentaires du Club portent sur la bonne partie', () => {
  const commented = data.games.filter((game) => game.dossier);
  // Chaque commentaire écrit dans editorial.mjs doit être publié, et rien de plus.
  assert.equal(commented.length, Object.keys(portraitDossiers).length);
  assert.ok(commented.length >= 23, `parties commentées : ${commented.length}`);
  for (const key of Object.keys(portraitDossiers)) {
    const partie = data.games.find((game) => game.id === key);
    assert.ok(partie?.dossier, `commentaire non publié pour ${key}`);
  }
  for (const game of commented) {
    assert.ok(game.dossier.title && game.dossier.intro, game.id);
    assert.ok(/^[a-z0-9]+(-[A-Za-z0-9]+)+$/.test(game.id), `identifiant éditorial ${game.id}`);
    for (const ply of Object.keys(game.dossier.notes ?? {})) {
      const index = Number(ply);
      assert.ok(Number.isInteger(index) && index >= 0 && index <= game.plies, `${game.id} note ${ply}`);
    }
    const start = game.dossier.start;
    if (start !== undefined) assert.ok(start >= 0 && start <= game.plies, `${game.id} départ ${start}`);
  }
});

test('données : les portraits de maîtres du site retrouvent leurs parties', () => {
  for (const guide of portraits) {
    const published = data.guides.find((item) => item.id === guide.id);
    assert.ok(published, `parcours ${guide.id} absent de la bibliothèque`);
    for (const [key] of guide.steps) assert.ok(byId.has(key), `portrait ${guide.id} → ${key}`);
  }
  for (const key of Object.keys(portraitDossiers)) {
    assert.ok(byId.has(key), `dossier éditorial ${key} absent de la bibliothèque`);
  }
});

/* ------------------------------------------------------------------- la page */

async function boot(search = '') {
  const dom = new JSDOM(page, {
    url: `https://leclub.test/bibliotheque${search}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  window.Chess = Chess;
  window.__clubPieces = await import('../chess-pieces.mjs');
  window.__soundLog = [];
  window.__boardSound = {
    announce(move) {
      window.__soundLog.push(move?.captured ? 'capture' : 'move');
    },
    play(kind) {
      window.__soundLog.push(kind);
    },
    isEnabled: () => true,
    unlock() {},
    toggle: () => true,
  };
  window.fetch = async () => ({ ok: true, json: async () => data });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  window.eval(script);
  await new Promise((resolve) => setTimeout(resolve, 40));
  return { dom, window, document: window.document };
}

const click = (window, element) =>
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));

test('page : le catalogue s’affiche et la recherche filtre', async () => {
  const { window, document } = await boot();
  assert.equal(document.querySelectorAll('#bib-list li').length, 40);
  assert.equal(document.querySelector('#bib-count').textContent, data.stats.games.toLocaleString('fr-FR'));
  assert.match(document.querySelector('#bib-results').textContent, /441 parties/);

  const search = document.querySelector('#bib-q');
  search.value = 'morphy';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 220));
  const rows = document.querySelectorAll('#bib-list li');
  assert.ok(rows.length > 0 && rows.length < 40, 'la recherche doit réduire la liste');
  for (const row of rows) {
    assert.match(row.textContent.toLowerCase(), /morphy/);
  }

  click(window, document.querySelector('#bib-reset'));
  assert.equal(document.querySelectorAll('#bib-list li').length, 40);
});

test('page : le filtre « Commentées seulement » restreint le catalogue', async () => {
  const { window, document } = await boot();
  const box = document.querySelector('#bib-only-noted');
  assert.ok(box, 'la case à cocher porte un identifiant unique');
  const before = document.querySelector('#bib-results').textContent;
  box.checked = true;
  box.dispatchEvent(new window.Event('change', { bubbles: true }));
  const rows = document.querySelectorAll('#bib-list li');
  assert.ok(rows.length > 0 && rows.length < 40, 'la liste doit se restreindre');
  assert.notEqual(document.querySelector('#bib-results').textContent, before);
  assert.equal(document.querySelectorAll('#bib-noted').length, 1, 'le compteur du héros reste seul');

  click(window, document.querySelector('#bib-reset'));
  assert.equal(document.querySelector('#bib-only-noted').checked, false, 'la réinitialisation décoche le filtre');
  assert.equal(document.querySelectorAll('#bib-list li').length, 40);
  window.close();
});

test('page : un filtre de collection restreint le catalogue', async () => {
  const { window, document } = await boot();
  click(window, document.querySelector('.bib-tabs button[data-view="collections"]'));
  assert.equal(document.querySelector('#vue-collections').hidden, false);
  click(window, document.querySelector('[data-theme="matchs"]'));
  assert.equal(document.querySelector('#vue-catalogue').hidden, false);
  const theme = data.themes.find((item) => item.id === 'matchs');
  assert.equal(document.querySelectorAll('#bib-list li').length, theme.keys.length);
  assert.equal(document.querySelector('#bib-theme').hidden, false);
});

test('lecteur : ouverture, navigation et commentaire de position', async () => {
  const { window, document } = await boot();
  const search = document.querySelector('#bib-q');
  search.value = 'immortelle';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 220));
  click(window, document.querySelector('#bib-list [data-game="pawn-f72b8151"]'));
  assert.equal(document.querySelector('#vue-lecteur').hidden, false);
  assert.match(document.querySelector('#lecteur-titre').textContent, /Anderssen.*Kieseritzky/);
  assert.equal(document.querySelectorAll('#board .sq').length, 64);
  assert.equal(document.querySelectorAll('#board button.sq[data-square]').length, 64, 'les cases sont des boutons nommés');
  assert.equal(document.querySelectorAll('#board svg.piece').length, 32, 'les pièces sont vectorielles');
  assert.equal(document.querySelector('#board [data-square="e1"]').dataset.piece, 'wk');
  assert.equal(document.querySelectorAll('#club-pieces-sprite symbol').length, 12);
  assert.equal(document.querySelectorAll('#board .sq.mark').length, 0);
  assert.equal(document.querySelector('#dossier-title').textContent, 'L’Immortelle');
  assert.equal(document.querySelectorAll('#moves button').length, 45);
  assert.equal(document.querySelector('#ply-label').textContent, '0 / 45');

  const sounds = () => window.__soundLog.length;
  const before = sounds();
  click(window, document.querySelector('#ply-next'));
  assert.equal(document.querySelector('#ply-label').textContent, '1 / 45');
  assert.equal(document.querySelectorAll('#board .sq.mark').length, 2);
  assert.equal(sounds(), before + 1, 'un demi-coup joue un son');
  assert.equal(window.__soundLog.at(-1), 'move');
  assert.equal(document.querySelector('#sound-toggle').getAttribute('aria-pressed'), 'true');

  click(window, document.querySelector('#ply-last'));
  assert.equal(document.querySelector('#ply-label').textContent, '45 / 45');
  assert.equal(document.querySelectorAll('#moves button[aria-current="true"]').length, 1);

  // Les notes du Club s'affichent sur les positions indiquées (43 = demi-coup commenté).
  click(window, document.querySelector('#moves button[data-ply="43"]'));
  assert.equal(document.querySelector('#ply-note').hidden, false);
  assert.match(document.querySelector('#ply-note-text').textContent, /dame/);

  // La touche F retourne l'échiquier, comme dans le laboratoire d'analyse.
  const flipped = () => document.querySelector('#flip').getAttribute('aria-pressed');
  const beforeFlip = flipped();
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'f', bubbles: true }));
  assert.notEqual(flipped(), beforeFlip, 'la touche F retourne l’échiquier');
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'f', bubbles: true }));
  assert.equal(flipped(), beforeFlip, 'la touche F est réversible');

  // Les flèches restent inertes quand on écrit dans un champ.
  document.querySelector('#ply-label').textContent = '0 / 45';
  const field = document.querySelector('#bib-q');
  field.focus();
  field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(document.querySelector('#ply-label').textContent, '0 / 45', 'les flèches n’agissent pas dans un champ');

  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
  assert.equal(document.querySelector('#ply-label').textContent, '0 / 45');
  click(window, document.querySelector('#flip'));
  assert.equal(document.querySelectorAll('#board .sq').length, 64);
  assert.equal(document.querySelector('#flip').getAttribute('aria-pressed'), 'true');
});

test('lecteur : une partie peut être ouverte directement par son adresse', async () => {
  const { document } = await boot('?jeu=reykjavik-1972');
  assert.equal(document.querySelector('#vue-lecteur').hidden, false);
  assert.equal(document.querySelector('#lecteur-titre').textContent, 'Bobby Fischer — Boris Spassky');
  assert.equal(document.querySelector('#ply-label').textContent, '0 / 81');
});

test('recherche : l’adresse décrit le catalogue et le rouvre', async () => {
  // Une adresse partagée rouvre la recherche…
  const partage = await boot('?q=morphy');
  assert.equal(partage.document.querySelector('#bib-q').value, 'morphy', 'le champ reprend la requête');
  const partagees = partage.document.querySelectorAll('#bib-list li');
  assert.ok(partagees.length > 0 && partagees.length < 40, `résultats : ${partagees.length}`);

  // … et taper dans le champ réécrit l'adresse, sans étape d'historique en plus.
  const { window, document } = await boot();
  const avant = window.history.length;
  const search = document.querySelector('#bib-q');
  search.value = 'Kasparov';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 220));
  assert.equal(window.location.search, '?q=Kasparov', `adresse : ${window.location.search}`);
  assert.equal(window.history.length, avant, 'pas d’étape d’historique ajoutée');

  // Effacer la recherche retire le paramètre.
  click(window, document.querySelector('#bib-reset'));
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(window.location.search, '', `adresse vidée : ${window.location.search}`);
});

test('lecteur : une position FEN transmise s’affiche sans partie', async () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
  const { document } = await boot(`?fen=${encodeURIComponent(fen)}`);
  assert.equal(document.querySelector('#vue-lecteur').hidden, false);
  assert.equal(document.querySelectorAll('#board .sq').length, 64);
  assert.match(document.querySelector('#lecteur-titre').textContent, /Position libre/);
  assert.equal(document.querySelector('#ply-label').textContent, 'Position importée');
  assert.equal(document.querySelector('#copy-pgn').hidden, true);
});

test('page : les sources et les licences sont créditées', async () => {
  const { document } = await boot('?vue=sources');
  assert.equal(document.querySelector('#vue-sources').hidden, false);
  const items = document.querySelectorAll('#bib-sources li');
  assert.equal(items.length, data.sources.length);
  for (const item of items) assert.match(item.textContent, /licence/);
});

test('recherche : « / » y ramène et « Échap » l’efface', async () => {
  const { window, document } = await boot();
  try {
    const champ = document.querySelector('#bib-q');
    window.document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '/', bubbles: true }));
    assert.equal(document.activeElement, champ, '« / » place le curseur dans la recherche');

    champ.value = 'immortelle';
    champ.dispatchEvent(new window.Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.ok(document.querySelectorAll('#bib-list [data-game]').length >= 1);

    champ.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(champ.value, '');
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.ok(document.querySelectorAll('#bib-list [data-game]').length > 1, 'le catalogue revient');
  } finally {
    window.close();
  }
});

test('adresse : un lien qui ne mène nulle part affiche le catalogue, sans rester sur « Chargement »', async () => {
  const cas = [
    ['https://leclub.test/bibliotheque?jeu=cette-partie-nexiste-pas', /ne figure pas dans la sélection/],
    ['https://leclub.test/bibliotheque?fen=pas-un-fen', /n’est pas valide/],
  ];
  for (const [url, attendu] of cas) {
    const { window, document } = await boot(url.slice('https://leclub.test/bibliotheque'.length));
    try {
      const resume = document.querySelector('#bib-results').textContent;
      assert.doesNotMatch(resume, /Chargement/i, `${url} : plus de message d’attente`);
      assert.match(resume, /parties?/, `${url} : le résumé reprend son rôle`);
      assert.match(document.querySelector('#bib-message').textContent, attendu, `${url} : le message explique`);
      assert.equal(document.querySelector('#bib-message').hidden, false, `${url} : le message est visible`);
      assert.equal(document.querySelector('#vue-catalogue').hidden, false, `${url} : le catalogue est affiché`);
      assert.equal(document.querySelectorAll('#bib-list li').length, 40, `${url} : les parties sont là`);
    } finally {
      window.close();
    }
  }
});

test('commentaires : les présentations disent vrai sur les parties', () => {
  const rejouer = (id) => {
    const partie = byId.get(id);
    const chess = new Chess();
    chess.loadPgn(`[Result "*"]\n\n${partie.pgn}`);
    return { partie, chess, coups: chess.history({ verbose: true }) };
  };
  const roques = (coups) =>
    coups.filter((coup) => coup.san.startsWith('O-O')).map((coup, _i) => coup.san);

  // Tal – Tringov 1964 : les Noirs ne roquent jamais, et le fou se donne en f7.
  {
    const { chess, coups } = rejouer('g-50e977c4');
    assert.deepEqual(roques(coups), ['O-O'], 'seuls les Blancs roquent');
    assert.equal(coups.find((c) => c.san === 'O-O').color, 'w');
    const quinzieme = coups[28];
    assert.equal(quinzieme.san, 'Bxf7+', 'le fou se donne bien en f7 au 15e coup');
    assert.equal(coups[29].san, 'Kxf7', 'et le roi noir le prend');
  }

  // Tal – Gligoric 1964 : les deux rois roquent avant le dixième coup.
  {
    const { coups } = rejouer('g-a4998f2b');
    const indices = coups.map((c, i) => (c.san.startsWith('O-O') ? Math.floor(i / 2) + 1 : null)).filter(Boolean);
    assert.equal(indices.length, 2, 'deux roques');
    assert.ok(Math.max(...indices) <= 10, `roques aux coups ${indices.join(' et ')}`);
  }

  // Smyslov – Tal 1964 : plus de dame ni de tour après 32 coups.
  {
    const { chess, coups } = rejouer('g-96243f0b');
    assert.ok(coups.length >= 64, 'au moins 64 demi-coups');
    const apres32 = new Chess();
    for (const coup of coups.slice(0, 64)) apres32.move(coup.san);
    const restantes = apres32.board().flat().filter(Boolean);
    assert.equal(restantes.filter((p) => p.type === 'q').length, 0, 'aucune dame');
    assert.equal(restantes.filter((p) => p.type === 'r').length, 0, 'aucune tour');
    assert.deepEqual(apres32.get('f8'), { type: 'k', color: 'b' }, 'le roi noir finit en f8');
    assert.ok(chess.history().length === coups.length);
  }

  // Botvinnik – Fischer 1962 : roques tardifs et échange de dames.
  {
    const { coups } = rejouer('g-c9698bef');
    const roqueNoir = coups.findIndex((c) => c.san === 'O-O');
    const roqueBlanc = coups.findIndex((c, i) => i > roqueNoir && c.san === 'O-O');
    assert.equal(coups[roqueNoir].color, 'b', 'les Noirs roquent les premiers');
    assert.equal(Math.floor(roqueNoir / 2) + 1, 6, 'au sixième coup');
    assert.equal(coups[roqueBlanc].color, 'w', 'les Blancs roquent plus tard');
    assert.equal(Math.floor(roqueBlanc / 2) + 1, 22, 'au vingt-deuxième coup');
    assert.equal(coups[33].san, 'Qxf4', 'la dame prend en f4');
    assert.equal(coups[34].san, 'Bxf4', 'le fou prend la dame');
    assert.equal(coups[35].san, 'Nxc5', 'le cavalier reprend la dame blanche');
  }

  // Botvinnik – Tal 1961 : les Blancs ne roquent jamais et gagnent.
  {
    const { partie, coups } = rejouer('g-a9aaf456');
    assert.equal(partie.result, '1-0', 'victoire des Blancs');
    assert.equal(coups.filter((c) => c.san.startsWith('O-O')).length, 1, 'un seul roque');
    assert.deepEqual(coups.find((c) => c.san.startsWith('O-O')), coups.find((c) => c.san === 'O-O-O'), 'et c’est le grand roque noir');
    assert.equal(coups.find((c) => c.san === 'O-O-O').color, 'b', 'par les Noirs, au 19e coup');
  }

  // Tal – Botvinnik 1960 : seul Tal roque, et Botvinnik gagne avec moins de pions.
  {
    const { partie, chess, coups } = rejouer('g-0ede5c40');
    assert.equal(partie.result, '0-1', 'victoire des Noirs');
    assert.equal(coups.filter((c) => c.san.startsWith('O-O')).length, 1, 'un seul roque');
    assert.equal(coups.find((c) => c.san.startsWith('O-O')).color, 'w', 'par les Blancs');
    const fin = new Chess();
    for (const coup of coups) fin.move(coup.san);
    const pions = (couleur) => fin.board().flat().filter((p) => p?.color === couleur && p.type === 'p').length;
    assert.equal(pions('b'), 2, 'deux pions noirs');
    assert.equal(pions('w'), 3, 'trois pions blancs');
    assert.equal(fin.board().flat().filter((p) => p?.color === 'b' && p.type === 'n').length, 1, 'un cavalier noir');
    assert.ok(chess.history().length > 100);
  }
});

test('collections : « Les rois sans roque » ne contient que des vainqueurs sans roque', () => {
  const theme = data.themes.find((item) => item.id === 'sans-roque');
  assert.ok(theme, 'la collection existe');
  assert.ok(theme.keys.length >= 4, `parties retenues : ${theme.keys.length}`);
  assert.match(theme.desc, /roqué|roque/, 'la présentation dit le sujet');
  const annees = [];
  for (const key of theme.keys) {
    const partie = byId.get(key);
    assert.ok(partie, `partie absente : ${key}`);
    annees.push(partie.year);
    const chess = new Chess();
    chess.loadPgn(`[Result "*"]\n\n${partie.pgn}`);
    const gagnant = partie.result === '1-0' ? 'w' : partie.result === '0-1' ? 'b' : null;
    assert.ok(gagnant, `${key} a un vainqueur`);
    const roques = chess.history({ verbose: true }).filter((coup) => coup.san.startsWith('O-O'));
    assert.equal(
      roques.filter((coup) => coup.color === gagnant).length,
      0,
      `${key} : le vainqueur n’a jamais roqué`
    );
  }
  // La collection traverse les époques, du XIXᵉ siècle aux parties récentes.
  assert.ok(Math.min(...annees) <= 1900 && Math.max(...annees) >= 2000, `années : ${annees.join(', ')}`);
  assert.equal(new Set(annees).size >= 4, true, 'quatre époques différentes au moins');
});
