// Firmar: plantillas para llenar y firmar, y escribir sobre las líneas en blanco de un PDF.
const { test, expect } = require('@playwright/test');
const { abrir, descargar, leerPdf, archivo, PDFLib } = require('./ayudas');

test('los valores se escriben bien en letras', async ({ page }) => {
  await abrir(page, 'firmar');
  const r = await page.evaluate(() => [1250000, 2000000, 21500, 101, 1001, 100, 31, 1000000, 15000000000].map(n => Fusor.templates.pesos(n)));
  expect(r).toEqual([
    'un millón doscientos cincuenta mil pesos',
    'dos millones de pesos',
    'veintiún mil quinientos pesos',
    'ciento un pesos',
    'mil un pesos',
    'cien pesos',
    'treinta y un pesos',
    'un millón de pesos',
    'quince mil millones de pesos'
  ]);
});

test('cuenta de cobro: se llena, se abre en Firmar y la firma queda sobre su línea', async ({ page }) => {
  const errores = await abrir(page, 'firmar');
  await page.click('[data-sign-template]');
  const dlg = page.locator('[data-tpl]');
  await expect(dlg).toBeVisible();
  // sin datos no se crea: dice qué falta
  await dlg.locator('[data-tpl-go]').click();
  await expect(dlg.locator('[data-tpl-error]')).toContainText('Falta:');
  const campo = id => dlg.locator('[data-f="' + id + '"]');
  await campo('ciudad').fill('Pasto');
  await campo('empresa').fill('Comercializadora del Sur S.A.S.');
  await campo('nombre').fill('Ana María Ruiz');
  await campo('cc').fill('1.085.123.456');
  await campo('valor').fill('1.250.000');
  await campo('concepto').fill('Prestación de servicios de diseño, noviembre de 2026.');
  await dlg.locator('[data-tpl-go]').click();
  await expect(dlg).toBeHidden();
  await expect(page.locator('.sign-page')).toHaveCount(1);
  await expect(page.locator('#signName')).toHaveValue('cuenta-de-cobro-firmado');
  await expect(page.locator('[data-sign-start]')).toBeHidden();

  // la firma, sin arrastrarla, cae centrada sobre la línea de firma (a 72 pt del borde, 220 pt de largo)
  await page.click('[data-sign-create]');
  await page.click('#studioTabType');
  await page.fill('#studioText', 'Ana Ruiz');
  await page.click('[data-studio-use]');
  const pos = await page.locator('.placed').first().evaluate(n => ({ x: +n.style.getPropertyValue('--x'), w: +n.style.getPropertyValue('--w') }));
  expect(pos.x + pos.w / 2).toBeCloseTo((72 + 110) / 612, 2);

  const { bytes } = await descargar(page, '[data-sign-go]');
  expect((await leerPdf(bytes)).getPageCount()).toBe(1);
  expect(errores).toEqual([]);
});

test('autorización y paz y salvo también se crean', async ({ page }) => {
  await abrir(page, 'firmar');
  for(const [tipo, datos] of [
    ['autorizacion', { ciudad: 'Pasto', entidad: 'Universidad CESMAG', nombre: 'Ana Ruiz', cc: '1.085.1', autorizado: 'Luis Pérez', cc2: '98.765', tramite: 'reclamar mi diploma' }],
    ['pazysalvo', { entidad: 'Inmobiliaria Nariño', ciudad: 'Pasto', nombre: 'Ana Ruiz', cc: '1.085.1', concepto: 'arriendo hasta noviembre de 2026', firmante: 'Luis Pérez' }]
  ]){
    if(await page.locator('[data-sign-close]').isVisible()) await page.click('[data-sign-close]');
    await page.click('[data-sign-template]');
    await page.check('input[name=tplKind][value=' + tipo + ']');
    for(const [k, v] of Object.entries(datos)) await page.locator('[data-tpl] [data-f="' + k + '"]').fill(v);
    await page.click('[data-tpl-go]');
    await expect(page.locator('[data-tpl]')).toBeHidden();
    await expect(page.locator('.sign-page')).toHaveCount(1);
  }
});

test('escribir sobre las líneas en blanco de un PDF que no tiene campos', async ({ page }) => {
  const errores = await abrir(page, 'firmar');
  const doc = await PDFLib.PDFDocument.create(), font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const p = doc.addPage([595, 842]);
  p.drawText('Formulario de inscripción', { x: 60, y: 780, size: 18, font });
  p.drawText('Nombre:', { x: 60, y: 702, size: 12, font });
  p.drawLine({ start: { x: 120, y: 700 }, end: { x: 480, y: 700 }, thickness: 1 });
  p.drawText('Cédula: ______________________________', { x: 60, y: 652, size: 12, font });
  p.drawText('Este párrafo es texto normal, sin líneas para llenar.', { x: 60, y: 600, size: 12, font });
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('formulario.pdf', 'application/pdf', Buffer.from(await doc.save())));
  await expect(page.locator('.sign-page__sheet canvas')).toHaveCount(1);

  await page.click('[data-sign-blanks]');
  await expect(page.locator('[data-sign-blanks]')).toHaveAttribute('aria-pressed', 'true');
  const huecos = page.locator('.blank');
  await expect(huecos).toHaveCount(2);                // la línea dibujada y la de guiones bajos; el párrafo no
  await expect(page.locator('[data-sign-blanks-help]')).toContainText('2 espacios');

  await huecos.first().click();
  await page.keyboard.type('Ana María Ruiz');
  await page.keyboard.press('Enter');
  await expect(page.locator('.placed')).toHaveCount(1);
  // el texto queda apoyado en la línea de «Nombre» (y = 700 pt), no flotando
  const caja = await page.locator('.placed').first().evaluate(n => {
    const s = n.closest('.sign-page__sheet').getBoundingClientRect(), r = n.getBoundingClientRect();
    return { abajo: (r.bottom - s.top) / s.height, izq: (r.left - s.left) / s.width };
  });
  expect(Math.abs(caja.abajo - (1 - 700 / 842))).toBeLessThan(0.012);
  expect(caja.izq).toBeGreaterThan(120 / 595 - 0.01);

  // Escape cancela sin escribir
  await huecos.nth(1).click();
  await page.keyboard.type('nada');
  await page.keyboard.press('Escape');
  await expect(page.locator('.placed')).toHaveCount(1);

  const { bytes } = await descargar(page, '[data-sign-go]');
  const out = await leerPdf(bytes), xo = out.getPage(0).node.Resources().lookup(PDFLib.PDFName.of('XObject'));
  expect(xo.keys().length).toBe(1);
  expect(errores).toEqual([]);
});
