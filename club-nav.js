// Surface the archive in both versions of the legacy navigation.
for(const a of document.querySelectorAll('.club-nav a[href="/ouvertures"]')){
  if(!a.parentElement.querySelector('a[href="/bibliotheque"]')){const link=document.createElement('a');link.href='/bibliotheque';link.textContent='Bibliothèque';a.after(link);}
}
(()=>{const menu=[...document.querySelectorAll('.club-drop,.club-mobile')];for(const item of menu){item.addEventListener('toggle',()=>{if(item.open)for(const other of menu)if(other!==item)other.open=false;});item.addEventListener('keydown',e=>{if(e.key==='Escape'&&item.open){item.open=false;item.querySelector('summary').focus();e.stopPropagation();}});}document.addEventListener('pointerdown',e=>{for(const x of menu)if(x.open&&!x.contains(e.target))x.open=false;});})();

if(location.protocol==='http:'||location.protocol==='https:')import('/club-refresh.mjs').catch(()=>{});

// Une panne de réseau ne s'affiche pas en anglais : les pages montrent le
// message de l'erreur, donc on le traduit ici, une fois, pour tout le site.
// `AbortError` passe tel quel : les pages s'en servent pour s'arrêter.
(() => {
  const vrai = window.fetch?.bind(window);
  if (!vrai) return;
  window.fetch = (...args) =>
    vrai(...args).catch((erreur) => {
      if (erreur?.name === 'AbortError') throw erreur;
      if (erreur?.name === 'TimeoutError') {
        const traduite = new Error('Le serveur met trop de temps à répondre. Réessaie dans un instant.');
        traduite.name = 'TimeoutError';
        throw traduite;
      }
      if (erreur instanceof TypeError) {
        const traduite = new Error('Connexion interrompue. Vérifie ton réseau, puis réessaie.');
        traduite.name = 'NetworkError';
        throw traduite;
      }
      throw erreur;
    });
})();

// « / » amène à la recherche de la page, partout : le réflexe existe déjà
// dans la bibliothèque et le lexique, il vaut pour toutes les listes.
// Un « / » tapé dans un champ reste un « / ».
(() => {
  const champs = '#q, #bib-q, #lex-q, #opening-query, input[name="q"], input[type="search"]';
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const champ = [...document.querySelectorAll(champs)].find(
      (element) => !element.disabled && !element.readOnly && !element.closest('[hidden]')
    );
    if (!champ) return;
    event.preventDefault();
    champ.focus();
    champ.select?.();
  });
})();
