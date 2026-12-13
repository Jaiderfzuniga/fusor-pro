// Firmar: anotar (resaltar, flecha, círculo, nota) y código QR.
const { test, expect } = require('@playwright/test');
const { abrir, descargar, leerPdf, archivo, pdf, PDFLib } = require('./ayudas');

async function arrastrar(page, hoja, de, a){
  const b = await hoja.boundingBox();
  await page.mouse.move(b.x + b.width * de[0], b.y + b.height * de[1]);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * a[0], b.y + b.height * a[1], { steps: 6 });
  await page.mouse.up();
}

test('resaltar, flecha, círculo y nota quedan sobre la página y en el PDF', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errores = await abrir(page, 'firmar');
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('contrato.pdf', 'application/pdf', await pdf({ paginas: 1 })));
  const hoja = page.locator('.sign-page__sheet').first();
  await expect(hoja.locator('canvas')).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await hoja.scrollIntoViewIfNeeded();

  // resaltar: el recuadro arrastrado, en amarillo translúcido
  await page.click('[data-annot="highlight"]');
  await expect(page.locator('[data-annot="highlight"]')).toHaveAttribute('aria-pressed', 'true');
  await arrastrar(page, hoja, [0.2, 0.30], [0.6, 0.34]);
  const marca = page.locator('.placed--mark').first();
  await expect(marca).toHaveCount(1);
  const pos = await marca.evaluate(n => ({ x: +n.style.getPropertyValue('--x'), w: +n.style.getPropertyValue('--w') }));
  expect(pos.x).toBeCloseTo(0.2, 1); expect(pos.w).toBeCloseTo(0.4, 1);

  // flecha y círculo
  await page.click('[data-annot="arrow"]');
  await expect(page.locator('[data-annot="highlight"]')).toHaveAttribute('aria-pressed', 'false');
  await arrastrar(page, hoja, [0.7, 0.5], [0.5, 0.4]);
  await page.click('[data-annot="circle"]');
  await arrastrar(page, hoja, [0.15, 0.6], [0.45, 0.7]);
  await expect(page.locator('.placed--mark')).toHaveCount(3);

  // nota: se toca (aquí encima de la flecha, que no debe moverse), se escribe y se guarda con Intro
  const flecha = await page.locator('.placed--mark').nth(1).evaluate(n => n.style.getPropertyValue('--x'));
  await page.click('[data-annot="note"]');
  await arrastrar(page, hoja, [0.6, 0.45], [0.601, 0.451]);
  await expect(page.locator('.note-input')).toBeVisible();
  await page.keyboard.type('Revisar esta cláusula con el abogado');
  await page.keyboard.press('Enter');
  await expect(page.locator('.placed--note')).toHaveCount(1);
  expect(await page.locator('.placed--mark').nth(1).evaluate(n => n.style.getPropertyValue('--x'))).toBe(flecha);

  // Esc termina el modo; deshacer quita la última marca
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-annot="note"]')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Control+z');
  await expect(page.locator('.placed--note')).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(page.locator('.placed--note')).toHaveCount(1);

  const { bytes } = await descargar(page, '[data-sign-go]');
  const xo = (await leerPdf(bytes)).getPage(0).node.Resources().lookup(PDFLib.PDFName.of('XObject'));
  expect(xo.keys().length).toBe(4);
  expect(errores).toEqual([]);
});

test('código QR con tildes: imagen cuadrada con sus marcas de esquina', async ({ page }) => {
  const errores = await abrir(page, 'firmar');
  await page.setInputFiles('#tool-sign [data-drop] input[type=file]', archivo('cobro.pdf', 'application/pdf', await pdf({ paginas: 1 })));
  await expect(page.locator('.sign-page')).toHaveCount(1);
  await page.click('[data-sign-add-qr]');
  await expect(page.locator('.toast--error')).toContainText('Escribe el enlace');
  await page.fill('#signQr', 'https://jaiderfzuniga.github.io/fusor-pro/ · Pago de cuenta de cobro N.º 014 — Ana María');
  await page.keyboard.press('Enter');
  const qr = page.locator('.placed--qr');
  await expect(qr).toHaveCount(1);
  const info = await qr.locator('img').evaluate(async img => {
    await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const px = (a, b) => x.getImageData(a, b, 1, 1).data[0];
    const cell = 10, q = 4;
    // patrón de esquina: borde negro, anillo blanco y centro negro; la zona de silencio, blanca
    return { cuadrada: c.width === c.height, silencio: px(5, 5), borde: px(q * cell + 5, q * cell + 5), anillo: px((q + 1) * cell + 5, (q + 1) * cell + 5), centro: px((q + 3) * cell + 5, (q + 3) * cell + 5) };
  });
  expect(info).toEqual({ cuadrada: true, silencio: 255, borde: 0, anillo: 255, centro: 0 });
  expect(errores).toEqual([]);
});
