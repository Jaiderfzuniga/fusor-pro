/* Herramienta: Comprimir PDF.
   - Ligera: se vuelve a guardar el PDF sin perder nada (texto seleccionable).
   - Suave (−20 %): el texto y los dibujos quedan intactos; solo se vuelven a
     comprimir las fotos e imágenes, con la mayor calidad que baje el peso un 20 %.
   - Recomendada / Fuerte: cada página se convierte en una imagen JPG a menor
     resolución. Baja mucho el peso, pero el texto deja de poder seleccionarse. */
(function(F){
  "use strict";
  var U = F.util, E = F.engine, UI = F.ui;
  var THUMB_W = 120;
  var LEVELS = {
    light:  null,
    gentle: null,
    medium: { dpi: 130, quality: 0.72 },
    strong: { dpi: 96,  quality: 0.55 }
  };

  function init(root){
    var $ = function(s){ return root.querySelector(s); };
    var drop = $('[data-drop]');
    var head = $('[data-cmp-head]'), nameEl = $('[data-cmp-name]'), metaEl = $('[data-cmp-meta]');
    var grid = $('[data-cmp-pages]');
    var tBefore = $('[data-cmp-t-before]'), tAfter = $('[data-cmp-t-after]'), tSaved = $('[data-cmp-t-saved]');
    var gray = $('#cmpGray');
    var nameInput = $('#cmpName');
    var go = $('[data-cmp-go]'), goLabel = $('[data-cmp-go-label]'), hint = $('[data-cmp-hint]');
    var result = $('[data-cmp-result]'), resultMeta = $('[data-cmp-result-meta]'), again = $('[data-cmp-download]');

    var doc = null, busy = false, lastUrl = null, last = null;

    UI.dropzone(drop, async function(files){
      if(busy) return;
      var pdfs = UI.onlyPdfs(files);
      if(!pdfs.length) return;
      if(pdfs.length > 1) UI.toast('Comprimir trabaja con un PDF a la vez; se usó el primero.');
      drop.classList.add('is-disabled');
      try{
        var info = await E.open(pdfs[0]);
        close();
        doc = { name: pdfs[0].name, size: pdfs[0].size, bytes: info.bytes, pageCount: info.pageCount, ratios: info.ratios };
        nameInput.value = U.baseName(doc.name) + '-comprimido';
        renderGrid();
      }catch(err){
        UI.toast(pdfs[0].name + ': ' + (err.message || 'No se pudo leer.'), 'error');
      }finally{
        drop.classList.remove('is-disabled');
        update();
      }
    });

    function close(){
      if(doc) E.release(doc);
      doc = null; last = null; grid.innerHTML = ''; result.hidden = true;
    }
    $('[data-cmp-close]').addEventListener('click', function(){ if(!busy){ close(); update(); drop.focus(); } });

    function renderGrid(){
      grid.innerHTML = '';
      for(var i = 0; i < doc.pageCount; i++){
        var li = document.createElement('li');
        li.className = 'page';
        li.innerHTML = '<div class="page__sheet"><span class="page__num-ghost" aria-hidden="true">' + (i + 1) + '</span></div>' +
          '<div class="page__foot"><span class="page__label">Página ' + (i + 1) + '</span></div>';
        var sheet = li.firstChild;
        sheet.style.setProperty('--ratio', doc.ratios[i] || 0.7071);
        grid.appendChild(li);
        E.lazyThumb(sheet, doc, i, THUMB_W);
      }
    }

    function level(){ var r = root.querySelector('input[name=cmpLevel]:checked'); return r ? r.value : 'medium'; }
    root.querySelectorAll('input[name=cmpLevel]').forEach(function(r){ r.addEventListener('change', function(){ last = null; result.hidden = true; update(); }); });
    gray.addEventListener('change', function(){ last = null; result.hidden = true; update(); });

    function update(){
      var has = !!doc;
      head.hidden = !has; drop.hidden = has;
      tBefore.textContent = has ? U.fmtBytes(doc.size) : '—';
      tAfter.textContent = last ? U.fmtBytes(last.size) : '—';
      tSaved.textContent = last ? (last.size < doc.size ? '−' + Math.round((1 - last.size / doc.size) * 100) + ' %' : '0 %') : '—';
      if(has){
        nameEl.textContent = doc.name;
        metaEl.textContent = U.plural(doc.pageCount, 'página', 'páginas') + ' · ' + U.fmtBytes(doc.size);
      }
      gray.disabled = level() === 'light' || level() === 'gentle';
      go.disabled = !has || busy;
      goLabel.textContent = 'Comprimir PDF';
      hint.textContent = !has ? 'Primero elige un PDF.' :
        level() === 'light' ? 'Conserva el texto y la calidad; reduce poco.' :
        level() === 'gentle' ? 'Baja cerca de un 20 %: el texto queda nítido y seleccionable; solo se recomprimen las fotos.' :
        'Las páginas pasan a imagen: el texto ya no se podrá seleccionar ni copiar.';
    }

    // Una página en JPG dentro de un PDF nuevo, al tamaño original.
    async function rasterPdf(opts){
      var out = await PDFLib.PDFDocument.create();
      var entry = { bytes: doc.bytes };
      try{
        for(var i = 0; i < doc.pageCount; i++){
          goLabel.textContent = 'Página ' + (i + 1) + ' de ' + doc.pageCount + '…';
          var canvas = await E.rasterize(entry, i, opts.dpi / 72);
          if(!canvas) throw new Error('Esta compresión necesita abrir FUNSOR PRO desde un servidor o la versión publicada (no con doble clic). Prueba la opción Ligera');
          if(opts.gray) toGray(canvas);
          var jpg = await new Promise(function(r){ canvas.toBlob(r, 'image/jpeg', opts.quality); });
          var img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
          var w = canvas.width * 72 / opts.dpi, h = canvas.height * 72 / opts.dpi;
          out.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
          canvas.width = canvas.height = 0;
        }
      }finally{
        E.release(entry);
      }
      return out.save();
    }

    function toGray(canvas){
      var ctx = canvas.getContext('2d');
      var img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data;
      for(var i = 0; i < d.length; i += 4){
        var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        d[i] = d[i + 1] = d[i + 2] = l;
      }
      ctx.putImageData(img, 0, 0);
    }

    // ---------- Suave: recomprimir solo las imágenes ----------
    var GENTLE_TARGET = 0.8;                       // 20 % menos
    var GENTLE_QUALITIES = [0.95, 0.92, 0.9, 0.88, 0.85, 0.82, 0.78];
    var GENTLE_MAX_SIDE = 2400;                    // ~290 ppp en una hoja A4: sigue nítida
    var GENTLE_MIN_BYTES = 24 * 1024;              // las imágenes pequeñas no valen la pena

    function nm(v){ return v instanceof PDFLib.PDFName ? v.asString() : null; }
    function num(ctx, v){ v = ctx.lookup(v); return v instanceof PDFLib.PDFNumber ? v.asNumber() : null; }

    // Canales de color: 1 (gris) o 3 (RGB). null si es otro espacio (CMYK, indexado…).
    function channels(ctx, cs){
      cs = ctx.lookup(cs);
      var n = nm(cs);
      if(n === '/DeviceRGB' || n === '/CalRGB') return 3;
      if(n === '/DeviceGray' || n === '/CalGray') return 1;
      if(cs instanceof PDFLib.PDFArray && nm(cs.get(0)) === '/ICCBased'){
        var icc = ctx.lookup(cs.get(1));
        var k = icc && icc.dict ? num(ctx, icc.dict.get(PDFLib.PDFName.of('N'))) : null;
        return k === 1 || k === 3 ? k : null;
      }
      if(cs instanceof PDFLib.PDFArray && (nm(cs.get(0)) === '/CalRGB' || nm(cs.get(0)) === '/CalGray')) return nm(cs.get(0)) === '/CalRGB' ? 3 : 1;
      return null;
    }

    // Deshace el predictor PNG (filas con un byte de filtro delante).
    function unpredict(data, cols, bpp){
      var row = cols * bpp, rows = Math.floor(data.length / (row + 1)), out = new Uint8Array(rows * row);
      for(var y = 0; y < rows; y++){
        var f = data[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row, up = dst - row;
        for(var x = 0; x < row; x++){
          var a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[up + x] : 0, c = x >= bpp && y ? out[up + x - bpp] : 0, v = data[src + x];
          if(f === 1) v += a;
          else if(f === 2) v += b;
          else if(f === 3) v += (a + b) >> 1;
          else if(f === 4){ var pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
          out[dst + x] = v & 255;
        }
      }
      return out;
    }

    // Imágenes que se pueden recomprimir sin cambiar cómo se ven (salvo la compresión).
    function findImages(pdf){
      var ctx = pdf.context, N = PDFLib.PDFName, list = [], masks = {};
      var all = ctx.enumerateIndirectObjects();
      all.forEach(function(pair){
        var o = pair[1];
        if(o instanceof PDFLib.PDFRawStream && o.dict.get(N.of('SMask')) instanceof PDFLib.PDFRef) masks[o.dict.get(N.of('SMask')).toString()] = true;
      });
      all.forEach(function(pair){
        var ref = pair[0], o = pair[1];
        if(!(o instanceof PDFLib.PDFRawStream) || nm(o.dict.get(N.of('Subtype'))) !== '/Image' || masks[ref.toString()]) return;
        var d = o.dict;
        if(o.contents.length < GENTLE_MIN_BYTES) return;
        if(d.get(N.of('ImageMask')) || d.get(N.of('Decode')) || d.get(N.of('Mask')) instanceof PDFLib.PDFArray) return;
        if(num(ctx, d.get(N.of('BitsPerComponent'))) !== 8) return;
        var filter = ctx.lookup(d.get(N.of('Filter')));
        if(filter instanceof PDFLib.PDFArray){ if(filter.size() !== 1) return; filter = filter.get(0); }
        var f = nm(filter), ch = channels(ctx, d.get(N.of('ColorSpace')));
        var w = num(ctx, d.get(N.of('Width'))), h = num(ctx, d.get(N.of('Height')));
        if(!ch || !w || !h || (f !== '/DCTDecode' && f !== '/FlateDecode')) return;
        var parms = ctx.lookup(d.get(N.of('DecodeParms')));
        if(parms instanceof PDFLib.PDFArray) parms = ctx.lookup(parms.get(0));
        if(f === '/DCTDecode' && parms) return;
        list.push({ ref: ref, stream: o, kind: f, ch: ch, w: w, h: h, pred: parms ? num(ctx, parms.get(N.of('Predictor'))) : null });
      });
      return list;
    }

    async function decodeImage(im){
      if(im.kind === '/DCTDecode') return createImageBitmap(new Blob([im.stream.contents], { type: 'image/jpeg' }));
      var raw = window.fflate.unzlibSync(im.stream.contents);
      if(im.pred && im.pred >= 10) raw = unpredict(raw, im.w, im.ch);
      else if(im.pred && im.pred !== 1) throw new Error('predictor');
      if(raw.length < im.w * im.h * im.ch) throw new Error('corto');
      var data = new ImageData(im.w, im.h), px = data.data;
      for(var i = 0, j = 0, n = im.w * im.h; i < n; i++, j += im.ch){
        px[i * 4] = raw[j]; px[i * 4 + 1] = raw[j + (im.ch === 3 ? 1 : 0)]; px[i * 4 + 2] = raw[j + (im.ch === 3 ? 2 : 0)]; px[i * 4 + 3] = 255;
      }
      return createImageBitmap(data);
    }

    // La imagen en JPG con esa calidad (y como máximo GENTLE_MAX_SIDE px por lado).
    async function encodeImage(im, q){
      var bmp = await decodeImage(im);
      try{
        var k = Math.min(1, GENTLE_MAX_SIDE / Math.max(bmp.width, bmp.height));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
        var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(bmp, 0, 0, c.width, c.height);
        var blob = await new Promise(function(r){ c.toBlob(r, 'image/jpeg', q); });
        var out = { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
        c.width = c.height = 0;
        return out;
      }finally{ if(bmp.close) bmp.close(); }
    }

    async function gentlePdf(){
      var target = doc.size * GENTLE_TARGET;
      var base = await losslessPdf();
      // si solo con reordenar el archivo ya baja un 20 %, no se toca ninguna imagen
      if(base.length <= target) return { bytes: base, images: 0 };
      var pdf = await PDFLib.PDFDocument.load(doc.bytes, { updateMetadata: false });
      var images = findImages(pdf);
      if(!images.length) return { bytes: base, images: 0 };
      var imgBytes = images.reduce(function(s, im){ return s + im.stream.contents.length; }, 0);
      var best = null;
      for(var qi = 0; qi < GENTLE_QUALITIES.length; qi++){
        var q = GENTLE_QUALITIES[qi], saved = 0, enc = [];
        goLabel.textContent = 'Calidad ' + Math.round(q * 100) + ' %…';
        for(var i = 0; i < images.length; i++){
          var e = null;
          try{ e = await encodeImage(images[i], q); }catch(err){ e = null; }
          if(e && e.bytes.length < images[i].stream.contents.length){ enc[i] = e; saved += images[i].stream.contents.length - e.bytes.length; }
        }
        best = { q: q, enc: enc };
        // estimado: el archivo ya ordenado menos lo que bajan las imágenes
        if(base.length - saved <= target || saved >= imgBytes * 0.9) break;
      }
      var N = PDFLib.PDFName, ctx = pdf.context, changed = 0;
      images.forEach(function(im, i){
        var e = best.enc[i]; if(!e) return;
        var d = im.stream.dict.clone(ctx);
        d.set(N.of('Filter'), N.of('DCTDecode'));
        d.delete(N.of('DecodeParms'));
        d.set(N.of('ColorSpace'), N.of('DeviceRGB'));
        d.set(N.of('BitsPerComponent'), PDFLib.PDFNumber.of(8));
        d.set(N.of('Width'), PDFLib.PDFNumber.of(e.w));
        d.set(N.of('Height'), PDFLib.PDFNumber.of(e.h));
        ctx.assign(im.ref, PDFLib.PDFRawStream.of(d, e.bytes));
        changed++;
      });
      var bytes = await pdf.save({ useObjectStreams: true });
      return { bytes: bytes.length < base.length ? bytes : base, images: bytes.length < base.length ? changed : 0, quality: best.q };
    }

    async function losslessPdf(){
      var pdf = await PDFLib.PDFDocument.load(doc.bytes, { updateMetadata: false });
      return pdf.save({ useObjectStreams: true });
    }

    go.addEventListener('click', async function(){
      if(!doc || busy) return;
      busy = true; UI.setBusy(go, true, 'Comprimiendo…');
      try{
        var lv = LEVELS[level()], gentle = null;
        if(level() === 'gentle') gentle = await gentlePdf();
        var bytes = gentle ? gentle.bytes : lv ? await rasterPdf({ dpi: lv.dpi, quality: lv.quality, gray: gray.checked }) : await losslessPdf();
        var name = U.cleanName(nameInput.value, 'documento-comprimido') + '.pdf';
        var smaller = bytes.length < doc.size;
        // si no se ganó nada, se entrega el original: nunca un archivo más pesado
        var blob = U.pdfBlob(smaller ? bytes : doc.bytes);
        last = { size: blob.size };
        if(lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = U.saveBlob(blob, name);
        again.href = lastUrl; again.download = name;
        var pct = Math.round((1 - blob.size / doc.size) * 100);
        resultMeta.textContent = !smaller
          ? 'Este PDF ya estaba optimizado con esta opción; se descargó sin cambios (' + U.fmtBytes(blob.size) + '). Prueba una compresión más fuerte.'
          : name + ' · ' + U.fmtBytes(doc.size) + ' → ' + U.fmtBytes(blob.size) + ' (−' + pct + ' %)' +
            (gentle && gentle.images ? ' · ' + U.plural(gentle.images, 'imagen', 'imágenes') + ' al ' + Math.round(gentle.quality * 100) + ' % de calidad; el texto sigue intacto' : '') +
            (gentle && pct < 15 ? ' · Casi no tiene fotos: es lo máximo que baja sin perder calidad.' : '');
        result.hidden = false;
        UI.toast(smaller ? 'Se descargó ' + name + '.' : 'No se pudo reducir más con esta opción.', smaller ? null : 'error');
      }catch(err){
        UI.toast('No se pudo comprimir: ' + (err && err.message ? err.message : 'error desconocido') + '.', 'error');
      }finally{
        busy = false; UI.setBusy(go, false); update();
      }
    });

    update();
  }

  F.tools = F.tools || {};
  F.tools.compress = { init: init };
})(window.Fusor);
