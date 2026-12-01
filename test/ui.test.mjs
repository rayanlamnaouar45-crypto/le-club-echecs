/**
 * Contrôles transverses de l'interface : titres, descriptions, repères
 * d'accessibilité et palette des pages reprises.
 * Exécuter avec `npm run test:ui`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(name, root), 'utf8');
const pages = (await readdir(root)).filter((name) => name.endsWith('.html') && !name.startsWith('google'));

test('pages : langue, titre, description et repères d’accessibilité', async () => {
  assert.ok(pages.length >= 19, 'toutes les pages sont inspectées');
  for (const page of pages) {
    const html = await read(page);
    assert.match(html, /<html lang="fr"/, `${page} : langue du document`);

    const title = /<title>([^<]+)<\/title>/.exec(html);
    assert.ok(title, `${page} : titre présent`);
    assert.match(title[1], /Le Club/, `${page} : titre signé Le Club`);
    assert.doesNotMatch(title[1], /—/, `${page} : séparateur « · » unifié`);

    const description = /<meta name="description" content="([^"]+)">/.exec(html);
    assert.ok(description, `${page} : description présente`);
    assert.ok(
      description[1].length >= 60 && description[1].length <= 170,
      `${page} : description de ${description[1].length} caractères (60 à 170 attendus)`
    );

    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${page} : un seul titre de niveau 1`);
    assert.match(html, /class="skip-link" href="#contenu"/, `${page} : lien d’évitement`);
    assert.match(html, /id="contenu"/, `${page} : cible du lien d’évitement`);
  }
});

test('palette : plus de vert hérité sur les pages reprises', async () => {
  const legacy = ['#1d2720', '#1e2c23', '#2b392c', '#344238', '#415648', '#577260', '#16231a', '#1a2a1f', '#44594a', '#3c5242', '#eed392', '#eed39c'];
  for (const file of ['analyse.html', 'entrainement.html', 'bibliotheque.css', 'index.html']) {
    const css = (await read(file)).toLowerCase();
    for (const hex of legacy) {
      assert.equal(css.includes(hex), false, `${file} porte encore ${hex}`);
    }
  }
});

test('palette : les jetons du thème portent les surfaces communes', async () => {
  const atmosphere = await read('club-atmosphere.css');
  for (const token of ['--ink:', '--muted:', '--gold:', '--bg:', '--card:', '--line:', '--radius:']) {
    assert.ok(atmosphere.includes(token), `jeton ${token} défini`);
  }
  assert.match(atmosphere, /::selection/, 'sélection de texte teintée');
  assert.match(atmosphere, /prefers-reduced-motion[^}]*\{[^}]*animation-duration/, 'mouvement réduit respecté');
  assert.match(atmosphere, /scrollbar-color/, 'barres de défilement accordées');
  const ui = await read('club-ui.css');
  assert.match(ui, /:focus-visible\{outline:2px solid #ddc0ff/, 'anneau de focus unique');
});
