/* Recorte con proporción fija sobre una foto: encontrar el objeto en la foto,
   proponer un recorte y moverlo o cambiar su tamaño con ratón, dedo o teclado.
   Lo usan Ampliar documento y Foto para documentos.
   Un recorte es { x, y, w, h } en píxeles de la foto de trabajo (un canvas). */
(function(F){
  "use strict";
  var MIN = 60; // px mínimos de ancho del recorte

  // Recorte centrado que ocupa una fracción de la foto.
  function initial(c, a, frac){
    frac = frac || 0.92;
    var w = c.width * frac, h = w / a;
    if(h > c.height * frac){ h = c.height * frac; w = h * a; }
    return { x: (c.width - w) / 2, y: (c.height - h) / 2, w: w, h: h };
  }

  // Busca lo que se distingue del color del borde (la mesa o la pared).
  // Devuelve una caja sin proporción, o null si no lo encuentra con claridad.
  function detect(c){
    var k = Math.min(1, 320 / Math.max(c.width, c.height));
    var w = Math.max(8, Math.round(c.width * k)), h = Math.max(8, Math.round(c.height * k));
    var small = document.createElement('canvas'); small.width = w; small.height = h;
    var sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(c, 0, 0, w, h);
    var d = sctx.getImageData(0, 0, w, h).data;
    // color promedio de una franja del 4 % alrededor
    var bw = Math.max(1, Math.round(Math.min(w, h) * 0.04)), r = 0, g = 0, b = 0, n = 0, x, y, i;
    for(y = 0; y < h; y++) for(x = 0; x < w; x++){
      if(x >= bw && x < w - bw && y >= bw && y < h - bw) continue;
      i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    r /= n; g /= n; b /= n;
    var rows = new Float32Array(h), cols = new Float32Array(w);
    for(y = 0; y < h; y++) for(x = 0; x < w; x++){
      i = (y * w + x) * 4;
      var dist = Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);
      if(dist > 90){ rows[y]++; cols[x]++; }
    }
    // filas (o columnas) donde hay al menos la mitad de lo que tiene la más ocupada;
    // así funciona aunque el documento ocupe poco de la foto
    function span(arr, len, total){
      var max = 0, j;
      for(j = 0; j < len; j++) if(arr[j] > max) max = arr[j];
      if(max < total * 0.08) return null;
      var lo = -1, hi = -1;
      for(j = 0; j < len; j++) if(arr[j] >= max * 0.5){ if(lo < 0) lo = j; hi = j; }
      return lo < 0 ? null : [lo, hi + 1];
    }
    var ys = span(rows, h, w), xs = span(cols, w, h);
    if(!ys || !xs) return null;
    var box = { x: xs[0] / k, y: ys[0] / k, w: (xs[1] - xs[0]) / k, h: (ys[1] - ys[0]) / k };
    var area = (box.w * box.h) / (c.width * c.height);
    return area < 0.08 || area > 0.95 ? null : box;
  }

  // Recorte con proporción a alrededor de una caja (se amplía el lado que falte).
  function around(c, box, a){
    var cw = box.w * 1.03, ch = box.h * 1.03;
    if(cw / ch > a) ch = cw / a; else cw = ch * a;
    if(cw > c.width){ cw = c.width; ch = cw / a; }
    if(ch > c.height){ ch = c.height; cw = ch * a; }
    var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    return {
      x: Math.max(0, Math.min(cx - cw / 2, c.width - cw)),
      y: Math.max(0, Math.min(cy - ch / 2, c.height - ch)),
      w: cw, h: ch
    };
  }

  // Ajusta un recorte a la proporción a sin salirse de la foto (lo modifica).
  function fit(crop, c, a){
    var cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    var w = Math.min(crop.w, c.width), h = w / a;
    if(h > c.height){ h = c.height; w = h * a; }
    crop.w = w; crop.h = h;
    crop.x = Math.max(0, Math.min(cx - w / 2, c.width - w));
    crop.y = Math.max(0, Math.min(cy - h / 2, c.height - h));
    return crop;
  }

  // Pone la foto en el escenario (si cambió) y el recuadro en su sitio.
  function paint(stage, work, crop){
    var old = stage.querySelector('canvas');
    if(old && old !== work) old.remove();
    if(!stage.contains(work)){ work.setAttribute('aria-hidden', 'true'); stage.insertBefore(work, stage.firstChild); }
    stage.style.setProperty('--ratio', work.width / work.height);
    place(stage.querySelector('.crop__box'), work, crop);
  }

  function place(box, work, crop){
    var W = work.width, H = work.height;
    box.style.setProperty('--x', crop.x / W); box.style.setProperty('--y', crop.y / H);
    box.style.setProperty('--w', crop.w / W); box.style.setProperty('--h', crop.h / H);
  }

  // Mover el recuadro o cambiar su tamaño desde una esquina (proporción fija).
  // get() devuelve { work, crop } actuales; aspect() la proporción; done() se llama al soltar.
  function attach(stage, get, aspect, done){
    var box = stage.querySelector('.crop__box');
    box.addEventListener('pointerdown', function(e){
      var st = get();
      if(!st.work || e.button > 0) return;
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      var handle = e.target.dataset.h || null;
      var rect = stage.getBoundingClientRect();
      var k = st.work.width / rect.width, c0 = Object.assign({}, st.crop), sx = e.clientX, sy = e.clientY, a = aspect();
      function move(ev){
        var dx = (ev.clientX - sx) * k, dy = (ev.clientY - sy) * k, c = st.crop, W = st.work.width, H = st.work.height;
        if(!handle){
          c.x = Math.max(0, Math.min(c0.x + dx, W - c.w));
          c.y = Math.max(0, Math.min(c0.y + dy, H - c.h));
        }else{
          var east = /e/.test(handle), south = /s/.test(handle);
          var ax = east ? c0.x : c0.x + c0.w, ay = south ? c0.y : c0.y + c0.h; // esquina fija
          var w = c0.w + (east ? dx : -dx), wh = (c0.h + (south ? dy : -dy)) * a;
          w = Math.max(w, wh, MIN);
          w = Math.min(w, east ? W - ax : ax, (south ? H - ay : ay) * a);
          var h = w / a;
          c.w = w; c.h = h;
          c.x = east ? ax : ax - w;
          c.y = south ? ay : ay - h;
        }
        place(box, st.work, c);
      }
      function up(){
        box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up);
        done();
      }
      box.addEventListener('pointermove', move); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    });
    // teclado: flechas mueven, + y - cambian el tamaño
    box.addEventListener('keydown', function(e){
      var st = get();
      if(!st.work) return;
      var c = st.crop, a = aspect(), step = (e.shiftKey ? 0.05 : 0.01) * st.work.width, ok = true;
      if(e.key === 'ArrowLeft') c.x -= step; else if(e.key === 'ArrowRight') c.x += step;
      else if(e.key === 'ArrowUp') c.y -= step; else if(e.key === 'ArrowDown') c.y += step;
      else if(e.key === '+' || e.key === '='){ c.x -= step / 2; c.y -= step / 2 / a; c.w += step; c.h = c.w / a; }
      else if(e.key === '-'){ c.x += step / 2; c.y += step / 2 / a; c.w = Math.max(MIN, c.w - step); c.h = c.w / a; }
      else ok = false;
      if(!ok) return;
      e.preventDefault();
      fit(c, st.work, a); place(box, st.work, c); done();
    });
  }

  // ---------- hojas: las cuatro esquinas y la hoja enderezada ----------
  // Esquinas del documento (la mancha más grande distinta del fondo): arriba-izq.,
  // arriba-der., abajo-der., abajo-izq., en px de la imagen. null si no hay hoja clara.
  function quad(c){
    var k = Math.min(1, 400 / Math.max(c.width, c.height));
    var w = Math.max(8, Math.round(c.width * k)), h = Math.max(8, Math.round(c.height * k));
    var small = document.createElement('canvas'); small.width = w; small.height = h;
    var sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(c, 0, 0, w, h);
    var d = sctx.getImageData(0, 0, w, h).data;
    var bw = Math.max(1, Math.round(Math.min(w, h) * 0.04)), r = 0, g = 0, b = 0, n = 0, x, y, i;
    for(y = 0; y < h; y++) for(x = 0; x < w; x++){
      if(x >= bw && x < w - bw && y >= bw && y < h - bw) continue;
      i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    r /= n; g /= n; b /= n;
    var mask = new Uint8Array(w * h);
    for(i = 0; i < w * h; i++){
      var o = i * 4;
      if(Math.abs(d[o] - r) + Math.abs(d[o + 1] - g) + Math.abs(d[o + 2] - b) > 90) mask[i] = 1;
    }
    // la mancha unida más grande (la hoja con su texto adentro)
    var label = new Int32Array(w * h), stack = new Int32Array(w * h), best = 0, bestId = 0, id = 0;
    for(i = 0; i < w * h; i++){
      if(!mask[i] || label[i]) continue;
      id++; var top = 0, area = 0; stack[top++] = i; label[i] = id;
      while(top){
        var p = stack[--top], px = p % w; area++;
        if(px > 0 && mask[p - 1] && !label[p - 1]){ label[p - 1] = id; stack[top++] = p - 1; }
        if(px < w - 1 && mask[p + 1] && !label[p + 1]){ label[p + 1] = id; stack[top++] = p + 1; }
        if(p >= w && mask[p - w] && !label[p - w]){ label[p - w] = id; stack[top++] = p - w; }
        if(p < w * (h - 1) && mask[p + w] && !label[p + w]){ label[p + w] = id; stack[top++] = p + w; }
      }
      if(area > best){ best = area; bestId = id; }
    }
    if(best < w * h * 0.08 || best > w * h * 0.97) return null;
    // las esquinas son los puntos más extremos en diagonal
    var tl = null, tr = null, br = null, bl = null, smin = 1e9, smax = -1e9, dmin = 1e9, dmax = -1e9;
    for(y = 0; y < h; y++) for(x = 0; x < w; x++){
      if(label[y * w + x] !== bestId) continue;
      var sum = x + y, dif = x - y;
      if(sum < smin){ smin = sum; tl = [x, y]; }
      if(sum > smax){ smax = sum; br = [x, y]; }
      if(dif > dmax){ dmax = dif; tr = [x, y]; }
      if(dif < dmin){ dmin = dif; bl = [x, y]; }
    }
    var pts = [tl, tr, br, bl].map(function(q){ return [(q[0] + 0.5) / k, (q[1] + 0.5) / k]; });
    // si la forma no se parece a un cuadrilátero lleno, no se arriesga
    var A = Math.abs(polyArea(pts)) * k * k;
    return A > 0 && best / A > 0.85 ? pts : null;
  }

  function polyArea(p){
    var a = 0;
    for(var i = 0; i < p.length; i++){ var j = (i + 1) % p.length; a += p[i][0] * p[j][1] - p[j][0] * p[i][1]; }
    return a / 2;
  }

  // Homografía que lleva (u, v) del rectángulo de salida a (x, y) de la foto.
  function homography(src, dst){
    var A = [], B = [];
    for(var i = 0; i < 4; i++){
      var u = dst[i][0], v = dst[i][1], x = src[i][0], y = src[i][1];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); B.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); B.push(y);
    }
    for(var c = 0; c < 8; c++){ // Gauss con pivote parcial
      var m = c;
      for(var r = c + 1; r < 8; r++) if(Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      var t = A[c]; A[c] = A[m]; A[m] = t; t = B[c]; B[c] = B[m]; B[m] = t;
      for(r = c + 1; r < 8; r++){
        var f = A[r][c] / A[c][c];
        for(var j = c; j < 8; j++) A[r][j] -= f * A[c][j];
        B[r] -= f * B[c];
      }
    }
    var h = new Array(8);
    for(c = 7; c >= 0; c--){
      var s = B[c];
      for(j = c + 1; j < 8; j++) s -= A[c][j] * h[j];
      h[c] = s / A[c][c];
    }
    return h;
  }

  function dist(a, b){ return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  // La hoja enderezada (como escaneada de frente), con lado mayor de máximo maxSide px.
  function warp(c, q, maxSide){
    var W = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, H = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
    var s = Math.min(1.5, (maxSide || 2200) / Math.max(W, H));
    var ow = Math.max(1, Math.round(W * s)), oh = Math.max(1, Math.round(H * s));
    var hm = homography(q, [[0, 0], [ow, 0], [ow, oh], [0, oh]]);
    var sw = c.width, sh = c.height;
    var src = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
    var out = document.createElement('canvas'); out.width = ow; out.height = oh;
    var octx = out.getContext('2d'), img = octx.createImageData(ow, oh), o = img.data;
    for(var v = 0; v < oh; v++){
      for(var u = 0; u < ow; u++){
        var den = hm[6] * u + hm[7] * v + 1;
        var x = (hm[0] * u + hm[1] * v + hm[2]) / den, y = (hm[3] * u + hm[4] * v + hm[5]) / den;
        var x0 = Math.max(0, Math.min(sw - 2, x | 0)), y0 = Math.max(0, Math.min(sh - 2, y | 0));
        var fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
        var i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, oi = (v * ow + u) * 4;
        for(var ch = 0; ch < 3; ch++){
          var top = src[i00 + ch] + (src[i10 + ch] - src[i00 + ch]) * fx;
          var bot = src[i01 + ch] + (src[i11 + ch] - src[i01 + ch]) * fx;
          o[oi + ch] = top + (bot - top) * fy;
        }
        o[oi + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    return out;
  }

  F.cropper = { initial: initial, detect: detect, around: around, fit: fit, paint: paint, place: place, attach: attach, quad: quad, warp: warp };
})(window.Fusor);
