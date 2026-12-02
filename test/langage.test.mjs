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
