/**
 * Contrôles du serveur : routes des pages, types de contenu et partage
 * HTML / JSON de la page 404. Un serveur est lancé sur un port tiré au hasard
 * puis arrêté à la fin de la suite.
 * Exécuter avec `npm run test:serveur`.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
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

const PAGES = ['/', '/jouer', '/analyse', '/entrainement', '/bibliotheque', '/ouvertures', '/lexique', '/defis',
  '/coach', '/classements', '/joueurs', '/direct', '/clubs', '/communaute', '/tournois',
  '/statistiques', '/compte', '/matchmaking', '/correspondance', '/parametres', '/salon'];

test('serveur : chaque page répond en HTML français', async () => {
  for (const chemin of PAGES) {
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
    ['/manifest.webmanifest', /application\/manifest\+json/],
    ['/club-hero.jpg', /image\/jpeg/],
    ['/lexique.css', /text\/css/],
    ['/lexique.js', /javascript/],
    ['/bibliotheque.json', /application\/json/],
    ['/pieces-license', /text\/plain/],
    ['/library-pieces-license', /text\/plain/],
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

test('serveur : chaque lien, script et import interne existe', async () => {
  const vus = new Set();
  const adresses = [];
  // Les balises des pages : liens, scripts, styles, images, imports dynamiques.
  for (const chemin of PAGES) {
    const html = await (await get(chemin)).text();
    for (const trouve of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) adresses.push([chemin, trouve[1]]);
    for (const trouve of html.matchAll(/import\(\s*'(\/[^'#?]+)/g)) adresses.push([chemin, trouve[1]]);
  }

  // Puis les imports des modules servis en JavaScript, relatifs compris.
  const resoudre = (specifieur, depuis) => {
    if (!/^\.{1,2}\//.test(specifieur) && !specifieur.startsWith('/')) return null; // paquet nu
    return new URL(specifieur, `${base}${depuis}`).pathname;
  };
  const aVisiter = [...new Set(adresses.map(([, url]) => url).filter((url) => /\.m?js$/.test(url)))];
  while (aVisiter.length) {
    const module = aVisiter.shift();
    const source = await (await get(module)).text();
    for (const trouve of source.matchAll(/from\s+'([^'#?]+)'/g)) {
      const cible = resoudre(trouve[1], module);
      if (!cible) continue;
      adresses.push([module, cible]);
      if (/\.m?js$/.test(cible) && !vus.has(cible)) aVisiter.push(cible);
    }
  }

  for (const [origine, url] of adresses) {
    if (url.startsWith('//') || vus.has(url)) continue;
    vus.add(url);
    const reponse = await get(url);
    assert.equal(reponse.status, 200, `${origine} référence ${url}, qui répond ${reponse.status}`);
  }
  assert.ok(vus.size >= 25, `adresses contrôlées : ${vus.size}`);
});

test('serveur : les modules du lexique se chargent et exposent de quoi dessiner', async () => {
  const source = await (await get('/lexique-boards.mjs')).text();
  assert.match(source, /export function casesDepuisFen/, 'le module exporte le lecteur de FEN');
  assert.match(source, /export function dessinerPositions/, 'le module exporte le dessin des positions');
  assert.match(source, /from '\.\/chess-pieces\.mjs'/, 'il réutilise le sprite des pièces');
  const reponse = await get('/lexique-boards.mjs');
  assert.match(reponse.headers.get('content-type'), /javascript/, 'servi comme du JavaScript');
});

test('crédits : la licence des pièces est servie et reliée depuis les pages concernées', async () => {
  const reponse = await get('/pieces-license');
  assert.equal(reponse.status, 200);
  assert.match(reponse.headers.get('content-type'), /text\/plain; charset=utf-8/);
  const texte = await reponse.text();
  assert.match(texte, /CC BY-SA 3\.0/, 'la licence est nommée');
  assert.match(texte, /Colin M\. L\. Burnett/, 'les auteurs sont nommés');
  assert.match(texte, /commons\.wikimedia\.org/, 'la source est citée');
  assert.match(texte, /lexique/, 'le lexique figure parmi les pages qui utilisent le sprite');

  // Toute page qui dessine des pièces et possède un pied de page y renvoie.
  for (const chemin of ['/bibliotheque', '/analyse', '/lexique']) {
    const html = await (await get(chemin)).text();
    assert.match(html, /href="\/pieces-license"/, `${chemin} crédite la licence des pièces`);
  }
});

test('découvrabilité : robots.txt et sitemap.xml décrivent le site réel', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get('content-type'), /text\/plain; charset=utf-8/);
  assert.match(robots.headers.get('cache-control'), /public/, 'le robots.txt se met en cache');
  const regles = await robots.text();
  assert.match(regles, /^User-agent: \*$/m);
  assert.match(regles, /^Allow: \/$/m);
  assert.match(regles, /^Disallow: \/api\/$/m);
  assert.match(regles, /^Disallow: \/compte$/m, 'les pages personnelles restent hors index');
  assert.match(regles, new RegExp(`^Sitemap: ${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/sitemap\.xml$`, 'm'),
    'le sitemap est annoncé à l’adresse où on l’a demandé');

  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type'), /application\/xml; charset=utf-8/);
  const xml = await sitemap.text();
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /<\/urlset>\s*$/);

  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((trouve) => trouve[1]);
  assert.ok(locs.length >= 18, `adresses annoncées : ${locs.length}`);
  assert.ok(locs.every((url) => url.startsWith(`${base}/`)), 'chaque adresse est absolue et sur ce serveur');
  assert.ok(locs.some((url) => url === `${base}/lexique`), 'le lexique est annoncé');
  for (const privee of ['/compte', '/parametres', '/salon']) {
    assert.equal(locs.some((url) => url === `${base}${privee}`), false, `${privee} n’est pas annoncée`);
  }
  assert.ok([...xml.matchAll(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)].length === locs.length,
    'chaque adresse porte sa date de dernière modification');

  // Le sitemap ne doit annoncer que des pages qui répondent vraiment.
  for (const url of locs) {
    const reponse = await get(url.slice(base.length));
    assert.equal(reponse.status, 200, `${url} répond 200`);
  }
});

test('découvrabilité : les pages personnelles se déclarent hors index', async () => {
  for (const chemin of ['/compte', '/parametres', '/salon']) {
    const html = await (await get(chemin)).text();
    assert.match(html, /<meta name="robots" content="noindex">/, `${chemin} se met hors index`);
  }
  const html = await (await get('/lexique')).text();
  assert.equal(html.includes('name="robots"'), false, 'une page publique reste indexable');
});

test('cache : la page se revalide, les ressources se gardent un moment', async () => {
  const html = await get('/lexique');
  assert.equal(html.headers.get('cache-control'), 'no-cache', 'le HTML se revalide à chaque visite');

  const attendus = [
    ['/lexique.css', 'public, max-age=3600'],
    ['/lexique.js', 'public, max-age=3600'],
    ['/lexique-boards.mjs', 'public, max-age=3600'],
    ['/bibliotheque.json', 'public, max-age=600'],
    ['/club-hero.jpg', 'public, max-age=604800'],
    ['/favicon.svg', 'public, max-age=604800'],
    ['/pieces-license', 'public, max-age=3600'],
  ];
  for (const [chemin, cache] of attendus) {
    const reponse = await get(chemin);
    assert.equal(reponse.status, 200, `${chemin} répond 200`);
    assert.equal(reponse.headers.get('cache-control'), cache, `${chemin} : ${cache}`);
  }

  // Une réponse d'API ne se met jamais en cache.
  const api = await get('/api/rankings/list');
  assert.match(api.headers.get('cache-control'), /no-store/, 'une réponse d’API ne se garde pas');
});

test('sécurité : les en-têtes de base accompagnent toutes les réponses', async () => {
  const reponses = [
    ['une page', await get('/lexique')],
    ['une ressource', await get('/lexique.css')],
    ['un module', await get('/lexique-boards.mjs')],
    ['une API', await get('/api/rankings/list')],
    ['une adresse inconnue', await get('/adresse-inconnue', { Accept: 'text/html' })],
    ['un direct HTTP', await get('/robots.txt')],
  ];
  for (const [nature, reponse] of reponses) {
    assert.equal(reponse.headers.get('x-content-type-options'), 'nosniff', `${nature} refuse le reniflage de type`);
    assert.equal(reponse.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', `${nature} limite le referrer`);
    const permissions = reponse.headers.get('permissions-policy');
    for (const capacite of ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()']) {
      assert.ok(permissions?.includes(capacite), `${nature} ferme ${capacite}`);
    }
    assert.equal(reponse.headers.get('x-frame-options'), null,
      `${nature} reste affichable dans un cadre (aperçu)`);
  }
});

test('types de contenu : chaque fichier servi a le type de son contenu', async () => {
  // Un mauvais type ferait échouer nosniff : on vérifie tout ce que le site sert.
  const attendus = [
    ['/favicon.ico', /image\/svg\+xml/, 'icône de repli : le fichier est un SVG'],
    ['/online.html', /text\/html/, 'l’ancienne adresse du salon reste du HTML'],
    ['/editorial.mjs', /javascript/, 'module de contenu'],
    ['/openings.json', /application\/json/, 'données d’ouvertures'],
    ['/chess-pieces.mjs', /javascript/, 'sprite et helpers'],
    ['/sitemap.xml', /application\/xml/, 'plan du site'],
  ];
  for (const [chemin, type, quoi] of attendus) {
    const reponse = await get(chemin);
    assert.equal(reponse.status, 200, `${chemin} répond 200`);
    assert.match(reponse.headers.get('content-type'), type, `${chemin} : ${quoi}`);
  }

  // Puis balayage complet : chaque route statique déclarée dans online.mjs
  // doit être servie avec le type de son fichier, sinon nosniff la casse.
  const source = await readFile(new URL('../online.mjs', import.meta.url), 'utf8');
  const table = source.slice(source.indexOf('const pages={'), source.indexOf('};', source.indexOf('const pages={')));
  const routes = [...table.matchAll(/'(\/[^']*)':'([^']*)'/g)].map(([, route, fichier]) => [route, fichier]);
  assert.ok(routes.length >= 60, `routes déclarées : ${routes.length}`);

  const typeDuFichier = (fichier) => {
    if (fichier.endsWith('.html')) return /text\/html/;
    if (fichier.endsWith('.css')) return /text\/css/;
    if (fichier.endsWith('.mjs') || fichier.endsWith('.js')) return /javascript/;
    if (fichier.endsWith('.json')) return /application\/json/;
    if (fichier.endsWith('.jpg')) return /image\/jpeg/;
    if (fichier.endsWith('.svg')) return /image\/svg\+xml/;
    if (fichier.endsWith('.md')) return /text\/plain/;
    return null;
  };

  for (const [route, fichier] of routes) {
    const attendu = typeDuFichier(fichier);
    if (!attendu) continue;
    const reponse = await get(route);
    assert.equal(reponse.status, 200, `${route} répond 200`);
    assert.match(reponse.headers.get('content-type'), attendu, `${route} sert ${fichier} avec son type`);
  }
});

test('compression : brotli d’abord, gzip ensuite, clair sinon', async () => {
  // Le client qui accepte brotli le reçoit, et le contenu est intact.
  const br = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'br, gzip' } });
  assert.equal(br.headers.get('content-encoding'), 'br', 'brotli est préféré quand il est accepté');
  assert.match(await br.text(), /<h1[\s>]/, 'le contenu brotli se décompresse juste');
  assert.match(br.headers.get('vary') || '', /Accept-Encoding/);

  const gz = { 'Accept-Encoding': 'gzip' };
  const html = await fetch(`${base}/lexique`, { headers: gz });
  assert.equal(html.status, 200);
  assert.equal(html.headers.get('content-encoding'), 'gzip', 'la page part en gzip');
  assert.match(html.headers.get('vary') || '', /Accept-Encoding/, 'les caches savent que la réponse varie');
  assert.match(await html.text(), /<h1[\s>]/, 'fetch décompresse et le contenu est intact');

  const json = await fetch(`${base}/openings.json`, { headers: gz });
  assert.equal(json.headers.get('content-encoding'), 'gzip', 'le gros JSON est compressé aussi');
  const donnees = await json.json();
  assert.ok(donnees && typeof donnees === 'object', 'le JSON reste lisible');

  // Même contenu, deux encodages : le cache de buffers ne mélange pas.
  const jsonBr = await fetch(`${base}/openings.json`, { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(jsonBr.headers.get('content-encoding'), 'br');
  assert.equal(JSON.stringify(await jsonBr.json()), JSON.stringify(donnees), 'brotli et gzip rendent le même JSON');

  // Sans en-tête, rien n'est compressé ; les petites réponses non plus.
  const clair = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(clair.headers.get('content-encoding'), null, 'sans gzip accepté, réponse en clair');
  const petit = await fetch(`${base}/robots.txt`, { headers: gz });
  assert.equal(petit.headers.get('content-encoding'), null, 'un petit fichier part tel quel');

  // Les images ne se compressent pas : elles le sont déjà.
  const image = await fetch(`${base}/club-hero.jpg`, { headers: gz });
  assert.equal(image.headers.get('content-encoding'), null, 'une JPEG n’est pas recompressée');
});

test('HEAD : une adresse servie en GET répond pareil, sans corps', async () => {
  const adresses = ['/', '/lexique', '/club-ui.css', '/pieces-license', '/robots.txt', '/sitemap.xml', '/bibliotheque.json'];
  for (const adresse of adresses) {
    const get = await fetch(base + adresse, { headers: { 'Accept-Encoding': 'identity' } });
    const tete = await fetch(base + adresse, { method: 'HEAD', headers: { 'Accept-Encoding': 'identity' } });
    assert.equal(tete.status, get.status, `${adresse} : même code que GET`);
    assert.equal(tete.headers.get('content-type'), get.headers.get('content-type'), `${adresse} : même type`);
    assert.equal(tete.headers.get('cache-control'), get.headers.get('cache-control'), `${adresse} : même cache`);
    assert.equal(await tete.text(), '', `${adresse} : pas de corps`);
    assert.ok(Number(tete.headers.get('content-length') || 0) > 0, `${adresse} : la taille annoncée reste connue`);
  }
});

test('HEAD : la page inexistante reste inexistante, et les flux ne s’ouvrent pas', async () => {
  const absente = await fetch(`${base}/cette-adresse-nexiste-pas`, { method: 'HEAD' });
  assert.equal(absente.status, 404, 'une adresse inconnue répond 404 en HEAD');
  const flux = await fetch(`${base}/api/live/xyz/stream`, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
  assert.notEqual(flux.status, 200, 'un HEAD n’ouvre pas de flux d’événements');
});

test('revalidation : ETag et Last-Modified donnent un 304 sans corps', async () => {
  const premier = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(premier.status, 200);
  const etag = premier.headers.get('etag');
  const modifie = premier.headers.get('last-modified');
  assert.ok(etag, 'la page porte une étiquette');
  assert.ok(modifie, 'la page porte sa date de modification');
  const corps = await premier.text();
  assert.ok(corps.includes('lex-board'), 'le contenu est bien servi');

  const revalide = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'identity', 'If-None-Match': etag } });
  assert.equal(revalide.status, 304, 'même étiquette : 304');
  assert.equal(await revalide.text(), '', 'un 304 n’a pas de corps');
  assert.equal(revalide.headers.get('etag'), etag, 'le 304 rappelle l’étiquette');

  const parDate = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'identity', 'If-Modified-Since': modifie } });
  assert.equal(parDate.status, 304, 'même date : 304');

  const vieux = await fetch(`${base}/lexique`, {
    headers: { 'Accept-Encoding': 'identity', 'If-Modified-Since': new Date(Date.now() - 86400000 * 30).toUTCString() },
  });
  assert.equal(vieux.status, 200, 'date plus ancienne que le fichier : contenu complet');
});

test('revalidation : l’étiquette distingue les encodages', async () => {
  const clair = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'identity' } });
  const comprime = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': 'br' } });
  const etiquetteClaire = clair.headers.get('etag');
  const etiquetteCompressee = comprime.headers.get('etag');
  assert.notEqual(etiquetteClaire, etiquetteCompressee, 'deux représentations, deux étiquettes');
  await clair.arrayBuffer();
  await comprime.arrayBuffer();
  const revalide = await fetch(`${base}/lexique`, {
    headers: { 'Accept-Encoding': 'br', 'If-None-Match': etiquetteCompressee },
  });
  assert.equal(revalide.status, 304, 'l’étiquette compressée n’est pas servie en clair');
});

test('barre oblique finale : redirection vers l’adresse canonique', async () => {
  const simple = await fetch(`${base}/lexique/`, { redirect: 'manual' });
  assert.equal(simple.status, 301, '/lexique/ redirige');
  assert.equal(simple.headers.get('location'), '/lexique', 'vers /lexique');
  const avecParametre = await fetch(`${base}/lexique/?m=clouage`, { redirect: 'manual' });
  assert.equal(avecParametre.status, 301, 'la redirection garde les paramètres');
  assert.equal(avecParametre.headers.get('location'), '/lexique?m=clouage');
  const inconnue = await fetch(`${base}/adresse-inconnue/`, { redirect: 'manual' });
  assert.equal(inconnue.status, 404, 'une adresse inconnue reste inconnue');
});

test('méthode inattendue : 405 avec Allow, pas 404', async () => {
  for (const methode of ['POST', 'PUT', 'DELETE']) {
    const reponse = await fetch(`${base}/lexique`, { method: methode });
    assert.equal(reponse.status, 405, `${methode} /lexique : 405`);
    assert.equal(reponse.headers.get('allow'), 'GET, HEAD', `${methode} : méthodes autorisées annoncées`);
    await reponse.arrayBuffer();
  }
  // Les routes d'API gardent leur propre gestion des méthodes.
  const api = await fetch(`${base}/create`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.notEqual(api.status, 405, 'POST /create reste traité par la logique de jeu');
  await api.arrayBuffer();
});

test('moteur Stockfish : 7,3 Mo partent compressés, une seule fois', async () => {
  const fichier = await readFile(new URL('../node_modules/stockfish/src/stockfish-18-lite-single.wasm', import.meta.url));
  const clair = await fetch(`${base}/stockfish-18-lite-single.wasm`, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(clair.status, 200);
  assert.equal(clair.headers.get('content-encoding'), null, 'en clair si le client n’accepte rien');
  assert.equal(Number(clair.headers.get('content-length')), fichier.length, 'la taille annoncée est celle du fichier');
  await clair.arrayBuffer();

  const comprime = await fetch(`${base}/stockfish-18-lite-single.wasm`, { headers: { 'Accept-Encoding': 'br' } });
  assert.equal(comprime.headers.get('content-encoding'), 'br', 'brotli quand il est accepté');
  const taille = Number(comprime.headers.get('content-length'));
  assert.ok(taille > 0 && taille < fichier.length * 0.85, `poids compressé : ${taille} octets`);
  const corps = new Uint8Array(await comprime.arrayBuffer());
  assert.equal(corps[0], 0x00, 'l’en-tête magique du WebAssembly survit à la compression');
  assert.equal(corps[1], 0x61);
  assert.equal(corps[2], 0x73);
  assert.equal(corps[3], 0x6d);

  const revalide = await fetch(`${base}/stockfish-18-lite-single.wasm`, {
    headers: { 'Accept-Encoding': 'br', 'If-None-Match': comprime.headers.get('etag') },
  });
  assert.equal(revalide.status, 304, 'le moteur se revalide comme le reste');
});

test('compression : aucune ressource texte de plus d’un kilo ne part en clair', async () => {
  const source = await readFile(new URL('../online.mjs', import.meta.url), 'utf8');
  const routes = [...source.matchAll(/'(\/[^']*)':\s*'[^']*'/g)].map((m) => m[1]);
  assert.ok(routes.length >= 70, `routes examinées : ${routes.length}`);
  const oublis = [];
  for (const route of routes) {
    const reponse = await fetch(base + route, { headers: { 'Accept-Encoding': 'br, gzip' } });
    const type = reponse.headers.get('content-type') || '';
    const taille = Number(reponse.headers.get('content-length') || 0);
    if (!reponse.headers.get('content-encoding') && taille > 1024 && /text|json|xml|wasm/.test(type)) {
      oublis.push(`${route} (${taille} o, ${type})`);
    }
    await reponse.arrayBuffer();
  }
  assert.deepEqual(oublis, [], `ressources non compressées : ${oublis.join(' · ')}`);
});

test('négociation d’encodage : les facteurs de qualité sont respectés', async () => {
  const cas = [
    ['br', 'br', 'brotli seul'],
    ['gzip', 'gzip', 'gzip seul'],
    ['br;q=0, gzip', 'gzip', 'brotli refusé, gzip accepté'],
    ['br;q=0.4, gzip;q=0.9', 'gzip', 'gzip préféré'],
    ['br;q=0.9, gzip;q=0.4', 'br', 'brotli préféré'],
    ['*', 'br', 'joker : brotli par défaut'],
    ['gzip;q=0', null, 'gzip refusé : clair'],
    ['identity', null, 'identité seulement'],
  ];
  for (const [entete, attendu, nom] of cas) {
    const reponse = await fetch(`${base}/lexique`, { headers: { 'Accept-Encoding': entete } });
    assert.equal(reponse.headers.get('content-encoding'), attendu, `${nom} (${entete})`);
    assert.ok(Number(reponse.headers.get('content-length')) > 0, `${nom} : corps annoncé`);
    await reponse.arrayBuffer();
  }
});

test('vérification de propriété : le fichier Google est servi tel quel', async () => {
  // Le fichier qui traîne à la racine du dépôt doit être joignable à la même
  // adresse : c'est ce que Google interroge, pas le dépôt.
  const { readdir } = await import('node:fs/promises');
  const fichiers = (await readdir(new URL('../', import.meta.url))).filter((nom) => /^google[0-9a-z]+\.html$/i.test(nom));
  assert.ok(fichiers.length >= 1, 'un fichier de vérification est présent dans le dépôt');
  for (const fichier of fichiers) {
    const attendu = (await readFile(new URL(`../${fichier}`, import.meta.url), 'utf8')).trim();
    const reponse = await fetch(`${base}/${fichier}`);
    assert.equal(reponse.status, 200, `${fichier} répond 200`);
    assert.match(reponse.headers.get('content-type') || '', /text\/html/, 'servi comme du HTML');
    assert.equal((await reponse.text()).trim(), attendu, 'contenu servi identique au fichier');
    const tete = await fetch(`${base}/${fichier}`, { method: 'HEAD' });
    assert.equal(tete.status, 200, 'HEAD aussi');
  }
  // Un fichier de vérification absent ne devient pas une page blanche.
  const absent = await fetch(`${base}/google0000000000000000.html`);
  assert.equal(absent.status, 404, 'fichier absent : 404');
  await absent.arrayBuffer();
});

test('sitemap : les adresses annoncées suivent le domaine et le protocole publics', async () => {
  // `fetch` interdit de fixer l'en-tête Host : on passe par http.request, qui
  // permet de simuler exactement ce que voit le serveur derrière un proxy.
  const { request } = await import('node:http');
  const interroger = (entetes) =>
    new Promise((resolve, reject) => {
      const requete = request({ host: '127.0.0.1', port, path: '/sitemap.xml', headers: entetes }, (reponse) => {
        let corps = '';
        reponse.setEncoding('utf8');
        reponse.on('data', (morceau) => (corps += morceau));
        reponse.on('end', () => resolve({ status: reponse.statusCode, corps }));
      });
      requete.on('error', reject);
      requete.end();
    });
  const adresses = (corps) => [...corps.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  // Hôte public, sans en-tête de proxy : le TLS est terminé en amont, le
  // sitemap doit annoncer https, sinon les moteurs refusent les adresses.
  const public_ = await interroger({ Host: 'exemple-club.test' });
  assert.equal(public_.status, 200);
  const locs = adresses(public_.corps);
  assert.equal(locs.length, 18, `adresses annoncées : ${locs.length}`);
  for (const loc of locs) assert.match(loc, /^https:\/\/exemple-club\.test\//, `adresse ${loc}`);

  // L'en-tête du proxy fait foi quand il est présent.
  const proxifie = await interroger({ Host: 'exemple-club.test', 'X-Forwarded-Proto': 'https' });
  assert.match(proxifie.corps, /<loc>https:\/\/exemple-club\.test\//, 'en-tête de proxy respecté');

  // En local, on reste en http : c'est ce que sert le serveur de test.
  const local = await interroger({ Host: `127.0.0.1:${port}` });
  assert.match(local.corps, new RegExp(`<loc>http://127\\.0\\.0\\.1:${port}/`), 'local : http conservé');
});

test('sonde de disponibilité : /ping répond en trois octets, sans cache', async () => {
  for (const chemin of ['/ping', '/healthz']) {
    const reponse = await fetch(base + chemin);
    assert.equal(reponse.status, 200, `${chemin} : 200`);
    assert.match(reponse.headers.get('content-type') || '', /text\/plain/, `${chemin} : texte brut`);
    assert.equal(reponse.headers.get('cache-control'), 'no-store', `${chemin} : jamais mis en cache`);
    assert.equal((await reponse.text()).trim(), 'ok', `${chemin} : corps minimal`);
    const tete = await fetch(base + chemin, { method: 'HEAD' });
    assert.equal(tete.status, 200, `${chemin} : HEAD aussi`);
  }
  // La sonde n'est pas une page : elle n'entre pas dans le sitemap.
  const plan = await (await fetch(`${base}/sitemap.xml`)).text();
  assert.ok(!plan.includes('/ping'), 'la sonde ne figure pas au sitemap');
});

test('robots.txt : cache court, pour qu’une correction se propage vite', async () => {
  const reponse = await fetch(`${base}/robots.txt`);
  assert.equal(reponse.status, 200);
  const cache = reponse.headers.get('cache-control') || '';
  const secondes = Number(/max-age=(\d+)/.exec(cache)?.[1] ?? 0);
  assert.ok(secondes > 0 && secondes <= 600, `cache de robots.txt : ${cache}`);
  const corps = await reponse.text();
  assert.match(corps, /^User-agent: \*$/m, 'groupe par défaut');
  assert.match(corps, /^Allow: \/$/m, 'tout autorisé');
  assert.match(corps, /^Sitemap: https?:\/\/\S+\/sitemap\.xml$/m, 'sitemap annoncé');
});

test('sécurité : HSTS seulement quand la réponse part en https', async () => {
  // Derrière le proxy de l'hébergeur, le visiteur est en https même si le
  // socket arrive en clair : l'en-tête doit alors être annoncé.
  const enHttps = await get('/lexique', { 'X-Forwarded-Proto': 'https' });
  assert.equal(enHttps.headers.get('strict-transport-security'), 'max-age=31536000', 'HSTS en https');
  assert.ok(
    !enHttps.headers.get('strict-transport-security').includes('includeSubDomains'),
    'pas d’includeSubDomains : l’hébergeur est partagé'
  );
  // Une API et une adresse inconnue le reçoivent aussi.
  const api = await get('/api/rankings/list', { 'X-Forwarded-Proto': 'https' });
  assert.equal(api.headers.get('strict-transport-security'), 'max-age=31536000', 'HSTS sur une API');

  // En clair (serveur local), l'en-tête serait ignoré par les navigateurs :
  // on ne l'envoie pas.
  const enClair = await get('/lexique');
  assert.equal(enClair.headers.get('strict-transport-security'), null, 'pas de HSTS en http local');
});
