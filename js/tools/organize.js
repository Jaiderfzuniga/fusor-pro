/* Herramienta: Organizar páginas (reordenar, girar, quitar e insertar). */
(function(F){
  "use strict";
  var U = F.util, E = F.engine, UI = F.ui;
  var THUMB_W = 160;

  function init(root){
    var $ = function(s){ return root.querySelector(s); };
    var drop = $('[data-drop]');
    var head = $('[data-org-head]'), nameEl = $('[data-org-name]'), metaEl = $('[data-org-meta]');
    var gridHint = $('[data-org-gridhint]');
    var grid = $('[data-org-pages]');
    var tFinal = $('[data-org-t-final]'), tRot = $('[data-org-t-rot]'), tDel = $('[data-org-t-del]');
    var nameInput = $('#orgName');
    var go = $('[data-org-go]'), goLabel = $('[data-org-go-label]'), hint = $('[data-org-hint]');
    var result = $('[data-org-result]'), resultMeta = $('[data-org-result-meta]'), again = $('[data-org-download]');

    var doc = null;
    var pages = [];   // { id, kind:'pdf'|'blank'|'cover', src, index, rotate, void, ratio, from?, cover? }
    var extra = {};   // otros PDF de los que se sacaron páginas: clave -> { name, bytes, ... }
    var seq = 0;
    var atSel = $('[data-org-at]'), addFile = $('[data-org-addfile]');
    var coverDlg = document.querySelector('[data-org-cover]');
    var busy = false;
    var lastUrl = null;
    var thumbs = {};  // id -> nodo .page__sheet ya pintado

    UI.dropzone(drop, async function(files){
      if(busy) return;
      var pdfs = UI.onlyPdfs(files);
      if(!pdfs.length) return;
      if(pdfs.length > 1) UI.toast('Organizar trabaja con un PDF a la vez; se usó el primero.');
      drop.classList.add('is-disabled');
      try{
        var info = await E.open(pdfs[0]);
        close();
        doc = { name: pdfs[0].name, size: pdfs[0].size, bytes: info.bytes, pageCount: info.pageCount };
        nameInput.value = U.baseName(doc.name) + '-organizado';
        pages = info.ratios.map(function(r, i){ return { id: 'p' + i, kind: 'pdf', src: 'main', index: i, rotate: 0, void: false, ratio: r }; });
        render();
      }catch(err){
        UI.toast(pdfs[0].name + ': ' + (err.message || 'No se pudo leer.'), 'error');
      }finally{
        drop.classList.remove('is-disabled');
        update();
      }
    });

    function close(){
      if(doc) E.release(doc);
      Object.keys(extra).forEach(function(k){ E.release(extra[k]); });
      doc = null; pages = []; extra = {}; thumbs = {}; grid.innerHTML = ''; result.hidden = true;
    }
    $('[data-org-close]').addEventListener('click', function(){ if(!busy){ close(); update(); drop.focus(); } });

    function sheetFor(p){
      var sheet = thumbs[p.id];
      if(!sheet){
        sheet = document.createElement('div');
        sheet.className = 'page__sheet' + (p.kind !== 'pdf' ? ' page__sheet--new' : '');
        thumbs[p.id] = sheet;
        if(p.kind === 'pdf'){
          sheet.innerHTML = '<span class="page__num-ghost" aria-hidden="true">' + (p.index + 1) + '</span>';
          sheet._afterPaint = function(){ applyRotation(sheet, p); };
          E.lazyThumb(sheet, p.src === 'main' ? doc : extra[p.src], p.index, THUMB_W);
        } else if(p.kind === 'cover'){
          var c = coverCanvas(p.cover, p.ratio);
          sheet.appendChild(c);
        } else {
          sheet.innerHTML = '<span class="page__blank" aria-hidden="true">En blanco</span>';
        }
      }
      sheet.style.setProperty('--ratio', p.ratio || 0.7071);
      applyRotation(sheet, p);
      return sheet;
    }

    function applyRotation(sheet, p){
      var c = sheet.querySelector('canvas');
      if(!c) return;
      var quarter = Math.abs(p.rotate / 90) % 2 === 1;
      // al girar 90° la hoja cambia de proporción: se escala para que quepa
      var s = quarter ? Math.min(p.ratio || 0.7071, 1 / (p.ratio || 0.7071)) : 1;
      c.style.transform = 'rotate(' + p.rotate + 'deg) scale(' + s + ')';
    }

    var justVoided = null;

    function render(){
      var before = F.motion.capture(grid, '.page');
      grid.innerHTML = '';
      var n = 0;
      pages.forEach(function(p, i){
        if(!p.void) n++;
        var li = document.createElement('li');
        li.className = 'page' + (p.void ? ' is-void' : '');
        li.dataset.id = p.id;
        li.draggable = !p.void;
        var what = describe(p);
        li.setAttribute('aria-label', what + (p.void ? ', quitada' : ', posición ' + n));
        li.appendChild(sheetFor(p));
        var sheet = li.firstChild;
        sheet.querySelectorAll('.page__rot, .page__stamp').forEach(function(x){ x.remove(); });
        if(p.rotate) sheet.insertAdjacentHTML('beforeend', '<span class="page__rot">' + p.rotate + '°</span>');
        if(p.void) sheet.insertAdjacentHTML('beforeend', '<span class="page__stamp' + (p.id === justVoided ? ' is-new' : '') + '">QUITADA</span>');
        var foot = document.createElement('div');
        foot.className = 'page__foot';
        foot.innerHTML =
          '<span class="page__label">' + label(p, n) + '</span>' +
          '<span class="page__tools">' +
            (p.void
              ? '<button class="icon-btn" type="button" data-act="restore" aria-label="Recuperar: ' + what + '">' + U.icon('undo') + '</button>'
              : '<button class="icon-btn" type="button" data-act="left" aria-label="Mover antes"' + (i === 0 ? ' disabled' : '') + '>' + U.icon('left') + '</button>' +
                '<button class="icon-btn" type="button" data-act="right" aria-label="Mover después"' + (i === pages.length - 1 ? ' disabled' : '') + '>' + U.icon('right') + '</button>' +
                '<button class="icon-btn" type="button" data-act="rotr" aria-label="Girar: ' + what + '">' + U.icon('rotr') + '</button>' +
                '<button class="icon-btn" type="button" data-act="insert" aria-label="Insertar después de la página ' + n + '">' + U.icon('plus') + '</button>' +
                '<button class="icon-btn icon-btn--danger" type="button" data-act="void" aria-label="' + (p.kind === 'pdf' && p.src === 'main' ? 'Quitar: ' : 'Eliminar: ') + what + '">' + U.icon('trash') + '</button>') +
          '</span>';
        li.appendChild(foot);
        grid.appendChild(li);
      });
      justVoided = null;
      F.motion.play(grid, '.page', before);
      fillAt();
      update();
    }

    function shortName(name){
      var b = U.baseName(name);
      return b.length > 18 ? b.slice(0, 17) + '…' : b;
    }
    function describe(p){
      if(p.kind === 'blank') return 'Hoja en blanco';
      if(p.kind === 'cover') return 'Portada';
      if(p.src !== 'main') return 'Página ' + (p.index + 1) + ' de ' + extra[p.src].name;
      return 'Página original ' + (p.index + 1);
    }
    function label(p, n){
      var head = p.void ? 'Página ' + (p.index + 1) : 'Página ' + n;
      var note = '';
      if(p.kind === 'blank') note = 'en blanco';
      else if(p.kind === 'cover') note = 'portada';
      else if(p.src !== 'main') note = shortName(extra[p.src].name) + ' p. ' + (p.index + 1);
      else if(!p.void && p.index + 1 !== n) note = 'era ' + (p.index + 1);
      return head + (note ? ' <span class="page__was">· ' + U.escapeHtml(note) + '</span>' : '');
    }

    // ---------- insertar ----------
    // El selector dice dónde entra lo nuevo: su valor es la posición en «pages».
    var wantAt = null;
    function fillAt(){
      var keep = wantAt != null ? wantAt : (atSel.value === '' ? null : +atSel.value);
      var html = '<option value="0">Al principio</option>', n = 0;
      pages.forEach(function(p, i){
        if(p.void) return;
        n++;
        if(i < pages.length - 1) html += '<option value="' + (i + 1) + '">Después de la página ' + n + '</option>';
      });
      html += '<option value="' + pages.length + '">Al final</option>';
      atSel.innerHTML = html;
      var v = keep == null ? pages.length : Math.min(keep, pages.length);
      if(!atSel.querySelector('option[value="' + v + '"]')) v = pages.length;
      atSel.value = String(v);
      wantAt = null;
    }
    function neighborRatio(at){
      var near = pages[at - 1] || pages[at];
      return near ? near.ratio : 0.7727;
    }
    function insertAt(at, list){
      pages.splice.apply(pages, [at, 0].concat(list));
      wantAt = at + list.length;
      result.hidden = true;
      render();
      var first = grid.querySelector('[data-id="' + list[0].id + '"]');
      if(first){
        first.classList.add('is-new');
        if(first.scrollIntoView) first.scrollIntoView({ block: 'nearest', behavior: U.reducedMotion() ? 'auto' : 'smooth' });
      }
      UI.toast(list.length === 1 ? 'Se insertó: ' + describe(list[0]).toLowerCase() + '.' : 'Se insertaron ' + list.length + ' páginas.');
    }
    function newPage(kind, at, more){
      var p = { id: 'n' + (++seq), kind: kind, src: null, index: -1, rotate: 0, void: false, ratio: neighborRatio(at) };
      return Object.assign(p, more || {});
    }

    async function addPdfs(files, at){
      var pdfs = UI.onlyPdfs(files);
      if(!pdfs.length || busy) return;
      var list = [];
      for(var i = 0; i < pdfs.length; i++){
        try{
          var info = await E.open(pdfs[i]);
          var key = 's' + (++seq);
          extra[key] = { name: pdfs[i].name, size: pdfs[i].size, bytes: info.bytes, pageCount: info.pageCount };
          info.ratios.forEach(function(r, j){
            list.push({ id: key + '-' + j, kind: 'pdf', src: key, index: j, rotate: 0, void: false, ratio: r });
          });
        }catch(err){
          UI.toast(pdfs[i].name + ': ' + (err.message || 'No se pudo leer.'), 'error');
        }
      }
      if(list.length) insertAt(Math.min(at, pages.length), list);
    }

    root.querySelectorAll('[data-org-add]').forEach(function(b){
      b.addEventListener('click', function(){
        if(!doc || busy) return;
        var at = +atSel.value, kind = b.dataset.orgAdd;
        if(kind === 'blank') insertAt(at, [newPage('blank', at)]);
        else if(kind === 'cover') askCover(at);
        else { addFile.value = ''; addFile.click(); }
      });
    });
    addFile.addEventListener('change', function(){
      if(addFile.files.length) addPdfs(Array.from(addFile.files), +atSel.value);
    });

    // portada: título, subtítulo, nombre y fecha
    function today(){
      var m = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'], d = new Date();
      return d.getDate() + ' de ' + m[d.getMonth()] + ' de ' + d.getFullYear();
    }
    var coverAt = 0;
    function askCover(at){
      coverAt = at;
      var f = coverDlg.querySelector('form');
      f.reset();
      coverDlg.querySelector('[name=date]').value = today();
      coverDlg.querySelector('[data-org-cover-error]').textContent = '';
      coverDlg.showModal();
      coverDlg.querySelector('[name=title]').focus();
    }
    if(coverDlg){
      coverDlg.querySelectorAll('[data-org-cover-close]').forEach(function(b){ b.addEventListener('click', function(){ coverDlg.close(); }); });
      coverDlg.querySelector('form').addEventListener('submit', function(e){
        e.preventDefault();
        var get = function(n){ return coverDlg.querySelector('[name=' + n + ']').value.trim(); };
        var c = { title: get('title'), subtitle: get('subtitle'), author: get('author'), date: get('date') };
        if(!c.title){
          coverDlg.querySelector('[data-org-cover-error]').textContent = 'Escribe el título de la portada.';
          coverDlg.querySelector('[name=title]').focus();
          return;
        }
        coverDlg.close();
        insertAt(coverAt, [newPage('cover', coverAt, { cover: c })]);
      });
    }

    // vista previa de la portada, con las mismas proporciones que el PDF
    function coverCanvas(c, ratio){
      var W = THUMB_W * 2, H = Math.round(W / (ratio || 0.7727));
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.setAttribute('aria-hidden', 'true');
      var x = cv.getContext('2d'), L = E.coverLayout(W, H);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      x.textAlign = 'center'; x.textBaseline = 'top';
      function block(text, weight, size, y, color){
        x.font = weight + ' ' + size + 'px Helvetica, Arial, sans-serif'; x.fillStyle = color;
        var words = String(text).split(/\s+/), line = '', lines = [];
        words.forEach(function(w){
          var t = line ? line + ' ' + w : w;
          if(line && x.measureText(t).width > L.width){ lines.push(line); line = w; } else line = t;
        });
        if(line) lines.push(line);
        lines.forEach(function(l, i){ x.fillText(l, W / 2, y + i * size * 1.25); });
        return y + lines.length * size * 1.25;
      }
      var y = block(c.title, '700', L.title, L.titleY, '#1a1c26');
      x.fillStyle = '#d4143a'; x.fillRect((W - L.rule) / 2, y + L.gap, L.rule, 3);
      if(c.subtitle) block(c.subtitle, '400', L.sub, y + L.gap * 2, '#595e6b');
      var by = L.footY;
      if(c.author) by = block(c.author, '700', L.foot, by, '#1a1c26');
      if(c.date) block(c.date, '400', L.foot, by + L.foot * 0.3, '#595e6b');
      return cv;
    }

    function update(){
      var has = !!doc;
      head.hidden = !has; gridHint.hidden = !has; drop.hidden = has;
      var kept = pages.filter(function(p){ return !p.void; });
      var rot = pages.filter(function(p){ return !p.void && p.rotate; }).length;
      var del = pages.length - kept.length;
      F.motion.count(tFinal, kept.length); F.motion.count(tRot, rot); F.motion.count(tDel, del);
      if(has){
        nameEl.textContent = doc.name;
        metaEl.textContent = U.plural(doc.pageCount, 'página', 'páginas') + ' · ' + U.fmtBytes(doc.size);
      }
      var changed = pages.some(function(p, i){ return p.void || p.rotate || p.kind !== 'pdf' || p.src !== 'main' || p.index !== i; });
      atSel.disabled = !has || busy;
      root.querySelectorAll('[data-org-add]').forEach(function(b){ b.disabled = !has || busy; });
      go.disabled = !has || busy || kept.length === 0;
      goLabel.textContent = has && kept.length ? 'Guardar ' + U.plural(kept.length, 'página', 'páginas') : 'Guardar PDF';
      hint.textContent = !has ? 'Primero elige un PDF.' :
        kept.length === 0 ? 'Quitaste todas las páginas; recupera al menos una.' :
        changed ? 'Las páginas quitadas no se incluirán.' : 'Aún no hay cambios.';
    }

    function idx(id){ return pages.findIndex(function(p){ return p.id === id; }); }

    grid.addEventListener('click', function(e){
      var btn = e.target.closest('button[data-act]');
      if(!btn || busy) return;
      var li = btn.closest('.page'), i = idx(li.dataset.id), p = pages[i], act = btn.dataset.act;
      if(act === 'left' && i > 0) U.move(pages, i, i - 1);
      else if(act === 'right' && i < pages.length - 1) U.move(pages, i, i + 1);
      else if(act === 'rotr') p.rotate = (p.rotate + 90) % 360;
      else if(act === 'insert'){
        atSel.value = String(i + 1);
        var ins = root.querySelector('[data-org-insert]');
        ins.classList.remove('is-pointed'); void ins.offsetWidth; ins.classList.add('is-pointed');
        atSel.focus();
        return;
      }
      else if(act === 'void' && !(p.kind === 'pdf' && p.src === 'main')){
        // lo insertado no tiene «original» que recuperar: se elimina
        var next = pages[i + 1] || pages[i - 1];
        pages.splice(i, 1); delete thumbs[p.id];
        result.hidden = true; render();
        var f = next && grid.querySelector('[data-id="' + next.id + '"] button:not(:disabled)');
        if(f) f.focus(); else go.focus();
        return;
      }
      else if(act === 'void'){ p.void = true; justVoided = p.id; }
      else if(act === 'restore') p.void = false;
      result.hidden = true;
      render();
      var focusAct = act === 'void' ? 'restore' : act === 'restore' ? 'void' : act;
      var t = grid.querySelector('[data-id="' + p.id + '"] [data-act="' + focusAct + '"]');
      if(t && !t.disabled) t.focus();
      else { var any = grid.querySelector('[data-id="' + p.id + '"] button:not(:disabled)'); if(any) any.focus(); }
    });

    // arrastrar para reordenar (marca de inserción, se aplica al soltar)
    var dragId = null, dropBefore = null;
    function clearMarks(){ grid.querySelectorAll('.is-drop-before').forEach(function(n){ n.classList.remove('is-drop-before'); }); }
    grid.addEventListener('dragstart', function(e){
      var li = e.target.closest('.page'); if(!li || busy) return;
      dragId = li.dataset.id; li.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
    });
    grid.addEventListener('dragend', function(){
      dragId = null; dropBefore = null; clearMarks();
      grid.querySelectorAll('.is-dragging').forEach(function(n){ n.classList.remove('is-dragging'); });
    });
    function hasFiles(e){ return !dragId && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
    // sobre las páginas, el aviso general de «soltar en cualquier parte» estorba
    function localVeil(on){ var v = document.querySelector('[data-dropall]'); if(v) v.classList.toggle('is-local', on); }
    grid.addEventListener('dragleave', function(e){ if(!grid.contains(e.relatedTarget)){ clearMarks(); localVeil(false); } });
    grid.addEventListener('dragover', function(e){
      var files = hasFiles(e);
      if(!dragId && !files) return;
      if(files && (!doc || busy)) return;
      e.preventDefault();
      if(files){ e.dataTransfer.dropEffect = 'copy'; localVeil(true); }
      var li = e.target.closest('.page'); if(!li) return;
      var r = li.getBoundingClientRect();
      var target = li;
      if(e.clientX > r.left + r.width / 2) target = li.nextElementSibling;
      clearMarks();
      dropBefore = target ? target.dataset.id : null;
      if(target) target.classList.add('is-drop-before');
    });
    grid.addEventListener('drop', function(e){
      if(hasFiles(e)){
        if(!doc || busy) return;
        e.preventDefault(); // sin stopPropagation: el aviso general también debe cerrarse
        var at = dropBefore ? idx(dropBefore) : pages.length;
        dropBefore = null; clearMarks(); localVeil(false);
        addPdfs(Array.from(e.dataTransfer.files), at < 0 ? pages.length : at);
        return;
      }
      if(!dragId) return;
      e.preventDefault(); e.stopPropagation();
      var from = idx(dragId);
      var item = pages.splice(from, 1)[0];
      var to = dropBefore ? idx(dropBefore) : pages.length;
      pages.splice(to < 0 ? pages.length : to, 0, item);
      dragId = null; dropBefore = null;
      result.hidden = true;
      render();
    });

    $('[data-org-rotall]').addEventListener('click', function(){
      if(!doc || busy) return;
      pages.forEach(function(p){ if(!p.void) p.rotate = (p.rotate + 270) % 360; });
      result.hidden = true; render();
    });
    $('[data-org-reset]').addEventListener('click', function(){
      if(!doc || busy) return;
      pages = pages.filter(function(p){ return p.kind === 'pdf' && p.src === 'main'; });
      pages.sort(function(a, b){ return a.index - b.index; });
      pages.forEach(function(p){ p.rotate = 0; p.void = false; });
      result.hidden = true; render();
    });

    go.addEventListener('click', async function(){
      var kept = pages.filter(function(p){ return !p.void; });
      if(!kept.length || busy) return;
      busy = true; UI.setBusy(go, true, 'Guardando…');
      try{
        var sources = { main: doc };
        Object.keys(extra).forEach(function(k){ sources[k] = extra[k]; });
        var out = await E.assemble(sources, kept.map(function(p){
          return { kind: p.kind, src: p.src, index: p.index, rotate: p.rotate, cover: p.cover };
        }));
        var name = U.cleanName(nameInput.value, 'documento-organizado') + '.pdf';
        var blob = U.pdfBlob(out.bytes);
        if(lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = U.saveBlob(blob, name);
        again.href = lastUrl; again.download = name;
        resultMeta.textContent = name + ' · ' + U.plural(out.pages, 'página', 'páginas') + ' · ' + U.fmtBytes(blob.size);
        result.hidden = false;
        UI.toast('Se descargó ' + name + '.');
      }catch(err){
        UI.toast('No se pudo guardar: ' + (err && err.message ? err.message : 'error desconocido') + '.', 'error');
      }finally{
        busy = false; UI.setBusy(go, false); update();
      }
    });

    update();
  }

  F.tools = F.tools || {};
  F.tools.organize = { init: init };
})(window.Fusor);
