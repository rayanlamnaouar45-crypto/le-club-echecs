/**
 * Contrôles du serveur : routes des pages, types de contenu et partage
 * HTML / JSON de la page 404. Un serveur est lancé sur un port tiré au hasard
 * puis arrêté à la fin de la suite.
 * Exécuter avec `npm run test:serveur`.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

/** Demande au système un port libre, puis le rend au serveur du Club. */
const portLibre = () =>
  new Promise((resolve, reject) => {
    const sonde = createServer();
    sonde.once('error', reject);
    sonde.listen(0, '127.0.0.1', () => {
      const { port } = sonde.address();
      sonde.close(() => resolve(port));
    });
  });

const port = await portLibre();
const base = `http://127.0.0.1:${port}`;
let child;
let sortie = null;

const attendre = async () => {
  for (let essai = 0; essai < 120; essai += 1) {
    if (sortie !== null) throw new Error(`le serveur s’est arrêté (code ${sortie}) sur le port ${port}`);
    try {
      const reponse = await fetch(`${base}/`);
      if (reponse.ok) return;
    } catch {
      /* le serveur démarre encore */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`le serveur n’a pas répondu dans les 12 secondes (port ${port})`);
};

before(async () => {
  child = spawn(process.execPath, ['online.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  });
  child.once('exit', (code) => {
    sortie = code ?? -1;
  });
  await attendre();
});

after(() => {
  child?.kill();
});

const get = (chemin, entetes = {}) => fetch(`${base}${chemin}`, { headers: entetes });

test('serveur : chaque page répond en HTML français', async () => {
  const pages = ['/', '/jouer', '/analyse', '/entrainement', '/bibliotheque', '/ouvertures', '/lexique', '/defis',
    '/coach', '/classements', '/joueurs', '/direct', '/clubs', '/communaute', '/tournois',
    '/statistiques', '/compte', '/matchmaking', '/correspondance', '/parametres', '/salon'];
  for (const chemin of pages) {
    const reponse = await get(chemin);
    assert.equal(reponse.status, 200, `${chemin} répond 200`);
    assert.match(reponse.headers.get('content-type'), /text\/html; charset=utf-8/, `${chemin} est du HTML`);
    const html = await reponse.text();
    assert.match(html, /<html lang="fr"/, `${chemin} est en français`);
    assert.match(html, /<h1[\s>]/, `${chemin} porte un titre de niveau 1`);
  }
});

test('serveur : ressources statiques et anciennes adresses', async () => {
  const attendus = [
    ['/club-ui.css', /text\/css/],
    ['/club-atmosphere.css', /text\/css/],
    ['/club-nav.js', /javascript/],
    ['/favicon.svg', /image\/svg\+xml/],
    ['/club-hero.jpg', /image\/jpeg/],
    ['/lexique.css', /text\/css/],
    ['/lexique.js', /javascript/],
    ['/bibliotheque.json', /application\/json/],
    ['/online.html', /text\/html/],
  ];
  for (const [chemin, type] of attendus) {
    const reponse = await get(chemin);
    assert.equal(reponse.status, 200, `${chemin} répond 200`);
    assert.match(reponse.headers.get('content-type'), type, `${chemin} a le bon type`);
  }
  const json = await (await get('/bibliotheque.json')).json();
  assert.ok(Array.isArray(json.games) && json.games.length > 0, 'la bibliothèque livre ses parties');
});

test('serveur : adresse inconnue en HTML pour un navigateur, en JSON pour une API', async () => {
  const navigateur = await get('/adresse-inconnue', { Accept: 'text/html' });
  assert.equal(navigateur.status, 404);
  assert.match(navigateur.headers.get('content-type'), /text\/html; charset=utf-8/);
  const html = await navigateur.text();
  assert.match(html, /Page introuvable · Le Club/);
  assert.match(html, /Cette page n’existe pas\./);
  assert.match(html, /href="\/favicon\.svg"/, 'la page 404 porte l’icône du site');

  const api = await get('/adresse-inconnue', { Accept: 'application/json' });
  assert.equal(api.status, 404);
  assert.match(api.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await api.json(), { error: 'Introuvable' });

  const apiSousChemin = await get('/api/inconnu', { Accept: 'text/html' });
  assert.equal(apiSousChemin.status, 404);
  assert.match(apiSousChemin.headers.get('content-type'), /application\/json/, '/api n’est jamais servi en HTML');
});
