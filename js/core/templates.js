/* Plantillas para llenar y firmar: cuenta de cobro, carta de autorización y paz
   y salvo. Se llenan en un formulario corto, se arma el PDF en el navegador y
   Firmar lo abre con la firma lista para ponerse sobre su línea. */
(function(F){
  "use strict";
  var U = F.util;

  // ---------- números en letras (pesos colombianos) ----------
  var UNI = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
    'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte',
    'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  var DEC = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  var CEN = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

  function upTo999(n){
    if(n === 0) return '';
    if(n === 100) return 'cien';
    var c = Math.floor(n / 100), r = n % 100, out = CEN[c];
    if(r){
      var t = r < 30 ? UNI[r] : DEC[Math.floor(r / 10)] + (r % 10 ? ' y ' + UNI[r % 10] : '');
      out = out ? out + ' ' + t : t;
    }
    return out;
  }

  // 1250000 → «un millón doscientos cincuenta mil»
  function words(n){
    n = Math.floor(Math.abs(n));
    if(n === 0) return 'cero';
    var parts = [], mill = Math.floor(n / 1e6), rest = n % 1e6;
    if(mill){
      var billones = Math.floor(mill / 1e6), m = mill % 1e6;
      if(billones) parts.push(billones === 1 ? 'un billón' : words(billones) + ' billones');
      if(m) parts.push(m === 1 ? 'un millón' : words(m) + ' millones');
    }
    var miles = Math.floor(rest / 1000), u = rest % 1000;
    if(miles) parts.push(miles === 1 ? 'mil' : upTo999(miles) + ' mil');
    if(u) parts.push(upTo999(u));
    return parts.join(' ');
  }

  // «un millón de pesos», «mil doscientos pesos»: «de» solo tras millones redondos
  function pesos(n){
    var w = words(n), exact = n >= 1e6 && n % 1e6 === 0;
    return w + (exact ? ' de' : '') + ' pesos';
  }

  function money(n){ return '$' + Math.round(n).toLocaleString('es-CO'); }

  var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function longDate(iso){
    var p = String(iso || '').split('-').map(Number);
    if(p.length !== 3 || !p[0]) return '';
    return p[2] + ' de ' + MONTHS[p[1] - 1] + ' de ' + p[0];
  }
  function today(){
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // ---------- las plantillas ----------
  // Campos: { id, label, type?, req?, hint?, opts?, wide? }. build(v) devuelve los bloques del documento.
  var TEMPLATES = {
    cobro: {
      name: 'Cuenta de cobro',
      desc: 'Para cobrar un servicio prestado (contratistas, independientes).',
      file: 'cuenta-de-cobro',
      fields: [
        { id: 'ciudad', label: 'Ciudad', req: true, hint: 'Pasto' },
        { id: 'fecha', label: 'Fecha', type: 'date', req: true },
        { id: 'numero', label: 'Número de la cuenta', hint: '001' },
        { id: 'empresa', label: 'Empresa o persona que paga', req: true, wide: true, hint: 'Nombre de la empresa' },
        { id: 'nit', label: 'NIT o C.C. de quien paga', hint: '900.123.456-7' },
        { id: 'nombre', label: 'Tu nombre completo', req: true, wide: true },
        { id: 'cc', label: 'Tu cédula', req: true, hint: '1.085.000.000' },
        { id: 'valor', label: 'Valor en pesos', type: 'money', req: true, hint: '1.250.000' },
        { id: 'concepto', label: 'Por concepto de', type: 'area', req: true, wide: true, hint: 'Prestación de servicios profesionales de…, correspondiente al mes de…' },
        { id: 'banco', label: 'Banco (opcional)', hint: 'Bancolombia' },
        { id: 'tipo', label: 'Tipo de cuenta', type: 'select', opts: ['Ahorros', 'Corriente'] },
        { id: 'cuenta', label: 'Número de cuenta (opcional)' },
        { id: 'contacto', label: 'Teléfono o correo (opcional)', wide: true },
        { id: 'iva', label: 'Agregar «No soy responsable de IVA»', type: 'check', wide: true }
      ],
      build: function(v){
        var b = [
          { t: 'CUENTA DE COBRO' + (v.numero ? ' No. ' + v.numero : ''), style: 'title' },
          { t: v.ciudad + ', ' + longDate(v.fecha), gap: 18 },
          { t: v.empresa.toUpperCase(), style: 'bold', gap: 26 },
          v.nit ? { t: 'NIT / C.C. ' + v.nit } : null,
          { t: 'DEBE A:', style: 'bold', gap: 22 },
          { t: v.nombre.toUpperCase(), style: 'bold', gap: 10 },
          { t: 'C.C. ' + v.cc },
          { t: 'LA SUMA DE: ' + money(v.valor) + ' (' + pesos(v.valor).toUpperCase() + ' M/CTE)', style: 'bold', gap: 22 },
          { t: 'POR CONCEPTO DE: ' + v.concepto, gap: 16 }
        ];
        if(v.banco || v.cuenta) b.push({ t: 'Favor consignar en la cuenta de ' + (v.tipo || 'ahorros').toLowerCase() + (v.cuenta ? ' No. ' + v.cuenta : '') + (v.banco ? ' de ' + v.banco : '') + ', a nombre de ' + v.nombre + '.', gap: 16 });
        if(v.iva) b.push({ t: 'Declaro que no soy responsable del impuesto sobre las ventas (IVA).', gap: 12 });
        b.push({ t: 'Atentamente,', gap: 28 });
        b.push({ sign: [v.nombre.toUpperCase(), 'C.C. ' + v.cc].concat(v.contacto ? [v.contacto] : []) });
        return b;
      }
    },
    autorizacion: {
      name: 'Carta de autorización',
      desc: 'Para que otra persona haga un trámite o reclame algo en tu nombre.',
      file: 'carta-de-autorizacion',
      fields: [
        { id: 'ciudad', label: 'Ciudad', req: true, hint: 'Pasto' },
        { id: 'fecha', label: 'Fecha', type: 'date', req: true },
        { id: 'entidad', label: 'Dirigida a', req: true, wide: true, hint: 'Nombre de la entidad o empresa' },
        { id: 'nombre', label: 'Tu nombre completo', req: true, wide: true },
        { id: 'cc', label: 'Tu cédula', req: true },
        { id: 'expedida', label: 'Expedida en (opcional)', hint: 'Pasto' },
        { id: 'autorizado', label: 'Nombre de quien autorizas', req: true, wide: true },
        { id: 'cc2', label: 'Su cédula', req: true },
        { id: 'tramite', label: 'Para que pueda…', type: 'area', req: true, wide: true, hint: 'reclamar mi certificado de notas del semestre 2026-2.' }
      ],
      build: function(v){
        var tramite = v.tramite.replace(/\.$/, '');
        return [
          { t: v.ciudad + ', ' + longDate(v.fecha) },
          { t: 'Señores', gap: 30 },
          { t: v.entidad, style: 'bold' },
          { t: 'Ciudad' },
          { t: 'Asunto: Autorización', style: 'bold', gap: 26 },
          { t: 'Yo, ' + v.nombre + ', identificado(a) con cédula de ciudadanía No. ' + v.cc + (v.expedida ? ' de ' + v.expedida : '') +
              ', autorizo a ' + v.autorizado + ', identificado(a) con cédula de ciudadanía No. ' + v.cc2 + ', para que en mi nombre pueda ' + tramite + '.', gap: 22 },
          { t: 'Agradezco la atención prestada.', gap: 16 },
          { t: 'Cordialmente,', gap: 28 },
          { sign: [v.nombre.toUpperCase(), 'C.C. ' + v.cc] }
        ];
      }
    },
    pazysalvo: {
      name: 'Paz y salvo',
      desc: 'Para certificar que alguien no tiene deudas pendientes contigo o tu empresa.',
      file: 'paz-y-salvo',
      fields: [
        { id: 'entidad', label: 'Empresa o persona que certifica', req: true, wide: true },
        { id: 'nit', label: 'NIT (opcional)' },
        { id: 'ciudad', label: 'Ciudad', req: true, hint: 'Pasto' },
        { id: 'nombre', label: 'Nombre de quien queda a paz y salvo', req: true, wide: true },
        { id: 'cc', label: 'Su cédula o NIT', req: true },
        { id: 'fecha', label: 'Fecha', type: 'date', req: true },
        { id: 'concepto', label: 'Por concepto de', type: 'area', req: true, wide: true, hint: 'arriendo del local ubicado en…, hasta el mes de diciembre de 2026' },
        { id: 'firmante', label: 'Quien firma', req: true, wide: true },
        { id: 'cargo', label: 'Cargo (opcional)', hint: 'Administrador' }
      ],
      build: function(v){
        return [
          { t: 'PAZ Y SALVO', style: 'title' },
          { t: v.entidad.toUpperCase(), style: 'bold', align: 'center', gap: 22 },
          v.nit ? { t: 'NIT ' + v.nit, align: 'center' } : null,
          { t: 'HACE CONSTAR QUE:', style: 'bold', align: 'center', gap: 26 },
          { t: v.nombre + ', identificado(a) con C.C./NIT No. ' + v.cc + ', se encuentra a PAZ Y SALVO por concepto de ' + v.concepto.replace(/\.$/, '') + '.', gap: 22 },
          { t: 'Se expide en ' + v.ciudad + ', el ' + longDate(v.fecha) + '.', gap: 16 },
          { t: 'Atentamente,', gap: 28 },
          { sign: [v.firmante.toUpperCase()].concat(v.cargo ? [v.cargo] : []) }
        ];
      }
    }
  };

  // ---------- el PDF ----------
  // Hoja carta con márgenes de 2,5 cm. Devuelve los bytes y dónde va la firma.
  async function render(blocks){
    var pdf = await PDFLib.PDFDocument.create();
    var reg = await pdf.embedFont(PDFLib.StandardFonts.Helvetica), bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var W = 612, H = 792, M = 72, page = pdf.addPage([W, H]), y = H - M, ink = PDFLib.rgb(0.1, 0.11, 0.15), sig = null;
    function wrap(text, font, size, width){
      var lines = [], line = '';
      String(text).split(/\s+/).forEach(function(word){
        var test = line ? line + ' ' + word : word;
        if(font.widthOfTextAtSize(test, size) > width && line){ lines.push(line); line = word; }
        else line = test;
      });
      if(line) lines.push(line);
      return lines;
    }
    function space(n){ if(y - n < M){ page = pdf.addPage([W, H]); y = H - M; } }
    blocks.filter(Boolean).forEach(function(b){
      if(b.sign){
        // espacio para la firma, la línea y los datos debajo
        y -= 70; space(20 + b.sign.length * 15);
        page.drawLine({ start: { x: M, y: y }, end: { x: M + 220, y: y }, thickness: 0.8, color: ink });
        sig = { page: pdf.getPageCount() - 1, cx: (M + 110) / W, cy: 1 - (y + 26) / H };
        y -= 15;
        b.sign.forEach(function(t, i){ page.drawText(t, { x: M, y: y - i * 15, size: 11, font: i ? reg : bold, color: ink }); });
        y -= b.sign.length * 15;
        return;
      }
      var size = b.style === 'title' ? 16 : 11.5, font = b.style === 'title' || b.style === 'bold' ? bold : reg, lead = size * 1.45;
      y -= b.gap || 6;
      wrap(b.t, font, size, W - M * 2).forEach(function(line){
        space(lead);
        var w = font.widthOfTextAtSize(line, size);
        var x = b.style === 'title' || b.align === 'center' ? (W - w) / 2 : M;
        page.drawText(line, { x: x, y: y - size, size: size, font: font, color: ink });
        y -= lead;
      });
      if(b.style === 'title') y -= 10;
    });
    pdf.setTitle(blocks.filter(Boolean)[0].t || 'Documento');
    pdf.setCreator('FUNSOR PRO');
    return { bytes: await pdf.save(), sig: sig };
  }

  // ---------- diálogo ----------
  var dlg, onDone = null, current = 'cobro';
  function $(s){ return dlg.querySelector(s); }

  function setup(){
    if(dlg) return;
    dlg = document.querySelector('[data-tpl]');
    if(!dlg) return;
    dlg.querySelectorAll('input[name=tplKind]').forEach(function(r){
      r.addEventListener('change', function(){ current = r.value; paintFields(); });
    });
    dlg.querySelectorAll('[data-tpl-close]').forEach(function(b){ b.addEventListener('click', close); });
    dlg.addEventListener('cancel', function(e){ e.preventDefault(); close(); });
    $('[data-tpl-form]').addEventListener('submit', function(e){ e.preventDefault(); create(); });
  }

  function paintFields(){
    var t = TEMPLATES[current], box = $('[data-tpl-fields]');
    $('[data-tpl-desc]').textContent = t.desc;
    box.innerHTML = '';
    t.fields.forEach(function(f){
      var id = 'tpl-' + current + '-' + f.id, row = document.createElement('div');
      row.className = 'field' + (f.wide || f.type === 'area' || f.type === 'check' ? ' tpl__wide' : '');
      var label = U.escapeHtml(f.label) + (f.req ? ' <span class="tpl__req" aria-hidden="true">*</span>' : '');
      if(f.type === 'check'){
        row.innerHTML = '<label class="check"><input type="checkbox" id="' + id + '" data-f="' + f.id + '"><span>' + U.escapeHtml(f.label) + '</span></label>';
      }else if(f.type === 'select'){
        row.innerHTML = '<label class="field__label" for="' + id + '">' + label + '</label><div class="field__control"><select id="' + id + '" data-f="' + f.id + '">' +
          f.opts.map(function(o){ return '<option>' + U.escapeHtml(o) + '</option>'; }).join('') + '</select></div>';
      }else if(f.type === 'area'){
        row.innerHTML = '<label class="field__label" for="' + id + '">' + label + '</label><div class="field__control"><textarea id="' + id + '" data-f="' + f.id + '" rows="2"' +
          (f.req ? ' required' : '') + ' placeholder="' + U.escapeHtml(f.hint || '') + '"></textarea></div>';
      }else{
        var type = f.type === 'date' ? 'date' : 'text';
        row.innerHTML = '<label class="field__label" for="' + id + '">' + label + '</label><div class="field__control"><input id="' + id + '" data-f="' + f.id + '" type="' + type + '"' +
          (f.type === 'money' ? ' inputmode="numeric"' : '') + (f.req ? ' required' : '') + ' autocomplete="off" placeholder="' + U.escapeHtml(f.hint || '') + '"></div>';
        if(f.type === 'date') row.querySelector('input').value = today();
      }
      box.appendChild(row);
    });
    $('[data-tpl-error]').textContent = '';
  }

  function values(){
    var v = {};
    dlg.querySelectorAll('[data-f]').forEach(function(el){
      v[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value.trim();
    });
    if('valor' in v) v.valor = +String(v.valor).replace(/[^\d]/g, '') || 0;
    return v;
  }

  async function create(){
    var t = TEMPLATES[current], v = values(), err = $('[data-tpl-error]');
    var missing = t.fields.filter(function(f){ return f.req && !v[f.id]; });
    if(missing.length){
      err.textContent = 'Falta: ' + missing.map(function(f){ return f.label.toLowerCase(); }).join(', ') + '.';
      var first = dlg.querySelector('[data-f="' + missing[0].id + '"]'); if(first) first.focus();
      return;
    }
    if('valor' in v && v.valor > 1e15){ err.textContent = 'El valor es demasiado grande.'; return; }
    var btn = $('[data-tpl-go]');
    btn.disabled = true;
    try{
      await F.libs.ready();
      var out = await render(t.build(v));
      var file = new File([out.bytes], t.file + '.pdf', { type: 'application/pdf' });
      var cb = onDone;
      close();
      if(cb) cb({ file: file, sig: out.sig });
    }catch(e){
      err.textContent = 'No se pudo crear el documento: ' + (e && e.message ? e.message : 'error desconocido') + '.';
    }finally{ btn.disabled = false; }
  }

  function open(done){
    setup();
    if(!dlg) return;
    onDone = done || null;
    paintFields();
    if(typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    var first = dlg.querySelector('[data-f]'); if(first) first.focus();
  }

  function close(){
    if(!dlg) return;
    if(dlg.open && typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
    onDone = null;
  }

  F.templates = { open: open, words: words, pesos: pesos, render: render, TEMPLATES: TEMPLATES };
})(window.Fusor);
