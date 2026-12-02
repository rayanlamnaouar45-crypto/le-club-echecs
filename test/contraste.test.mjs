/**
 * Lisibilité : un texte gris sur fond sombre doit rester lisible.
 * Le seuil retenu est celui des règles d'accessibilité (WCAG AA) : 4,5:1 pour
 * un texte courant. Exécuter avec `npm run test:contraste`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const racine = new URL('..', import.meta.url);
const lire = (nom) => readFile(new URL(nom, racine), 'utf8');

const octets = (couleur) => {
  const propre = couleur.replace('#', '');
  const pleine = propre.length === 3 ? [...propre].map((x) => x + x).join('') : propre.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(pleine.slice(i, i + 2), 16));
};

/** Luminance relative, puis rapport de contraste (formule WCAG). */
const luminance = (couleur) => {
  const canal = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = octets(couleur);
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
};
const contraste = (texte, fond) => {
  const [clair, sombre] = [luminance(texte), luminance(fond)].sort((a, b) => b - a);
  return (clair + 0.05) / (sombre + 0.05);
};

/** Couleur d'un jeton du thème : `--muted:#b8aec8` dans `:root`. */
const jeton = (css, nom) => {
  const trouve = new RegExp(`${nom}\\s*:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  assert.ok(trouve, `jeton ${nom} présent dans le thème`);
  return trouve[1];
};

test('lisibilité : les textes de service restent lisibles sur les fonds du site', async () => {
  const theme = await lire('club-atmosphere.css');
  const commun = await lire('club-ui.css');
  const fond = jeton(theme, '--bg');
  const carte = jeton(theme, '--card');

  const gris = /\.kbd-hint\{[^}]*color:(#[0-9a-fA-F]{6})/.exec(commun);
  const etat = /\.status\{[^}]*color:(#[0-9a-fA-F]{6})/.exec(commun);
  const sansScript = /\.club-noscript\{[^}]*background:(#[0-9a-fA-F]{6})/.exec(commun);
  assert.ok(gris && etat && sansScript, 'les couleurs de service sont décrites dans club-ui.css');

  const paires = [
    ['texte courant', jeton(theme, '--ink'), fond],
    ['texte courant sur carte', jeton(theme, '--ink'), carte],
    ['texte secondaire', jeton(theme, '--muted'), fond],
    ['texte secondaire sur carte', jeton(theme, '--muted'), carte],
    ['texte doré', jeton(theme, '--gold'), fond],
    ['rappel clavier', gris[1], fond],
    ['ligne d’état', etat[1], fond],
    ['page sans JavaScript', jeton(theme, '--ink'), sansScript[1]],
  ];
  for (const [nom, texte, fondCouleur] of paires) {
    const rapport = contraste(texte, fondCouleur);
    assert.ok(
      rapport >= 4.5,
      `${nom} : ${rapport.toFixed(2)}:1 (${texte} sur ${fondCouleur}), 4,5:1 attendu au minimum`
    );
  }
});

test('lisibilité : le calcul de contraste lui-même est juste', () => {
  // Deux repères connus : noir sur blanc vaut 21:1, deux fois la même couleur 1:1.
  assert.equal(Math.round(contraste('#000000', '#ffffff')), 21);
  assert.equal(Math.round(contraste('#7f7f7f', '#7f7f7f')), 1);
  const gris = contraste('#000000', '#707070');
  assert.ok(gris < 4.5, `un gris de ${gris.toFixed(2)}:1 reste sous le seuil`);
});
