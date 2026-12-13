/* Archivos que llegan por cualquier lado: pegados con Ctrl+V (capturas, imágenes
   copiadas) o soltados en cualquier parte de la página. Si la herramienta abierta
   puede recibirlos, van ahí; si no, se ofrece la herramienta indicada. */
(function(F){
  "use strict";
  var U = F.util;

  // Herramientas que reciben archivos, en el orden en que se ofrecen.
  var TOOLS = {
    merge:    { hash: 'unir',      icon: 'merge',    name: 'Unir PDF',         desc: 'Juntar los PDF en uno solo' },
    sign:     { hash: 'firmar',    icon: 'sign',     name: 'Firmar',           desc: 'Firmar, llenar o escribir encima' },
    organize: { hash: 'organizar', icon: 'grid',     name: 'Organizar',        desc: 'Reordenar, girar o quitar páginas' },
    split:    { hash: 'dividir',   icon: 'split',    name: 'Dividir',          desc: 'Sacar algunas páginas' },
    compress: { hash: 'comprimir', icon: 'compress', name: 'Comprimir',        desc: 'Bajarle el peso' },
    images:   { hash: 'imagenes',  icon: 'photos',   name: 'Imágenes a PDF',   desc: 'Pasar las fotos a un PDF' },
    idcard:   { hash: 'ampliar',   icon: 'idcard',   name: 'Ampliar',          desc: 'Cédula o carné ampliado en una hoja' },
    photo:    { hash: 'foto',      icon: 'portrait', name: 'Foto 3×4',         desc: 'Foto para documentos' }
  };

  function isPdf(f){ return /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name); }
  function isImg(f){ return /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name); }
  function isDoc(f){ return /\.(docx|txt|md|csv)$/i.test(f.name) || /wordprocessingml|^text\//.test(f.type); }

  // Herramientas sugeridas para estos archivos, la más probable primero.
  function suggest(files){
    var pdfs = files.filter(isPdf).length, imgs = files.filter(isImg).length, docs = files.filter(isDoc).length, out = [];
    if(pdfs >= 2) out.push('merge');
    if(pdfs === 1 && !imgs) out.push('sign', 'organize', 'split', 'compress', 'merge'); // en Unir se suman de a uno
    if(pdfs >= 2) out.push('organize');
    if(imgs >= 2) out.push('images');
    if(imgs === 1 && !pdfs) out.push('images', 'idcard', 'photo', 'sign');
    if(imgs === 2 && !pdfs) out.push('idcard');
    if(imgs && pdfs) out.push('images');
    if(docs && !pdfs && !imgs) out.push('sign');
    return out.filter(function(t, i){ return out.indexOf(t) === i; });
  }

  function dropOf(tool){ return document.querySelector('#tool-' + tool + ' [data-drop]'); }
  function visible(el){ return !!(el && el.offsetParent !== null); }

  // Entrega los archivos a una herramienta (y cambia a su pestaña).
  function deliver(tool, files){
    F.app.go(TOOLS[tool].hash);
    if(tool === 'idcard'){
      // dos fotos: la primera es el frente y la segunda el reverso
      var imgs = files.filter(isImg);
      var front = document.querySelector('[data-id-slot="front"] [data-drop]'), back = document.querySelector('[data-id-slot="back"] [data-drop]');
      if(imgs[0] && front && front._onFiles) front._onFiles([imgs[0]]);
      if(imgs[1] && back && back._onFiles && visible(back)) back._onFiles([imgs[1]]);
      return;
    }
    var drop = dropOf(tool);
    if(drop && drop._onFiles) drop._onFiles(files);
  }

  // ---------- elegir herramienta ----------
  var dlg, pending = null;
  function choose(files, how){
    var list = suggest(files);
    if(!list.length){ UI().toast('No reconozco estos archivos: usa PDF, Word (.docx), imágenes o texto.', 'error'); return; }
    if(list.length === 1){ deliver(list[0], files); return; }
    dlg = dlg || document.querySelector('[data-route]');
    if(!dlg){ deliver(list[0], files); return; }
    pending = files;
    var size = files.reduce(function(s, f){ return s + f.size; }, 0);
    dlg.querySelector('[data-route-what]').textContent =
      (how === 'paste' ? 'Pegaste ' : 'Soltaste ') + (files.length === 1 ? '«' + files[0].name + '»' : U.plural(files.length, 'archivo', 'archivos')) + ' · ' + U.fmtBytes(size);
    var box = dlg.querySelector('[data-route-list]');
    box.innerHTML = '';
    list.forEach(function(tool, i){
      var t = TOOLS[tool], drop = dropOf(tool);
      // con un documento ya abierto (su zona está oculta), se reemplaza
      var replaces = tool !== 'merge' && tool !== 'images' && tool !== 'idcard' && drop && !visible(drop) && drop.hidden;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'route__opt' + (i === 0 ? ' is-best' : '');
      b.dataset.routeTool = tool;
      b.innerHTML = U.icon(t.icon) + '<span class="route__text"><span class="route__name">' + U.escapeHtml(t.name) +
        (i === 0 ? ' <span class="route__best">Sugerida</span>' : '') + '</span><span class="route__desc">' + U.escapeHtml(t.desc) +
        (replaces ? ' · reemplaza el documento abierto' : '') + '</span></span>';
      box.appendChild(b);
    });
    if(typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    var first = box.querySelector('button'); if(first) first.focus();
  }

  function closeRoute(){
    pending = null;
    if(dlg && dlg.open && typeof dlg.close === 'function') dlg.close(); else if(dlg) dlg.removeAttribute('open');
  }

  function UI(){ return F.ui; }

  // ¿La herramienta abierta los puede recibir tal cual?
  function current(files){
    var tool = document.body.dataset.tool;
    if(!TOOLS[tool]) return null;
    var ok = suggest(files);
    if(ok.indexOf(tool) < 0) return null;
    if(tool === 'idcard') return visible(document.querySelector('[data-id-slot="front"] [data-drop]')) ? tool : null;
    return visible(dropOf(tool)) ? tool : null;
  }

  function receive(files, how){
    if(!files.length) return;
    var here = current(files);
    if(here){
      deliver(here, files);
      if(how === 'paste') UI().toast(files.length === 1 ? 'Se pegó «' + files[0].name + '».' : 'Se pegaron ' + files.length + ' archivos.');
    }else choose(files, how);
  }

  // ---------- pegar ----------
  function stamp(){
    var d = new Date(), p = function(n){ return String(n).padStart(2, '0'); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  document.addEventListener('paste', function(e){
    var t = e.target;
    if(t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
    if(document.querySelector('dialog[open]')) return;
    var data = e.clipboardData; if(!data) return;
    var files = Array.from(data.files || []);
    if(!files.length && data.items){
      Array.from(data.items).forEach(function(it){ if(it.kind === 'file'){ var f = it.getAsFile(); if(f) files.push(f); } });
    }
    if(!files.length) return;
    e.preventDefault();
    var n = 0;
    // las capturas llegan sin nombre («image.png»): se les pone uno con la fecha
    files = files.map(function(f){
      if(f.name && f.name !== 'image.png' && f.name !== 'blob') return f;
      var ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      return new File([f], 'captura-' + stamp() + (n++ ? '-' + n : '') + '.' + ext, { type: f.type || 'image/png' });
    });
    receive(files, 'paste');
  });

  // ---------- soltar en cualquier parte ----------
  var depth = 0, veil = null;
  function hasFiles(e){ return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
  function showVeil(on){ veil = veil || document.querySelector('[data-dropall]'); if(veil) veil.hidden = !on; }

  window.addEventListener('dragenter', function(e){ if(hasFiles(e)){ depth++; showVeil(true); } });
  window.addEventListener('dragleave', function(e){ if(hasFiles(e)){ depth = Math.max(0, depth - 1); if(!depth) showVeil(false); } });
  // las zonas para soltar y las páginas de Firmar atienden lo suyo; aquí llega el resto
  window.addEventListener('dragover', function(e){
    if(!hasFiles(e) || e.defaultPrevented) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('drop', function(e){
    depth = 0; showVeil(false);
    if(!hasFiles(e) || e.defaultPrevented) return;
    e.preventDefault();
    if(document.querySelector('dialog[open]')) return;
    receive(Array.from(e.dataTransfer.files), 'drop');
  });

  document.addEventListener('DOMContentLoaded', function(){
    dlg = document.querySelector('[data-route]');
    if(!dlg) return;
    dlg.addEventListener('click', function(e){
      var b = e.target.closest('[data-route-tool]');
      if(b && pending){ var files = pending; closeRoute(); deliver(b.dataset.routeTool, files); return; }
      if(e.target === dlg || e.target.closest('[data-route-close]')) closeRoute();
    });
    dlg.addEventListener('cancel', function(e){ e.preventDefault(); closeRoute(); });
  });

  F.intake = { suggest: suggest, receive: receive };
})(window.Fusor);
