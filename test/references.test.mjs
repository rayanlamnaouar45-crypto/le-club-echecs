/*
 * Contrôles de référence : tout ce que les pages pointent doit exister.
 * Un lien mort ou une ressource absente ne casse aucun test fonctionnel —
 * il casse la page, une fois, chez le visiteur.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { JSDOM } from 'jsdom';

const racine = new URL('../', import.meta.url);
const lire = (nom) => readFile(new URL(nom, racine), 'utf8');
const existe = async (chemin) => {
  try {
    await access(chemin.startsWith('/') ? chemin : new URL(chemin, racine));
    return true;
  } catch {
    return false;
  }
};

const serveur = await lire('online.mjs');
const pages = (await readdir(racine)).filter((nom) => nom.endsWith('.html') && !nom.startsWith('google')).sort();

/** Table `pages` : chaque adresse servie et le fichier qui la porte. */
const routes = new Map([...serveur.matchAll(/'(\/[^']*)':\s*'([^']*)'/g)].map((m) => [m[1], m[2]]));

/** Adresses traitées par du code, pas par la table `pages`. */
const dynamiques = new Set(['/robots.txt', '/sitemap.xml', '/stockfish-license', '/analysis-access', '/library-pieces-license']);
const connue = (chemin) =>
  routes.has(chemin) || dynamiques.has(chemin)
  || /^\/stockfish-18-lite-single\.(js|wasm)$/.test(chemin)
  || chemin.startsWith('/api/');

test('routes : chaque adresse de la table pointe vers un fichier présent', async () => {
  assert.ok(routes.size >= 70, `adresses servies : ${routes.size}`);
  const absents = [];
  for (const [route, fichier] of routes) {
    if (!(await existe(fichier))) absents.push(`${route} → ${fichier}`);
  }
  assert.deepEqual(absents, [], `fichiers absents : ${absents.join(', ')}`);
});

test('liens : chaque lien interne vise une adresse servie', async () => {
  const morts = new Map();
  let total = 0;
  for (const nom of pages) {
    const document = new JSDOM(await lire(nom)).window.document;
    for (const lien of document.querySelectorAll('a[href]')) {
      const href = lien.getAttribute('href');
      if (!href.startsWith('/') || href.startsWith('//')) continue;
      total += 1;
      const chemin = href.split('?')[0].split('#')[0] || '/';
      if (!connue(chemin)) morts.set(href, [...(morts.get(href) ?? []), nom]);
    }
  }
  assert.ok(total >= 900, `liens internes examinés : ${total}`);
  assert.deepEqual([...morts], [], `liens sans cible : ${[...morts].map(([h, p]) => `${h} (${[...new Set(p)].join(', ')})`).join(' · ')}`);
});

test('ressources : scripts, styles, icônes et images des pages sont servis', async () => {
  const absentes = new Map();
  let total = 0;
  for (const nom of pages) {
    const document = new JSDOM(await lire(nom)).window.document;
    const references = [
      ...[...document.querySelectorAll('script[src]')].map((e) => e.getAttribute('src')),
      ...[...document.querySelectorAll('link[href]')]
        .filter((e) => /stylesheet|icon|preload|manifest/.test(e.getAttribute('rel') || ''))
        .map((e) => e.getAttribute('href')),
      ...[...document.querySelectorAll('img[src]')].map((e) => e.getAttribute('src')),
    ];
    for (const reference of new Set(references)) {
      if (/^(https?:)?\/\//.test(reference) || reference.startsWith('data:')) continue;
      total += 1;
      const chemin = reference.replace(/^\//, '').split('?')[0].split('#')[0];
      const adresse = '/' + chemin;
      if (!connue(adresse)) absentes.set(reference, [...(absentes.get(reference) ?? []), nom]);
    }
  }
  assert.ok(total >= 130, `ressources examinées : ${total}`);
  assert.deepEqual([...absentes], [], `ressources absentes : ${[...absentes.keys()].join(', ')}`);
});

test('styles : chaque url() des feuilles de style est servie', async () => {
  const feuilles = (await readdir(racine)).filter((nom) => nom.endsWith('.css'));
  const absentes = [];
  let total = 0;
  for (const feuille of feuilles) {
    const source = await lire(feuille);
    for (const [, brut] of source.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      const url = brut.trim();
      if (/^(data:|https?:|\/\/|#)/.test(url)) continue;
      total += 1;
      const chemin = url.startsWith('/') ? url : '/' + join(dirname(feuille), url);
      if (!connue(chemin)) absentes.push(`${feuille} → ${url}`);
    }
  }
  assert.ok(total >= 2, `url() examinées : ${total}`);
  assert.deepEqual(absentes, [], `cibles absentes : ${absentes.join(', ')}`);
});

test('modules : chaque import local vise un fichier présent et servi', async () => {
  const fichiers = (await readdir(racine)).filter((nom) => /\.(mjs|js)$/.test(nom));
  const absents = [];
  const nonServis = [];
  let total = 0;
  for (const fichier of fichiers) {
    const source = await lire(fichier);
    // Seuls les modules réellement envoyés au navigateur doivent être joignables ;
    // les modules du serveur (services, moteur) ne sont pas des fichiers publics.
    const servi = connue(`/${fichier}`);
    for (const [, cible] of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      total += 1;
      if (!(await existe(join(fichier, '..', cible)))) {
        absents.push(`${fichier} → ${cible}`);
        continue;
      }
      // Un fichier présent sur le disque ne suffit pas : s'il manque dans la
      // table `pages` du serveur, le navigateur reçoit un 404 et la page tombe.
      const nom = cible.replace(/^\.\//, '');
      if (servi && !connue(`/${nom}`)) nonServis.push(`${fichier} → ${cible} (absent de la table pages)`);
    }
    // Les modules du navigateur s'importent aussi en absolu (« /chess-pieces.mjs »).
    for (const [, cible] of source.matchAll(/(?:from|import)\s*\(?\s*['"](\/[^'"]+)['"]/g)) {
      if (!/\.(mjs|js)$/.test(cible)) continue;
      total += 1;
      if (!connue(cible)) nonServis.push(`${fichier} → ${cible} (absent de la table pages)`);
    }
  }
  assert.ok(total >= 50, `imports locaux : ${total}`);
  assert.deepEqual(absents, [], `imports sans fichier : ${absents.join(', ')}`);
  assert.deepEqual(nonServis, [], `imports non servis : ${nonServis.join(', ')}`);
});

test('licence des pièces : toute page qui les dessine porte le crédit', async () => {
  const modules = new Map();
  const fichiers = (await readdir(racine)).filter((nom) => /\.(mjs|js)$/.test(nom));
  for (const fichier of fichiers) {
    const source = await lire(fichier);
    // Les modules du navigateur s'importent en absolu (« /chess-pieces.mjs »)
    // autant qu'en relatif : les deux formes comptent.
    modules.set(
      fichier,
      [...source.matchAll(/(?:from|import)\s*\(?\s*['"](?:\.\/|\/)([^'"]+)['"]/g)].map((m) => m[1]),
    );
  }
  // Fermeture des imports depuis un point d'entrée.
  const utilise = (depart) => {
    const vus = new Set();
    const pile = [depart];
    while (pile.length) {
      const module = pile.pop();
      if (vus.has(module)) continue;
      vus.add(module);
      for (const suivant of modules.get(module) ?? []) pile.push(suivant);
    }
    return vus.has('chess-pieces.mjs');
  };

  const sansCredit = [];
  let concernes = 0;
  for (const nom of pages) {
    const html = await lire(nom);
    const document = new JSDOM(html).window.document;
    const scripts = [...document.querySelectorAll('script[src]')].map((e) => e.getAttribute('src').replace(/^\//, ''));
    // Les scripts en ligne peuvent importer des modules : on lit leur texte aussi.
    const enLigne = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const importe = scripts.some(utilise) || enLigne.some((code) => /chess-pieces\.mjs/.test(code));
    if (!importe) continue;
    concernes += 1;
    if (!html.includes('href="/pieces-license"')) sansCredit.push(nom);
  }
  assert.ok(concernes >= 6, `pages qui dessinent les pièces : ${concernes}`);
  assert.deepEqual(sansCredit, [], `pages sans crédit : ${sansCredit.join(', ')}`);
});

test('appels : chaque action demandée par un script existe ailleurs que dans ce script', async () => {
  // Un nom d'action renommé côté serveur casserait un bouton sans bruit :
  // le clic appellerait une action que personne ne traite.
  const scripts = (await readdir(racine)).filter((nom) => /\.(js|mjs)$/.test(nom));
  const contenus = new Map();
  for (const nom of scripts) contenus.set(nom, await lire(nom));

  const orphelins = [];
  let examinees = 0;
  for (const [nom, source] of contenus) {
    for (const trouve of source.matchAll(/api\(\s*'([a-z-]+)'/g)) {
      const action = trouve[1];
      examinees += 1;
      const ailleur = [...contenus].some(([autre, texte]) => autre !== nom && texte.includes(`'${action}'`));
      if (!ailleur) orphelins.push(`${action} (appelée par ${nom})`);
    }
  }
  assert.ok(examinees >= 40, `actions examinées : ${examinees}`);
  assert.deepEqual(orphelins, [], `actions sans traitement : ${orphelins.join(' · ')}`);
});
