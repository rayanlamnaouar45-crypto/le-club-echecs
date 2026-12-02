/**
 * Communauté : l'onglet ouvert doit se retrouver dans l'adresse, et une
 * adresse partagée doit rouvrir le même espace. Aucun réseau : l'API est
 * remplacée par une fonction de test.
 * Exécuter avec `npm run test:communaute`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const page = await readFile(new URL('communaute.html', root), 'utf8');
const script = await readFile(new URL('social-ui.js', root), 'utf8');

// Forme exacte de la réponse `/api/community/sync` (voir `community.mjs`).
const connecte = {
  boot: 'b1',
  version: 1,
  me: { id: 'u1', name: 'Test', moderator: false },
  preferences: {},
  friends: [],
  requests: [],
  invites: [],
  alerts: [],
  conversations: [],
  clubs: [],
  blocks: [],
};

async function boot(search = '', { session = connecte } = {}) {
  const { window } = new JSDOM(page, {
    url: `https://leclub.test/communaute${search}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  window.AbortSignal ??= {};
  if (!window.AbortSignal.timeout) window.AbortSignal.timeout = () => new window.AbortController().signal;
  window.fetch = async (adresse) => {
    if (String(adresse).includes('/api/community/sync')) {
      if (!session) return { ok: false, status: 401, json: async () => ({ error: 'Connexion requise.' }) };
      return { ok: true, json: async () => session };
    }
    return { ok: true, json: async () => ({ rows: [], players: [], messages: [], reports: [] }) };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(script);
  await new Promise((resolve) => setTimeout(resolve, 150));
  return { window, document: window.document };
}

const ongletsActifs = (document) =>
  [...document.querySelectorAll('#tabs button')]
    .filter((bouton) => bouton.getAttribute('aria-pressed') === 'true')
    .map((bouton) => bouton.dataset.tab);

const panneauxVisibles = (document) =>
  [...document.querySelectorAll('[data-panel]')].filter((panneau) => !panneau.hidden).map((p) => p.dataset.panel);

test('communauté : une adresse partagée rouvre le même espace', async () => {
  const { window, document } = await boot('?vue=clubs');
  try {
    assert.deepEqual(ongletsActifs(document), ['clubs'], 'l’onglet Clubs est actif');
    assert.deepEqual(panneauxVisibles(document), ['clubs'], 'le panneau Clubs est visible');
    assert.equal(window.location.search, '?vue=clubs', 'l’adresse est conservée');
  } finally {
    window.close();
  }
});

test('communauté : changer d’onglet écrit l’adresse, sans étape d’historique', async () => {
  const { window, document } = await boot();
  try {
    assert.deepEqual(ongletsActifs(document), ['discover'], 'on part de l’explorateur');
    assert.equal(window.location.search, '', 'adresse nue au départ');

    const avant = window.history.length;
    const clubs = [...document.querySelectorAll('#tabs button')].find((bouton) => bouton.dataset.tab === 'clubs');
    clubs.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.deepEqual(ongletsActifs(document), ['clubs']);
    assert.equal(window.location.search, '?vue=clubs', `adresse : ${window.location.search}`);
    assert.equal(window.history.length, avant, 'pas d’étape d’historique ajoutée');

    const explorer = [...document.querySelectorAll('#tabs button')].find((bouton) => bouton.dataset.tab === 'discover');
    explorer.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(window.location.search, '', 'revenir à l’explorateur retire le paramètre');
  } finally {
    window.close();
  }
});

test('communauté : un espace privé demandé sans connexion ne ment pas dans l’adresse', async () => {
  const { window, document } = await boot('?vue=friends', { session: null });
  try {
    // Déconnecté : l'onglet Amis n'existe pas, l'adresse ne doit pas le prétendre.
    assert.equal(window.location.search, '', `adresse nettoyée : ${window.location.search}`);
    assert.deepEqual(ongletsActifs(document), ['discover'], 'on reste sur l’explorateur');
  } finally {
    window.close();
  }
});

test('communauté : connecté, l’espace privé demandé s’ouvre après la connexion', async () => {
  const { window, document } = await boot('?vue=friends');
  try {
    assert.deepEqual(ongletsActifs(document), ['friends'], 'l’onglet Amis s’ouvre une fois la session connue');
    assert.equal(window.location.search, '?vue=friends');
  } finally {
    window.close();
  }
});
