/**
 * Lexique du Club : recherche insensible aux accents, filtre par famille,
 * compteur de résultats. Sans JavaScript, toutes les entrées restent lisibles.
 */

const champ = document.querySelector('#lex-q');
const compteur = document.querySelector('#lex-count');
const vide = document.querySelector('#lex-empty');
const boutonReset = document.querySelector('#lex-reset');
const puces = [...document.querySelectorAll('[data-theme-filter]')];
const entrees = [...document.querySelectorAll('.lex-term')];
const groupes = [...document.querySelectorAll('.lex-group')];
const liensIndex = [...document.querySelectorAll('.lex-index a')];

const sansAccent = (texte) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const total = entrees.length;

// Texte de recherche préparé une fois : nom du terme, définition et famille.
for (const entree of entrees) {
  const famille = entree.querySelector('.lex-tag')?.textContent ?? '';
  entree.dataset.search = sansAccent(`${entree.textContent} ${famille} ${entree.dataset.theme ?? ''}`);
}

let famille = 'tout';

const afficher = () => {
  const requete = sansAccent(champ?.value ?? '');
  let visibles = 0;

  for (const entree of entrees) {
    const correspond = (!requete || entree.dataset.search.includes(requete)) &&
      (famille === 'tout' || entree.dataset.theme === famille);
    entree.classList.toggle('lex-hidden', !correspond);
    if (correspond) visibles += 1;
  }

  // Une lettre sans terme restant disparaît, ainsi que son entrée d'index.
  for (const groupe of groupes) {
    const reste = groupe.querySelector('.lex-term:not(.lex-hidden)');
    groupe.hidden = !reste;
    const lettre = groupe.id.replace('lettre-', '');
    const lien = liensIndex.find((a) => a.getAttribute('href') === `#lettre-${lettre}`);
    if (lien) lien.hidden = !reste;
  }

  if (compteur) {
    compteur.textContent = visibles === total
      ? `${total} termes`
      : `${visibles} terme${visibles > 1 ? 's' : ''} sur ${total}`;
  }
  if (vide) vide.hidden = visibles > 0;
};

champ?.addEventListener('input', afficher);

for (const puce of puces) {
  puce.addEventListener('click', () => {
    famille = puce.dataset.themeFilter ?? 'tout';
    for (const autre of puces) autre.setAttribute('aria-pressed', String(autre === puce));
    afficher();
  });
}

boutonReset?.addEventListener('click', () => {
  if (champ) champ.value = '';
  famille = 'tout';
  for (const puce of puces) puce.setAttribute('aria-pressed', String(puce.dataset.themeFilter === 'tout'));
  afficher();
  champ?.focus();
});

afficher();
