// Archivos pegados (Ctrl+V) o soltados en cualquier parte, y el modo de letra grande.
const { test, expect } = require('@playwright/test');
const { abrir, pdf, imagen } = require('./ayudas');

// Pega o suelta archivos en la página como lo haría el navegador.
async function enviar(page, tipo, archivos){
  await page.evaluate(({ tipo, archivos }) => {
    const dt = new DataTransfer();
    archivos.forEach(a => dt.items.add(new File([new Uint8Array(a.bytes)], a.nombre, { type: a.mime })));
    if(tipo === 'paste') document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    else document.querySelector('.work__head').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, { tipo, archivos: archivos.map(a => ({ nombre: a.nombre, mime: a.mime, bytes: Array.from(a.bytes) })) });
}

test('pegar una captura en Imágenes a PDF la agrega a la lista', async ({ page }) => {
  const errores = await abrir(page, 'imagenes');
  const png = await imagen(page, { ancho: 400, alto: 300, tipo: 'image/png' });
  await enviar(page, 'paste', [{ nombre: 'image.png', mime: 'image/png', bytes: png }]);
  await expect(page.locator('#tool-images .page')).toHaveCount(1);
  await expect(page.locator('.toast')).toContainText(/Se pegó «captura-\d{8}-\d{6}\.png»/);
  expect(errores).toEqual([]);
});

test('pegar un PDF en Unir lo agrega directo; en otra herramienta pregunta qué hacer', async ({ page }) => {
  const errores = await abrir(page, 'unir');
  const doc = await pdf({ paginas: 2 });
  await enviar(page, 'paste', [{ nombre: 'contrato.pdf', mime: 'application/pdf', bytes: doc }]);
  await expect(page.locator('#tool-merge .file')).toHaveCount(1);

  // en Foto 3×4 un PDF no sirve: se ofrecen las herramientas que sí, la sugerida primero
  await page.click('.tab[data-hash="foto"]');
  await enviar(page, 'paste', [{ nombre: 'contrato.pdf', mime: 'application/pdf', bytes: doc }]);
  const dlg = page.locator('[data-route]');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.route__opt').first()).toContainText('Firmar');
  await expect(dlg.locator('[data-route-what]')).toContainText('Pegaste «contrato.pdf»');
  await dlg.locator('[data-route-tool="compress"]').click();
  await expect(dlg).toBeHidden();
  await expect(page).toHaveURL(/#comprimir$/);
  await expect(page.locator('#tool-compress [data-cmp-name]')).toHaveText('contrato.pdf');
  expect(errores).toEqual([]);
});

test('soltar dos PDF fuera de una zona sugiere Unir y los junta ahí', async ({ page }) => {
  const errores = await abrir(page, 'ampliar');
  const a = await pdf({ paginas: 1 }), b = await pdf({ paginas: 3 });
  await enviar(page, 'drop', [{ nombre: 'a.pdf', mime: 'application/pdf', bytes: a }, { nombre: 'b.pdf', mime: 'application/pdf', bytes: b }]);
  const dlg = page.locator('[data-route]');
  await expect(dlg.locator('.route__opt.is-best')).toContainText('Unir PDF');
  await expect(dlg.locator('[data-route-what]')).toContainText('Soltaste 2 archivos');
  await dlg.locator('.route__opt.is-best').click();
  await expect(page).toHaveURL(/#unir$/);
  await expect(page.locator('#tool-merge .file')).toHaveCount(2);
  // Escape cierra sin hacer nada
  await enviar(page, 'drop', [{ nombre: 'a.pdf', mime: 'application/pdf', bytes: a }, { nombre: 'b.pdf', mime: 'application/pdf', bytes: b }]);
  await expect(page.locator('#tool-merge .file')).toHaveCount(4);     // en Unir, sí los recibe directo
  expect(errores).toEqual([]);
});

test('una foto soltada en Dividir ofrece Imágenes, Ampliar y Foto 3×4', async ({ page }) => {
  await abrir(page, 'dividir');
  const jpg = await imagen(page, { ancho: 600, alto: 400, dibujo: 'documento' });
  await enviar(page, 'drop', [{ nombre: 'cedula.jpg', mime: 'image/jpeg', bytes: jpg }]);
  const ops = await page.locator('[data-route] .route__opt').evaluateAll(n => n.map(e => e.dataset.routeTool));
  expect(ops).toEqual(['images', 'idcard', 'photo', 'sign']);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-route]')).toBeHidden();
  await expect(page).toHaveURL(/#dividir$/);
});

test('letra grande y alto contraste: se activa, se recuerda y se quita', async ({ page }) => {
  const errores = await abrir(page, 'unir');
  const tam = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const normal = await tam();
  await page.click('[data-reading-toggle]');
  await expect(page.locator('html')).toHaveAttribute('data-lectura', 'grande');
  expect(await tam()).toBeCloseTo(normal * 1.2, 0);
  await expect(page.locator('[data-reading-toggle]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-lectura', 'grande');
  await page.click('[data-reading-toggle]');
  await expect(page.locator('html')).not.toHaveAttribute('data-lectura', 'grande');
  expect(await tam()).toBeCloseTo(normal, 0);
  expect(errores).toEqual([]);
});
