/**
 * Annuaire des joueurs : la recherche doit se retrouver dans l'adresse, et une
 * adresse partagée doit rouvrir le même annuaire. Aucun réseau : l'API est
 * remplacée par une fonction de test.
 * Exécuter avec `npm run test:annuaire`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const page = await readFile(new URL('joueurs.html', root), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];

const joueurs = [
  { id: 'anna', name: 'Anna Kovács', avatar: 'queen' },
  { id: 'anatole', name: 'Anatole Petit', avatar: 'knight' },
  { id: 'zoe', name: 'Zoé Martin', avatar: 'pawn' },
];

async function boot(search = '') {
  const { window } = new JSDOM(page.replace(/<script>[\s\S]*?<\/script>/, ''), {
    url: `https://leclub.test/joueurs${search}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  window.appels = [];
  window.fetch = async (adresse) => {
    window.appels.push(String(adresse));
    const url = new URL(String(adresse), 'https://leclub.test');
    if (url.pathname === '/api/user/players') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const trouves = joueurs.filter((joueur) => joueur.name.toLowerCase().includes(q));
      return { ok: true, json: async () => ({ players: trouves }) };
    }
    if (url.pathname === '/api/user/leaderboard') return { ok: true, json: async () => ({ players: [] }) };
    return { ok: true, json: async () => ({ players: [] }) };
  };
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(script);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return { window, document: window.document };
}

const noms = (document) => [...document.querySelectorAll('#list a')].map((lien) => lien.textContent.trim());

test('annuaire : une adresse partagée rouvre la recherche', async () => {
  const { window, document } = await boot('?q=an');
  try {
    assert.equal(document.querySelector('#q').value, 'an', 'le champ reprend la recherche');
    assert.match(window.appels.join(' '), /players\?q=an/, 'la recherche part à l’API');
    assert.deepEqual(noms(document), ['♛ Anna Kovács', '♞ Anatole Petit']);
    assert.equal(window.location.search, '?q=an', 'l’adresse reste celle de la recherche');

    // Une recherche plus fine réécrit l'adresse, sans empiler d'étape d'historique.
    const avant = window.history.length;
    document.querySelector('#q').value = 'martin';
    document.querySelector('#search').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(window.location.search, '?q=martin');
    assert.deepEqual(noms(document), ['♟ Zoé Martin']);
    assert.equal(window.history.length, avant, 'pas d’étape d’historique ajoutée');

    // Vider le champ retire le paramètre.
    document.querySelector('#q').value = '   ';
    document.querySelector('#search').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(window.location.search, '', `adresse vidée : ${window.location.search}`);
  } finally {
    window.close();
  }
});

test('annuaire : la fiche d’un joueur n’est pas transformée en recherche', async () => {
  const { window, document } = await boot('?id=anna');
  try {
    assert.equal(document.querySelector('#directory').hidden, true, 'l’annuaire est masqué sur une fiche');
    assert.equal(window.location.search, '?id=anna', 'l’adresse de la fiche reste intacte');
    assert.equal(document.querySelector('#q').value, '', 'le champ ne reprend pas d’identifiant');
  } finally {
    window.close();
  }
});
