// Imágenes a PDF: escanear varias hojas seguidas con la cámara (simulada: una
// hoja carta con renglones sobre una mesa oscura).
const { test, expect } = require('@playwright/test');
const { abrir, descargar, leerPdf, videoDeHoja } = require('./ayudas');

test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + videoDeHoja()] }
});

test('escanear varias hojas con la cámara y descargarlas en un PDF', async ({ page }) => {
  const errores = await abrir(page, 'imagenes');
  await page.click('#tool-images .drop__camera--scan');
  const escaner = page.locator('[data-scanner]');
  await expect(escaner).toBeVisible();
  await expect(page.locator('[data-scan-title]')).toHaveText('Escanear hojas');
  await expect(page.locator('[data-scan-done]')).toBeVisible();

  // la primera hoja se toma sola; la misma hoja quieta no se vuelve a tomar
  const hojas = page.locator('#tool-images .page');
  await expect(hojas).toHaveCount(1, { timeout: 15000 });
  await expect(page.locator('[data-scan-done]')).toHaveText('Listo · 1 hoja');
  await page.waitForTimeout(2500);
  await expect(hojas).toHaveCount(1);
  await expect(page.locator('[data-scan-status]')).toContainText('Pon la siguiente hoja');

  // la segunda, con el botón
  await page.click('[data-scan-shot]');
  await expect(hojas).toHaveCount(2, { timeout: 10000 });
  await page.click('[data-scan-done]');
  await expect(escaner).toBeHidden();
  await expect(page.locator('.toast')).toContainText('2 hojas escaneadas');
  expect(await page.evaluate(() => document.querySelector('[data-scanner] video').srcObject)).toBeNull();

  // cada hoja quedó recortada y derecha: con la proporción de la hoja, no de la foto (4:3)
  const prop = await hojas.first().locator('img').evaluate(async img => { await img.decode(); return img.naturalWidth / img.naturalHeight; });
  expect(prop).toBeGreaterThan(0.72); expect(prop).toBeLessThan(0.82);
  await expect(page.locator('#imgName')).toHaveValue('documento-escaneado');

  const { bytes } = await descargar(page, '[data-img-go]');
  expect((await leerPdf(bytes)).getPageCount()).toBe(2);
  expect(errores).toEqual([]);
});
