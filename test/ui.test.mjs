/**
 * Contrôles transverses de l'interface : titres, descriptions, repères
 * d'accessibilité et palette des pages reprises.
 * Exécuter avec `npm run test:ui`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { notFoundPage } from '../not-found.mjs';

const root = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(name, root), 'utf8');
const pages = (await readdir(root)).filter((name) => name.endsWith('.html') && !name.startsWith('google'));

/** Adresse publique de chaque page (source : la table de routes d'online.mjs). */
const routes = {
  'home.html': '/', 'index.html': '/jouer', 'bibliotheque.html': '/bibliotheque',
  'correspondance.html': '/correspondance', 'parametres.html': '/parametres', 'defis.html': '/defis',
  'clubs.html': '/clubs', 'coach.html': '/coach', 'statistiques.html': '/statistiques', 'direct.html': '/direct',
  'ouvertures.html': '/ouvertures', 'classements.html': '/classements', 'communaute.html': '/communaute',
  'tournois.html': '/tournois', 'compte.html': '/compte', 'joueurs.html': '/joueurs',
  'matchmaking.html': '/matchmaking', 'analyse.html': '/analyse', 'entrainement.html': '/entrainement',
  'online.html': '/salon', 'lexique.html': '/lexique',
};

test('pages : langue, titre, description et repères d’accessibilité', async () => {
  assert.ok(pages.length >= 19, 'toutes les pages sont inspectées');
  for (const page of pages) {
    const html = await read(page);
    assert.match(html, /<html lang="fr"/, `${page} : langue du document`);

    const title = /<title>([^<]+)<\/title>/.exec(html);
    assert.ok(title, `${page} : titre présent`);
    assert.match(title[1], /Le Club/, `${page} : titre signé Le Club`);
    assert.doesNotMatch(title[1], /—/, `${page} : séparateur « · » unifié`);
    // Un titre trop court ne dit rien à un moteur de recherche, un titre trop
    // long est coupé dans les résultats : la fenêtre utile va de 20 à 60 signes.
    assert.ok(
      title[1].length >= 20 && title[1].length <= 60,
      `${page} : titre de ${title[1].length} signes (20 à 60 attendus)`
    );

    const description = /<meta name="description" content="([^"]+)">/.exec(html);
    assert.ok(description, `${page} : description présente`);
    assert.ok(
      description[1].length >= 60 && description[1].length <= 170,
      `${page} : description de ${description[1].length} caractères (60 à 170 attendus)`
    );

    const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html);
    assert.ok(canonical, `${page} : adresse canonique`);
    assert.equal(canonical[1], routes[page], `${page} : l’adresse canonique est celle de la page`);
    const ogTitle = /<meta property="og:title" content="([^"]+)">/.exec(html);
    assert.ok(ogTitle, `${page} : titre de partage`);
    assert.equal(ogTitle[1], title[1], `${page} : le titre de partage reprend le titre de la page`);
    const ogDescription = /<meta property="og:description" content="([^"]+)">/.exec(html);
    assert.ok(ogDescription, `${page} : description de partage`);
    assert.equal(ogDescription[1], description[1], `${page} : la description de partage reprend celle de la page`);
    // Adresses absolues : les applications de messagerie ne résolvent pas un
    // chemin relatif, elles afficheraient donc un aperçu sans image.
    assert.match(
      html,
      /<meta property="og:image" content="https:\/\/le-club-echecs\.onrender\.com\/club-hero\.jpg">/,
      `${page} : image de partage en adresse absolue`
    );
    const ogUrl = /<meta property="og:url" content="([^"]+)">/.exec(html);
    assert.ok(ogUrl, `${page} : adresse de partage`);
    assert.equal(ogUrl[1], `https://le-club-echecs.onrender.com${canonical[1]}`, `${page} : adresse de partage absolue`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `${page} : carte de partage large`);

    assert.match(html, /<link rel="icon" href="\/favicon.svg" type="image\/svg\+xml">/, `${page} : icône d’onglet`);
    assert.match(html, /<meta name="theme-color" content="#110e1a">/, `${page} : couleur de thème pour la barre du navigateur`);
    assert.match(html, /<noscript><p class="club-noscript">[^<]*JavaScript/, `${page} : message sans JavaScript`);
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
  assert.match(atmosphere, /::file-selector-button/, 'les champs de fichier sont habillés');
  const uiBase = await read('club-ui.css');
  for (const vert of ['#17251b', '#506b58', '#283b2e', '#3f5443']) {
    assert.equal(uiBase.includes(vert), false, `la base partagée ne porte plus ${vert}`);
  }
  for (const vert of ['#263632', '#b4d89b', '#333c37', '#f1e7ca', '#8ba581', '#b9e0a2', '#242a2d', '#475350', '#19281d', '#253f2d']) {
    assert.equal(atmosphere.includes(vert), false, `l’accueil ne porte plus ${vert}`);
  }
  assert.match(atmosphere, /@media print\{[\s\S]*@page\{margin:12mm\}/, 'marges d’impression');
  assert.match(atmosphere, /@media print\{[\s\S]*print-color-adjust:exact/, 'couleurs conservées à l’impression');
  assert.match(atmosphere, /@media print\{[\s\S]*\.club-nav,[^}]*display:none!important/, 'navigation retirée à l’impression');
  assert.match(atmosphere, /input\[type=range\]\{height:36px/, 'curseur confortable sur grand écran');
  assert.match(atmosphere, /max-width: 860px\)\{[\s\S]*input\[type=range\]\{height:44px/, 'curseur tactile sur téléphone');
});

test('pages : structure accessible (identifiants, contrôles, renvois ARIA)', async () => {
  for (const page of pages) {
    const html = await read(page);
    const { window } = new JSDOM(html);
    const document = window.document;
    try {
      const ids = [...document.querySelectorAll('[id]')].map((node) => node.id);
      const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
      assert.deepEqual(duplicates, [], `${page} : identifiants uniques`);

      const nav = document.querySelector('.club-nav');
      if (nav) {
        const route = routes[page];
        assert.ok(route, `${page} : la page a une adresse connue`);
        const current = [...nav.querySelectorAll('[aria-current="page"]')];
        assert.ok(current.length, `${page} : la navigation signale la page courante`);
        for (const link of current) {
          assert.equal(new URL(link.getAttribute('href'), 'https://leclub.test').pathname, route,
            `${page} : seule l’adresse de la page est marquée courante`);
        }
        for (const drop of nav.querySelectorAll('details.club-drop')) {
          const inside = drop.querySelector('[aria-current="page"]');
          assert.equal(drop.hasAttribute('data-current'), Boolean(inside),
            `${page} : le menu déroulant qui contient la page courante est signalé`);
        }
        const desktop = [...nav.querySelectorAll('.club-drop-list a')].map((a) => a.getAttribute('href')).sort();
        const mobile = [...nav.querySelectorAll('.mobile-links a')].map((a) => a.getAttribute('href')).sort();
        assert.deepEqual(mobile, desktop, `${page} : le menu mobile propose les mêmes liens que le menu large`);
      }

      for (const field of document.querySelectorAll('input,select,textarea')) {
        if (field.closest('[hidden]') || ['hidden', 'file'].includes(field.type)) continue;
        const label = field.id && document.querySelector(`label[for="${field.id}"]`);
        const named =
          field.getAttribute('aria-label') || field.getAttribute('aria-labelledby') || field.getAttribute('title');
        assert.ok(label || field.closest('label') || named, `${page} : le champ ${field.id || field.name} est libellé`);
      }

      for (const button of document.querySelectorAll('button:not([type])')) {
        assert.ok(button.closest('form'), `${page} : le bouton ${button.id || button.className} déclare son type hors formulaire`);
      }

      for (const node of document.querySelectorAll('[aria-labelledby],[aria-describedby]')) {
        for (const attribute of ['aria-labelledby', 'aria-describedby']) {
          for (const ref of (node.getAttribute(attribute) || '').split(/\s+/).filter(Boolean)) {
            assert.ok(document.getElementById(ref), `${page} : ${attribute} pointe sur un identifiant existant (${ref})`);
          }
        }
      }

      for (const field of document.querySelectorAll('input,select,textarea')) {
        const type = (field.getAttribute('type') || '').toLowerCase();
        if (['hidden', 'submit', 'button', 'reset'].includes(type) || field.hidden) continue;
        const labelled = field.getAttribute('aria-label') || field.getAttribute('aria-labelledby') ||
          (field.id && document.querySelector(`label[for="${field.id}"]`)) || field.closest('label');
        assert.ok(labelled, `${page} : chaque champ a une étiquette (${field.id || field.tagName})`);
      }

      for (const table of document.querySelectorAll('table')) {
        assert.ok(
          table.querySelector('caption') || table.getAttribute('aria-label') || table.getAttribute('aria-labelledby'),
          `${page} : chaque tableau porte un nom`
        );
        for (const th of table.querySelectorAll('th')) {
          assert.ok(th.getAttribute('scope'), `${page} : chaque en-tête de tableau indique sa portée`);
        }
      }

      for (const nav of document.querySelectorAll('nav')) {
        assert.ok(
          nav.getAttribute('aria-label') || nav.getAttribute('aria-labelledby'),
          `${page} : chaque navigation porte un nom accessible`
        );
      }

      const levels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((heading) => Number(heading.tagName[1]));
      for (let index = 1; index < levels.length; index += 1) {
        assert.ok(
          levels[index] - levels[index - 1] <= 1,
          `${page} : pas de saut de niveau (h${levels[index - 1]} → h${levels[index]})`
        );
      }
    } finally {
      window.close();
    }
  }
});

test('page 404 : autonome, en français et reliée au site', () => {
  const { window } = new JSDOM(notFoundPage, { url: 'https://leclub.test/inconnu' });
  const document = window.document;
  try {
    assert.equal(document.documentElement.lang, 'fr');
    assert.match(document.title, /Page introuvable · Le Club/);
    assert.match(document.querySelector('h1').textContent, /n’existe pas/);
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.equal(document.querySelector('main').id, 'contenu');
    const links = [...document.querySelectorAll('nav a')].map((node) => node.getAttribute('href'));
    assert.deepEqual(links, ['/', '/jouer', '/bibliotheque', '/entrainement']);
    assert.ok(document.querySelector('nav').getAttribute('aria-label'), 'la navigation est nommée');
    assert.equal(document.querySelectorAll('script').length, 0, 'aucun script sur la page d’erreur');
    assert.match(notFoundPage, /href="\/club-ui\.css"/);
    assert.match(notFoundPage, /href="\/club-atmosphere\.css"/);
  } finally {
    window.close();
  }
});

test('icône d’onglet : SVG autonome et vectoriel', async () => {
  const svg = await readFile(new URL('../favicon.svg', import.meta.url), 'utf8');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /role="img"/);
  assert.ok(!/<image|xlink:href|href="http/.test(svg), 'aucune dépendance externe');
});

test('boutons : chacun déclare son type, aucun ne peut soumettre par accident', async () => {
  let total = 0;
  const fautifs = [];
  for (const nom of pages) {
    const d = new JSDOM(await read(nom)).window.document;
    for (const bouton of d.querySelectorAll('button')) {
      total += 1;
      const type = bouton.getAttribute('type');
      const nomLisible = bouton.id || bouton.className || bouton.textContent.trim().slice(0, 24) || '(sans nom)';
      if (!type) fautifs.push(`${nom} → ${nomLisible} : pas de type`);
      else if (!['submit', 'button', 'reset'].includes(type)) fautifs.push(`${nom} → ${nomLisible} : type « ${type} » inattendu`);
      // Un bouton dans un formulaire doit être soit soumis exprès, soit neutre.
      if (bouton.closest('form') && type === 'reset') fautifs.push(`${nom} → ${nomLisible} : reset dans un formulaire`);
    }
  }
  assert.deepEqual(fautifs, [], fautifs.join(' · '));
  assert.ok(total >= 250, `boutons vérifiés : ${total}`);
});

test('titres : chacun est unique, court et propre à sa page', async () => {
  const vus = new Map();
  for (const nom of pages) {
    const titre = new JSDOM(await read(nom)).window.document.title.trim();
    assert.ok(titre.length <= 65, `${nom} : titre de ${titre.length} caractères`);
    assert.ok(!/\s{2,}/.test(titre), `${nom} : pas de double espace dans le titre`);
    assert.ok(!/\|\s*$|^\s*\|/.test(titre), `${nom} : pas de séparateur orphelin`);
    assert.ok(vus.has(titre) === false, `${nom} : « ${titre} » est déjà le titre de ${vus.get(titre)}`);
    vus.set(titre, nom);
  }
  assert.ok(vus.size >= 20, `titres distincts : ${vus.size}`);
});

test('manifeste : chaque page le déclare, et il décrit bien le site', async () => {
  const manifeste = JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifeste.name, 'Le Club · Échecs en ligne');
  assert.equal(manifeste.short_name, 'Le Club', 'un nom court pour l’écran d’accueil');
  assert.equal(manifeste.lang, 'fr');
  assert.equal(manifeste.start_url, '/');
  assert.equal(manifeste.scope, '/');
  assert.equal(manifeste.display, 'standalone');
  assert.equal(manifeste.theme_color, manifeste.background_color, 'la couleur de thème suit celle du fond');
  assert.ok(manifeste.icons.length >= 1, 'au moins une icône');
  for (const icone of manifeste.icons) {
    await access(new URL(icone.src.slice(1), new URL('../', import.meta.url)));
    assert.equal(icone.type, 'image/svg+xml');
  }
  for (const raccourci of manifeste.shortcuts ?? []) {
    assert.ok(raccourci.url.startsWith('/'), `${raccourci.name} : adresse interne`);
    assert.ok(raccourci.name.length <= 12, `${raccourci.name} : nom court`);
  }
  for (const nom of pages) {
    const document = new JSDOM(await read(nom)).window.document;
    const lien = document.querySelector('link[rel="manifest"]');
    assert.ok(lien, `${nom} : lien vers le manifeste`);
    assert.equal(lien.getAttribute('href'), '/manifest.webmanifest');
  }
});

test('structure : un seul h1 et un seul main par page, sans saut de niveau', async () => {
  for (const nom of pages) {
    const document = new JSDOM(await read(nom)).window.document;
    assert.equal(document.querySelectorAll('main').length, 1, `${nom} : un seul main`);
    assert.equal(document.querySelectorAll('h1').length, 1, `${nom} : un seul h1`);
    let precedent = 0;
    const sauts = [];
    for (const titre of document.querySelectorAll('h1,h2,h3,h4,h5,h6')) {
      const niveau = Number(titre.tagName[1]);
      if (precedent && niveau > precedent + 1) sauts.push(`h${precedent} → h${niveau} (${titre.textContent.trim().slice(0, 30)})`);
      precedent = niveau;
    }
    assert.deepEqual(sauts, [], `${nom} : sauts de niveau ${sauts.join(' · ')}`);
  }
});

test('styles : tout fichier qui anime respecte « réduire les animations »', async () => {
  const feuilles = (await readdir(root)).filter((nom) => nom.endsWith('.css'));
  assert.ok(feuilles.length >= 10, `feuilles examinées : ${feuilles.length}`);
  const oublis = [];
  let animees = 0;
  for (const feuille of feuilles) {
    const source = await read(feuille);
    if (!/transition\s*:|animation\s*:/.test(source)) continue;
    animees += 1;
    if (!/prefers-reduced-motion/.test(source)) oublis.push(feuille);
  }
  assert.ok(animees >= 4, `feuilles animées : ${animees}`);
  assert.deepEqual(oublis, [], `animations non atténuées : ${oublis.join(', ')}`);
});

test('navigation : la même sur toutes les pages, avec la page courante marquée', async () => {
  const serveur = await read('online.mjs');
  const routesDuFichier = new Map();
  for (const [, route, fichier] of serveur.matchAll(/'(\/[^']*)':\s*'([^']*)'/g)) {
    routesDuFichier.set(fichier, [...(routesDuFichier.get(fichier) ?? []), route]);
  }

  const liens = new Map();
  const actuels = new Map();
  for (const nom of pages) {
    const document = new JSDOM(await read(nom)).window.document;
    const nav = [...document.querySelectorAll('nav')].find((element) => element.querySelector('.club-drop'));
    assert.ok(nav, `${nom} : barre de navigation`);
    liens.set(nom, [...nav.querySelectorAll('a')].map((lien) => lien.getAttribute('href')));
    actuels.set(nom, [...nav.querySelectorAll('a[aria-current]')]);
  }

  const reference = liens.get('analyse.html');
  assert.equal(reference.length, 20, `liens de la navigation : ${reference.length}`);
  const ecarts = [];
  for (const [nom, siens] of liens) {
    const manquants = reference.filter((href) => !siens.includes(href));
    const enPlus = siens.filter((href) => !reference.includes(href));
    if (manquants.length || enPlus.length) {
      ecarts.push(`${nom} (manquants : ${manquants.join(', ') || '—'} ; en plus : ${enPlus.join(', ') || '—'})`);
    }
  }
  assert.deepEqual(ecarts, [], `navigations différentes : ${ecarts.join(' · ')}`);

  // La page courante est marquée pour les lecteurs d'écran, une seule fois.
  const fautes = [];
  for (const [nom, marques] of actuels) {
    const routes = routesDuFichier.get(nom) ?? [];
    if (marques.length > 1) fautes.push(`${nom} : ${marques.length} marques`);
    for (const marque of marques) {
      const href = marque.getAttribute('href');
      if (marque.getAttribute('aria-current') !== 'page') fautes.push(`${nom} : aria-current « ${marque.getAttribute('aria-current')} »`);
      if (!routes.includes(href)) fautes.push(`${nom} : marque ${href}, page attendue ${routes.join(' ou ')}`);
    }
    if (routes.some((route) => reference.includes(route)) && marques.length === 0) {
      fautes.push(`${nom} : présente dans la navigation mais non marquée`);
    }
  }
  assert.deepEqual(fautes, [], fautes.join(' · '));
});
