/**
 * Données structurées du lexique (schema.org « DefinedTermSet »).
 *
 * Le bloc JSON-LD rangé dans `lexique.html` est fabriqué à partir de la page
 * elle-même : une définition corrigée dans le HTML ne peut donc pas laisser
 * derrière elle une ancienne version dans les données structurées. Un test
 * (`npm run test:structuration`) échoue dès que les deux divergent.
 *
 * Régénérer après avoir touché un terme :
 *     npm run maj-jsonld
 */
import { readFile, writeFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/** Adresse publique du site : sert aux URL absolues exigées par schema.org. */
export const ADRESSE = 'https://le-club-echecs.onrender.com';

export const MARQUE_DEBUT = '<!-- lexique:jsonld:debut -->';
export const MARQUE_FIN = '<!-- lexique:jsonld:fin -->';

const nettoyer = (texte) => texte.replace(/\s+/g, ' ').trim();

const descriptionDe = (bloc) => {
  const copie = bloc.querySelector('dd')?.cloneNode(true);
  if (!copie) return '';
  // Les renvois « Voir aussi » et les légendes d'échiquier ne font pas partie
  // de la définition : on les écarte avant de lire le texte.
  for (const noeud of copie.querySelectorAll('.lex-see, figure, noscript')) noeud.remove();
  const definition = nettoyer(copie.textContent);
  if (definition) return definition;
  return nettoyer(bloc.querySelector('figcaption')?.textContent ?? '');
};

/**
 * Construit le bloc complet (marqueurs compris) à partir du HTML de la page.
 * @param {string} html contenu de `lexique.html`
 * @returns {string}
 */
export const construireBloc = (html) => {
  const { window } = new JSDOM(html);
  const document = window.document;

  const hasDefinedTerm = [...document.querySelectorAll('.lex-term')].map((bloc) => {
    const titre = bloc.querySelector('dt');
    const nom = nettoyer(
      [...titre.childNodes]
        .filter((noeud) => !(noeud.nodeType === 1 && noeud.classList.contains('lex-tag')))
        .map((noeud) => noeud.textContent)
        .join(' ')
    );
    const identifiant = titre.id;
    return {
      '@type': 'DefinedTerm',
      name: nom,
      description: descriptionDe(bloc),
      url: `${ADRESSE}/lexique#${identifiant}`,
      inDefinedTermSet: `${ADRESSE}/lexique`,
    };
  });

  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: 'Lexique des échecs du Club',
    description:
      'Le vocabulaire du jeu d’échecs expliqué simplement : tactique, stratégie, ouvertures, finales, règles et compétition.',
    url: `${ADRESSE}/lexique`,
    inLanguage: 'fr',
    hasDefinedTerm,
  };

  const json = JSON.stringify(donnees, null, 2);
  if (json.includes('</script')) {
    throw new Error('une définition contient « </script » : à échapper avant publication');
  }
  window.close();
  return `${MARQUE_DEBUT}\n<script type="application/ld+json">\n${json}\n</script>\n${MARQUE_FIN}`;
};

/** Remplace le bloc existant (ou l'insère avant `</head>`). */
export const reecrire = (html) => {
  const bloc = construireBloc(html);
  const debut = html.indexOf(MARQUE_DEBUT);
  const fin = html.indexOf(MARQUE_FIN);
  if (debut !== -1 && fin !== -1 && fin > debut) {
    return html.slice(0, debut) + bloc + html.slice(fin + MARQUE_FIN.length);
  }
  if (debut !== -1 || fin !== -1) {
    throw new Error('marqueurs JSON-LD incomplets dans lexique.html');
  }
  const fermeture = html.lastIndexOf('</head>');
  if (fermeture === -1) throw new Error('balise </head> introuvable dans lexique.html');
  return html.slice(0, fermeture) + bloc + html.slice(fermeture);
};

const estLanceDirectement = process.argv[1]?.endsWith('lexique-jsonld.mjs');
if (estLanceDirectement) {
  const page = new URL('../lexique.html', import.meta.url);
  const avant = await readFile(page, 'utf8');
  const apres = reecrire(avant);
  if (apres === avant) {
    console.log('Données structurées du lexique déjà à jour.');
  } else {
    await writeFile(page, apres, 'utf8');
    console.log('lexique.html : bloc JSON-LD régénéré.');
  }
}
