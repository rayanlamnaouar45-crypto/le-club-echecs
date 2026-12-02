/**
 * Premier affichage : une page qui attend des données doit le dire, et ne doit
 * jamais rester muette si le premier appel échoue.
 * Exécuter avec `npm run test:chargement`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const lire = (nom) => readFile(new URL(nom, root), 'utf8');

/** Monte la page et son script, avec un réseau simulé. */
async function monter(page, script, { fetch: fetchSimule }) {
  const html = await lire(page);
  const code = await lire(script);
  const { window } = new JSDOM(html, {
    url: `https://leclub.test/${page.replace('.html', '')}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  if (!window.AbortSignal.timeout) window.AbortSignal.timeout = () => new window.AbortController().signal;
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.fetch = () => fetchSimule(window);
  window.eval(code);
  return window;
}

const statut = (window) => window.document.querySelector('#status')?.textContent ?? '';

test('chargement : en attendant les données, la page le dit', async () => {
  const window = await monter('tournois.html', 'tournament-ui.js', {
    fetch: () => new Promise(() => {}), // jamais résolu
  });
  try {
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.match(statut(window), /Chargement/i, `statut affiché : « ${statut(window)} »`);
  } finally {
    window.close();
  }
});

test('chargement : le message disparaît une fois les données arrivées (ou l’erreur dite)', async () => {
  // 1. Réponse valide (liste vide).
  const ok = await monter('tournois.html', 'tournament-ui.js', {
    fetch: async () => ({ ok: true, json: async () => ({ events: [], tournaments: [], mine: [], user: null }) }),
  });
  try {
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.doesNotMatch(statut(ok), /Chargement/i, `statut après réponse : « ${statut(ok)} »`);
  } finally {
    ok.close();
  }

  // 2. Réseau en panne : la page dit quelque chose, et pas « chargement ».
  const panne = await monter('tournois.html', 'tournament-ui.js', {
    fetch: () => {
      throw new TypeError('Failed to fetch');
    },
  });
  try {
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.notEqual(statut(panne), '', 'la page ne reste pas muette');
    assert.doesNotMatch(statut(panne), /Chargement/i, `statut après panne : « ${statut(panne)} »`);
  } finally {
    panne.close();
  }
});

test('chargement : les pages concernées déclarent et effacent leur message', async () => {
  for (const [page, script] of [['clubs.html', 'clubs-ui.mjs'], ['tournois.html', 'tournament-ui.js']]) {
    const code = await lire(script);
    const html = await lire(page);
    assert.match(code, /messageChargement\s*=\s*'Chargement/i, `${script} : message de chargement`);
    assert.match(code, /textContent===messageChargement/, `${script} : le message est effacé quand les données arrivent`);
    // La panne du premier appel est annoncée, par le helper `status` ou
    // directement dans le paragraphe de statut.
    assert.match(
      code,
      /catch\s*\([^)]*\)\s*\{[^}]*(status\(|\$\('#status'\)\.textContent\s*=)/,
      `${script} : la première panne est dite`
    );
    assert.match(html, /id="status"[^>]*role="status"/, `${page} : le statut est annoncé aux lecteurs d’écran`);
  }
});

test('chargement : les classements ne restent pas muets en attendant la session', async () => {
  const window = await monter('classements.html', 'rankings-ui.js', {
    fetch: () => new Promise(() => {}), // /api/user/me ne répond jamais
  });
  try {
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.match(statut(window), /Chargement/i, `statut affiché : « ${statut(window)} »`);
  } finally {
    window.close();
  }
});

test('chargement : les classements disent ce qu’ils ont trouvé', async () => {
  const window = await monter('classements.html', 'rankings-ui.js', {
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ rows: [], total: 0, season: 2026 }) }),
  });
  try {
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.doesNotMatch(statut(window), /Chargement/i, `statut après réponse : « ${statut(window)} »`);
    assert.match(statut(window), /Aucun résultat|résultat/, `statut après réponse : « ${statut(window)} »`);
  } finally {
    window.close();
  }
});

test('chargement : l’attente est écrite dans la page, avant même le script', async () => {
  // Le texte d'attente est dans le HTML : il s'affiche avant que le script
  // n'ait été téléchargé, analysé et exécuté.
  const attentes = [
    ['classements.html', 'id="status" class="status" role="status"', 'Chargement des classements…'],
    ['clubs.html', 'id="status" class="status" role="status"', 'Chargement des clubs…'],
    ['bibliotheque.html', 'id="bib-results" class="bib-sub"', 'Chargement des parties…'],
  ];
  for (const [page, selecteur, texte] of attentes) {
    const html = await lire(page);
    assert.ok(html.includes(`${selecteur}>${texte}`), `${page} : « ${texte} » est écrit dans la page`);
  }
  // La règle de couleur est partagée, pas recopiée dans chaque page.
  const css = await lire('club-ui.css');
  assert.match(css, /\.status\{color:/, 'club-ui.css : style de la ligne d’état');
  const clubs = await lire('clubs-ui.mjs');
  assert.match(clubs, /\$\('#status'\)\.textContent='';await detail\(\);/, 'clubs-ui.mjs : la fiche d’un club efface le texte d’attente');
  const tournois = await lire('tournois.html');
  assert.doesNotMatch(tournois, /\.status\{color:/, 'tournois.html : plus de règle recopiée');
});

test('poids : la page de jeu reste légère, son script est servi à part et se met en cache', async () => {
  const jouer = await lire('index.html');
  assert.ok(jouer.length < 40_000, `index.html pèse ${jouer.length} octets`);
  const inline = [...jouer.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const plusGros = Math.max(0, ...inline.map((code) => code.length));
  assert.ok(plusGros < 10_000, `plus gros script intégré : ${plusGros} octets`);
  assert.match(jouer, /<script src="\/jouer-app\.js"><\/script>/, 'index.html charge son script en fichier');
  assert.match(jouer, /<link rel="preload" as="script" href="\/jouer-app\.js">/, 'le téléchargement est préchargé dès l’en-tête');
  const app = await lire('jouer-app.js');
  assert.ok(app.length > 100_000, 'le script de jeu contient le moteur d’échecs');
  assert.ok(app.includes('Jeff Hlywa'), 'la licence de chess.js voyage avec le fichier');
  const serveur = await lire('online.mjs');
  assert.ok(serveur.includes("'/jouer-app.js':'jouer-app.js'"), 'le serveur sert /jouer-app.js');
});

test('poids : chaque page ferme son corps et son document', async () => {
  const { readdir } = await import('node:fs/promises');
  const pages = (await readdir(root)).filter((f) => f.endsWith('.html') && !f.startsWith('google'));
  for (const page of pages) {
    const html = await lire(page);
    assert.match(html.trimEnd(), /<\/body>\s*<\/html>$/, `${page} : </body> puis </html>`);
  }
  assert.ok(pages.length >= 20, `${pages.length} pages vérifiées`);
});

test('poids : si le script de jeu ne charge pas, la page le dit', async () => {
  const html = await lire('index.html');
  const garde = html.match(/<script>(addEventListener\('load'[\s\S]*?)<\/script>/);
  assert.ok(garde, 'index.html porte un garde-fou de chargement');
  const { window } = new JSDOM(html, {
    url: 'https://leclub.test/jouer',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  try {
    // Aucune attente réelle : on fait tourner les minuteries de la page à vide.
    window.setTimeout = (fn) => fn();
    window.eval(garde[1]);
    window.dispatchEvent(new window.Event('load'));
    const panne = window.document.querySelector('#board-panne');
    assert.ok(panne, 'le message de panne existe');
    assert.equal(panne.hidden, false, 'sans script, le message de panne s’affiche');
    assert.match(panne.textContent, /connexion/i, 'le message dit quoi vérifier');
  } finally {
    window.close();
  }
});
