/*
 * Le guide du dépôt doit rester vrai. Un mode d'emploi qui cite des fichiers
 * disparus est pire que pas de mode d'emploi : il envoie le mainteneur
 * modifier un fichier qui n'existe plus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';

const racine = new URL('../', import.meta.url);
const guide = await readFile(new URL('GUIDE.md', racine), 'utf8');
const pages = (await readdir(racine)).filter((nom) => nom.endsWith('.html') && !nom.startsWith('google')).sort();

test('guide : chaque page du dépôt y figure', () => {
  const manquantes = pages.filter((nom) => !guide.includes('`' + nom + '`'));
  assert.deepEqual(manquantes, [], `pages absentes du guide : ${manquantes.join(', ')}`);
});

test('guide : chaque fichier cité existe', async () => {
  // Tous les noms de fichiers entre accents graves, restreints au dépôt.
  const cites = [...new Set([...guide.matchAll(/`([\w.-]+\.(?:html|css|js|mjs|json|md))`/g)].map((m) => m[1]))];
  assert.ok(cites.length >= 25, `fichiers cités : ${cites.length}`);
  const absents = [];
  for (const fichier of cites) {
    try {
      await access(new URL(fichier, racine));
    } catch {
      absents.push(fichier);
    }
  }
  assert.deepEqual(absents, [], `fichiers cités mais absents : ${absents.join(', ')}`);
});

test('guide : les chiffres annoncés sont ceux du projet', async () => {
  const suite = await readFile(new URL('package.json', racine), 'utf8');
  const scripts = JSON.parse(suite).scripts;
  assert.match(guide, /npm test/, 'la commande de test est décrite');
  assert.doesNotMatch(guide, /npm test\s+#\s*\d+ tests/, 'le guide ne fige pas un nombre de tests');
  assert.ok(scripts.test.includes('test/ui.test.mjs'), 'npm test couvre bien les pages');
  // Le nombre de termes du lexique est le même partout.
  const lexique = await readFile(new URL('lexique.html', racine), 'utf8');
  const termes = (lexique.match(/<dt id="terme-/g) ?? []).length;
  assert.ok(guide.includes(String(termes)), `le guide annonce le nombre de termes (${termes})`);
});
