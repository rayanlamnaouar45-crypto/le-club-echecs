import { dessinerPositions } from './lexique-boards.mjs';

/**
 * Lexique du Club : recherche insensible aux accents, filtre par famille,
 * compteur de résultats et mot du jour. Sans JavaScript, toutes les entrées
 * restent lisibles et la carte du jour simplement absente.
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

// Texte de recherche préparé une fois : terme, définition, légende et famille.
// Les renvois « voir aussi » sont écartés : ils feraient remonter un terme
// parce qu'il cite un autre mot, pas parce qu'il le définit.
for (const entree of entrees) {
  const famille = entree.querySelector('.lex-tag')?.textContent ?? '';
  const copie = entree.cloneNode(true);
  for (const renvoi of copie.querySelectorAll('.lex-see')) renvoi.remove();
  entree.dataset.search = sansAccent(`${copie.textContent} ${famille} ${entree.dataset.theme ?? ''}`);
}

let familleActive = 'tout';

const afficher = () => {
  const requete = sansAccent(champ?.value ?? '');
  let visibles = 0;

  for (const entree of entrees) {
    const correspond = (!requete || entree.dataset.search.includes(requete)) &&
      (familleActive === 'tout' || entree.dataset.theme === familleActive);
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
  ecrireAdresse();
};

// Lien partageable : la recherche et la famille s'écrivent dans l'adresse,
// sans ajouter d'étape à l'historique (replaceState). Un lien envoyé à un
// ami rouvre exactement la même vue.
const ecrireAdresse = () => {
  if (typeof history === 'undefined' || !history.replaceState) return;
  const url = new URL(location.href);
  const requete = champ?.value.trim() ?? '';
  if (requete) url.searchParams.set('q', requete);
  else url.searchParams.delete('q');
  if (familleActive !== 'tout') url.searchParams.set('famille', familleActive);
  else url.searchParams.delete('famille');
  const adresse = url.pathname + (url.search || '') + url.hash;
  if (adresse !== location.pathname + location.search + location.hash) {
    history.replaceState(null, '', adresse);
  }
};

// Le mot du jour : un terme par date, pris dans l'ordre alphabétique.
const montrerMotDuJour = () => {
  const carte = document.querySelector('#lex-daily');
  if (!carte || !entrees.length) return;
  const jour = Math.floor(Date.now() / 86_400_000);
  const entree = entrees[jour % entrees.length];
  const terme = entree.querySelector('dt');
  const definition = entree.querySelector('dd');
  const nom = terme?.childNodes[0]?.textContent.trim() ?? '';
  const nomAffiche = document.querySelector('#lex-daily-name');
  const definitionAffichee = document.querySelector('#lex-daily-def');
  const lien = document.querySelector('#lex-daily-link');
  if (nomAffiche) nomAffiche.textContent = nom;
  if (definitionAffichee) {
    // Le texte de la définition, sans la légende de la position illustrée ni les renvois.
    const texte = [...(definition?.childNodes ?? [])]
      .filter((noeud) => noeud.nodeName !== 'FIGURE' && !noeud.classList?.contains('lex-see'))
      .map((noeud) => noeud.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    definitionAffichee.textContent = texte;
  }
  if (lien && terme?.id) {
    lien.href = `#${terme.id}`;
    lien.setAttribute('aria-label', `Aller à la définition de ${nom}`);
  }
  carte.hidden = false;
};

champ?.addEventListener('input', afficher);

// « / » ramène à la recherche, « Échap » la vide.
document.addEventListener('keydown', (event) => {
  const dansUnChamp = event.target?.closest?.('input, textarea, select, [contenteditable="true"]');
  if (event.key === '/' && !dansUnChamp && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    champ?.focus();
    champ?.select?.();
  } else if (event.key === 'Escape' && event.target === champ && champ.value) {
    champ.value = '';
    afficher();
  }
});

for (const puce of puces) {
  puce.addEventListener('click', () => {
    familleActive = puce.dataset.themeFilter ?? 'tout';
    for (const autre of puces) autre.setAttribute('aria-pressed', String(autre === puce));
    afficher();
  });
}

boutonReset?.addEventListener('click', () => {
  if (champ) champ.value = '';
  familleActive = 'tout';
  for (const puce of puces) puce.setAttribute('aria-pressed', String(puce.dataset.themeFilter === 'tout'));
  afficher();
  champ?.focus();
});

// Adresse entrante : ?q=… et ?famille=… rouvrent la vue partagée.
const lireAdresse = () => {
  let parametres = new URLSearchParams(location.search);
  const requete = parametres.get('q');
  if (requete && champ) champ.value = requete.slice(0, 40);
  const famille = parametres.get('famille');
  if (famille && puces.some((puce) => puce.dataset.themeFilter === famille)) {
    familleActive = famille;
    for (const puce of puces) puce.setAttribute('aria-pressed', String(puce.dataset.themeFilter === famille));
  }
};

lireAdresse();
afficher();
dessinerPositions(document);
montrerMotDuJour();
afficher();
