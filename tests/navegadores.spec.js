// Navegadores anteriores a 2024 (por ejemplo Chrome 109, el último en Windows 7/8.1)
// no tienen Promise.withResolvers. pdf.js usa la versión «legacy», que lo suple.
const { test, expect } = require('@playwright/test');
const { abrir, pdf, archivo } = require('./ayudas');

test('las páginas se dibujan en un navegador sin funciones recientes', async ({ page }) => {
  await page.addInitScript(() => { delete Promise.withResolvers; delete Array.prototype.findLast; });
  const errores = await abrir(page, 'firmar');
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('c.pdf', 'application/pdf', await pdf({ paginas: 1 })));
  await expect(page.locator('.sign-page__sheet canvas')).toHaveCount(1, { timeout: 20000 });
  expect(errores).toEqual([]);
});

test('si la vista previa no se puede dibujar, la página lo dice', async ({ page }) => {
  // sin pdf.js (archivo faltante o bloqueado)
  await page.route('**/pdf.min.js', r => r.fulfill({ status: 404, body: '' }));
  await abrir(page, 'firmar');
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('c.pdf', 'application/pdf', await pdf({ paginas: 1 })));
  await expect(page.locator('.sign-page__sheet[data-preview="none"]')).toHaveCount(1, { timeout: 20000 });
  await expect(page.locator('.sign-page__sheet[data-preview="none"] .sheet-note')).toBeVisible();
});

test('con doble clic (file://) las páginas también se dibujan', async ({ page }) => {
  const path = require('path');
  const raiz = process.env.FUSOR_RAIZ || path.resolve(__dirname, '..');
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto('file://' + path.join(raiz, 'index.html') + '#firmar');
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('c.pdf', 'application/pdf', await pdf({ paginas: 2 })));
  await expect(page.locator('.sign-page__sheet canvas')).toHaveCount(1, { timeout: 20000 });
  // las demás páginas se dibujan al llegar a ellas
  await page.locator('.sign-page__sheet').nth(1).scrollIntoViewIfNeeded();
  await expect(page.locator('.sign-page__sheet canvas')).toHaveCount(2, { timeout: 20000 });
  expect(errores).toEqual([]);
});

test('con internet lento la página responde antes de que lleguen las librerías de PDF', async ({ page }) => {
  // pdf-lib tarda 3 s: las pestañas ya funcionan y un archivo elegido antes espera a que llegue
  await page.route('**/pdf-lib.min.js', async r => { await new Promise(t => setTimeout(t, 3000)); await r.continue(); });
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto('/#unir', { waitUntil: 'domcontentloaded' }); // sin esperar a las librerías
  await expect(page.locator('#tool-merge')).toBeVisible();
  expect(await page.evaluate(() => !!window.PDFLib)).toBe(false);
  await page.click('.tab[data-hash="firmar"]');
  await expect(page.locator('#tool-sign')).toBeVisible();
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('c.pdf', 'application/pdf', await pdf({ paginas: 2 })));
  await expect(page.locator('.sign-page')).toHaveCount(2, { timeout: 20000 });
  await expect(page.locator('.fatal')).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('si pdf-lib no carga, la página lo dice', async ({ page }) => {
  await page.route('**/pdf-lib.min.js', r => r.fulfill({ status: 404, body: '' }));
  await page.goto('/#unir');
  await expect(page.locator('.fatal')).toContainText('pdf-lib');
});
