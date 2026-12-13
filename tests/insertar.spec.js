// Organizar: insertar hojas en blanco, portadas y páginas de otro PDF en el punto exacto.
const { test, expect } = require('@playwright/test');
const { abrir, descargar, pdf, leerPdf, archivo } = require('./ayudas');

test('Organizar inserta hoja en blanco, portada y páginas de otro PDF donde se pide', async ({ page }) => {
  const errores = await abrir(page, 'organizar');
  await page.setInputFiles('#tool-organize [data-drop] input[type=file]', archivo('doc.pdf', 'application/pdf', await pdf({ paginas: 3 })));
  const paginas = page.locator('#tool-organize .page');
  await expect(paginas).toHaveCount(3);

  // portada al principio
  await page.selectOption('#orgAt', { label: 'Al principio' });
  await page.click('[data-org-add="cover"]');
  await expect(page.locator('[data-org-cover]')).toBeVisible();
  await page.click('[data-org-cover] button[type=submit]');
  await expect(page.locator('[data-org-cover-error]')).toHaveText(/título/);
  await page.fill('#coverT', 'Informe de gestión año 2026');
  await page.fill('#coverS', 'Área de contratación — “versión final”');
  await page.fill('#coverA', 'Ana María Núñez');
  await page.click('[data-org-cover] button[type=submit]');
  await expect(paginas).toHaveCount(4);
  await expect(paginas.nth(0)).toHaveAttribute('aria-label', /Portada/);

  // hoja en blanco después de la página 2 (botón + de esa página)
  await paginas.nth(1).locator('[data-act="insert"]').click();
  await expect(page.locator('#orgAt')).toHaveValue('2');
  await page.click('[data-org-add="blank"]');
  await expect(paginas).toHaveCount(5);
  await expect(paginas.nth(2)).toHaveAttribute('aria-label', /Hoja en blanco/);

  // páginas de otro PDF después de la página 4
  await page.selectOption('#orgAt', { label: 'Después de la página 4' });
  await page.setInputFiles('[data-org-addfile]', archivo('anexo.pdf', 'application/pdf', await pdf({ paginas: 2, giro: 90 })));
  await expect(paginas).toHaveCount(7);
  await expect(paginas.nth(4)).toHaveAttribute('aria-label', /Página 1 de anexo\.pdf/);
  await expect(paginas.nth(5)).toHaveAttribute('aria-label', /Página 2 de anexo\.pdf/);

  // lo insertado se elimina de verdad (no queda «quitado»)
  await paginas.nth(5).locator('[data-act="void"]').click();
  await expect(paginas).toHaveCount(6);
  await expect(page.locator('[data-org-t-final]')).toHaveText('6');

  const { bytes } = await descargar(page, '[data-org-go]');
  const doc = await leerPdf(bytes);
  expect(doc.getPageCount()).toBe(6);
  // portada y hoja en blanco toman el tamaño de la página de al lado
  const tam = doc.getPages().map(p => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
  expect(tam[0]).toEqual(tam[1]);
  expect(tam[2]).toEqual(tam[1]);
  // la página del anexo conserva su giro
  expect(doc.getPage(4).getRotation().angle).toBe(90);
  // la portada se escribe como texto del PDF, con su fuente
  const PDFLib = require('../js/vendor/pdf-lib.min.js'), fflate = require('../js/vendor/fflate.min.js');
  const fuentes = doc.getPage(0).node.Resources().lookup(PDFLib.PDFName.of('Font'), PDFLib.PDFDict);
  const nombres = fuentes.values().map(r => doc.context.lookup(r).get(PDFLib.PDFName.of('BaseFont')).toString());
  expect(nombres).toContain('/Helvetica-Bold');
  const c = doc.getPage(0).node.Contents();
  const flujos = c instanceof PDFLib.PDFArray ? c.asArray().map(r => doc.context.lookup(r)) : [c];
  const texto = flujos.map(f => Buffer.from(fflate.unzlibSync(f.getContents())).toString('latin1')).join('\n');
  const hex = t => Buffer.from(t, 'latin1').toString('hex').toUpperCase();
  expect(texto).toContain(hex('Informe'));
  expect(texto).toContain(hex('Núñez'));
  expect(errores).toEqual([]);

  // Restablecer quita lo insertado
  await page.click('[data-org-reset]');
  await expect(paginas).toHaveCount(3);
});

test('Organizar acepta un PDF soltado entre las páginas', async ({ page }) => {
  const errores = await abrir(page, 'organizar');
  await page.setInputFiles('#tool-organize [data-drop] input[type=file]', archivo('doc.pdf', 'application/pdf', await pdf({ paginas: 3 })));
  const paginas = page.locator('#tool-organize .page');
  await expect(paginas).toHaveCount(3);
  const bytes = [...await pdf({ paginas: 1 })];
  // se suelta sobre la mitad izquierda de la página 2: entra antes de ella
  const caja = await paginas.nth(1).locator('.page__sheet').boundingBox();
  const dt = await page.evaluateHandle((b) => {
    const d = new DataTransfer();
    d.items.add(new File([new Uint8Array(b)], 'suelto.pdf', { type: 'application/pdf' }));
    return d;
  }, bytes);
  const pos = { clientX: caja.x + 10, clientY: caja.y + caja.height / 2 };
  await paginas.nth(1).locator('.page__sheet').dispatchEvent('dragover', { dataTransfer: dt, ...pos });
  await expect(paginas.nth(1)).toHaveClass(/is-drop-before/);
  await paginas.nth(1).locator('.page__sheet').dispatchEvent('drop', { dataTransfer: dt, ...pos });
  await expect(paginas).toHaveCount(4);
  await expect(paginas.nth(1)).toHaveAttribute('aria-label', /de suelto\.pdf/);
  // no se abre el cuadro de «¿Qué quieres hacer?»
  await expect(page.locator('[data-route]')).not.toBeVisible();
  expect(errores).toEqual([]);
});
