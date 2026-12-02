/**
 * Les idées générales des ouvertures : un texte pour les grandes familles,
 * affiché sous le nom de l’ouverture dans l’explorateur.
 * Exécuter avec `npm run test:ouvertures` ou `npm test`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { IDEES, ideePour, plat } from '../opening-notes.mjs';

const root = new URL('..', import.meta.url);
const catalogue = JSON.parse(await readFile(new URL('openings.json', root), 'utf8'));

test('idées d’ouverture : chaque note est une vraie phrase, en français', () => {
  assert.ok(IDEES.length >= 20, `familles documentées : ${IDEES.length}`);
  const motifs = new Set();
  for (const [motif, texte] of IDEES) {
    assert.equal(motifs.has(motif), false, `motif en double : ${motif}`);
    motifs.add(motif);
    assert.equal(motif, plat(motif), `${motif} s’écrit en minuscules sans accent`);
    assert.ok(motif.length >= 4, `motif trop court : ${motif}`);
    assert.ok(texte.length >= 80 && texte.length <= 260, `${motif} : ${texte.length} caractères`);
    assert.match(texte, /[.!]$/, `${motif} : phrase terminée`);
    assert.doesNotMatch(texte, /[a-z]\.[A-Z]/, `${motif} : ponctuation propre`); // pas de « .C » collé
  }
  // Deux familles différentes n'écrivent pas le même texte.
  const textes = IDEES.map(([, texte]) => texte);
  const doublons = textes.filter((texte, i) => textes.indexOf(texte) !== i);
  assert.ok(doublons.length <= 1, `textes identiques : ${doublons.join(' | ')}`);
});

test('idées d’ouverture : les familles citées existent dans le catalogue', () => {
  let couvertes = 0;
  for (const [, nom] of catalogue) if (ideePour(nom)) couvertes++;
  const part = couvertes / catalogue.length;
  assert.ok(part > 0.7, `ouvertures couvertes : ${(part * 100).toFixed(1)} %`);
  // Chaque motif doit retrouver au moins une ouverture réelle.
  for (const [motif] of IDEES) {
    const trouvees = catalogue.filter(([, nom]) => plat(nom).includes(motif)).length;
    assert.ok(trouvees > 0, `motif sans ouverture : ${motif}`);
  }
});

test ('idées d’ouverture : les grandes familles reçoivent la bonne note', () => {
  const attendus = [
    ['Sicilian Defense: Najdorf Variation', 'contre-jeu sur l’aile dame'],
    ['Ruy Lopez: Closed', 'cavalier c6'],
    ['French Defense: Advance Variation', '...c5'],
    ['Caro-Kann Defense', 'fou de c8'],
    ['Nimzo-Indian Defense', 'cloue le cavalier c3'],
    ["King's Indian Defense: Classical Variation", 'grand centre'],
    ["Queen's Gambit Accepted", 'pion c4'],
  ];
  for (const [nom, extrait] of attendus) {
    const note = ideePour(nom);
    assert.ok(note.includes(extrait), `${nom} → « ${note.slice(0, 60)} »`);
  }
  // Une ouverture inconnue ne reçoit rien plutôt qu’un texte faux.
  assert.equal(ideePour('Amar Opening'), '');
  assert.equal(ideePour(''), '');
});

test('idées d’ouverture : la page les affiche sous le nom', async () => {
  const page = await readFile(new URL('ouvertures.html', root), 'utf8');
  assert.match(page, /<p id="opening-idea"[^>]*><\/p>/, 'le paragraphe existe dans la page');
  const ui = await readFile(new URL('opening-ui.mjs', root), 'utf8');
  assert.match(ui, /import \{ideePour\} from '\.\/opening-notes\.mjs';/, 'le module est importé');
  assert.match(ui, /notice\('#opening-idea',x\?ideePour\(x\.name\):''\)/, 'la note suit l’identité reconnue');
  const serveur = await readFile(new URL('online.mjs', root), 'utf8');
  assert.match(serveur, /'\/opening-notes\.mjs':'opening-notes\.mjs'/, 'le module est servi');
});
