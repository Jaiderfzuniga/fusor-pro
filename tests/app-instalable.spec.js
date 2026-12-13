// FUNSOR PRO instalable y sin internet: manifiesto, íconos y service worker (sw.js).
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { abrir, pdf, archivo } = require('./ayudas');
const raiz = path.resolve(__dirname, '..');

function archivosDelSw(){
  const src = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  return [...src.match(/var FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
}

test('el service worker guarda todo lo que la página usa', async () => {
  const lista = archivosDelSw();
  // todo lo de la lista existe
  for(const f of lista) if(f !== './') expect(fs.existsSync(path.join(raiz, f)), f).toBe(true);
  // y está todo lo que la página carga: scripts, estilos, tipografías, librerías e íconos
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  const enHtml = [...html.matchAll(/(?:src|href)="((?:css|js|icons)\/[^"]+)"/g)].map(m => m[1]);
  const enDisco = [];
  (function recorrer(dir){
    for(const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })){
      const rel = dir + '/' + e.name;
      if(e.isDirectory()) recorrer(rel);
      else if(/\.(js|css|woff2|png)$/.test(e.name)) enDisco.push(rel);
    }
  })('css'); ['js', 'fonts', 'icons'].forEach(d => (function recorrer(dir){
    for(const e of fs.readdirSync(path.join(raiz, dir), { withFileTypes: true })){
      const rel = dir + '/' + e.name;
      if(e.isDirectory()) recorrer(rel);
      else if(/\.(js|css|woff2|png)$/.test(e.name)) enDisco.push(rel);
    }
  })(d));
  for(const f of new Set([...enHtml, ...enDisco, 'index.html', 'manifest.webmanifest'])) expect(lista, f + ' falta en sw.js').toContain(f);
});

test('el manifiesto permite instalarla', async ({ page }) => {
  await abrir(page, 'unir');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const m = await (await page.request.get(href)).json();
  expect(m.short_name).toBe('FUNSOR PRO');
  expect(m.display).toBe('standalone');
  for(const i of m.icons) expect((await page.request.get(i.src)).status(), i.src).toBe(200);
  expect(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable')).toBe(true);
});

test('sin internet la página abre y las herramientas funcionan', async ({ page, context }) => {
  const errores = await abrir(page, 'firmar');
  await page.evaluate(() => navigator.serviceWorker.ready);     // guardó todo
  await page.waitForFunction(() => !!navigator.serviceWorker.controller); // y ya atiende esta página

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#tool-sign')).toBeVisible();
  // pdf-lib y pdf.js salen de lo guardado: el PDF se abre y sus páginas se dibujan
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('c.pdf', 'application/pdf', await pdf({ paginas: 1 })));
  await expect(page.locator('.sign-page__sheet canvas')).toHaveCount(1, { timeout: 20000 });
  // otra herramienta, sin internet
  await page.click('.tab[data-hash="dividir"]');
  await expect(page.locator('#tool-split')).toBeVisible();
  await context.setOffline(false);
  expect(errores.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e))).toEqual([]);
});
