/* Piezas de interfaz compartidas: zona para soltar, avisos y la animación
   de sobreimpresión. */
(function(F){
  "use strict";
  var U = F.util;

  // Conecta una zona de soltar con su <input type=file>.
  function dropzone(el, handler){
    var input = el.querySelector('input[type=file]');
    // los archivos esperan a las librerías de PDF si aún no terminan de llegar
    var onFiles = function(files){ return F.libs.ready().then(function(){ return handler(files); }); };
    el._onFiles = onFiles; // para archivos pegados o soltados fuera de la zona (intake.js)
    var depth = 0;

    el.addEventListener('click', function(){ input.click(); });
    el.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); input.click(); }
    });
    input.addEventListener('click', function(e){ e.stopPropagation(); });
    input.addEventListener('change', function(){
      if(input.files.length) onFiles(Array.from(input.files));
      input.value = '';
    });

    // data-camera="environment" (cámara trasera) o "user" (frontal): botón opcional
    // «Tomar foto» debajo de la zona. Solo se ve en celulares y tabletas (CSS).
    if(el.dataset.camera) camera(el, onFiles);
    if(F.motion && F.motion.pliego) F.motion.pliego(el);

    el.addEventListener('dragenter', function(e){ e.preventDefault(); depth++; el.classList.add('is-over'); });
    el.addEventListener('dragover', function(e){ e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    el.addEventListener('dragleave', function(){ depth = Math.max(0, depth - 1); if(!depth) el.classList.remove('is-over'); });
    el.addEventListener('drop', function(e){
      e.preventDefault(); depth = 0; el.classList.remove('is-over');
      if(e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
    });
  }

  function camera(el, onFiles){
    var cam = document.createElement('input');
    cam.type = 'file'; cam.accept = 'image/*'; cam.hidden = true;
    cam.setAttribute('capture', el.dataset.camera);
    var btn = document.createElement('button');
    btn.type = 'button';
    // data-camera-scan: la herramienta abre su escáner en vivo (el._scan); si no
    // hay cámara disponible, se usa la foto normal del sistema
    var scan = el.hasAttribute('data-camera-scan');
    btn.className = 'btn btn--quiet drop__camera' + (scan ? ' drop__camera--scan' : '');
    btn.innerHTML = U.icon('camera') + '<span>' + (el.dataset.cameraLabel || (scan ? 'Escanear con la cámara' : 'Tomar foto con la cámara')) + '</span>';
    btn.addEventListener('click', function(){
      if(scan && el._scan) el._scan(function(){ cam.click(); });
      else cam.click();
    });
    cam.addEventListener('change', function(){
      if(cam.files.length) onFiles(Array.from(cam.files));
      cam.value = '';
    });
    // va después de la zona (no dentro: un botón dentro de otro botón no es accesible)
    el.insertAdjacentElement('afterend', btn);
    btn.insertAdjacentElement('afterend', cam);
  }

  // Separa PDF de otros archivos y avisa de los descartados.
  function onlyPdfs(files){
    var pdfs = files.filter(U.isPdf);
    var skipped = files.length - pdfs.length;
    if(skipped) toast(U.plural(skipped, 'archivo ignorado', 'archivos ignorados') + ': solo se aceptan PDF.', 'error');
    return pdfs;
  }

  var toastRegion = null;
  function toast(message, type){
    toastRegion = toastRegion || document.querySelector('[data-toasts]');
    var t = document.createElement('div');
    t.className = 'toast' + (type ? ' toast--' + type : '');
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.textContent = message;
    toastRegion.appendChild(t);
    setTimeout(function(){
      t.classList.add('is-leaving');
      setTimeout(function(){ t.remove(); }, 220);
    }, type === 'error' ? 6000 : 3800);
  }

  function setBusy(btn, busy, label){
    btn.classList.toggle('is-busy', busy);
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    if(busy) btn.disabled = true;
    if(label){
      var span = btn.querySelector('span');
      if(span) span.textContent = label;
    }
  }

  // Firma: las hojas salen de la lista, pasan por el rodillo desregistradas,
  // tiemblan hasta quedar en registro y el pliego final viaja al botón.
  var INKS = ['var(--pink)', 'var(--blue)', 'var(--yellow)'];
  async function press(fromEls, toEl){
    if(U.reducedMotion() || !fromEls.length || !document.body.animate) return;
    var layer = document.querySelector('[data-press]');
    var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    var W = 120, H = 160, EASE = 'cubic-bezier(.16,1,.3,1)';
    var t = toEl ? toEl.getBoundingClientRect() : null;
    var tx = t ? (t.left + t.width / 2) - cx : 0, ty = t ? (t.top + t.height / 2) - cy : 0;

    var runs = fromEls.slice(0, 8).map(function(el, i){
      var r = el.getBoundingClientRect();
      var s = document.createElement('div');
      s.className = 'press__sheet';
      s.style.background = INKS[i % INKS.length];
      s.style.left = (cx - W / 2) + 'px';
      s.style.top = (cy - H / 2) + 'px';
      layer.appendChild(s);
      var dx = (r.left + r.width / 2) - cx, dy = (r.top + r.height / 2) - cy;
      var sx = r.width / W, sy = r.height / H;
      // las hojas llegan abiertas en abanico, a distintas alturas, se juntan
      // temblando hasta quedar en registro y el pliego se inclina y vuela al botón
      var mis = (i - 1) * 9, rot = (i % 2 ? 1 : -1) * (3 + i), side = i % 2 ? 1 : -1;
      var fan = 'translate3d(' + (side * (40 + i * 18)) + 'px,' + (-30 - i * 10) + 'px,' + (60 + i * 40) + 'px) rotateY(' + (side * -24) + 'deg) rotateX(18deg) rotate(' + (rot * 2) + 'deg)';
      var frames = [
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', opacity: .95, offset: 0 },
        { transform: fan, opacity: .92, offset: .36, easing: EASE },
        { transform: 'translate3d(' + mis + 'px,' + (-mis * .6) + 'px,' + (i * 6) + 'px) rotate(' + rot + 'deg)', opacity: .92, offset: .56, easing: EASE },
        { transform: 'translate3d(' + (-mis * .35) + 'px,' + (mis * .25) + 'px,0) rotate(' + (-rot * .3) + 'deg)', offset: .67 },
        { transform: 'translate3d(' + (mis * .12) + 'px,0,0) rotate(0deg)', offset: .77 },
        { transform: 'translate3d(0,0,0) scale(1)', opacity: .92, offset: .84 },
        { transform: 'translate(' + tx + 'px,' + ty + 'px) rotateX(55deg) rotate(18deg) scale(.12,.08)', opacity: 0, offset: 1 }
      ];
      return s.animate(frames, { duration: 1800, delay: i * 50, easing: 'linear', fill: 'both' }).finished;
    });
    await Promise.all(runs).catch(function(){});
    layer.innerHTML = '';
  }

  // Descarga: una copia de la hoja se inclina y vuela hacia arriba a la derecha,
  // donde el navegador muestra las descargas.
  function fly(fromEl){
    if(U.reducedMotion() || !fromEl || !document.body.animate) return;
    var layer = document.querySelector('[data-press]'); if(!layer) return;
    var r = fromEl.getBoundingClientRect();
    var top = Math.max(r.top, 0), bottom = Math.min(r.bottom, window.innerHeight);
    if(bottom - top < 40) return;
    var w = Math.min(r.width, 220), h = w * (r.height / r.width);
    var s = document.createElement('div');
    s.className = 'fly-sheet';
    s.style.width = w + 'px'; s.style.height = h + 'px';
    s.style.left = (r.left + r.width / 2 - w / 2) + 'px';
    s.style.top = ((top + bottom) / 2 - h / 2) + 'px';
    var src = fromEl.querySelector('canvas');
    if(src && src.width){
      var c = document.createElement('canvas');
      c.width = Math.round(w * 1.5); c.height = Math.round(h * 1.5);
      try{ c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); s.appendChild(c); }catch(e){}
    }
    layer.appendChild(s);
    var sr = s.getBoundingClientRect();
    var dx = window.innerWidth - 60 - (sr.left + sr.width / 2), dy = 20 - (sr.top + sr.height / 2);
    s.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'translate3d(0,-20px,80px) rotateX(24deg) rotate(-4deg)', opacity: 1, offset: .25 },
      { transform: 'translate3d(' + dx + 'px,' + dy + 'px,0) rotateX(60deg) rotate(20deg) scale(.08)', opacity: 0 }
    ], { duration: 1000, easing: 'cubic-bezier(.6,0,.35,1)' }).finished.catch(function(){}).then(function(){ s.remove(); });
  }

  F.ui = { dropzone: dropzone, onlyPdfs: onlyPdfs, toast: toast, setBusy: setBusy, press: press, fly: fly };
})(window.Fusor);
