/*
 * L'image Docker n'est pas construite par `npm test` — aucun démon ici.
 * Ces contrôles statiques couvrent la classe de panne qui s'était produite :
 * le Dockerfile copiait une liste écrite à la main, et le serveur importait
 * des modules absents de cette liste. L'image ne démarrait pas.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const racine = new URL('../', import.meta.url);
const dockerfile = await readFile(new URL('Dockerfile', racine), 'utf8');
const ignore = await readFile(new URL('.dockerignore', racine), 'utf8');
const serveur = await readFile(new URL('online.mjs', racine), 'utf8');

/** Chemins relatifs que le serveur charge au démarrage (imports statiques). */
const modules = [...serveur.matchAll(/from\s+'\.\/([^']+)'/g)].map((m) => m[1]);

/** Chemins relatifs servis depuis le disque (table `pages`). */
const bloc = serveur.match(/const pages\s*=\s*\{([\s\S]*?)\};/);
const pages = [...bloc[1].matchAll(/'((?:[\w.-]+\/)*[\w.-]+)'/g)].map((m) => m[1]);

/** Motifs de `.dockerignore`, comparés comme Docker les comprend. */
const motifs = ignore
  .split('\n')
  .map((ligne) => ligne.trim())
  .filter((ligne) => ligne && !ligne.startsWith('#'))
  .map((motif) => new RegExp('^' + motif.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '(/|$)'));

const exclu = (chemin) => motifs.some((motif) => motif.test(chemin));

test('Dockerfile : chaque chemin copié existe dans le dépôt', async () => {
  // Les continuations de ligne sont recollées avant lecture.
  const lignes = dockerfile.replace(/\\\n/g, ' ').split('\n');
  const copies = lignes.filter((ligne) => /^\s*COPY\s/.test(ligne));
  assert.ok(copies.length >= 1, 'au moins une instruction COPY');
  const manquants = [];
  for (const ligne of copies) {
    const mots = ligne.trim().split(/\s+/).slice(1).filter((mot) => !mot.startsWith('--'));
    for (const chemin of mots.slice(0, -1)) {
      if (chemin === '.') continue;
      try {
        await access(new URL(chemin, racine));
      } catch {
        manquants.push(chemin);
      }
    }
  }
  assert.deepEqual(manquants, [], `chemins absents du dépôt : ${manquants.join(', ')}`);
});

test('image Docker : tous les modules importés au démarrage sont présents', () => {
  assert.ok(modules.length >= 10, `modules importés : ${modules.length}`);
  const absents = modules.filter((module) => exclu(module));
  assert.deepEqual(absents, [], `.dockerignore exclut des modules importés : ${absents.join(', ')}`);
});

test('image Docker : toutes les pages servies sont présentes', () => {
  assert.ok(pages.length >= 70, `fichiers servis : ${pages.length}`);
  const absents = pages.filter((page) => exclu(page));
  assert.deepEqual(absents, [], `.dockerignore exclut des pages servies : ${absents.join(', ')}`);
});

test('image Docker : la copie couvre tout le dépôt, pas une liste à maintenir', () => {
  const copieGlobale = /^\s*COPY\s+(--\S+\s+)*\.\s+\.\s*$/m.test(dockerfile);
  assert.ok(copieGlobale, 'le Dockerfile copie le dépôt entier (`COPY . .`)');
  assert.doesNotMatch(dockerfile, /^\s*COPY\s+LICENSE\b/m, 'aucune liste de fichiers écrite à la main');
});
