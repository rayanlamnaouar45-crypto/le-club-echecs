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

test('guide : aucune suite de tests n’est oubliée', async () => {
  const scripts = JSON.parse(await readFile(new URL('package.json', racine), 'utf8')).scripts;
  const fichiers = (await readdir(new URL('test/', racine))).filter((nom) => nom.endsWith('.test.mjs')).sort();
  assert.ok(fichiers.length >= 17, `fichiers de test : ${fichiers.length}`);

  // 1. Tout fichier de test est lancé par `npm test`.
  const oublies = fichiers.filter((nom) => !scripts.test.includes(`test/${nom}`));
  assert.deepEqual(oublies, [], `fichiers jamais lancés par npm test : ${oublies.join(', ')}`);

  // 2. Rien d'autre ne traîne dans la commande globale (fichier renommé ou supprimé).
  const lances = [...scripts.test.matchAll(/test\/([\w.-]+\.test\.mjs)/g)].map((m) => m[1]);
  const fantomes = lances.filter((nom) => !fichiers.includes(nom));
  assert.deepEqual(fantomes, [], `fichiers lancés mais absents : ${fantomes.join(', ')}`);

  // 3. Chaque commande dédiée est décrite dans le guide.
  const dediees = Object.keys(scripts).filter((nom) => nom.startsWith('test:'));
  assert.ok(dediees.length >= 15, `commandes dédiées : ${dediees.length}`);
  const manquantes = dediees.filter((nom) => !guide.includes(`npm run ${nom}`));
  assert.deepEqual(manquantes, [], `commandes absentes du guide : ${manquantes.join(', ')}`);

  // 4. Chaque commande dédiée pointe vers un fichier qui existe.
  const cassees = dediees.filter((nom) => {
    const fichier = scripts[nom].match(/test\/[\w.-]+\.test\.mjs/)?.[0];
    return fichier && !fichiers.includes(fichier.replace('test/', ''));
  });
  assert.deepEqual(cassees, [], `commandes cassées : ${cassees.join(', ')}`);
});
