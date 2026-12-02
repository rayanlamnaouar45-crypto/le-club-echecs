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
