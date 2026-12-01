/**
 * Lexique du Club : cohérence du contenu (index, familles, définitions) et
 * comportement des filtres dans jsdom.
 * Exécuter avec `npm run test:lexique`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const html = await readFile(new URL('lexique.html', root), 'utf8');
const script = await readFile(new URL('lexique.js', root), 'utf8');

const familles = new Set(['tactique', 'strategie', 'ouvertures', 'finales', 'regles', 'competition']);

const boot = () => {
  const { window } = new JSDOM(html, { url: 'https://leclub.test/lexique', runScripts: 'outside-only' });
  window.eval(script);
  return { window, document: window.document };
};

const visibles = (document) =>
  [...document.querySelectorAll('.lex-term')].filter((n) => !n.classList.contains('lex-hidden'));

const taper = (window, document, texte) => {
  const champ = document.querySelector('#lex-q');
  champ.value = texte;
  champ.dispatchEvent(new window.Event('input', { bubbles: true }));
};

test('contenu : chaque entrée est définie, classée et rangée sous sa lettre', () => {
  const { window, document } = boot();
  try {
    const entrees = [...document.querySelectorAll('.lex-term')];
    assert.ok(entrees.length >= 60, `lexique fourni : ${entrees.length} entrées`);

    const ids = new Set();
    for (const entree of entrees) {
      const terme = entree.querySelector('dt');
      const definition = entree.querySelector('dd');
      assert.ok(terme?.id, 'chaque terme porte un identifiant');
      assert.ok(!ids.has(terme.id), `identifiant unique : ${terme.id}`);
      ids.add(terme.id);
      assert.match(terme.id, /^terme-[a-z0-9-]+$/, `${terme.id} suit la convention`);
      assert.ok(definition?.textContent.trim().length > 40, `${terme.textContent.trim()} a une vraie définition`);
      assert.ok(familles.has(entree.dataset.theme), `${terme.textContent.trim()} a une famille connue`);

      // La lettre du groupe correspond à l'initiale du terme, accents retirés :
      // « Échec et mat » se range sous E.
      const groupe = entree.closest('.lex-group');
      const initiale = terme.textContent
        .trim()[0]
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      assert.equal(groupe.id, `lettre-${initiale}`, `${terme.textContent.trim()} est rangé sous ${initiale.toUpperCase()}`);
    }

    // L'index alphabétique ne pointe que sur des lettres existantes.
    const liens = [...document.querySelectorAll('.lex-index a')];
    assert.ok(liens.length >= 15, `index alphabétique fourni : ${liens.length} lettres`);
    for (const lien of liens) {
      const cible = lien.getAttribute('href').slice(1);
      assert.ok(document.getElementById(cible), `l’index pointe sur ${cible}`);
    }
    assert.equal(new Set(liens.map((a) => a.getAttribute('href'))).size, liens.length, 'chaque lettre une seule fois');
  } finally {
    window.close();
  }
});

test('recherche : insensible aux accents, à la casse et aux espaces', () => {
  const { window, document } = boot();
  try {
    // La recherche fouille les définitions : « clouage » trouve l'entrée
    // Clouage et l'enfilade, définie comme un « clouage inversé ».
    taper(window, document, '  CLOUAGE  ');
    const trouve = visibles(document).map((n) => n.querySelector('dt').id).sort();
    assert.deepEqual(trouve, ['terme-clouage', 'terme-enfilade']);
    assert.match(document.querySelector('#lex-count').textContent, /2 termes sur \d+/);

    taper(window, document, 'echec');
    const sansAccent = visibles(document).map((n) => n.querySelector('dt').id);
    assert.ok(sansAccent.includes('terme-echec-mat'), '« echec » trouve « Échec et mat »');
    assert.ok(sansAccent.includes('terme-echec-perpetuel'), '« echec » trouve « Échec perpétuel »');

    // Les groupes vidés disparaissent, les autres restent.
    taper(window, document, 'zugzwang');
    assert.equal(visibles(document).length, 1);
    const restants = [...document.querySelectorAll('.lex-group')].filter((g) => !g.hidden);
    assert.deepEqual(restants.map((g) => g.id), ['lettre-z']);
    const indexVisible = [...document.querySelectorAll('.lex-index a')].filter((a) => !a.hidden);
    assert.deepEqual(indexVisible.map((a) => a.textContent), ['Z']);
  } finally {
    window.close();
  }
});

test('familles : les puces filtrent et se cumulent avec la recherche', () => {
  const { window, document } = boot();
  try {
    const puceFinales = document.querySelector('[data-theme-filter="finales"]');
    puceFinales.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const finales = visibles(document);
    assert.ok(finales.length >= 5, `finales : ${finales.length} entrées`);
    for (const entree of finales) assert.equal(entree.dataset.theme, 'finales');
    assert.equal(puceFinales.getAttribute('aria-pressed'), 'true');
    assert.equal(document.querySelector('[data-theme-filter="tout"]').getAttribute('aria-pressed'), 'false');

    // Recherche et famille se combinent.
    taper(window, document, 'opposition');
    const combine = visibles(document).map((n) => n.querySelector('dt').id);
    assert.deepEqual(combine, ['terme-opposition']);

    // Un terme d'une autre famille est exclu même si le texte correspond.
    taper(window, document, 'roque');
    assert.equal(visibles(document).length, 0, 'le roque est une règle, pas une finale');
    assert.equal(document.querySelector('#lex-empty').hidden, false, 'l’état vide s’affiche');

    const reset = document.querySelector('#lex-reset');
    reset.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(visibles(document).length, document.querySelectorAll('.lex-term').length, 'réinitialisation complète');
    assert.equal(document.querySelector('[data-theme-filter="tout"]').getAttribute('aria-pressed'), 'true');
    assert.equal(document.querySelector('#lex-empty').hidden, true);
    assert.equal(document.querySelector('#lex-q').value, '');
  } finally {
    window.close();
  }
});

test('recherche : un mot inconnu laisse un message clair et rien d’autre', () => {
  const { window, document } = boot();
  try {
    taper(window, document, 'zzzz');
    assert.equal(visibles(document).length, 0);
    assert.equal(document.querySelector('#lex-empty').hidden, false);
    assert.match(document.querySelector('#lex-empty').textContent, /Aucun terme ne correspond/);
    assert.equal([...document.querySelectorAll('.lex-group')].every((g) => g.hidden), true, 'aucune lettre vide affichée');
    assert.match(document.querySelector('#lex-count').textContent, /0 termes? sur \d+/);
  } finally {
    window.close();
  }
});

test('mot du jour : un terme défini, relié à sa définition', () => {
  const { window, document } = boot();
  try {
    const carte = document.querySelector('#lex-daily');
    assert.equal(carte.hidden, false, 'la carte du jour s’affiche');
    const nom = document.querySelector('#lex-daily-name').textContent.trim();
    const definition = document.querySelector('#lex-daily-def').textContent.trim();
    assert.ok(nom.length > 2, `terme du jour : « ${nom} »`);
    assert.ok(definition.length > 40, 'la définition accompagne le terme');

    const lien = document.querySelector('#lex-daily-link');
    const cible = lien.getAttribute('href').slice(1);
    const dt = document.getElementById(cible);
    assert.ok(dt, `le lien du jour pointe sur ${cible}`);
    assert.match(dt.textContent, new RegExp(nom.split(' ')[0]), 'le lien mène au terme annoncé');
    assert.match(lien.getAttribute('aria-label'), /Aller à la définition/);
  } finally {
    window.close();
  }
});

test('clavier : « / » ramène à la recherche, « Échap » la vide', () => {
  const { window, document } = boot();
  try {
    const champ = document.querySelector('#lex-q');
    window.document.body.dispatchEvent(new window.KeyboardEvent('keydown', { key: '/', bubbles: true }));
    assert.equal(document.activeElement, champ, '« / » place le curseur dans la recherche');

    taper(window, document, 'zugzwang');
    assert.equal(visibles(document).length, 1);
    champ.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(champ.value, '', '« Échap » vide le champ');
    assert.equal(visibles(document).length, document.querySelectorAll('.lex-term').length, 'toutes les entrées reviennent');

    // Une barre oblique tapée dans un champ reste une barre oblique.
    champ.focus();
    const frappe = new window.KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true });
    champ.dispatchEvent(frappe);
    assert.equal(frappe.defaultPrevented, false, 'le raccourci ne capture pas la frappe dans un champ');
  } finally {
    window.close();
  }
});

test('accueil : le lexique est accessible depuis les tuiles de progression', async () => {
  const accueil = await readFile(new URL('home.html', root), 'utf8');
  const tuile = /<a class="lobby-tile" href="\/lexique">[\s\S]*?<h3>([^<]+)<\/h3>/.exec(accueil);
  assert.ok(tuile, 'une tuile mène au lexique');
  assert.match(tuile[1], /lexique/i);
  const css = await readFile(new URL('club-atmosphere.css', root), 'utf8');
  assert.match(css, /lobby-tiles>\.lobby-tile:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/,
    'une tuile seule en dernière ligne occupe la largeur');
});
