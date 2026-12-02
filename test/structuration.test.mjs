/**
 * Données structurées du lexique : le bloc JSON-LD décrit-il vraiment ce que
 * la page affiche, et reste-t-il fabriqué par le même outil ?
 * Exécuter avec `npm run test:structuration`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { construireBloc, reecrire, MARQUE_DEBUT, MARQUE_FIN, ADRESSE } from '../outils/lexique-jsonld.mjs';

const root = new URL('..', import.meta.url);
const html = await readFile(new URL('lexique.html', root), 'utf8');

const blocEntre = (texte) => {
  const debut = texte.indexOf(MARQUE_DEBUT);
  const fin = texte.indexOf(MARQUE_FIN);
  assert.ok(debut !== -1 && fin !== -1, 'marqueurs du bloc JSON-LD présents');
  return texte.slice(debut + MARQUE_DEBUT.length, fin);
};

const donnees = () => {
  const bloc = blocEntre(html);
  const balise = bloc.match(/<script type="application\/ld\+json">\n?([\s\S]*?)\n?<\/script>/);
  assert.ok(balise, 'balise <script type="application/ld+json"> dans le bloc');
  return JSON.parse(balise[1]);
};

test('le bloc est unique, bien formé et rechargeable', () => {
  assert.equal(html.split(MARQUE_DEBUT).length - 1, 1, 'un seul marqueur de début');
  assert.equal(html.split(MARQUE_FIN).length - 1, 1, 'un seul marqueur de fin');
  assert.ok(html.indexOf(MARQUE_DEBUT) < html.indexOf('</head>'), 'le bloc vit dans <head>');
  assert.equal((blocEntre(html).match(/<\/script>/g) ?? []).length, 1, 'une seule balise script');
  assert.doesNotThrow(() => donnees(), 'le JSON se lit');
});

test('le JSON-LD décrit les 84 termes de la page, dans le même ordre', () => {
  const json = donnees();
  assert.equal(json['@context'], 'https://schema.org');
  assert.equal(json['@type'], 'DefinedTermSet');
  assert.equal(json.inLanguage, 'fr');
  assert.match(json.url, /^https:\/\//);

  const { window } = new JSDOM(html);
  const document = window.document;
  const termes = [...document.querySelectorAll('.lex-term')];
  assert.equal(json.hasDefinedTerm.length, termes.length, 'un DefinedTerm par entrée');

  const attendus = termes.map((entree) => {
    const titre = entree.querySelector('dt');
    return {
      nom: [...titre.childNodes]
        .filter((noeud) => !(noeud.nodeType === 1 && noeud.classList.contains('lex-tag')))
        .map((noeud) => noeud.textContent)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
      ancre: titre.id,
    };
  });

  json.hasDefinedTerm.forEach((terme, rang) => {
    assert.equal(terme['@type'], 'DefinedTerm');
    assert.equal(terme.name, attendus[rang].nom, `nom du terme ${rang}`);
    assert.ok(terme.description.length > 40, `définition de « ${terme.name} » développée`);
    assert.ok(!/Voir aussi/.test(terme.description), 'les renvois ne sont pas des définitions');
    assert.equal(terme.url, `${ADRESSE}/lexique#${attendus[rang].ancre}`);
    assert.ok(document.getElementById(attendus[rang].ancre), `ancre #${attendus[rang].ancre} dans la page`);
  });
  window.close();
});

test('les données structurées ne peuvent pas se désynchroniser de la page', () => {
  const attendu = construireBloc(html);
  assert.equal(
    html.includes(attendu),
    true,
    'lexique.html : bloc JSON-LD périmé — lancer `npm run maj-jsonld`'
  );
  assert.equal(reecrire(html), html, 'réécrire une page à jour ne change rien');
  // Un terme ajouté dans la page apparaît au prochain passage de l'outil.
  const modifie = html.replace('</body>', '<div class="lex-term" data-theme="regles"><dt id="terme-essai">Essai<span class="lex-tag">Règles</span></dt><dd>Une définition d’essai assez longue pour ressembler aux vraies.</dd></div></body>');
  const apres = reecrire(modifie);
  assert.ok(apres.includes('"name": "Essai"'), 'un nouveau terme entre dans le bloc');
});

test('partage social : chaque page annonce une adresse absolue cohérente', async () => {
  const { readdir } = await import('node:fs/promises');
  const pages = (await readdir(root)).filter((nom) => nom.endsWith('.html') && !nom.startsWith('google'));
  assert.equal(pages.length >= 21, true, `pages : ${pages.length}`);
  for (const nom of pages) {
    const html = await readFile(new URL(nom, root), 'utf8');
    const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html);
    const ogUrl = /<meta property="og:url" content="([^"]+)">/.exec(html);
    const ogImage = /<meta property="og:image" content="([^"]+)">/.exec(html);
    assert.ok(canonical && ogUrl && ogImage, `${nom} : métadonnées de partage`);
    assert.equal(ogUrl[1], `${ADRESSE}${canonical[1]}`, `${nom} : og:url suit l’adresse canonique`);
    assert.match(ogImage[1], /^https:\/\//, `${nom} : og:image en adresse absolue`);
    assert.ok(ogImage[1].startsWith(ADRESSE), `${nom} : même domaine que le site`);
  }
  // Une seule adresse publique dans tout le dépôt : celle du générateur JSON-LD.
  assert.match(ADRESSE, /^https:\/\/[a-z0-9.-]+$/, 'adresse du site sans barre finale');
});
