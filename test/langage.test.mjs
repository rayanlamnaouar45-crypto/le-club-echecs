/**
 * Langage : les textes montrés à un visiteur ne parlent pas d'infrastructure.
 *
 * Un joueur n'a que faire de PostgreSQL, de Neon ou d'une variable
 * d'environnement. Quand un service manque, la page doit dire que ce n'est pas
 * de sa faute et quoi faire. Exécuter avec `npm run test:langage`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const racine = new URL('../', import.meta.url);
const lire = (nom) => readFile(new URL(nom, racine), 'utf8');

/** Retire les commentaires : un commentaire peut bien parler d'infrastructure. */
const sansCommentaires = (source) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .split('\n')
    .map((ligne) => ligne.replace(/(^|[^:])\/\/.*$/, '$1'))
    .join('\n');

const JARGON = /PostgreSQL|Neon|DATABASE_URL|pg\s*:|SQLite/i;

/** Tous les textes entre guillemets d'un fichier. */
const textes = (source) => [
  ...[...source.matchAll(/'([^'\n]{1,240})'/g)].map((m) => m[1]),
  ...[...source.matchAll(/"([^"\n]{1,240})"/g)].map((m) => m[1]),
  ...[...source.matchAll(/`([^`]{1,240})`/g)].map((m) => m[1]),
];

test('langage : aucun message montré ne cite l’infrastructure', async () => {
  const fichiers = (await readdir(racine)).filter((nom) => /\.(mjs|js)$/.test(nom));
  assert.ok(fichiers.length >= 40, `fichiers inspectés : ${fichiers.length}`);
  const fuites = [];
  for (const fichier of fichiers) {
    if (fichier === 'messages.mjs') continue; // ses commentaires expliquent la règle
    const propre = sansCommentaires(await lire(fichier));
    for (const texte of textes(propre)) {
      // Un identifiant (`node:sqlite`, un nom de fichier) n'est pas un message :
      // une phrase destinée à un visiteur contient un espace.
      if (!texte.includes(' ')) continue;
      if (JARGON.test(texte)) fuites.push(`${fichier} : « ${texte.slice(0, 70)} »`);
    }
  }
  assert.deepEqual(fuites, [], `textes qui parlent d’infrastructure :\n${fuites.join('\n')}`);
});

test('langage : les textes de panne disent quoi faire', async () => {
  const messages = await import(new URL('messages.mjs', racine));
  const noms = Object.keys(messages);
  assert.ok(noms.length >= 3, `textes partagés : ${noms.length}`);
  for (const nom of noms) {
    const texte = messages[nom];
    assert.equal(typeof texte, 'string');
    assert.doesNotMatch(texte, JARGON, `${nom} : sans jargon`);
    assert.match(texte, /[.!]$/, `${nom} : phrase terminée`);
    assert.ok(texte.length >= 40 && texte.length <= 170, `${nom} : ${texte.length} caractères`);
    assert.match(texte, /Réessaie|Demande|réessaie|demande/, `${nom} : indique quoi faire`);
  }
});

test('langage : les services qui dépendent de la base utilisent le texte partagé', async () => {
  const fichiers = (await readdir(racine)).filter((nom) => /\.(mjs|js)$/.test(nom) && nom !== 'messages.mjs');
  const services = [];
  for (const fichier of fichiers) {
    const source = sansCommentaires(await lire(fichier));
    // Un service qui répond 503 quand `pool` manque doit passer par le texte commun.
    if (/!pool/.test(source) && /503/.test(source)) services.push(fichier);
  }
  assert.ok(services.length >= 8, `services concernés : ${services.join(', ')}`);
  const oublis = [];
  for (const fichier of services) {
    const source = sansCommentaires(await lire(fichier));
    if (!/messages\.mjs/.test(source)) oublis.push(fichier);
  }
  assert.deepEqual(oublis, [], `services qui écrivent leur propre message : ${oublis.join(', ')}`);
});

test('langage : une panne de réseau se dit en français', async () => {
  const { JSDOM } = await import('jsdom');
  const nav = await lire('club-nav.js');

  // On monte une page comme le navigateur : le réseau simulé est en place,
  // puis `club-nav.js` l'enveloppe — c'est son rôle sur les 21 pages.
  const preparer = (creerEchec) => {
    const { window } = new JSDOM('<main>page</main>', { url: 'https://leclub.test/', runScripts: 'outside-only' });
    window.fetch = async () => {
      throw creerEchec(window);
    };
    window.eval(nav);
    return window;
  };

  // 1. Pas de réseau : c'est un TypeError, en anglais dans tous les navigateurs.
  const reseau = preparer((window) => new window.TypeError('Failed to fetch'));
  await assert.rejects(reseau.fetch('/api/x'), (erreur) => {
    assert.match(erreur.message, /connexion interrompue/i);
    assert.match(erreur.message, /réseau/i);
    assert.match(erreur.message, /réessaie/i);
    assert.doesNotMatch(erreur.message, /fetch|network/i, 'aucun anglais');
    return true;
  });
  reseau.close();

  // 2. Serveur trop lent : le délai d'attente expire, en anglais lui aussi.
  const lent = preparer(() => Object.assign(new Error('signal timed out'), { name: 'TimeoutError' }));
  await assert.rejects(lent.fetch('/api/x'), (erreur) => {
    assert.match(erreur.message, /trop de temps/i);
    assert.match(erreur.message, /réessaie/i);
    assert.doesNotMatch(erreur.message, /timed out/i);
    return true;
  });
  lent.close();

  // 3. Une annulation volontaire n'est pas traduite : les pages s'en servent
  //    pour arrêter une boucle ou une requête devenue inutile.
  const annule = preparer(() => Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }));
  await assert.rejects(annule.fetch('/api/x'), (erreur) => erreur.name === 'AbortError');
  annule.close();
});
