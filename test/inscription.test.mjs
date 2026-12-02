/**
 * Inscription : le visiteur doit savoir ce qu'on attend de lui (longueur du mot
 * de passe) et ce qu'il peut faire une fois son compte créé.
 * Aucun réseau : l'API des comptes est remplacée par une fonction de test.
 * Exécuter avec `npm run test:inscription`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const page = await readFile(new URL('compte.html', root), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];

const profil = {
  id: 'u1',
  name: 'Camille',
  email: 'camille@exemple.fr',
  avatar: 'knight',
  bio: '',
  country: 'FR',
  publicProfile: false,
  stats: { bullet: { wins: 0, losses: 0, draws: 0 } },
  ratings: { bullet: 1200, blitz: 1200, rapide: 1200 },
};

async function boot({ connecte = false, reponses = {} } = {}) {
  const { window } = new JSDOM(page.replace(/<script>[\s\S]*?<\/script>/, ''), {
    url: 'https://leclub.test/compte',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.fetch = async (adresse, options) => {
    const url = new URL(String(adresse), 'https://leclub.test');
    const action = url.pathname.replace('/api/user/', '');
    if (options?.body && reponses[action]) return { ok: true, json: async () => reponses[action] };
    if (!options?.body && reponses[action]) return { ok: true, json: async () => reponses[action] };
    if (action === 'me') return { ok: true, json: async () => ({ user: connecte ? profil : null }) };
    return { ok: true, json: async () => ({}) };
  };
  window.eval(script);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return { window, document: window.document };
}

test('inscription : la longueur du mot de passe est annoncée avant l’erreur', async () => {
  const { window, document } = await boot();
  try {
    // En connexion, aucun rappel : la règle ne concerne pas un compte existant.
    assert.equal(document.querySelector('#pass-hint').hidden, true, 'pas de rappel pour se connecter');

    const onglet = [...document.querySelectorAll('#tabs button')].find((b) => b.dataset.mode === 'register');
    onglet.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 40));

    const hint = document.querySelector('#pass-hint');
    assert.equal(hint.hidden, false, 'le rappel apparaît pour créer un compte');
    assert.match(hint.textContent, /12 caractères minimum/, 'la règle est dite en clair');
    assert.equal(document.querySelector('input[name="password"]').minLength, 12, 'et elle est appliquée');
  } finally {
    window.close();
  }
});

test('inscription : après la création du compte, le site propose la suite', async () => {
  const { window, document } = await boot({
    reponses: { register: { user: profil, message: 'Compte créé.' } },
  });
  try {
    const onglet = [...document.querySelectorAll('#tabs button')].find((b) => b.dataset.mode === 'register');
    onglet.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 40));

    const form = document.querySelector('#form');
    form.elements.name.value = 'Camille';
    form.elements.email.value = 'camille@exemple.fr';
    form.elements.password.value = 'un-mot-de-passe-solide';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 80));

    const statut = document.querySelector('#status');
    assert.match(statut.textContent, /Compte créé/, `statut : « ${statut.textContent} »`);
    const lien = statut.querySelector('a');
    assert.ok(lien, 'un lien mène à la suite');
    assert.equal(lien.getAttribute('href'), '/matchmaking');
    assert.match(statut.textContent, /échiquier local/, 'et l’autre possibilité est nommée');
    assert.equal(document.querySelector('#title').textContent, 'Mon profil', 'on arrive sur son profil');
  } finally {
    window.close();
  }
});
