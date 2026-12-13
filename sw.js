/* FUNSOR PRO sin internet: guarda la página y todo lo que usa la primera vez que se
   abre. Con internet siempre pide la versión nueva (así nunca queda vieja) y la
   guarda; sin internet, o si la red tarda, usa la guardada. Al cambiar la lista
   de archivos, sube VERSION. */
var VERSION = 'fusor-v5';
var FILES = [
    './',
    'index.html',
    'manifest.webmanifest',
    'css/base.css',
    'css/components.css',
    'css/fonts.css',
    'css/layout.css',
    'css/motion.css',
    'css/sign.css',
    'css/tokens.css',
    'css/tools.css',
    'fonts/archivo-latin-ext.woff2',
    'fonts/archivo-latin.woff2',
    'fonts/firma/caveat.woff2',
    'fonts/firma/dancing-script.woff2',
    'fonts/firma/great-vibes.woff2',
    'js/app.js',
    'js/core/convert.js',
    'js/core/cropper.js',
    'js/core/engine.js',
    'js/core/export.js',
    'js/core/imaging.js',
    'js/core/libs.js',
    'js/core/motion.js',
    'js/core/pwa.js',
    'js/core/intake.js',
    'js/core/pdfjs-loader.js',
    'js/core/scanner.js',
    'js/core/signpad.js',
    'js/core/templates.js',
    'js/core/theme.js',
    'js/core/ui.js',
    'js/core/utils.js',
    'js/tools/compress.js',
    'js/tools/idcard.js',
    'js/tools/images.js',
    'js/tools/merge.js',
    'js/tools/organize.js',
    'js/tools/photo.js',
    'js/tools/sign.js',
    'js/tools/split.js',
    'js/vendor/fflate.min.js',
    'js/vendor/pdf-lib.min.js',
    'js/vendor/qrcode.js',
    'js/vendor/pdfjs/pdf.min.js',
    'js/vendor/pdfjs/pdf.worker.min.js',
    'icons/apple-touch-icon.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(VERSION).then(function(c){ return c.addAll(FILES); }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== VERSION; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

// La red con un límite de tiempo: con señal muy débil se usa lo guardado.
function fromNetwork(req, ms){
  return new Promise(function(resolve, reject){
    var t = setTimeout(function(){ reject(new Error('lenta')); }, ms);
    fetch(req).then(function(res){ clearTimeout(t); resolve(res); }, function(err){ clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', function(e){
  var req = e.request, url = new URL(req.url);
  if(req.method !== 'GET' || url.origin !== self.location.origin) return;
  var nav = req.mode === 'navigate', key = nav ? './' : req; // la página siempre es la misma, con o sin #herramienta
  e.respondWith(
    fromNetwork(req, nav ? 4000 : 8000).then(function(res){
      if(res && res.ok && res.type === 'basic'){
        var copy = res.clone();
        caches.open(VERSION).then(function(c){ c.put(key, copy); });
      }
      return res;
    }).catch(function(){
      return caches.match(key, { ignoreSearch: true }).then(function(hit){ return hit || Response.error(); });
    })
  );
});
