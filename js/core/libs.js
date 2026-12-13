/* Librerías pesadas (pdf-lib, fflate y pdf.js: cerca de 1 MB) en segundo plano.
   La página queda lista para usarse sin esperarlas; lo que trabaja con archivos
   espera con F.libs.ready() a que estén (normalmente ya llegaron). */
(function(F){
  "use strict";
  var LIST = ['js/vendor/pdf-lib.min.js', 'js/vendor/fflate.min.js', 'js/vendor/qrcode.js', 'js/vendor/pdfjs/pdf.min.js', 'js/core/pdfjs-loader.js'];
  var done = null;

  function load(){
    if(done) return done;
    done = Promise.all(LIST.map(function(src){
      return new Promise(function(resolve){
        var s = document.createElement('script');
        s.src = src;
        s.async = false; // se ejecutan en este orden, sin frenar la página
        s.onload = s.onerror = function(){ resolve(); };
        document.head.appendChild(s);
      });
    }));
    return done;
  }

  // primero baja la página (estilos y su propio código) y luego, enseguida, las librerías
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ load(); });
  else load();

  F.libs = { ready: load };
})(window.Fusor);
