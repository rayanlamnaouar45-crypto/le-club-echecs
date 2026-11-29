// Surface the archive in both versions of the legacy navigation.
for(const a of document.querySelectorAll('.club-nav a[href="/ouvertures"]')){
  if(!a.parentElement.querySelector('a[href="/bibliotheque"]')){const link=document.createElement('a');link.href='/bibliotheque';link.textContent='Bibliothèque';a.after(link);}
}
(()=>{const menu=[...document.querySelectorAll('.club-drop,.club-mobile')];for(const item of menu){item.addEventListener('toggle',()=>{if(item.open)for(const other of menu)if(other!==item)other.open=false;});item.addEventListener('keydown',e=>{if(e.key==='Escape'&&item.open){item.open=false;item.querySelector('summary').focus();e.stopPropagation();}});}document.addEventListener('pointerdown',e=>{for(const x of menu)if(x.open&&!x.contains(e.target))x.open=false;});})();

if(location.protocol==='http:'||location.protocol==='https:')import('/club-refresh.mjs').catch(()=>{});
