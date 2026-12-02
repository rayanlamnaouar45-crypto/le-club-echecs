/**
 * Touche « / » : elle doit mener à la recherche de la page, sur toutes les
 * pages, et ne jamais voler un « / » tapé dans un champ.
 * Exécuter avec `npm run test:clavier`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('..', import.meta.url);
const nav = await readFile(new URL('club-nav.js', root), 'utf8');

const monter = (html) => {
  const { window } = new JSDOM(html, { url: 'https://leclub.test/', runScripts: 'outside-only' });
  window.eval(nav);
  return window;
};

const taper = (window, cible, touche = '/') => {
  const evenement = new window.KeyboardEvent('keydown', { key: touche, bubbles: true, cancelable: true });
  cible.dispatchEvent(evenement);
  return evenement;
};

test('clavier : « / » amène à la recherche de la page', () => {
  const window = monter('<main><form id="search"><input name="q" placeholder="Chercher"></form></main>');
  try {
    const champ = window.document.querySelector('input[name="q"]');
    const evenement = taper(window, window.document.body);
    assert.equal(window.document.activeElement, champ, 'le champ a le focus');
    assert.equal(evenement.defaultPrevented, true, 'le « / » n’est pas tapé dans la page');
  } finally {
    window.close();
  }
});

test('clavier : un « / » tapé dans un champ reste un « / »', () => {
  const window = monter('<main><input id="q"><textarea id="note"></textarea></main>');
  try {
    const champ = window.document.querySelector('#q');
    champ.focus();
    const evenement = taper(window, champ);
    assert.equal(evenement.defaultPrevented, false, 'la frappe est laissée au champ');
    assert.equal(window.document.activeElement, champ, 'le focus ne bouge pas');
  } finally {
    window.close();
  }
});

test('clavier : la recherche cachée ou en lecture seule est ignorée', () => {
  const window = monter(
    '<main><div hidden><input id="q" value="caché"></div><input id="bib-q" readonly value="lecture seule"></main>'
  );
  try {
    taper(window, window.document.body);
    assert.notEqual(window.document.activeElement?.value, 'caché', 'un champ caché ne prend pas le focus');
    assert.notEqual(window.document.activeElement?.value, 'lecture seule', 'un champ en lecture seule est ignoré');
  } finally {
    window.close();
  }
});

test('clavier : une page sans recherche ne fait rien, et ne casse pas', () => {
  const window = monter('<main><p>Page sans recherche</p></main>');
  try {
    const evenement = taper(window, window.document.body);
    assert.equal(evenement.defaultPrevented, false, 'aucune interception inutile');
  } finally {
    window.close();
  }
});

test('clavier : chaque page qui a une recherche l’annonce sous le champ', async () => {
  const pages = ['joueurs.html', 'clubs.html', 'communaute.html', 'entrainement.html', 'lexique.html', 'bibliotheque.html'];
  for (const nom of pages) {
    const html = await readFile(new URL(nom, root), 'utf8');
    assert.match(html, /class="kbd-hint"[^>]*>[^<]*\/[^<]*</, `${nom} : le rappel « / » est affiché`);
  }
});

test('clavier : le raccourci est déclaré aux lecteurs d’écran', async () => {
  const { JSDOM } = await import('jsdom');
  const pages = ['joueurs.html', 'clubs.html', 'communaute.html', 'entrainement.html', 'lexique.html', 'bibliotheque.html'];
  for (const nom of pages) {
    const html = await readFile(new URL(nom, root), 'utf8');
    const document = new JSDOM(html).window.document;
    const champ = [...document.querySelectorAll('input')].find((el) => el.getAttribute('aria-keyshortcuts') === '/');
    assert.ok(champ, `${nom} : le champ de recherche déclare la touche /`);
  }
});
