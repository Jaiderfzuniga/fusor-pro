/* Herramienta: Firmar documentos. Acepta PDF, Word, imágenes y texto (todo se
   convierte a PDF en el navegador), permite colocar firmas, textos y fechas
   arrastrándolos sobre las páginas y descarga el resultado en PDF, Word, PNG o JPG. */
(function(F){
  "use strict";
  var U = F.util, E = F.engine, UI = F.ui, C = F.convert, X = F.exporter, SIG = F.signatures;
  var SHEET_W = 760;     // ancho de dibujo de cada página (px CSS); menos en documentos largos
  var MIN_W = 0.04;      // ancho mínimo de un elemento (fracción de la página)
  var DRAG_START = 6;    // px antes de considerar que se arrastra

  function init(root){
    var $ = function(s){ return root.querySelector(s); };
    var drop = $('[data-drop]');
    var head = $('[data-sign-head]'), nameEl = $('[data-sign-name]'), metaEl = $('[data-sign-meta]');
    var gridHint = $('[data-sign-gridhint]');
    var pagesEl = $('[data-sign-pages]');
    var tPages = $('[data-sign-t-pages]'), tSigs = $('[data-sign-t-sigs]'), tTexts = $('[data-sign-t-texts]');
    var libEl = $('[data-sign-library]'), libEmpty = $('[data-sign-empty]');
    var textInput = $('#signText'), initialsInput = $('#signInitials');
    var formBox = $('[data-sign-form]'), formFields = $('[data-sign-form-fields]'), formCount = $('[data-sign-form-count]'), formKeep = $('#signFormKeep');
    var undoBtn = $('[data-sign-undo]'), redoBtn = $('[data-sign-redo]');
    var nameInput = $('#signName'), extEl = $('[data-sign-ext]');
    var go = $('[data-sign-go]'), goLabel = $('[data-sign-go-label]'), hint = $('[data-sign-hint]');
    var result = $('[data-sign-result]'), resultMeta = $('[data-sign-result-meta]'), again = $('[data-sign-download]');

    var doc = null;      // { name, size, bytes, pageCount, ratios, source }
    var sigHint = null;  // plantilla: dónde va la primera firma { page, cx, lineY }
    var blanksOn = false; // «Escribir sobre las líneas» activo
    var items = [];      // { id, page, x, y, w, src, ratio, kind, label }
    var selectedId = null;
    var currentPage = 0;
    var busy = false;
    var lastUrl = null;
    var form = [];       // campos del formulario PDF: { name, label, type, value, options, multiline, max }
    var past = [], future = [], lastMark = null; // historial para deshacer / rehacer

    // ---------- abrir documento ----------
    UI.dropzone(drop, async function(files){
      if(busy) return;
      var ok = files.filter(C.accepts);
      if(!ok.length){
        var old = files.find(function(f){ return C.kind(f) === 'old-word'; });
        UI.toast(old ? old.name + ': guárdalo como .docx o PDF para poder firmarlo.' : 'Formato no admitido: usa PDF, Word (.docx), imagen o texto.', 'error');
        return;
      }
      if(ok.length > 1) UI.toast('Firmar trabaja con un documento a la vez; se usó el primero.');
      await load(ok[0]);
    });

    async function load(file){
      busy = true;
      drop.classList.add('is-disabled');
      var k = C.kind(file);
      var title = drop.querySelector('.drop__title'), oldTitle = title.textContent;
      if(k !== 'pdf') title.textContent = 'Convirtiendo ' + (k === 'docx' ? 'Word' : k === 'image' ? 'imagen' : 'texto') + ' a PDF…';
      try{
        var pdfFile = await C.toPdf(file);
        var info = await E.open(pdfFile);
        close();
        doc = { name: file.name, size: file.size, bytes: info.bytes, pageCount: info.pageCount, ratios: info.ratios, source: k };
        nameInput.value = U.baseName(file.name).replace(/\.[^.]+$/, '') + '-firmado';
        currentPage = 0;
        render();
        await readForm();
        if(k !== 'pdf') UI.toast(k === 'docx' ? 'Se convirtió el Word a PDF. Revisa que se vea bien antes de firmar.' : 'Se convirtió a PDF para firmarlo.');
      }catch(err){
        UI.toast(file.name + ': ' + (err && err.message ? err.message : 'No se pudo leer.'), 'error');
      }finally{
        title.textContent = oldTitle;
        busy = false;
        drop.classList.remove('is-disabled');
        update();
      }
    }

    function close(){
      if(doc) E.release(doc);
      doc = null; items = []; selectedId = null; pagesEl.innerHTML = ''; hideResult();
      form = []; past = []; future = []; clip = null; sigHint = null; renderForm();
      if(blanksOn) setBlanks(false);
      if(annot) setAnnot(null);
    }
    $('[data-sign-close]').addEventListener('click', function(){ if(!busy){ close(); update(); drop.focus(); } });

    // ---------- páginas ----------
    function sheetOf(page){ return pagesEl.querySelector('.sign-page[data-index="' + page + '"] .sign-page__sheet'); }
    function layerOf(page){ var s = sheetOf(page); return s && s.querySelector('.sign-layer'); }

    function render(){
      pagesEl.innerHTML = '';
      for(var i = 0; i < doc.pageCount; i++){
        var li = document.createElement('li');
        li.className = 'sign-page';
        li.dataset.index = i;
        li.innerHTML =
          '<div class="sign-page__sheet" tabindex="0" aria-label="Página ' + (i + 1) + ' de ' + doc.pageCount + '. Pulsa Intro para elegirla como destino.">' +
            '<span class="page__num-ghost" aria-hidden="true">' + (i + 1) + '</span>' +
            '<div class="blank-layer"></div>' +
            '<div class="sign-layer"></div>' +
          '</div>' +
          '<div class="sign-page__foot"><span class="page__label">Página ' + (i + 1) + '</span><span class="sign-page__count" data-count></span></div>';
        var sheet = li.querySelector('.sign-page__sheet');
        sheet.style.setProperty('--ratio', doc.ratios[i] || 0.7071);
        sheet._afterPaint = function(canvas){
          canvas.classList.add('sign-page__canvas');
          this._blanks = null;
          if(blanksOn) paintBlanks(this);
        };
        sheet._noPaint = function(){
          this.insertAdjacentHTML('beforeend', '<p class="sheet-note">No se pudo mostrar esta página en este navegador. ' +
            'Actualízalo o usa Chrome, Edge o Firefox recientes. Puedes firmar igual: la firma queda en el mismo lugar del documento.</p>');
        };
        pagesEl.appendChild(li);
        E.lazyThumb(sheet, doc, i, doc.pageCount > 30 ? 520 : SHEET_W);
      }
      items.forEach(place);
      markCurrent();
    }

    function markCurrent(){
      pagesEl.querySelectorAll('.sign-page').forEach(function(li){
        li.classList.toggle('is-current', +li.dataset.index === currentPage);
        var n = items.filter(function(it){ return it.page === +li.dataset.index; }).length;
        li.querySelector('[data-count]').textContent = n ? U.plural(n, 'elemento', 'elementos') : '';
      });
    }

    function setCurrent(page){ currentPage = page; markCurrent(); update(); }

    // ---------- elementos colocados ----------
    function heightOf(it){ return it.w * it.ratio * (doc.ratios[it.page] || 0.7071); }

    function clamp(it){
      it.w = Math.max(MIN_W, Math.min(it.w, 1));
      var h = heightOf(it);
      if(h > 1){ it.w = it.w / h; h = 1; }
      it.x = Math.max(0, Math.min(it.x, 1 - it.w));
      it.y = Math.max(0, Math.min(it.y, 1 - h));
    }

    function nodeOf(id){ return pagesEl.querySelector('.placed[data-id="' + id + '"]'); }

    var KINDS = { sig: 'Firma', date: 'Fecha', text: 'Texto', stamp: 'Sello', initials: 'Iniciales', mark: 'Marca', note: 'Nota', qr: 'Código QR' };
    function describe(it){ return (KINDS[it.kind] || 'Texto') + (it.label ? ' «' + it.label + '»' : '') + ', página ' + (it.page + 1); }

    function place(it){
      var el = nodeOf(it.id);
      if(!el){
        el = document.createElement('div');
        el.className = 'placed placed--' + it.kind;
        el.dataset.id = it.id;
        el.tabIndex = 0;
        el.setAttribute('role', 'group');
        el.innerHTML =
          '<img alt="" draggable="false">' +
          '<span class="placed__bar">' +
            '<button class="placed__btn" type="button" data-act="dup" aria-label="Duplicar en esta página" title="Duplicar en esta página">' + U.icon('copy') + '</button>' +
            '<button class="placed__btn" type="button" data-act="pages" aria-label="Copiar en otras páginas" title="Copiar en otras páginas">' + U.icon('pages') + '</button>' +
            '<button class="placed__btn placed__btn--danger" type="button" data-act="remove" aria-label="Quitar" title="Quitar">' + U.icon('trash') + '</button>' +
          '</span>' +
          '<span class="placed__resize" data-act="resize" aria-hidden="true"></span>';
        el.querySelector('img').src = it.src;
      }
      var layer = layerOf(it.page);
      if(el.parentNode !== layer) layer.appendChild(el);
      el.style.setProperty('--x', it.x);
      el.style.setProperty('--y', it.y);
      el.style.setProperty('--w', it.w);
      el.style.setProperty('--ar', 1 / it.ratio);
      el.setAttribute('aria-label', describe(it) + '. Flechas para mover, más y menos para cambiar el tamaño, Suprimir para quitar.');
      el.classList.toggle('is-selected', it.id === selectedId);
      el.classList.toggle('is-top', it.y < 0.06);
      return el;
    }

    function select(id, focus){
      selectedId = id;
      pagesEl.querySelectorAll('.placed').forEach(function(n){ n.classList.toggle('is-selected', n.dataset.id === id); });
      if(id){
        var it = find(id);
        if(it && it.page !== currentPage) setCurrent(it.page);
        if(focus){ var n = nodeOf(id); if(n) n.focus({ preventScroll: false }); }
      }
    }

    function find(id){ return items.find(function(it){ return it.id === id; }); }

    // ---------- deshacer / rehacer ----------
    function snapshot(){ return items.map(function(it){ return Object.assign({}, it); }); }

    // Guarda el estado antes de un cambio. Los cambios seguidos del mismo tipo
    // (por ejemplo, varias flechas) cuentan como uno solo.
    function remember(tag){
      var now = Date.now();
      if(tag && lastMark && lastMark.tag === tag && now - lastMark.t < 800){ lastMark.t = now; return; }
      past.push(snapshot());
      if(past.length > 100) past.shift();
      future = [];
      lastMark = tag ? { tag: tag, t: now } : null;
      paintHistory();
    }

    function restore(from, to){
      if(!from.length || !doc) return false;
      to.push(snapshot());
      items = from.pop();
      lastMark = null;
      pagesEl.querySelectorAll('.placed').forEach(function(n){ n.remove(); });
      if(selectedId && !find(selectedId)) selectedId = null;
      items.forEach(place);
      hideResult(); markCurrent(); update(); paintHistory();
      return true;
    }
    function undo(){ if(!restore(past, future)) UI.toast('No hay nada que deshacer.'); }
    function redo(){ if(!restore(future, past)) UI.toast('No hay nada que rehacer.'); }

    function paintHistory(){ undoBtn.disabled = !past.length; redoBtn.disabled = !future.length; }
    undoBtn.addEventListener('click', undo);
    redoBtn.addEventListener('click', redo);

    // Ctrl+Z / Ctrl+Y (Cmd en Mac) mientras Firmar está abierta; en un campo de texto manda el campo.
    document.addEventListener('keydown', function(e){
      if(document.body.dataset.tool !== 'sign' || !doc || busy) return;
      if(!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var k = e.key.toLowerCase();
      if(k !== 'z' && k !== 'y') return;
      var t = e.target;
      if(t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName) && t.type !== 'radio' && t.type !== 'checkbox')) return;
      if(document.querySelector('dialog[open]')) return;
      e.preventDefault();
      if(k === 'y' || e.shiftKey) redo(); else undo();
    });

    // Añade un elemento: en (cx, cy) del centro si se indica, si no en la parte baja de la página.
    function add(img, kind, page, cx, cy, label){
      if(!doc){ UI.toast('Primero sube el documento que quieres firmar.', 'error'); return null; }
      var ratio = img.h / img.w;
      var pr = doc.ratios[page] || 0.7071;
      // tamaño inicial: firmas de ~30 % del ancho, sellos pequeños, textos según su largo; nunca muy altas
      var w = kind === 'sig' ? 0.3 : kind === 'stamp' ? 0.045 : kind === 'qr' ? 0.16 : Math.min(0.5, 0.035 * img.w / img.h);
      var maxH = kind === 'sig' ? 0.12 : kind === 'stamp' ? 0.05 : kind === 'initials' ? 0.05 : kind === 'qr' ? 0.25 : 0.04;
      if(w * ratio * pr > maxH) w = maxH / (ratio * pr);
      var it = { id: U.uid(), page: page, w: w, src: img.src, ratio: ratio, kind: kind, label: label || '' };
      var h = heightOf(it);
      // documento de plantilla: la primera firma va sobre su línea, apoyada en ella
      var hint = kind === 'sig' && cx === undefined && sigHint && sigHint.page === page && !items.some(function(o){ return o.kind === 'sig'; }) ? sigHint : null;
      if(hint){ cx = hint.cx; cy = hint.lineY - h * 0.35; }
      it.x = cx === undefined ? 0.6 - w / 2 : cx - w / 2;
      it.y = cy === undefined ? 0.82 - h / 2 : cy - h / 2;
      clamp(it);
      // sin posición elegida: se apila encima de lo que ya hay para no taparlo
      if(cx === undefined){
        var tries = 0;
        while(tries++ < 20 && items.some(function(o){ return o.page === page && overlaps(o, it); })) it.y -= h + 0.012;
        if(it.y < 0) it.y = 0.82 - h / 2;
        clamp(it);
      }
      remember();
      items.push(it);
      hideResult();
      place(it);
      var el = nodeOf(it.id);
      if(el){ if(kind === 'stamp') F.motion.stamp(el); else F.motion.write(el); }
      select(it.id, true);
      markCurrent(); update();
      return it;
    }

    function overlaps(a, b){
      return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + heightOf(b) && b.y < a.y + heightOf(a);
    }

    function remove(id){
      var i = items.findIndex(function(it){ return it.id === id; });
      if(i < 0) return;
      var it = items[i];
      remember();
      items.splice(i, 1);
      var n = nodeOf(id); if(n) n.remove();
      if(selectedId === id) selectedId = null;
      hideResult(); markCurrent(); update();
      var sheet = sheetOf(it.page); if(sheet) sheet.focus();
    }

    // ---------- copiar elementos ----------
    // ¿Ya hay en esa página el mismo elemento en (casi) el mismo lugar?
    function twinOn(it, page){
      return items.some(function(o){ return o.page === page && o.src === it.src && Math.abs(o.x - it.x) < 0.01 && Math.abs(o.y - it.y) < 0.01; });
    }

    // Copia en el mismo lugar y del mismo tamaño en las páginas indicadas.
    function copyToPages(id, pages){
      var src = find(id); if(!src) return 0;
      var targets = pages.filter(function(p){ return p !== src.page && p >= 0 && p < doc.pageCount && !twinOn(src, p); });
      if(!targets.length) return 0;
      remember();
      targets.forEach(function(p){
        var it = Object.assign({}, src, { id: U.uid(), page: p });
        clamp(it); items.push(it); place(it);
      });
      hideResult(); markCurrent(); update();
      return targets.length;
    }

    // Otra igual en la página indicada (por defecto la misma), corrida si taparía otra.
    function duplicate(base, page){
      var it = Object.assign({}, base, { id: U.uid(), page: page === undefined ? base.page : page });
      clamp(it);
      var tries = 0;
      while(tries++ < 12 && twinOn(it, it.page)){
        var h = heightOf(it);
        it.y += h + 0.015;
        if(it.y + h > 1){ it.y = 0.04 + tries * 0.02; it.x = Math.min(1 - it.w, it.x + 0.03); }
        clamp(it);
      }
      remember();
      items.push(it); hideResult(); place(it);
      select(it.id, true); markCurrent(); update();
      var sheet = sheetOf(it.page);
      if(sheet && it.page !== base.page) sheet.scrollIntoView({ block: 'nearest', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
      return it;
    }

    // Diálogo: elegir en qué páginas va la copia.
    var copyDlg = document.querySelector('[data-copy]'), copyFor = null;
    var copyGrid = copyDlg.querySelector('[data-copy-grid]'), copyRange = copyDlg.querySelector('#copyRange');
    var copyGo = copyDlg.querySelector('[data-copy-go]'), copyCount = copyDlg.querySelector('[data-copy-count]');

    function copyBoxes(){ return Array.from(copyGrid.querySelectorAll('input[type=checkbox]:not(:disabled)')); }
    function chosenPages(){ return copyBoxes().filter(function(b){ return b.checked; }).map(function(b){ return +b.value; }); }

    // [1,2,3,5] → «1-3, 5»
    function rangeText(pages){
      var out = [], i = 0;
      while(i < pages.length){
        var a = pages[i], b = a;
        while(i + 1 < pages.length && pages[i + 1] === b + 1){ b = pages[++i]; }
        out.push(a === b ? String(a + 1) : (a + 1) + '-' + (b + 1));
        i++;
      }
      return out.join(', ');
    }
    // «2-4, 7» → [1,2,3,6]; lo que no se entiende se ignora
    function parseRange(text){
      var set = {};
      String(text).split(/[,;\s]+/).forEach(function(part){
        var m = /^(\d+)(?:-(\d*))?$/.exec(part.trim());
        if(!m) return;
        var a = +m[1], b = m[2] === undefined ? a : m[2] === '' ? doc.pageCount : +m[2];
        if(a > b){ var t = a; a = b; b = t; }
        for(var p = Math.max(1, a); p <= Math.min(doc.pageCount, b); p++) set[p - 1] = true;
      });
      return Object.keys(set).map(Number).sort(function(x, y){ return x - y; });
    }

    function paintCopy(fromRange){
      var pages = chosenPages(), it = find(copyFor), skip = 0;
      if(it) pages.forEach(function(p){ if(twinOn(it, p)) skip++; });
      var n = pages.length - skip;
      copyGo.disabled = n < 1;
      copyCount.textContent = !pages.length ? 'Elige una o más páginas.' :
        U.plural(n, 'copia', 'copias') + (skip ? ' · ' + U.plural(skip, 'página ya la tiene', 'páginas ya la tienen') : '');
      if(!fromRange) copyRange.value = rangeText(pages);
    }

    function openCopy(id){
      var it = find(id); if(!it) return;
      if(doc.pageCount < 2){ UI.toast('El documento solo tiene una página. Usa «Duplicar» para otra igual en la misma página.'); return; }
      copyFor = id;
      copyDlg.querySelector('[data-copy-lead]').textContent =
        (KINDS[it.kind] || 'Elemento') + ' de la página ' + (it.page + 1) + '. Cada copia queda en el mismo lugar y del mismo tamaño; luego puedes moverla.';
      copyGrid.innerHTML = '';
      for(var p = 0; p < doc.pageCount; p++){
        var li = document.createElement('li'), own = p === it.page, has = !own && twinOn(it, p);
        li.innerHTML = '<label class="page-chip' + (own ? ' is-own' : '') + (has ? ' has-it' : '') + '" title="' +
          (own ? 'Aquí está el original' : has ? 'Ya tiene esta copia' : 'Página ' + (p + 1)) + '">' +
          '<input type="checkbox" value="' + p + '"' + (own ? ' disabled checked' : '') + '>' +
          '<span>' + (p + 1) + '</span></label>';
        copyGrid.appendChild(li);
      }
      copyRange.value = '';
      paintCopy();
      if(typeof copyDlg.showModal === 'function') copyDlg.showModal(); else copyDlg.setAttribute('open', '');
      var first = copyDlg.querySelector('[data-copy-pick="all"]'); if(first) first.focus();
    }
    function closeCopy(){
      if(copyDlg.open && typeof copyDlg.close === 'function') copyDlg.close(); else copyDlg.removeAttribute('open');
      var n = copyFor && nodeOf(copyFor); copyFor = null;
      if(n) n.focus({ preventScroll: true });
    }

    copyGrid.addEventListener('change', function(){ paintCopy(); });
    copyRange.addEventListener('input', function(){
      var want = parseRange(copyRange.value);
      copyBoxes().forEach(function(b){ b.checked = want.indexOf(+b.value) >= 0; });
      paintCopy(true);
    });
    copyDlg.querySelectorAll('[data-copy-pick]').forEach(function(b){
      b.addEventListener('click', function(){
        var how = b.dataset.copyPick, last = doc.pageCount - 1;
        copyBoxes().forEach(function(box){
          var p = +box.value;
          box.checked = how === 'all' || (how === 'odd' && p % 2 === 0) || (how === 'even' && p % 2 === 1) || (how === 'last' && p === last);
        });
        paintCopy();
      });
    });
    copyDlg.querySelectorAll('[data-copy-close]').forEach(function(b){ b.addEventListener('click', closeCopy); });
    copyDlg.addEventListener('cancel', function(e){ e.preventDefault(); closeCopy(); });
    copyDlg.addEventListener('click', function(e){ if(e.target === copyDlg) closeCopy(); });
    copyGo.addEventListener('click', function(){
      var id = copyFor, pages = chosenPages();
      var n = copyToPages(id, pages);
      closeCopy();
      UI.toast(n ? 'Se copió en ' + U.plural(n, 'página', 'páginas') + ': ' + rangeText(pages.filter(function(p){ return p !== (find(id) || {}).page; })) + '.' : 'Esas páginas ya la tenían.');
    });

    // portapapeles propio: Ctrl+C copia el elemento elegido y Ctrl+V lo pega en la página de destino
    var clip = null;
    document.addEventListener('keydown', function(e){
      if(document.body.dataset.tool !== 'sign' || !doc || busy) return;
      if(!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      var k = e.key.toLowerCase();
      if(k !== 'c' && k !== 'v') return;
      var t = e.target;
      if(t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      if(document.querySelector('dialog[open]')) return;
      if(k === 'c'){
        var it = selectedId && find(selectedId);
        var sel = window.getSelection && String(window.getSelection());
        if(!it || sel) return;
        e.preventDefault();
        clip = Object.assign({}, it);
        UI.toast('Copiado. Elige la página de destino y pulsa Ctrl+V para pegarlo.');
      }else if(clip){
        e.preventDefault();
        duplicate(clip, currentPage);
      }
    });

    pagesEl.addEventListener('click', function(e){
      var btn = e.target.closest('button[data-act]');
      if(btn){
        var id = btn.closest('.placed').dataset.id;
        if(btn.dataset.act === 'remove') remove(id);
        else if(btn.dataset.act === 'dup'){ var base = find(id); if(base) duplicate(base); }
        else if(btn.dataset.act === 'pages') openCopy(id);
        return;
      }
      var sheet = e.target.closest('.sign-page__sheet');
      if(sheet && !e.target.closest('.placed')){
        select(null);
        setCurrent(+sheet.parentNode.dataset.index);
      }
    });

    pagesEl.addEventListener('keydown', function(e){
      var el = e.target.closest('.placed');
      if(!el){
        var sheet = e.target.closest('.sign-page__sheet');
        if(sheet && e.target === sheet && (e.key === 'Enter' || e.key === ' ')){ e.preventDefault(); setCurrent(+sheet.parentNode.dataset.index); }
        return;
      }
      if(e.target !== el) return;
      var it = find(el.dataset.id); if(!it) return;
      var before = Object.assign({}, it);
      var step = e.shiftKey ? 0.05 : 0.005, done = true;
      if(e.key === 'ArrowLeft') it.x -= step;
      else if(e.key === 'ArrowRight') it.x += step;
      else if(e.key === 'ArrowUp') it.y -= step;
      else if(e.key === 'ArrowDown') it.y += step;
      else if(e.key === '+' || e.key === '='){ var c = it.x + it.w / 2; it.w *= 1.08; it.x = c - it.w / 2; }
      else if(e.key === '-' || e.key === '_'){ var c2 = it.x + it.w / 2; it.w /= 1.08; it.x = c2 - it.w / 2; }
      else if(e.key === 'Delete' || e.key === 'Backspace'){ e.preventDefault(); remove(it.id); return; }
      else if(e.key === 'Escape'){ select(null); var s = sheetOf(it.page); if(s) s.focus(); return; }
      else done = false;
      if(!done) return;
      e.preventDefault();
      if(!e.ctrlKey && !e.metaKey){
        // el estado anterior ya se cambió arriba: se guarda una copia con el valor previo
        var after = Object.assign({}, it);
        Object.assign(it, before);
        remember('key:' + it.id);
        Object.assign(it, after);
      }
      clamp(it); place(it); hideResult();
    });

    pagesEl.addEventListener('focusin', function(e){
      var el = e.target.closest('.placed');
      if(el && el.dataset.id !== selectedId) select(el.dataset.id);
    });

    // Hoja bajo el puntero (para soltar o pasar un elemento a otra página).
    function sheetAt(x, y){
      var hit = document.elementsFromPoint(x, y);
      for(var i = 0; i < hit.length; i++){
        if(hit[i].classList && hit[i].classList.contains('sign-page__sheet') && pagesEl.contains(hit[i])) return hit[i];
      }
      return null;
    }

    // mover y cambiar tamaño con ratón, lápiz o dedo
    pagesEl.addEventListener('pointerdown', function(e){
      var el = e.target.closest('.placed');
      if(!el || e.button > 0 || e.target.closest('button')) return;
      var it = find(el.dataset.id); if(!it) return;
      e.preventDefault();
      select(it.id);
      el.focus({ preventScroll: true });
      var resizing = e.target.dataset.act === 'resize';
      var rect = sheetOf(it.page).getBoundingClientRect();
      var start = { x: e.clientX, y: e.clientY, ix: it.x, iy: it.y, iw: it.w };
      var grab = { x: (e.clientX - rect.left) / rect.width - it.x, y: (e.clientY - rect.top) / rect.height - it.y };
      el.setPointerCapture(e.pointerId);
      el.classList.add(resizing ? 'is-resizing' : 'is-moving');
      var moved = false;

      function move(ev){
        if(!moved){ moved = true; remember(); }
        if(resizing){
          var dw = (ev.clientX - start.x) / rect.width;
          var dh = (ev.clientY - start.y) / rect.height / (it.ratio * (doc.ratios[it.page] || 0.7071));
          it.w = start.iw + Math.max(dw, dh);
          it.x = start.ix; it.y = start.iy;
          it.w = Math.min(it.w, 1 - it.x, (1 - it.y) / (it.ratio * (doc.ratios[it.page] || 0.7071)));
        }else{
          var target = sheetAt(ev.clientX, ev.clientY);
          if(target && target !== sheetOf(it.page)){
            // pasa a otra página conservando el tamaño relativo al ancho
            it.page = +target.parentNode.dataset.index;
            rect = target.getBoundingClientRect();
            place(it);
            el.setPointerCapture(ev.pointerId);
            setCurrent(it.page);
          }
          it.x = (ev.clientX - rect.left) / rect.width - grab.x;
          it.y = (ev.clientY - rect.top) / rect.height - grab.y;
        }
        clamp(it); place(it);
      }
      function up(){
        el.classList.remove('is-moving', 'is-resizing');
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        hideResult(); markCurrent();
      }
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });

    // ---------- biblioteca de firmas ----------
    function renderLibrary(list){
      libEl.innerHTML = '';
      libEmpty.hidden = list.length > 0;
      clearBtn.hidden = !list.length;
      resetClear();
      list.forEach(function(s){
        var li = document.createElement('li');
        li.className = 'sig';
        li.dataset.id = s.id;
        li.innerHTML =
          '<button class="sig__pick" type="button" data-sig="' + U.escapeHtml(s.id) + '" aria-label="Agregar esta firma a la página seleccionada (también puedes arrastrarla)">' +
            '<img alt="" draggable="false">' +
          '</button>' +
          (s.saved ? '' : '<span class="sig__tag" title="No se guardó en el navegador">Solo ahora</span>') +
          '<button class="icon-btn icon-btn--danger sig__del" type="button" data-sig-del="' + U.escapeHtml(s.id) + '" aria-label="Borrar esta firma">' + U.icon('x') + '</button>';
        li.querySelector('img').src = s.src;
        libEl.appendChild(li);
      });
    }
    // Borrar todas: pide un segundo toque para no borrarlas por error.
    // Útil en un computador compartido: no quedan firmas guardadas en el navegador.
    var clearBtn = $('[data-sign-clear]'), clearLabel = $('[data-sign-clear-label]'), clearT = 0;
    function resetClear(){
      clearTimeout(clearT);
      clearBtn.classList.remove('is-armed');
      clearLabel.textContent = 'Borrar todas mis firmas';
    }
    clearBtn.addEventListener('click', function(){
      if(!clearBtn.classList.contains('is-armed')){
        var n = SIG.library.list().length;
        clearBtn.classList.add('is-armed');
        clearLabel.textContent = 'Toca otra vez para borrar ' + (n === 1 ? 'la firma' : 'las ' + n + ' firmas');
        clearT = setTimeout(resetClear, 5000);
        return;
      }
      var gone = SIG.library.clear();
      UI.toast(gone === 1 ? 'Se borró tu firma de este navegador.' : 'Se borraron tus ' + gone + ' firmas de este navegador.');
    });

    SIG.library.onChange(renderLibrary);
    renderLibrary(SIG.library.list());

    libEl.addEventListener('click', function(e){
      var del = e.target.closest('[data-sig-del]');
      if(del){ SIG.library.remove(del.dataset.sigDel); return; }
    });

    // arrastrar desde la biblioteca (o tocar para agregar a la página elegida)
    libEl.addEventListener('pointerdown', function(e){
      var pick = e.target.closest('[data-sig]');
      if(!pick || e.button > 0) return;
      var sig = SIG.library.get(pick.dataset.sig); if(!sig) return;
      var sx = e.clientX, sy = e.clientY, ghost = null, pid = e.pointerId;
      pick.setPointerCapture(pid);
      function move(ev){
        if(!ghost){
          if(Math.abs(ev.clientX - sx) < DRAG_START && Math.abs(ev.clientY - sy) < DRAG_START) return;
          if(!doc) return;
          ghost = document.createElement('img');
          ghost.className = 'sig-ghost';
          ghost.src = sig.src; ghost.alt = '';
          document.body.appendChild(ghost);
          document.body.classList.add('is-placing');
        }
        ghost.style.setProperty('--gx', ev.clientX + 'px');
        ghost.style.setProperty('--gy', ev.clientY + 'px');
        var over = sheetAt(ev.clientX, ev.clientY);
        pagesEl.querySelectorAll('.is-target').forEach(function(n){ if(n !== over) n.classList.remove('is-target'); });
        if(over) over.classList.add('is-target');
      }
      function up(ev){
        pick.removeEventListener('pointermove', move);
        pick.removeEventListener('pointerup', up);
        pick.removeEventListener('pointercancel', cancel);
        document.body.classList.remove('is-placing');
        pagesEl.querySelectorAll('.is-target').forEach(function(n){ n.classList.remove('is-target'); });
        if(ghost){
          ghost.remove();
          var sheet = sheetAt(ev.clientX, ev.clientY);
          if(sheet){
            var r = sheet.getBoundingClientRect(), page = +sheet.parentNode.dataset.index;
            setCurrent(page);
            add(sig, 'sig', page, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height);
          }
        }else{
          addToCurrent(sig, 'sig');
        }
      }
      function cancel(){ if(ghost) ghost.remove(); ghost = null; document.body.classList.remove('is-placing'); up({ clientX: -1, clientY: -1 }); }
      pick.addEventListener('pointermove', move);
      pick.addEventListener('pointerup', up);
      pick.addEventListener('pointercancel', cancel);
    });
    // teclado: Intro o espacio en la firma la agrega (el clic de puntero ya lo maneja pointerup)
    libEl.addEventListener('keydown', function(e){
      var pick = e.target.closest('[data-sig]');
      if(!pick || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      var sig = SIG.library.get(pick.dataset.sig);
      if(sig) addToCurrent(sig, 'sig');
    });

    function addToCurrent(img, kind, label){
      if(!doc){ UI.toast('Primero sube el documento que quieres firmar.', 'error'); return; }
      var it = add(img, kind, currentPage, undefined, undefined, label);
      if(it){
        var sheet = sheetOf(it.page);
        if(sheet) sheet.scrollIntoView({ block: 'nearest', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
      }
    }

    // ---------- firma o sello ya hecho ----------
    // Se guarda en «Tus firmas» y, si hay documento, se coloca en (cx, cy) de la
    // página indicada o, sin posición, en la página elegida.
    async function importSignature(file, page, cx, cy){
      await F.libs.ready();
      try{
        var sig = SIG.library.add(await SIG.fromFile(file), true);
        if(!doc){ UI.toast('Firma guardada. Sube un documento para colocarla.'); return; }
        if(page === undefined) addToCurrent(sig, 'sig');
        else{ setCurrent(page); add(sig, 'sig', page, cx, cy); }
      }catch(err){
        UI.toast(file.name + ': ' + (err && err.message ? err.message : 'no se pudo leer.'), 'error');
      }
    }
    var uploadInput = $('[data-sign-upload-input]');
    $('[data-sign-upload]').addEventListener('click', function(){ uploadInput.click(); });
    uploadInput.addEventListener('change', function(){
      var f = uploadInput.files[0];
      uploadInput.value = '';
      if(f) importSignature(f);
    });

    // soltar una imagen de firma o sello directamente sobre una página
    function fileDrag(e){ return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
    function clearFileOver(){ pagesEl.querySelectorAll('.is-file-over').forEach(function(n){ n.classList.remove('is-file-over'); }); }
    pagesEl.addEventListener('dragover', function(e){
      if(!doc || !fileDrag(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      var sheet = e.target.closest('.sign-page__sheet');
      clearFileOver();
      if(sheet) sheet.classList.add('is-file-over');
    });
    pagesEl.addEventListener('dragleave', function(e){ if(!pagesEl.contains(e.relatedTarget)) clearFileOver(); });
    pagesEl.addEventListener('drop', function(e){
      if(!doc || !fileDrag(e)) return;
      e.preventDefault();
      clearFileOver();
      var sheet = e.target.closest('.sign-page__sheet');
      var f = Array.from(e.dataTransfer.files).find(SIG.isSignatureFile);
      if(!f){ UI.toast('Suelta una imagen (PNG, JPG, SVG…) o un PDF con la firma.', 'error'); return; }
      if(!sheet){ importSignature(f); return; }
      var r = sheet.getBoundingClientRect();
      importSignature(f, +sheet.parentNode.dataset.index, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });

    function studioDone(sig){ if(doc) addToCurrent(sig, 'sig'); else UI.toast('Firma lista. Sube un documento para colocarla.'); }
    $('[data-sign-create]').addEventListener('click', function(){ SIG.open(studioDone); });

    // ---------- plantillas ----------
    var startBox = $('[data-sign-start]');
    $('[data-sign-template]').addEventListener('click', function(){
      F.templates.open(async function(res){
        await load(res.file);
        if(!doc) return;
        sigHint = { page: res.sig.page, cx: res.sig.cx, lineY: res.sig.cy + 26 / 792 };
        setCurrent(res.sig.page);
        UI.toast('Documento listo. Pon tu firma: «Crear firma» o una de «Tus firmas»; queda sobre la línea.');
      });
    });
    $('[data-sign-extract]').addEventListener('click', function(){ SIG.open(studioDone, 'upload'); });

    // ---------- texto y fecha ----------
    function addText(text, kind){
      text = String(text || '').trim();
      if(!text){ textInput.focus(); UI.toast('Escribe el texto que quieres agregar.', 'error'); return; }
      var img = SIG.textImage(text.slice(0, 200));
      if(img) addToCurrent(img, kind, text);
    }
    $('[data-sign-add-text]').addEventListener('click', function(){ addText(textInput.value, 'text'); });
    textInput.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); addText(textInput.value, 'text'); } });
    $('[data-sign-add-date]').addEventListener('click', function(){
      var d = new Date();
      addText(String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(), 'date');
    });

    // ---------- escribir sobre las líneas en blanco ----------
    // En la página ya dibujada se buscan rayas horizontales finas con espacio libre
    // encima («Nombre: ______», líneas de formulario, celdas vacías): ahí se puede escribir.
    function findBlanks(c){
      var W = c.width, H = c.height, d;
      try{ d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; }catch(e){ return []; }
      var dark = new Uint8Array(W * H), i;
      for(i = 0; i < W * H; i++){ var o = i * 4; dark[i] = (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) < 160 ? 1 : 0; }
      var minLen = Math.max(24, Math.round(W * 0.06)), maxThick = Math.max(3, Math.round(H * 0.004));
      var room = Math.max(8, Math.round(H * 0.012)), maxRoom = Math.round(H * 0.03);
      var open = [], lines = [];
      for(var y = 0; y < H; y++){
        var row = [], x = 0;
        while(x < W){
          if(!dark[y * W + x]){ x++; continue; }
          var x0 = x, gap = 0;
          while(x < W && gap <= 2){ if(dark[y * W + x]) gap = 0; else gap++; x++; }
          var x1 = x - gap;
          if(x1 - x0 >= minLen) row.push([x0, x1]);
        }
        // une con las rayas de la fila anterior (grosor de la línea)
        var next = [];
        row.forEach(function(s){
          var m = open.find(function(o){ return !o.used && Math.min(o.x1, s[1]) - Math.max(o.x0, s[0]) > (s[1] - s[0]) * 0.8; });
          if(m){ m.used = true; next.push({ x0: Math.min(m.x0, s[0]), x1: Math.max(m.x1, s[1]), y0: m.y0, y1: y }); }
          else next.push({ x0: s[0], x1: s[1], y0: y, y1: y });
        });
        open.forEach(function(o){ if(!o.used) lines.push(o); });
        open = next;
      }
      lines = lines.concat(open);
      var out = [];
      lines.forEach(function(l){
        if(l.y1 - l.y0 + 1 > maxThick) return;              // es un bloque, no una raya
        // espacio libre encima: cuántas filas seguidas sin tinta sobre la raya
        var free = 0;
        for(var yy = l.y0 - 2; yy >= 0 && free < maxRoom; yy--){
          var ink = 0;
          for(var xx = l.x0; xx < l.x1; xx++) ink += dark[yy * W + xx];
          if(ink > (l.x1 - l.x0) * 0.015) break;
          free++;
        }
        if(free < room) return;
        out.push({ x: l.x0 / W, y: l.y0 / H, w: (l.x1 - l.x0) / W, h: (free + 1) / H });
      });
      return out.slice(0, 120);
    }

    function paintBlanks(sheet){
      var layer = sheet.querySelector('.blank-layer');
      if(!layer || !sheet._canvas) return;
      if(!sheet._blanks) sheet._blanks = findBlanks(sheet._canvas);
      layer.innerHTML = '';
      var page = +sheet.parentNode.dataset.index;
      sheet._blanks.forEach(function(b, n){
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'blank';
        el.setAttribute('aria-label', 'Escribir en el espacio ' + (n + 1) + ' de la página ' + (page + 1));
        el.style.setProperty('--x', b.x); el.style.setProperty('--y', b.y - b.h);
        el.style.setProperty('--w', b.w); el.style.setProperty('--h', b.h);
        el._blank = b;
        layer.appendChild(el);
      });
      countBlanks();
    }

    var blanksBtn = $('[data-sign-blanks]'), blanksHelp = $('[data-sign-blanks-help]');
    function countBlanks(){
      var n = pagesEl.querySelectorAll('.blank').length;
      blanksHelp.textContent = !blanksOn ? 'Busca las líneas en blanco del documento («Nombre: ______») para escribir justo encima.' :
        n ? U.plural(n, 'espacio', 'espacios') + ' para escribir en las páginas ya vistas. Toca uno, escribe y pulsa Intro.' :
        'No se encontraron líneas en blanco en las páginas ya vistas.';
    }
    function setBlanks(on){
      blanksOn = on;
      blanksBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      pagesEl.classList.toggle('is-blanks', on);
      pagesEl.querySelectorAll('.blank-layer').forEach(function(l){ l.innerHTML = ''; });
      if(on) pagesEl.querySelectorAll('.sign-page__sheet').forEach(paintBlanks);
      countBlanks();
    }
    blanksBtn.addEventListener('click', function(){
      if(!doc){ UI.toast('Primero sube el documento que quieres llenar.', 'error'); return; }
      setBlanks(!blanksOn);
    });

    // tocar un espacio: un campo de texto justo encima de la línea
    pagesEl.addEventListener('click', function(e){
      var slot = e.target.closest('.blank');
      if(!slot) return;
      e.stopPropagation();
      var sheet = slot.closest('.sign-page__sheet'), layer = slot.parentNode, b = slot._blank;
      var page = +sheet.parentNode.dataset.index, r = sheet.getBoundingClientRect();
      // del tamaño de la letra de un formulario (unos 12 pt), sin pasar del espacio libre
      var px = Math.max(11, Math.min(b.h * r.height * 0.6, 0.016 * r.height));
      var input = document.createElement('input');
      input.type = 'text'; input.className = 'blank-input'; input.maxLength = 200;
      input.setAttribute('aria-label', 'Texto para la línea');
      input.style.setProperty('--x', b.x); input.style.setProperty('--y', b.y);
      input.style.setProperty('--w', b.w); input.style.setProperty('--fs', px + 'px');
      layer.appendChild(input);
      slot.hidden = true;
      input.focus();
      var done = false;
      function finish(save){
        if(done) return; done = true;
        var text = input.value.trim();
        input.remove(); slot.hidden = false;
        if(save && text) writeOnLine(text, page, b, px / r.height);
      }
      input.addEventListener('keydown', function(ev){
        if(ev.key === 'Enter'){ ev.preventDefault(); finish(true); }
        else if(ev.key === 'Escape'){ ev.preventDefault(); finish(false); }
      });
      input.addEventListener('blur', function(){ finish(true); });
    }, true);

    // El texto queda como un elemento más (se mueve, se borra, se deshace), apoyado en la línea.
    function writeOnLine(text, page, b, hFrac){
      var img = SIG.textImage(text.slice(0, 200), { weight: 500 });
      if(!img) return;
      var ratio = img.h / img.w, pr = doc.ratios[page] || 0.7071;
      var it = { id: U.uid(), page: page, src: img.src, ratio: ratio, kind: 'text', label: text, w: hFrac * 1.2 / (ratio * pr) };
      it.x = b.x + 0.004;
      it.y = b.y - heightOf(it) - 0.002; // justo encima de la raya, sin tocarla
      clamp(it);
      remember();
      items.push(it); hideResult(); place(it);
      var el = nodeOf(it.id); if(el) F.motion.write(el);
      markCurrent(); update();
    }

    // ---------- anotar: resaltar, flecha, círculo y nota ----------
    // Se dibuja arrastrando sobre la página; cada marca es un elemento más
    // (se mueve, se borra, se deshace) y va dentro del PDF como imagen.
    var annot = null, annotBtns = root.querySelectorAll('[data-annot]');
    var RED = '#d4143a', HL = 'rgba(255, 212, 0, 0.42)', NOTE_BG = '#fff3a6', K = 3; // K: px de la imagen por px de pantalla

    function setAnnot(mode){
      annot = mode && mode !== annot ? mode : null;
      annotBtns.forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.annot === annot ? 'true' : 'false'); });
      pagesEl.classList.toggle('is-annotating', !!annot);
      if(annot && blanksOn) setBlanks(false);
    }
    annotBtns.forEach(function(b){
      b.addEventListener('click', function(){
        if(!doc){ UI.toast('Primero sube el documento que quieres anotar.', 'error'); return; }
        setAnnot(b.dataset.annot);
      });
    });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && annot && !document.querySelector('dialog[open]') && !e.target.closest('.note-input')) setAnnot(null); });

    // la marca como imagen del tamaño del recuadro (px de pantalla × K)
    function markImage(kind, wpx, hpx, from, to){
      var c = document.createElement('canvas'), W = Math.max(4, Math.round(wpx * K)), H = Math.max(4, Math.round(hpx * K));
      c.width = W; c.height = H;
      var x = c.getContext('2d'), lw = 3 * K;
      x.lineCap = 'round'; x.lineJoin = 'round';
      if(kind === 'highlight'){ x.fillStyle = HL; x.fillRect(0, 0, W, H); }
      else if(kind === 'circle'){
        x.strokeStyle = RED; x.lineWidth = lw;
        x.beginPath(); x.ellipse(W / 2, H / 2, Math.max(1, W / 2 - lw), Math.max(1, H / 2 - lw), 0, 0, Math.PI * 2); x.stroke();
      }else if(kind === 'arrow'){
        var ax = from[0] * K, ay = from[1] * K, bx = to[0] * K, by = to[1] * K, ang = Math.atan2(by - ay, bx - ax), head = 14 * K;
        x.strokeStyle = RED; x.fillStyle = RED; x.lineWidth = lw;
        x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx - Math.cos(ang) * head * 0.6, by - Math.sin(ang) * head * 0.6); x.stroke();
        x.beginPath(); x.moveTo(bx, by);
        x.lineTo(bx - Math.cos(ang - 0.45) * head, by - Math.sin(ang - 0.45) * head);
        x.lineTo(bx - Math.cos(ang + 0.45) * head, by - Math.sin(ang + 0.45) * head);
        x.closePath(); x.fill();
      }
      return { src: c.toDataURL('image/png'), w: W, h: H };
    }

    // la nota: papel amarillo con el texto en varias líneas
    function noteImage(text, wpx){
      var fs = 14 * K, pad = 10 * K, W = Math.round(Math.max(120, wpx) * K), lines = [], line = '';
      var c = document.createElement('canvas'), x = c.getContext('2d');
      x.font = '500 ' + fs + 'px Archivo, system-ui, sans-serif';
      text.split(/\n/).forEach(function(par){
        line = '';
        par.split(/\s+/).forEach(function(word){
          var t = line ? line + ' ' + word : word;
          if(x.measureText(t).width > W - pad * 2 && line){ lines.push(line); line = word; } else line = t;
        });
        lines.push(line);
      });
      c.width = W; c.height = Math.round(pad * 2 + lines.length * fs * 1.3);
      x.fillStyle = NOTE_BG; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#e0c200'; x.fillRect(0, 0, c.width, 3 * K);
      x.font = '500 ' + fs + 'px Archivo, system-ui, sans-serif'; x.fillStyle = '#1c1f2b'; x.textBaseline = 'top';
      lines.forEach(function(l, i){ x.fillText(l, pad, pad + i * fs * 1.3); });
      return { src: c.toDataURL('image/png'), w: c.width, h: c.height };
    }

    function putMark(img, kind, label, page, fx, fy, fw){
      var it = { id: U.uid(), page: page, src: img.src, ratio: img.h / img.w, kind: kind, label: label || '', w: fw, x: fx, y: fy };
      clamp(it);
      remember();
      items.push(it); hideResult(); place(it);
      var el = nodeOf(it.id); if(el) F.motion.write(el);
      markCurrent(); update();
      return it;
    }

    pagesEl.addEventListener('pointerdown', function(e){
      if(!annot || !doc || e.button > 0) return;
      if(e.target.closest('.blank, button, input, textarea')) return;
      var sheet = e.target.closest('.sign-page__sheet'); if(!sheet) return;
      e.preventDefault();
      var page = +sheet.parentNode.dataset.index, r = sheet.getBoundingClientRect();
      var sx = e.clientX - r.left, sy = e.clientY - r.top, ex = sx, ey = sy;
      var ghost = document.createElement('div');
      ghost.className = 'annot-ghost annot-ghost--' + annot;
      sheet.appendChild(ghost);
      function paint(){
        if(annot === 'arrow'){
          var len = Math.hypot(ex - sx, ey - sy), ang = Math.atan2(ey - sy, ex - sx) * 180 / Math.PI;
          ghost.style.setProperty('--gx', sx + 'px'); ghost.style.setProperty('--gy', sy + 'px');
          ghost.style.setProperty('--gw', len + 'px'); ghost.style.setProperty('--ga', ang + 'deg');
        }else{
          ghost.style.setProperty('--gx', Math.min(sx, ex) + 'px'); ghost.style.setProperty('--gy', Math.min(sy, ey) + 'px');
          ghost.style.setProperty('--gw', Math.abs(ex - sx) + 'px'); ghost.style.setProperty('--gh', Math.abs(ey - sy) + 'px');
        }
      }
      paint();
      sheet.setPointerCapture(e.pointerId);
      function move(ev){ ex = Math.max(0, Math.min(r.width, ev.clientX - r.left)); ey = Math.max(0, Math.min(r.height, ev.clientY - r.top)); paint(); }
      function up(){
        sheet.removeEventListener('pointermove', move); sheet.removeEventListener('pointerup', up); sheet.removeEventListener('pointercancel', up);
        ghost.remove();
        var kind = annot, dx = Math.abs(ex - sx), dy = Math.abs(ey - sy);
        if(kind === 'note'){ askNote(sheet, page, r, Math.min(sx, ex), Math.min(sy, ey), dx > 60 ? dx : r.width * 0.3); return; }
        if(kind === 'arrow'){
          if(Math.hypot(dx, dy) < 12) return;
          var pad = 16, bx = Math.min(sx, ex) - pad, by = Math.min(sy, ey) - pad, bw = dx + pad * 2, bh = dy + pad * 2;
          var img = markImage('arrow', bw, bh, [sx - bx, sy - by], [ex - bx, ey - by]);
          putMark(img, 'mark', 'flecha', page, bx / r.width, by / r.height, bw / r.width);
          return;
        }
        if(dx < 6 || dy < 6) return;
        var im = markImage(kind, dx, dy);
        putMark(im, 'mark', kind === 'highlight' ? 'resaltado' : 'círculo', page, Math.min(sx, ex) / r.width, Math.min(sy, ey) / r.height, dx / r.width);
      }
      sheet.addEventListener('pointermove', move); sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up);
    });

    // nota: un cuadro para escribir donde se tocó; Intro con Mayús hace otra línea
    function askNote(sheet, page, r, x, y, wpx){
      var box = document.createElement('textarea');
      box.className = 'note-input'; box.rows = 2; box.maxLength = 500;
      box.setAttribute('aria-label', 'Texto de la nota');
      box.style.setProperty('--nx', x + 'px'); box.style.setProperty('--ny', y + 'px'); box.style.setProperty('--nw', wpx + 'px');
      sheet.appendChild(box);
      box.focus();
      var done = false;
      function finish(save){
        if(done) return; done = true;
        var text = box.value.trim(); box.remove();
        if(!save || !text) return;
        var img = noteImage(text, wpx);
        putMark(img, 'note', text.slice(0, 40), page, x / r.width, y / r.height, wpx / r.width);
      }
      box.addEventListener('keydown', function(ev){
        if(ev.key === 'Enter' && !ev.shiftKey){ ev.preventDefault(); finish(true); }
        else if(ev.key === 'Escape'){ ev.preventDefault(); finish(false); }
      });
      box.addEventListener('blur', function(){ finish(true); });
    }

    // ---------- código QR ----------
    var qrInput = $('#signQr');
    function qrImage(text){
      var lib = window.qrcode;
      if(!lib) throw new Error('aún se está preparando; intenta de nuevo en un momento');
      lib.stringToBytes = lib.stringToBytesFuncs['UTF-8']; // tildes y ñ
      var q = lib(0, 'M'); q.addData(text, 'Byte'); q.make();
      var n = q.getModuleCount(), cell = 10, quiet = 4, size = (n + quiet * 2) * cell;
      var c = document.createElement('canvas'); c.width = c.height = size;
      var x = c.getContext('2d');
      x.fillStyle = '#ffffff'; x.fillRect(0, 0, size, size);
      x.fillStyle = '#000000';
      for(var r = 0; r < n; r++) for(var col = 0; col < n; col++) if(q.isDark(r, col)) x.fillRect((col + quiet) * cell, (r + quiet) * cell, cell, cell);
      return { src: c.toDataURL('image/png'), w: size, h: size };
    }
    function addQr(){
      var text = qrInput.value.trim();
      if(!text){ qrInput.focus(); UI.toast('Escribe el enlace, teléfono o texto del código QR.', 'error'); return; }
      try{ addToCurrent(qrImage(text), 'qr', text.slice(0, 60)); }
      catch(err){ UI.toast('No se pudo crear el código QR: ' + (err && err.message ? err.message : 'texto demasiado largo') + '.', 'error'); }
    }
    $('[data-sign-add-qr]').addEventListener('click', addQr);
    qrInput.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); addQr(); } });

    // ---------- sellos e iniciales ----------
    // ✓ y ✗ se dibujan como trazos (no dependen de ninguna fuente).
    function stampImage(kind){
      var c = document.createElement('canvas'), n = 160;
      c.width = c.height = n;
      var ctx = c.getContext('2d');
      ctx.strokeStyle = '#1c1f2b'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if(kind === 'check'){ ctx.moveTo(22, 86); ctx.lineTo(62, 128); ctx.lineTo(140, 30); }
      else{ ctx.moveTo(32, 32); ctx.lineTo(128, 128); ctx.moveTo(128, 32); ctx.lineTo(32, 128); }
      ctx.stroke();
      return { src: c.toDataURL('image/png'), w: n, h: n };
    }
    root.querySelectorAll('[data-sign-stamp]').forEach(function(b){
      b.addEventListener('click', function(){
        var kind = b.dataset.signStamp;
        addToCurrent(stampImage(kind), 'stamp', kind === 'check' ? '✓' : '✗');
      });
    });

    async function addInitials(){
      var text = initialsInput.value.trim();
      if(!text){ initialsInput.focus(); UI.toast('Escribe tus iniciales, por ejemplo J. Z.', 'error'); return; }
      text = text.slice(0, 12);
      if(document.fonts) await document.fonts.load('72px "Dancing Script"', text).catch(function(){});
      var img = SIG.textImage(text, { family: '"Dancing Script", cursive', weight: 400 });
      if(img) addToCurrent(img, 'initials', text);
    }
    $('[data-sign-add-initials]').addEventListener('click', addInitials);
    initialsInput.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); addInitials(); } });

    // ---------- formulario del PDF ----------
    async function readForm(){
      form = [];
      try{
        var pdf = await PDFLib.PDFDocument.load(doc.bytes);
        pdf.getForm().getFields().forEach(function(f){
          var name = f.getName(), type = f.constructor.name, entry = null;
          try{
            if(f instanceof PDFLib.PDFTextField) entry = { type: 'text', value: f.getText() || '', multiline: f.isMultiline(), max: f.getMaxLength() };
            else if(f instanceof PDFLib.PDFCheckBox) entry = { type: 'check', value: f.isChecked() };
            else if(f instanceof PDFLib.PDFDropdown) entry = { type: 'select', value: (f.getSelected() || [])[0] || '', options: f.getOptions() };
            else if(f instanceof PDFLib.PDFRadioGroup) entry = { type: 'radio', value: f.getSelected() || '', options: f.getOptions() };
          }catch(e){ entry = null; }
          if(!entry || (f.isReadOnly && f.isReadOnly())) return;
          entry.name = name;
          entry.label = name.split('.').pop().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || type;
          form.push(entry);
        });
      }catch(e){ form = []; }
      renderForm();
    }

    function renderForm(){
      formBox.hidden = !form.length;
      formFields.innerHTML = '';
      formCount.textContent = form.length ? U.plural(form.length, 'campo', 'campos') : '';
      form.forEach(function(f, i){
        var id = 'signField' + i, row = document.createElement('div');
        row.className = 'form-field form-field--' + f.type;
        var label = U.escapeHtml(f.label);
        if(f.type === 'check'){
          row.innerHTML = '<label class="check"><input type="checkbox" id="' + id + '"' + (f.value ? ' checked' : '') + '><span>' + label + '</span></label>';
        }else if(f.type === 'select' || f.type === 'radio'){
          row.innerHTML = '<label class="field__label" for="' + id + '">' + label + '</label><div class="field__control"><select id="' + id + '"><option value="">—</option>' +
            f.options.map(function(o){ return '<option' + (o === f.value ? ' selected' : '') + '>' + U.escapeHtml(o) + '</option>'; }).join('') + '</select></div>';
        }else{
          var tag = f.multiline ? 'textarea rows="3"' : 'input type="text"';
          row.innerHTML = '<label class="field__label" for="' + id + '">' + label + '</label><div class="field__control"><' + tag + ' id="' + id + '"' +
            (f.max ? ' maxlength="' + f.max + '"' : '') + ' autocomplete="off"></' + (f.multiline ? 'textarea' : 'input') + '></div>';
          row.querySelector('#' + id).value = f.value;
        }
        var input = row.querySelector('#' + id);
        input.addEventListener(f.type === 'text' ? 'input' : 'change', function(){
          f.value = f.type === 'check' ? input.checked : input.value;
          hideResult(); update();
        });
        formFields.appendChild(row);
      });
    }
    formKeep.addEventListener('change', hideResult);

    function fillForm(pdf){
      if(!form.length) return;
      var pf = pdf.getForm();
      form.forEach(function(f){
        try{
          var field = pf.getField(f.name);
          if(f.type === 'text') field.setText(f.value || '');
          else if(f.type === 'check'){ if(f.value) field.check(); else field.uncheck(); }
          else if(f.type === 'select'){ if(f.value) field.select(f.value); else field.clear(); }
          else if(f.type === 'radio'){ if(f.value) field.select(f.value); else field.clear(); }
        }catch(e){
          throw new Error('el campo «' + f.label + '» tiene caracteres que el formulario no admite');
        }
      });
      if(!formKeep.checked){
        // aplanar: el texto queda impreso en la página y las firmas pueden ir encima
        try{ pf.flatten(); dropDeadAnnots(pdf); }catch(e){ /* algunos formularios no se dejan aplanar: quedan rellenados y editables */ }
      }
    }

    // pdf-lib, al aplanar, deja en cada página referencias a los campos que borró.
    function dropDeadAnnots(pdf){
      var ctx = pdf.context, ANNOTS = PDFLib.PDFName.of('Annots');
      pdf.getPages().forEach(function(page){
        var arr = page.node.lookup(ANNOTS);
        if(!(arr instanceof PDFLib.PDFArray)) return;
        for(var i = arr.size() - 1; i >= 0; i--){
          var ref = arr.get(i);
          if(ref instanceof PDFLib.PDFRef && !ctx.lookup(ref)) arr.remove(i);
        }
        if(!arr.size()) page.node.delete(ANNOTS);
      });
    }

    // ---------- formato y descarga ----------
    function format(){ var r = root.querySelector('input[name=signFormat]:checked'); return r ? r.value : 'pdf'; }
    root.querySelectorAll('input[name=signFormat]').forEach(function(r){
      r.addEventListener('change', function(){ hideResult(); update(); });
    });

    function hideResult(){ result.hidden = true; }

    function update(){
      var has = !!doc;
      head.hidden = !has; gridHint.hidden = !has; drop.hidden = has; startBox.hidden = has;
      var sigs = items.filter(function(it){ return it.kind === 'sig'; }).length;
      F.motion.count(tPages, has ? doc.pageCount : 0);
      F.motion.count(tSigs, sigs);
      F.motion.count(tTexts, items.length - sigs);
      if(has){
        nameEl.textContent = doc.name;
        metaEl.textContent = U.plural(doc.pageCount, 'página', 'páginas') + ' · ' + U.fmtBytes(doc.size) +
          (doc.source !== 'pdf' ? ' · convertido a PDF' : '') + ' · destino: página ' + (currentPage + 1);
      }
      var f = X.FORMATS[format()];
      extEl.textContent = '.' + (f.ext === 'pdf' || f.ext === 'docx' || !has || doc.pageCount === 1 ? f.ext : 'zip');
      paintHistory();
      go.disabled = !has || busy;
      goLabel.textContent = !has ? 'Firmar documento' : items.length ? 'Firmar y descargar ' + f.label : 'Descargar ' + f.label;
      hint.textContent = !has ? 'Primero sube un documento.' :
        !items.length && !form.length ? 'Aún no hay firmas: se descargará sin firmar.' :
        !items.length ? 'Se descargará con el formulario rellenado y sin firmas.' :
        (format() === 'png' || format() === 'jpg') && doc.pageCount > 1 ? 'Cada página será una imagen dentro de un .zip.' :
        format() === 'docx' ? 'Cada página va como imagen en el Word, para que se vea idéntica.' :
        'Las firmas se integran en el documento.';
    }

    // Esquina de la imagen y giro en el espacio de la página según su /Rotate.
    function placement(page, it){
      var box = page.getCropBox();
      var rot = (((page.getRotation().angle || 0) % 360) + 360) % 360;
      var quarter = rot === 90 || rot === 270;
      var dw = quarter ? box.height : box.width, dh = quarter ? box.width : box.height; // tamaño visible
      var x = it.x * dw, y = it.y * dh, w = it.w * dw, h = it.w * it.ratio * dw;
      var bx = box.x, by = box.y, W = box.width, H = box.height;
      if(rot === 90) return { x: bx + y + h, y: by + x, width: w, height: h, rotate: 90 };
      if(rot === 180) return { x: bx + W - x, y: by + y + h, width: w, height: h, rotate: 180 };
      if(rot === 270) return { x: bx + W - (y + h), y: by + H - x, width: w, height: h, rotate: 270 };
      return { x: bx + x, y: by + H - y - h, width: w, height: h, rotate: 0 };
    }

    function dataUrlBytes(src){
      var bin = atob(src.slice(src.indexOf(',') + 1)), out = new Uint8Array(bin.length);
      for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    // Caja [x0, y0, x1, y1] de un elemento colocado, en el espacio de la página.
    function itemBox(page, it){
      var p = placement(page, it), r = p.rotate * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
      var xs = [], ys = [];
      [[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]].forEach(function(v){
        xs.push(p.x + v[0] * c - v[1] * sn); ys.push(p.y + v[0] * sn + v[1] * c);
      });
      return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
    }

    // Los visores dibujan las anotaciones (campos de formulario, recuadros…) encima
    // de la página: un campo con fondo blanco bajo la firma la taparía. Las que
    // quedan debajo de una firma se pasan al dibujo de la página (su aspecto
    // visible) y se quitan, para que la firma quede encima como en la vista previa.
    // Pasa sobre todo con campos que quedaron sueltos al organizar o unir el PDF.
    function flattenUnder(pdf, page, boxes){
      var N = PDFLib.PDFName, ctx = pdf.context;
      var annots = page.node.lookup(N.of('Annots'));
      if(!(annots instanceof PDFLib.PDFArray)) return;
      var nums = function(v){ var arr = ctx.lookup(v); return arr instanceof PDFLib.PDFArray ? arr.asArray().map(function(x){ return ctx.lookup(x).asNumber(); }) : null; };
      for(var i = annots.size() - 1; i >= 0; i--){
        var a = ctx.lookup(annots.get(i));
        if(!(a instanceof PDFLib.PDFDict)) continue;
        var sub = String(a.get(N.of('Subtype')));
        if(sub === '/Link' || sub === '/Popup') continue;
        var rect = nums(a.get(N.of('Rect')));
        if(!rect) continue;
        var rx0 = Math.min(rect[0], rect[2]), ry0 = Math.min(rect[1], rect[3]), rx1 = Math.max(rect[0], rect[2]), ry1 = Math.max(rect[1], rect[3]);
        var under = boxes.some(function(b){ return b[0] < rx1 && rx0 < b[2] && b[1] < ry1 && ry0 < b[3]; });
        if(!under) continue;
        var flags = a.get(N.of('F')) ? ctx.lookup(a.get(N.of('F'))).asNumber() : 0;
        // aspecto normal (en casillas, el del estado actual)
        var ap = ctx.lookup(a.get(N.of('AP'))), ref = ap instanceof PDFLib.PDFDict ? ap.get(N.of('N')) : null;
        var look = ref ? ctx.lookup(ref) : null;
        if(look instanceof PDFLib.PDFDict){ var st = a.get(N.of('AS')); ref = st ? look.get(st) : null; look = ref ? ctx.lookup(ref) : null; }
        if(look instanceof PDFLib.PDFStream && !(flags & 2) && !(flags & 32)){
          if(!(ref instanceof PDFLib.PDFRef)) ref = ctx.register(look);
          var bb = nums(look.dict.get(N.of('BBox'))) || [0, 0, rx1 - rx0, ry1 - ry0];
          var m = nums(look.dict.get(N.of('Matrix'))) || [1, 0, 0, 1, 0, 0];
          // la caja del aspecto, transformada por su Matrix, se ajusta al Rect
          var cx = [], cy = [];
          [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]].forEach(function(q){
            cx.push(m[0] * q[0] + m[2] * q[1] + m[4]); cy.push(m[1] * q[0] + m[3] * q[1] + m[5]);
          });
          var x0 = Math.min.apply(null, cx), y0 = Math.min.apply(null, cy), x1 = Math.max.apply(null, cx), y1 = Math.max.apply(null, cy);
          var sx = (rx1 - rx0) / ((x1 - x0) || 1), sy = (ry1 - ry0) / ((y1 - y0) || 1);
          var name = page.node.newXObject('Aplanado', ref);
          page.pushOperators(
            PDFLib.pushGraphicsState(),
            PDFLib.concatTransformationMatrix(sx, 0, 0, sy, rx0 - x0 * sx, ry0 - y0 * sy),
            PDFLib.drawObject(name),
            PDFLib.popGraphicsState()
          );
        }
        annots.remove(i);
      }
    }

    async function signedPdf(){
      var pdf = await PDFLib.PDFDocument.load(doc.bytes);
      fillForm(pdf);
      var pages = pdf.getPages(), cache = {};
      // primero lo que quedaría encima de las firmas pasa al dibujo de la página
      pages.forEach(function(page, n){
        var boxes = items.filter(function(it){ return it.page === n; }).map(function(it){ return itemBox(page, it); });
        if(boxes.length) flattenUnder(pdf, page, boxes);
      });
      for(var i = 0; i < items.length; i++){
        var it = items[i];
        if(!cache[it.src]) cache[it.src] = await pdf.embedPng(dataUrlBytes(it.src));
        var p = placement(pages[it.page], it);
        pages[it.page].drawImage(cache[it.src], { x: p.x, y: p.y, width: p.width, height: p.height, rotate: PDFLib.degrees(p.rotate) });
      }
      if(items.length || form.length) pdf.setModificationDate(new Date());
      return pdf.save();
    }

    go.addEventListener('click', async function(){
      if(!doc || busy) return;
      busy = true; UI.setBusy(go, true, 'Firmando…');
      select(null);
      var fmt = format(), base = U.cleanName(nameInput.value, 'documento-firmado').replace(/\.(pdf|docx|png|jpe?g|zip)$/i, '');
      try{
        var bytes = await signedPdf();
        var out;
        var progress = function(i, n){ if(n > 1) goLabel.textContent = 'Página ' + (i + 1) + ' de ' + n + '…'; };
        if(fmt === 'pdf') out = { blob: U.pdfBlob(bytes), name: base + '.pdf', count: doc.pageCount };
        else if(fmt === 'docx') out = await X.docx(bytes, base, progress);
        else out = await X.images(bytes, fmt, base, progress);
        if(lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = U.saveBlob(out.blob, out.name);
        UI.fly(sheetOf(currentPage));
        again.href = lastUrl; again.download = out.name;
        resultMeta.textContent = out.name + ' · ' + U.plural(doc.pageCount, 'página', 'páginas') + ' · ' +
          (items.length ? U.plural(items.length, 'elemento colocado', 'elementos colocados') : 'sin firmas') + ' · ' + U.fmtBytes(out.blob.size);
        result.hidden = false;
        UI.toast('Se descargó ' + out.name + '.');
      }catch(err){
        UI.toast('No se pudo crear el archivo: ' + (err && err.message ? err.message : 'error desconocido') + '.', 'error');
      }finally{
        busy = false; UI.setBusy(go, false); update();
      }
    });

    // clic fuera de cualquier elemento: se deselecciona
    document.addEventListener('pointerdown', function(e){
      if(selectedId && !e.target.closest('.placed') && !e.target.closest('.side')) select(null);
    });

    update();
  }

  F.tools = F.tools || {};
  F.tools.sign = { init: init };
})(window.Fusor);
