/* App instalable y sin internet: registra sw.js (solo publicada o con un
   servidor; con doble clic, file://, el navegador no lo permite) y muestra el
   botón «Instalar» cuando el navegador ofrece instalar FUNSOR PRO. */
(function(F){
  "use strict";
  if(!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;

  window.addEventListener('load', function(){
    navigator.serviceWorker.register('sw.js').catch(function(){ /* sin sw la página funciona igual, solo no queda sin internet */ });
  });

  var offer = null, btn = document.querySelector('[data-install]');
  window.addEventListener('beforeinstallprompt', function(e){
    e.preventDefault();
    offer = e;
    if(btn) btn.hidden = false;
  });
  if(btn) btn.addEventListener('click', function(){
    if(!offer) return;
    offer.prompt();
    offer.userChoice.then(function(){ offer = null; btn.hidden = true; });
  });
  window.addEventListener('appinstalled', function(){
    if(btn) btn.hidden = true;
    F.ui.toast('FUNSOR PRO quedó instalado: ábrelo desde su ícono, también sin internet.');
  });
})(window.Fusor);
