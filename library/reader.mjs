import { Chess, DEFAULT_POSITION } from '../chess.js';
import { facing, flipFacing, prefs, registerBoard } from '../preferences-ui.mjs';
import { apply, uci } from '../bot-engine.mjs';
import { api, $, el, button, link, player, dateLabel, status, task, Cabinet } from './client.mjs';
import { icon, piece } from './icons.mjs';
import { dossiers, guides, portraitFor } from './editorial.mjs';
import { Lesson, engineAccess } from './lesson.mjs';
const label = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' },
  glyph = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const control = (id, name, title) => {
  const b = $('#' + id);
  b.title = title;
  b.setAttribute('aria-label', title);
  b.replaceChildren(icon(name));
};
const blank = 'Non renseigné';
export async function openReader(box, params) {
  box.textContent = 'Ouverture de la fiche…';
  const r = await api('game?id=' + encodeURIComponent(params.get('game')));
  const d = dossiers[r.slug],
    guide = guides.find((v) => v.id === params.get('guide') && v.steps.some(([k]) => k === r.slug));
  const replay = new Chess();
  replay.loadPgn(r.pgn);
  const moves = replay.history({ verbose: true }),
    fens = [DEFAULT_POSITION, ...moves.map((m) => m.after)];
  let ply = Math.max(0, Math.min(moves.length, Number.parseInt(params.get('ply'), 10) || 0));
  let studying = params.get('study') === '1',
    branch = null,
    selected = null,
    cab = null,
    calc = null,
    thinking = false,
    epoch = 0,
    promos = [];
  const drafts = new Map(),
    lesson = new Lesson(),
    who = player(r.white) + ' — ' + player(r.black);
  document.title = (d?.title ?? who) + ' — Bibliothèque du Club';
  // Static markup only; all corpus fields, PGN and personal text use textContent/value.
  box.innerHTML = `<div id="back-link"></div><header class="reader-head"><p class="lib-overline"><i></i> Fiche de partie <span id="record-year"></span></p><h1 id="record-title"></h1><p id="match-label"></p></header>
  <div id="guide-strip"></div><div class="reading-actions"><button class="lib-btn solid" id="study-switch"></button><button class="lib-btn light" id="bookmark" disabled></button><a href="/bibliotheque?tab=carnet" class="sub-link">Mon carnet →</a></div>
  <div class="reader-grid"><div><div class="board-shell"><div class="board-player" id="top-player"></div><div id="board" class="lib-board" role="group" aria-label="Échiquier de la partie" data-theme="wood"></div><div class="board-player bottom" id="bottom-player"></div></div>
    <div class="replay-bar"><button class="lib-btn light" id="go-first"></button><button class="lib-btn light" id="go-prev"></button><span id="ply-label" role="status"></span><button class="lib-btn light" id="go-next"></button><button class="lib-btn light" id="go-last"></button><button class="lib-btn light" id="flip"></button></div>
    <div class="lib-panel"><p id="board-prompt" class="board-prompt"></p><form id="move-form" class="play-controls"><label class="field">Saisir un coup (SAN ou UCI)<input id="manual-move" maxlength="10" placeholder="Ex. Nf3 ou g1f3" autocomplete="off"></label><button class="lib-btn light" id="play-move">Jouer</button></form><div class="lib-actions" id="branch-actions"></div></div>
    <div class="lib-actions" id="board-links"></div></div>
   <div class="reader-panel"><section class="lib-panel study-mode" id="engine-panel"><h3 id="engine-heading"></h3><p id="study-prompt" class="small-print"></p><div class="lib-actions"><label class="inline-lbl">Mon niveau <select id="study-level"><option>Débutant</option><option selected>Intermédiaire</option><option>Avancé</option></select></label><button class="lib-btn light" id="position-engine">Analyser la position</button><button class="lib-btn solid" id="reveal">Révéler le coup joué</button><button class="lib-btn light" id="cancel-engine" hidden>Arrêter</button></div><div id="calculation" aria-live="polite"></div></section>
   <section class="lib-panel"><h3>Feuille de partie</h3><div class="move-list" id="score-list" aria-label="Historique des coups"></div></section>
   <section class="lib-panel" id="club-notes"><p class="lib-overline">Notes de lecture · Le Club</p><h3 id="note-heading"></h3><p id="context"></p><p id="position-note"></p><div id="comment-jumps" class="lib-actions"></div></section>
   <section class="lib-panel" id="private-panel"><h3>Mon carnet de position</h3><p class="small-print" id="private-scope">Ouverture du carnet…</p><label class="field">Annotation personnelle <textarea id="note-input" rows="2" maxlength="1000" disabled></textarea></label><div class="lib-actions"><button class="lib-btn light" id="note-save" disabled>Enregistrer l’annotation</button></div><div id="saved-lines"></div><hr><label class="field">Enregistrer dans une collection <select id="shelves" disabled></select></label><div class="lib-actions"><button class="lib-btn light" id="file-game" disabled>Ajouter</button></div></section></div></div>
   <details class="lib-panel" id="source-info"><summary>Notice documentaire, source et PGN</summary><dl id="metadata"></dl><p id="source-credit"></p><p class="small-print">Transcription de la ligne principale. Les commentaires et variantes des sources ne sont pas reproduits. Les notes de lecture sont originales et distinctes de tes annotations.</p><label class="field" id="score-field">PGN complet <textarea class="score-box" id="score-text" rows="7" readonly></textarea></label><div class="lib-actions"><button class="lib-btn light" id="download">Télécharger le PGN</button><a href="/bibliotheque-sources">Méthode et droits →</a></div></details>
   <dialog id="promotion"><h3>Choisir la promotion</h3><div class="lib-actions" id="promotion-choices"></div><button class="lib-btn light" id="promotion-cancel">Annuler</button></dialog>`;
  const board = $('#board');
  registerBoard(board);
  $('#back-link').append(
    link(
      guide ? '← Revenir au parcours' : '← Revenir au catalogue',
      guide ? { guide: guide.id } : {},
      'sub-link'
    )
  );
  // Preserve the exact originating search on a normal click from within the library.
  if (!guide && document.referrer) {
    const back = new URL(document.referrer);
    if (
      back.origin === location.origin &&
      back.pathname === '/bibliotheque' &&
      !back.searchParams.has('game')
    )
      $('#back-link a').href = back.pathname + back.search;
  }
  $('#record-title').textContent = d?.title ?? who;
  $('#record-year').textContent = ' / ' + (r.year ?? 'Date inconnue');
  $('#match-label').textContent = [d ? who : null, r.event, r.site].filter(Boolean).join(' · ');
  $('#note-heading').textContent = d ? 'À observer' : 'Contexte de la rencontre';
  $('#context').textContent =
    d?.intro ??
    `${who}. ${r.event ? 'Compétition : ' + r.event + '.' : 'Compétition non renseignée.'} ${r.round ? 'Ronde ' + r.round + '. ' : ''}${r.opening ? 'La feuille identifie l’ouverture « ' + r.opening + ' ».' : 'L’ouverture n’est pas identifiée dans la notice.'}`;
  const src = $('#source-credit');
  src.append('Données : ');
  for (const [i, [title, url]] of [
    [r.credit.name, r.url],
    [r.credit.license, r.credit.licenseUrl],
  ].entries()) {
    if (i) src.append(' · ');
    const a = el('a', title);
    a.href = url;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    src.append(a);
  }
  for (const [id, n, t] of [
    ['go-first', 'first', 'Position initiale'],
    ['go-prev', 'prev', 'Coup précédent'],
    ['go-next', 'next', 'Coup suivant'],
    ['go-last', 'last', 'Dernière position'],
    ['flip', 'swap', 'Retourner l’échiquier'],
  ])
    control(id, n, t);
  const at = () => (branch ? branch.fens[branch.index] : fens[ply]);
  function gameWithHistory() {
    const g = new Chess();
    for (const m of moves.slice(0, ply)) apply(g, uci(m));
    if (branch) for (const u of branch.moves.slice(0, branch.index)) apply(g, u);
    return g;
  }
  function invalidate() {
    epoch++;
    lesson.cancel();
    thinking = false;
    calc = null;
    selected = null;
    $('#calculation').replaceChildren();
    $('#manual-move').value = '';
    status('');
    if ($('#promotion').open) $('#promotion').close();
  }
  function navigate(n) {
    invalidate();
    if (branch) branch.index = Math.min(branch.moves.length, Math.max(0, n));
    else ply = Math.min(moves.length, Math.max(0, n));
    draw();
  }
  function goMain(n) {
    branch = null;
    navigate(n);
  }
  function playerLine(target, side) {
    const name = side === 'w' ? r.white : r.black,
      elo = side === 'w' ? r.we : r.be,
      portrait = portraitFor(name);
    const a = link(player(name), { player: name });
    a.title = 'Retrouver ce nom dans le catalogue';
    if (portrait) {
      a.href = '/joueurs?maitre=' + portrait.id;
      a.title = 'Portrait de ' + portrait.name;
    }
    target.replaceChildren(
      el('span', null, 'side-dot ' + side),
      a,
      el('small', elo == null ? 'Elo non renseigné' : String(elo), 'muted')
    );
  }
  function paintBoard() {
    const g = new Chess(at()),
      orient = facing('w', g.turn(), board),
      frag = document.createDocumentFragment(),
      legal = selected ? g.moves({ square: selected, verbose: true }) : [];
    const last = branch?.index ? branch.moves[branch.index - 1] : ply ? uci(moves[ply - 1]) : '';
    const focus = board.contains(document.activeElement)
      ? document.activeElement.closest('button')?.dataset.square
      : null;
    for (let i = 0; i < 64; i++) {
      const col = i % 8,
        row = i >> 3,
        sq = 'abcdefgh'[orient === 'w' ? col : 7 - col] + (orient === 'w' ? 8 - row : row + 1),
        pc = g.get(sq),
        b = el('button');
      b.type = 'button';
      b.dataset.square = sq;
      b.dataset.prefDraggable = String(pc?.color === g.turn());
      b.className = [
        (row + col) % 2 ? 'dark' : '',
        pc ? 'has-piece' : '',
        pc?.color === 'w' ? 'white' : '',
        sq === selected ? 'selected' : '',
        last && (sq === last.slice(0, 2) || sq === last.slice(2, 4)) ? 'last' : '',
        legal.some((m) => m.to === sq) ? 'target' : '',
      ]
        .filter(Boolean)
        .join(' ');
      b.setAttribute(
        'aria-label',
        sq + (pc ? ' · ' + label[pc.type] + ', ' + (pc.color === 'w' ? 'blancs' : 'noirs') : ' · vide')
      );
      if (pc) b.append(el('span', glyph[pc.type], 'glyph'), piece(pc.color + pc.type.toUpperCase()));
      if (row === 7) b.append(el('span', sq[0], 'file'));
      if (col === 0) b.append(el('span', sq[1], 'rank'));
      frag.append(b);
    }
    board.replaceChildren(frag);
    if (focus) board.querySelector(`[data-square="${focus}"]`)?.focus({ preventScroll: true });
    playerLine($('#top-player'), orient === 'w' ? 'b' : 'w');
    playerLine($('#bottom-player'), orient);
  }
  function paintScore() {
    const box = $('#score-list'),
      max = studying ? ply : moves.length,
      list = document.createDocumentFragment();
    if (!max) {
      box.textContent = 'Aucun coup révélé.';
      return;
    }
    for (let i = 0; i < max; i++) {
      const m = moves[i];
      if (i % 2 === 0) list.append(el('span', String(i / 2 + 1) + '.'));
      const mark = !studying && (d?.notes?.[i + 1] || cab?.study?.data.notes[i + 1]) ? ' •' : '';
      const b = button(m.san + mark, () => goMain(i + 1));
      if (i + 1 === ply) b.setAttribute('aria-current', 'true');
      list.append(b);
    }
    box.replaceChildren(list);
    const current = box.querySelector('[aria-current=true]');
    if (current) {
      const d = current.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (d < 0 || d > box.clientHeight - 25) box.scrollTop += d - box.clientHeight / 2;
    }
  }
  function paintGuide() {
    const box = $('#guide-strip');
    box.replaceChildren();
    if (!guide) return;
    const n = guide.steps.findIndex(([slug]) => slug === r.slug),
      done = !!cab?.main.data.done.includes(r.slug);
    box.className = 'lib-panel';
    box.append(
      el('small', `${guide.name} · Étape ${n + 1}/${guide.steps.length}`, 'lib-overline'),
      el('b', guide.steps[n][1])
    );
    const row = el('div', null, 'lib-actions');
    if (cab)
      row.append(
        button(
          done ? 'Étape étudiée ✓ · Annuler' : 'Marquer cette étape comme étudiée',
          async () => {
            await cab.save('me', { action: 'completed', game: r.slug, on: !done });
            paintGuide();
          },
          'lib-btn light'
        )
      );
    if (guide.steps[n + 1]) {
      const [k] = guide.steps[n + 1];
      row.append(
        link(
          'Étape suivante →',
          { game: k, guide: guide.id, study: 1, ply: dossiers[k].start },
          'sub-link'
        )
      );
    } else row.append(link('Bilan du parcours →', { guide: guide.id }, 'sub-link'));
    box.append(row);
  }
  function paintPrivate() {
    const available = !!cab?.study,
      canNote = available && !branch && !studying;
    const fav = cab?.main.data.shelves[0].games.includes(r.slug);
    $('#bookmark').replaceChildren(icon('bookmark'), fav ? 'Dans mes favoris' : 'Ajouter aux favoris');
    $('#bookmark').disabled = !cab;
    $('#bookmark').setAttribute('aria-pressed', String(!!fav));
    $('#note-input').disabled = $('#note-save').disabled = !canNote;
    $('#note-input').value =
      studying || branch ? '' : (drafts.get(ply) ?? cab?.study?.data.notes[ply] ?? '');
    $('#private-scope').textContent = !available
      ? 'Le carnet n’est pas encore accessible.'
      : (cab.owner ? 'Privé · synchronisé avec ton compte.' : 'Privé · enregistré sur ce navigateur.') +
        (studying
          ? ' Notes et variantes masquées en mode étude.'
          : branch
            ? ' Reviens à la partie pour annoter ce coup.'
            : ` Annotation du demi-coup ${ply}.`);
    const list = $('#saved-lines');
    list.replaceChildren();
    if (available && !studying && !branch) {
      for (const [i, l] of cab.study.data.lines.entries()) {
        if (l.ply !== ply) continue;
        const g = new Chess(fens[ply]),
          san = l.moves.map((u) => apply(g, u).san).join(' '),
          row = el('div', null, 'line-saved');
        row.append(
          button('Variante : ' + san, () => openLine(l.moves), 'lib-btn light'),
          button(
            'Retirer',
            async () => {
              const data = cab.study.data;
              await cab.save(
                'study',
                { game: r.slug, data: { ...data, lines: data.lines.filter((_, index) => index !== i) } },
                r
              );
              paintPrivate();
            },
            'lib-btn light'
          )
        );
        list.append(row);
      }
    }
    const select = $('#shelves'),
      prior = select.value;
    select.disabled = $('#file-game').disabled = !cab;
    select.replaceChildren();
    for (const s of cab?.main.data.shelves ?? []) {
      const o = el('option', s.name);
      o.value = s.id;
      select.append(o);
    }
    if ([...select.options].some((o) => o.value === prior)) select.value = prior;
    paintFile();
  }
  function paintFile() {
    const shelf = cab?.main.data.shelves.find((v) => v.id === $('#shelves').value);
    $('#file-game').textContent = shelf?.games.includes(r.slug)
      ? 'Retirer de cette collection'
      : 'Ajouter à cette collection';
  }
  function paintMeta() {
    const dl = $('#metadata');
    dl.replaceChildren();
    for (const [k, v] of [
      ['Blancs', player(r.white)],
      ['Elo blanc', r.we],
      ['Noirs', player(r.black)],
      ['Elo noir', r.be],
      ['Date', dateLabel(r.date) + (r.date_basis ? ' · ' + r.date_basis : '')],
      ['Lieu', r.site],
      ['Compétition', r.event],
      ['Ronde', r.round],
      ['Résultat', studying ? 'Masqué pendant l’étude' : r.result],
      ['Ouverture', r.opening],
      ['ECO', r.eco],
      ['Cadence', r.speed],
      ['Pendule (PGN)', r.control],
      ['Style', d?.style],
    ])
      dl.append(el('dt', k), el('dd', v ?? blank));
    $('#score-text').value = studying ? '' : r.pgn;
    $('#score-field').hidden = $('#download').hidden = studying;
  }
  function paintEngine() {
    const g = new Chess(at()),
      over = g.isGameOver() || (studying && ply === moves.length);
    $('#engine-heading').textContent = studying ? 'À toi de trouver le coup' : 'Analyse facultative';
    $('#study-prompt').textContent = studying
      ? 'La suite est cachée. Propose un coup : Stockfish le comparera à son premier choix, pas nécessairement au coup historique.'
      : 'Stockfish 18 Lite calcule sur cet appareil. Les scores sont donnés pour le camp au trait.';
    $('#position-engine').hidden = studying;
    $('#position-engine').disabled = thinking || over;
    $('#reveal').hidden = !studying;
    $('#reveal').disabled = ply === moves.length;
    $('#cancel-engine').hidden = !thinking;
    $('#play-move').disabled = $('#manual-move').disabled = over || thinking;
    $('#board-prompt').textContent = over
      ? 'Fin de cette ligne. Reviens en arrière pour étudier une décision.'
      : thinking
        ? 'Stockfish calcule…'
        : (g.turn() === 'w' ? 'Trait aux Blancs. ' : 'Trait aux Noirs. ') +
          (studying
            ? 'Quel coup jouerais-tu ?'
            : branch
              ? 'Variante personnelle : joue la suite sur l’échiquier.'
              : 'Joue sur deux cases pour essayer ta propre variante.');
  }
  function draw() {
    paintBoard();
    paintScore();
    paintMeta();
    paintPrivate();
    paintEngine();
    paintGuide();
    const i = branch?.index ?? ply,
      n = branch?.moves.length ?? moves.length;
    $('#ply-label').textContent =
      (branch ? 'Variante · ' : 'Demi-coup ') + i + (studying ? '' : ' / ' + n);
    $('#go-first').disabled = $('#go-prev').disabled = i === 0;
    $('#go-next').disabled = $('#go-last').disabled = i === n || studying;
    $('#study-switch').replaceChildren(
      icon(studying ? 'book' : 'guide'),
      studying ? 'Quitter le mode étude' : 'Mode étude · masquer la suite'
    );
    $('#study-switch').setAttribute('aria-pressed', String(studying));
    const ba = $('#branch-actions');
    ba.replaceChildren();
    if (branch) {
      ba.append(
        button('Retour à la partie', () => goMain(ply), 'lib-btn light'),
        button('Enregistrer la variante', saveLine, 'lib-btn solid')
      );
    }
    const doc = $('#club-notes');
    doc.hidden = studying || !!branch;
    $('#position-note').textContent = d?.notes?.[ply] ?? 'Aucun commentaire éditorial sur ce demi-coup.';
    const jumps = $('#comment-jumps');
    jumps.replaceChildren();
    if (!studying)
      for (const key of Object.keys(d?.notes ?? {})) {
        const m = moves[+key - 1];
        jumps.append(
          button(
            'Note · ' + Math.ceil(key / 2) + (key % 2 ? '. ' : '… ') + m.san,
            () => goMain(+key),
            'lib-btn light'
          )
        );
      }
    const links = $('#board-links');
    links.replaceChildren();
    if (!studying) {
      links.append(
        button(
          'Ouvrir dans Analyse ↗',
          () => {
            sessionStorage.setItem(
              'club-analysis-input',
              JSON.stringify(branch ? { fen: at() } : { pgn: r.pgn, ply })
            );
            location.assign('/analyse');
          },
          'lib-btn light'
        ),
        link('Rechercher cette position', { fen: at() }, 'sub-link')
      );
    }
  }
  function openLine(seq) {
    invalidate();
    const g = new Chess(fens[ply]),
      list = [g.fen()];
    for (const u of seq) {
      apply(g, u);
      list.push(g.fen());
    }
    branch = { moves: [...seq], fens: list, index: seq.length };
    draw();
  }
  async function saveLine() {
    if (!cab?.study) throw Error('Carnet indisponible.');
    if (!branch?.index) throw Error('Joue au moins un coup.');
    const data = cab.study.data,
      line = { ply, moves: branch.moves.slice(0, branch.index) };
    if (data.lines.some((l) => l.ply === ply && l.moves.join(' ') === line.moves.join(' ')))
      throw Error('Cette variante est déjà enregistrée.');
    await cab.save('study', { game: r.slug, data: { ...data, lines: [...data.lines, line] } }, r);
    goMain(line.ply);
    status('Variante enregistrée dans ton carnet.');
  }
  async function evaluate(choice) {
    invalidate();
    const token = epoch;
    thinking = true;
    paintBoard();
    paintEngine();
    const g = gameWithHistory(),
      out = $('#calculation');
    out.textContent = choice
      ? 'Comparaison de ton coup avec le premier choix de Stockfish…'
      : 'Calcul de la position…';
    try {
      const rr = await lesson.evaluate(g, choice, $('#study-level').value);
      if (token !== epoch) return;
      calc = rr;
      const reading = el('div', null, 'calc-reading');
      reading.append(el('strong', rr.verdict));
      for (const text of [...rr.reading.facts, ...rr.reading.coach])
        reading.append(el('p', text, 'small-print'));
      if (rr.attemptLine)
        reading.append(el('p', 'Après ta proposition : ' + rr.attemptLine.san, 'small-print'));
      if (rr.line) {
        reading.append(el('p', 'Ligne du premier choix : ' + rr.line.san, 'small-print'));
        if (!branch)
          reading.append(
            button(
              'Travailler cette position dans Entraînement ↗',
              async () => {
                await engineAccess();
                if (token !== epoch) return;
                sessionStorage.setItem(
                  'club-library-exercise',
                  JSON.stringify({
                    game: r.slug,
                    ply,
                    fen: g.fen(),
                    moves: rr.line.pv.slice(0, 5),
                    depth: rr.depth,
                  })
                );
                location.assign('/entrainement?mode=archives');
              },
              'lib-btn light'
            )
          );
      }
      out.replaceChildren(reading);
    } catch (e) {
      if (token === epoch)
        out.textContent =
          'Aucune correction disponible : ' + e.message + ' Tu peux toujours rejouer la partie.';
    } finally {
      if (token === epoch) {
        thinking = false;
        paintEngine();
      }
    }
  }
  function submit(m) {
    if (thinking) return;
    const u = uci(m);
    if (studying) {
      if (ply === moves.length) return;
      void task(() => evaluate(u));
    } else {
      const seq = branch ? branch.moves.slice(0, branch.index) : [];
      if (seq.length >= 40) throw Error('Variante limitée à 40 demi-coups.');
      openLine([...seq, u]);
    }
  }
  function pick(sq) {
    if (thinking || (studying && ply === moves.length)) return;
    const g = new Chess(at());
    if (g.isGameOver()) return;
    if (selected) {
      const legal = g.moves({ square: selected, verbose: true }).filter((m) => m.to === sq);
      if (legal.length) {
        if (legal.length === 1 || prefs().promotion === 'queen')
          return submit(legal.find((m) => m.promotion === 'q') ?? legal[0]);
        promos = legal;
        const choices = $('#promotion-choices');
        choices.replaceChildren(
          ...promos.map((m) =>
            button(
              label[m.promotion],
              () => {
                $('#promotion').close();
                submit(m);
              },
              'lib-btn light'
            )
          )
        );
        $('#promotion').showModal();
        return;
      }
    }
    selected = g.get(sq)?.color === g.turn() && selected !== sq ? sq : null;
    paintBoard();
  }
  board.onclick = (e) => {
    const cell = e.target.closest('button[data-square]');
    if (cell) void task(() => pick(cell.dataset.square));
  };
  $('#manual-move').oninput = () => $('#manual-move').setCustomValidity('');
  $('#move-form').onsubmit = (e) => {
    e.preventDefault();
    void task(() => {
      const g = new Chess(at()),
        v = $('#manual-move').value.trim();
      let m;
      try {
        m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(v) ? apply(g, v) : g.move(v);
      } catch {
        throw Error(
          'Ce coup n’est pas légal ici. Utilise la notation SAN anglaise (N, B, R, Q, K) ou deux cases, par exemple g1f3.'
        );
      }
      submit(m);
    });
  };
  $('#go-first').onclick = () => navigate(0);
  $('#go-prev').onclick = () => navigate((branch?.index ?? ply) - 1);
  $('#go-next').onclick = () => navigate((branch?.index ?? ply) + 1);
  $('#go-last').onclick = () => navigate(branch?.moves.length ?? moves.length);
  $('#flip').onclick = () => {
    flipFacing(board, 'w', new Chess(at()).turn());
    paintBoard();
  };
  $('#reveal').onclick = () => navigate(ply + 1);
  $('#study-switch').onclick = () => {
    invalidate();
    branch = null;
    studying = !studying;
    if (studying && ply === moves.length) ply = Math.max(0, ply - 1);
    draw();
  };
  $('#position-engine').onclick = () => void task(() => evaluate(null));
  $('#cancel-engine').onclick = () => {
    invalidate();
    paintEngine();
  };
  $('#study-level').onchange = () => {
    invalidate();
    paintEngine();
  };
  $('#promotion-cancel').onclick = () => $('#promotion').close();
  $('#shelves').onchange = paintFile;
  const file = async (shelf) => {
    if (!cab) return;
    const on = !cab.main.data.shelves.find((v) => v.id === shelf).games.includes(r.slug);
    await cab.save('me', { action: 'file', game: r.slug, shelf, on });
    paintPrivate();
    status(on ? 'Partie ajoutée à la collection.' : 'Partie retirée de la collection.');
  };
  $('#file-game').onclick = () => task(() => file($('#shelves').value));
  $('#bookmark').onclick = () => task(() => file('favoris'));
  $('#note-input').oninput = (e) => drafts.set(ply, e.target.value);
  $('#note-save').onclick = () =>
    task(async () => {
      const where = ply,
        value = $('#note-input').value,
        data = cab.study.data;
      await cab.save(
        'study',
        { game: r.slug, data: { ...data, notes: { ...data.notes, [where]: value } } },
        r
      );
      if (drafts.get(where) === value) drafts.delete(where);
      paintPrivate();
      paintScore();
      status(value.trim() ? 'Annotation enregistrée.' : 'Annotation effacée.');
    });
  $('#download').onclick = () => {
    const url = URL.createObjectURL(
        new Blob([r.pgn + '\n'], { type: 'application/x-chess-pgn;charset=utf-8' })
      ),
      a = el('a');
    a.href = url;
    a.download = r.slug + '.pgn';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  // Arrow keys over the board move focus between squares. Outside it they replay history.
  document.addEventListener('keydown', (e) => {
    if (
      !prefs().shortcuts ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      $('#promotion').open ||
      e.target.closest?.('input,textarea,select,button,a,summary,[contenteditable=true],#board')
    )
      return;
    const targets = { ArrowLeft: 'go-prev', ArrowRight: 'go-next', Home: 'go-first', End: 'go-last' },
      b = targets[e.key] && $('#' + targets[e.key]);
    if (b && !b.disabled) {
      e.preventDefault();
      b.click();
    }
  });
  window.addEventListener('club-preferences', paintBoard);
  window.addEventListener('pagehide', () => lesson.cancel());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (thinking || calc)) {
      invalidate();
      paintEngine();
    }
  });
  const timer = setInterval(async () => {
    if (!calc || document.hidden) return;
    const token = epoch;
    try {
      await engineAccess();
    } catch (e) {
      if (token === epoch) {
        invalidate();
        paintEngine();
        status(e.message, true);
      }
    }
  }, 8000);
  window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
  draw();
  try {
    const c = await new Cabinet().load();
    await c.loadStudy(r.slug);
    cab = c;
    paintPrivate();
    paintGuide();
    paintScore();
  } catch (e) {
    $('#private-scope').textContent = 'Carnet indisponible : ' + e.message;
  }
}
