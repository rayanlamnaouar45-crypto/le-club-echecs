import { Engine, apply, uci } from '../bot-engine.mjs';
import { explanation, levels, lineFacts } from '../coach-core.mjs';
import { Chess } from '../chess.js';
export async function engineAccess() {
  const r = await fetch('/analysis-access', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Error('Impossible de vérifier l’accès au moteur.');
  if ((await r.json()).allowed !== true)
    throw Error('Stockfish est suspendu pendant une partie classée du Club.');
}
export function lessonText(g, best, played, choice, level) {
  const move = choice ? apply(new Chess(g.fen()), choice) : null,
    matched = best.line[0] === choice;
  const compared = !!played && Math.min(played.depth, best.depth) >= 8 && played.depth === best.depth;
  const judgment =
    compared && !matched ? { best, played, playedLine: played.line, depth: best.depth } : null;
  let verdict = 'Premier choix de Stockfish';
  if (choice)
    verdict = matched
      ? 'Ton coup est le premier choix du moteur.'
      : !compared
        ? 'Autre coup légal : profondeur insuffisante pour mesurer l’écart.'
        : best.type === 'cp' && played.type === 'cp' && Math.abs(best.n - played.n) <= 35
          ? 'Une alternative proche dans cette recherche.'
          : best.type === 'mate' && played.type === 'mate' && best.n > 0 && played.n > 0
            ? 'Ton coup conserve aussi un mat dans la recherche.'
            : best.type === 'mate' && played.type === 'mate' && best.n < 0 && played.n < 0
              ? 'Les deux lignes calculées mènent à un mat contre ton camp.'
              : best.type === 'cp' && played.type === 'cp' && played.n > best.n
                ? 'Les deux recherches ne permettent pas de conclure à une perte.'
                : 'Le moteur préfère une autre continuation à cette profondeur.';
  const reading = explanation(
    { fen: g.fen(), lines: [best], played: move, judgment, base: g.history().length },
    'Pourquoi ce coup ?',
    level
  );
  return {
    verdict,
    reading,
    attemptLine:
      played && !matched ? lineFacts(g.fen(), played.line, level === 'Débutant' ? 3 : 5) : null,
    line: lineFacts(g.fen(), best.line, levels.indexOf(level) === 0 ? 3 : 7),
    depth: best.depth,
    compared,
  };
}
export class Lesson {
  engine = null;
  epoch = 0;
  cancel() {
    this.epoch++;
    this.engine?.cancel();
    this.engine = null;
  }
  async evaluate(g, choice, level) {
    this.cancel();
    const epoch = this.epoch,
      engine = (this.engine = new Engine());
    const current = () => {
      if (epoch !== this.epoch) throw new DOMException('Position modifiée', 'AbortError');
    };
    try {
      if (g.isGameOver())
        throw Error('La position est terminée. Reviens en arrière pour étudier une décision.');
      const depth = level === 'Avancé' ? 13 : 10;
      await engineAccess();
      current();
      const settings = { depth, ms: 2500, pv: 1 },
        r = await engine.search(g, settings);
      current();
      const best = r.rows.find((v) => v.line[0] === r.best);
      if (!best || !lineFacts(g.fen(), best.line, 7))
        throw Error('Stockfish n’a pas fourni de ligne vérifiable.');
      let played = choice === r.best ? best : null;
      if (choice && !played) {
        if (!g.moves({ verbose: true }).some((m) => uci(m) === choice))
          throw Error('Coup proposé illégal.');
        const other = await engine.search(g, { ...settings, depth: best.depth, only: choice });
        current();
        played = other.rows.find((v) => v.line[0] === choice && lineFacts(g.fen(), v.line, 7));
      }
      await engineAccess();
      current();
      return lessonText(g, best, played, choice, level);
    } finally {
      engine.cancel();
      if (this.engine === engine) this.engine = null;
    }
  }
}
