/**
 * Contrastes du thème : chaque couple texte / fond employé par le site doit
 * rester lisible (WCAG AA, 4,5:1 pour le texte courant).
 * Exécuter avec `npm run test:palette`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(name, root), 'utf8');

const luminance = (hex) => {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? [...value].map((c) => c + c).join('') : value;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const channel = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

const tokens = async () => {
  const css = await read('club-atmosphere.css');
  const found = {};
  for (const [, name, hex] of css.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{3,6})/g)) found[name] = hex;
  return found;
};

test('contrastes : chaque couple texte / fond atteint le seuil AA', async () => {
  const t = await tokens();
  for (const name of ['ink', 'muted', 'gold', 'bg', 'card', 'line', 'surface', 'accent', 'peach', 'moss', 'view-tone']) {
    assert.ok(t[name], `jeton --${name} défini`);
  }
  const couples = [
    ['texte sur le fond', t.ink, t.bg],
    ['texte sur une carte', t.ink, t.card],
    ['texte secondaire sur le fond', t.muted, t.bg],
    ['texte secondaire sur une carte', t.muted, t.card],
    ['lien sur le fond', t.gold, t.bg],
    ['lien sur une carte', t.gold, t.card],
    ['accent sur le fond', t.accent, t.bg],
    ['accent sur une carte', t.accent, t.card],
    ['erreur sur une carte', t.peach, t.card],
    ['indice sur le fond', t.muted, t.bg],
    ['teinte de vue sur une carte', t['view-tone'], t.card],
  ];
  for (const [label, text, background] of couples) {
    const ratio = contrast(text, background);
    assert.ok(ratio >= 4.5, `${label} : ${ratio.toFixed(2)}:1 (4,5:1 attendu)`);
  }
});

test('contrastes : les composants ajoutés restent lisibles', async () => {
  const couples = [
    ['rappel clavier', '#a294b8', '#110e1a'],
    ['rappel clavier sur carte', '#a294b8', '#241c33'],
    ['message sans JavaScript', '#f5effc', '#2a1f3a'],
    ['pastille de raccourci', '#f5effc', '#241c33'],
    ['page courante dans la navigation', '#f0e4ff', '#3b2b52'],
    ['liens du menu mobile', '#e1d6ee', '#21182f'],
    ['lien de navigation', '#e0d6ee', '#151021'],
    ['en-tête de menu', '#e6d6f5', '#151021'],
  ];
  for (const [label, text, background] of couples) {
    const ratio = contrast(text, background);
    assert.ok(ratio >= 4.5, `${label} : ${ratio.toFixed(2)}:1 (4,5:1 attendu)`);
  }
});
