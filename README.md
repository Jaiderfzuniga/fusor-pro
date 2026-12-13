# FUNSOR PRO — Herramientas PDF en tu navegador

Herramienta web para trabajar con PDF directamente en el navegador. Ningún archivo se sube a un servidor.

## Herramientas

| Herramienta | Qué hace |
|---|---|
| **Unir** | Junta varios PDF en uno. Reordena arrastrando o con las flechas, ordena por nombre y elige el nombre final. |
| **Dividir** | Extrae páginas por selección o por rangos (`1-3, 5, 8-`), crea un PDF por página o corta el documento cada N páginas. |
| **Organizar** | Miniaturas de cada página para reordenar, girar o quitar páginas, e insertar en el punto exacto una hoja en blanco, una portada (título, subtítulo, nombre y fecha) o páginas de otro PDF (también soltándolo entre las páginas). Las páginas quitadas quedan marcadas y se pueden recuperar hasta guardar. |
| **Firmar** | Acepta PDF, Word (.docx), imágenes (JPG, PNG, WEBP, GIF, BMP) y texto (.txt, .md, .csv). Crea tu firma dibujándola, escribiéndola o subiendo una foto; o sácala de una foto de tu firma en papel; arrástrala a la página, muévela, cambia su tamaño, duplícala o cópiala en las páginas que elijas. También agrega texto y la fecha. Descarga en PDF, Word, PNG o JPG. |

| **Comprimir** | Reduce el peso de un PDF. *Recomendada* y *Fuerte* convierten cada página en imagen (mucho menos peso, el texto deja de ser seleccionable); *Ligera* conserva todo. Opción en blanco y negro. Nunca entrega un archivo más pesado que el original. |
| **Imágenes a PDF** | Junta varias fotos en un PDF (una por página): reordena, gira, elige Carta, A4, Oficio o el tamaño de la foto, y el margen. Reduce el peso de las fotos del celular. |
| **Foto 3×4** | Una foto tuya recortada a 3 × 4 cm (o 2,5 × 3, 4 × 5, 5 × 5 cm) con un óvalo guía para la cara. Se descarga como foto JPG a 300 ppp o como hoja Carta con 1, 4, 8 copias (o llena) y guías de corte, en PDF o JPG. |
| **Ampliar documento** | Fotos del frente y reverso de la cédula (o tarjeta, licencia, pasaporte u otro tamaño medido a mano), o solo el frente del carné estudiantil. Cada documento puede ir en horizontal o vertical; en el carné la orientación se toma de la foto: detecta el documento en la foto, se ajusta el recorte, se limpia (color mejorado, grises o fotocopia) y queda en una hoja Carta, Oficio o A4 a tamaño real ampliado al 100 %, 150 % o 200 %. Se descarga en PDF, Word, PNG o JPG. |

En el celular, Firmar, Imágenes a PDF y Foto 3×4 muestran además un botón opcional **«Tomar foto con la cámara»** (trasera para documentos, frontal para la foto 3×4). Ampliar tiene **«Escanear con la cámara»** (también con la cámara web del computador): video en vivo con un marco del tamaño del documento; cuando lo detecta dentro del marco, con su forma y quieto un momento, toma la foto solo (también se puede capturar a mano). Funciona mejor con el documento sobre una superficie de otro color y la cámara de frente.

**Imágenes a PDF** tiene además **«Escanear hojas con la cámara»**: la cámara queda abierta y cada hoja se toma sola cuando está quieta dentro del recuadro. Se buscan sus cuatro esquinas, se endereza como si se hubiera escaneado de frente (aunque la foto salga torcida o en ángulo) y se limpia. La misma hoja no se toma dos veces: hay que cambiarla o tocar el botón. Al tocar «Listo», las hojas quedan en la lista para ordenarlas y descargar el PDF.

**Instalable y sin internet:** publicada (no con doble clic), FUNSOR PRO se puede instalar como app desde el navegador (botón «Instalar» o el menú del navegador) y funciona sin conexión. `sw.js` guarda la página y todo lo que usa la primera vez que se abre. Con internet siempre pide la versión nueva, así que las actualizaciones llegan solas. Si se agrega o quita un archivo de la página, hay que añadirlo a la lista de `sw.js` y subir `VERSION`; una prueba automática avisa si falta alguno.

**Pegar y soltar en cualquier parte:** con Ctrl+V se pega una captura de pantalla, una imagen copiada o un archivo copiado. Lo mismo pasa al soltar archivos en cualquier lugar de la página, no solo en la zona para soltar. Si la herramienta abierta puede recibirlos, van ahí; si no, se ofrece la herramienta indicada con una sugerida (dos PDF → Unir; una foto → Imágenes a PDF, Ampliar o Foto 3×4).

**Letra grande y alto contraste:** el botón «Aa» junto al de modo oscuro agranda todo el texto un 20 % y oscurece los grises; se recuerda en el navegador.

Cada herramienta tiene su propia URL: `#unir`, `#dividir`, `#organizar`, `#firmar`, `#comprimir`, `#imagenes`, `#ampliar`, `#foto`.

Modo claro u oscuro: el botón junto al logo (luna / sol) cambia el tema y lo recuerda en el navegador; mientras no se use, sigue la configuración del sistema. Las hojas de los documentos se ven siempre blancas. En pantallas angostas las pestañas se ordenan en 4 arriba y 3 abajo.

### Firmar: detalles

- **Word y otros formatos** se convierten a PDF en el navegador antes de firmar (párrafos, negrita/cursiva, tamaños, colores, listas, tablas, imágenes y saltos de página). Los `.doc` antiguos, `.odt` y `.rtf` no se pueden leer: guárdalos como `.docx` o PDF. Las fuentes del Word se aproximan con Helvetica, Times o Courier.
- **Firmas:** se dibujan con ratón, dedo o lápiz (sigue la presión), se escriben con tres estilos manuscritos o se suben como foto (quita el fondo blanco). Se guardan solo en el navegador (`localStorage`) y se pueden borrar.
- **Colocar:** arrastra la firma desde el panel hasta la página, o toca una página y luego la firma. Con teclado: flechas para mover (Mayús = más rápido), `+`/`-` para el tamaño, Suprimir para quitar.
- **Formularios PDF:** si el PDF tiene campos (texto, casillas, listas), aparecen arriba para rellenarlos. Al descargar se aplanan (quedan impresos) salvo que se marque «Dejar el formulario editable».
- **Sacar la firma de una foto:** «Sacar firma de una foto» (o la pestaña «Foto» del estudio) acepta una foto o escaneo de la firma en papel, de una hoja ya firmada o de la cédula o un carné. La firma se recorta sola (sin el texto impreso, la línea de firma ni la orilla de la tarjeta) y dentro del recuadro solo queda la tinta: se borra el papel, las sombras y el fondo de seguridad de colores, comparando cada punto con lo más oscuro del recuadro en oscuridad y en color. Si queda algo del fondo, tocar un trazo de la firma fija el color de la tinta. El recuadro se puede mover, estirar por las esquinas o dibujar de nuevo; también hay sensibilidad, girar y color de tinta.
- **Plantillas:** «Usar una plantilla» (debajo de la zona para soltar) crea una **cuenta de cobro** (con el valor en letras, «un millón doscientos cincuenta mil pesos M/CTE»), una **carta de autorización** o un **paz y salvo** a partir de un formulario corto. El PDF se abre en Firmar y la primera firma queda sola sobre su línea. Son modelos generales; los datos no se guardan.
- **Escribir sobre las líneas:** «Escribir sobre las líneas» busca en las páginas las rayas en blanco con espacio libre encima («Nombre: ______», líneas dibujadas, celdas vacías). Al tocar una se escribe justo encima, del tamaño de la letra de un formulario. El texto queda como un elemento más: se mueve, se borra y se deshace.
- **Anotar:** «Resaltar» (marcador amarillo), «Flecha», «Círculo» y «Nota» (papel amarillo con texto) se dibujan arrastrando sobre la página; Esc o el mismo botón terminan. Mientras se anota se dibuja encima de todo; para mover una marca se sale del modo. Cada marca es un elemento más (se mueve, se borra, se deshace) y va dentro del PDF.
- **Código QR:** un enlace, teléfono o texto (con tildes y ñ) se convierte en un QR que se coloca y se mueve como un sello. Usa qrcode-generator (MIT, `js/vendor/qrcode.js`), local.
- **Varias firmas:** en la barra de la firma elegida, «Duplicar» pone otra igual en la misma página y «Copiar en otras páginas» la copia en el mismo lugar de las páginas elegidas (todas, pares, impares, la última o un rango como `2-4, 7`), sin repetirla donde ya está. Con teclado, Ctrl+C copia la firma elegida y Ctrl+V la pega en la página de destino.
- **Firma o sello ya hecho:** «Subir firma o sello» acepta una imagen (PNG, JPG, WEBP, GIF, BMP, SVG) o un PDF; se quita el fondo del papel conservando el color de la tinta, se guarda en «Tus firmas» y se coloca en la página. También se puede soltar la imagen directamente sobre la página.
- **Sellos e iniciales:** ✓, ✗ e iniciales manuscritas, que se colocan y mueven como las firmas.
- **Deshacer:** Ctrl+Z / Ctrl+Y (Cmd en Mac) o los botones junto al nombre del documento.
- **Descargar:** PDF (las firmas se integran en el documento original, respetando páginas giradas); Word (`.docx` con cada página como imagen, idéntico al original); PNG o JPG (una imagen por página; con varias páginas, en un `.zip`).

## Estructura del proyecto

```
fusor-pro/
├── index.html              → estructura de la página y las tres herramientas
├── fonts/                  → tipografía Archivo y, en fonts/firma/, tres manuscritas para firmas (local)
├── css/
│   ├── fonts.css           → carga de la tipografía local
│   ├── tokens.css          → colores, tipografía, espacios (tinta por herramienta)
│   ├── base.css            → estilos base, iconos, foco, selección
│   ├── layout.css          → barra superior, área de trabajo, panel lateral, móvil
│   ├── components.css      → botones, zona para soltar, listas, páginas, avisos
│   ├── sign.css            → Firmar: páginas, firmas colocadas, estudio de firma
│   └── tools.css           → Comprimir, Imágenes, Ampliar, formularios y modo oscuro
├── js/
│   ├── core/
│   │   ├── theme.js        → modo claro u oscuro (se carga en <head>)
│   │   ├── utils.js        → utilidades (rangos de páginas, nombres, tamaños)
│   │   ├── engine.js       → leer, validar, unir y construir PDF; miniaturas
│   │   ├── intake.js       → archivos pegados (Ctrl+V) o soltados en cualquier parte: herramienta sugerida
│   │   ├── pwa.js          → app instalable: registra sw.js y el botón «Instalar»
│   │   ├── libs.js         → carga pdf-lib, fflate y pdf.js en segundo plano (la página responde sin esperarlas)
│   │   ├── pdfjs-loader.js → prepara pdf.js (con doble clic, sin worker)
│   │   ├── motion.js       → animaciones
│   │   ├── ui.js           → zona para soltar, avisos, animación de unión
│   │   ├── convert.js      → Word, imágenes y texto → PDF
│   │   ├── export.js       → PDF → Word, PNG, JPG (.zip)
│   │   ├── templates.js    → plantillas (cuenta de cobro, autorización, paz y salvo) y valores en letras
│   │   ├── signpad.js      → estudio de firma y firmas guardadas
│   │   ├── imaging.js      → fotos: orientación, giro, reducción y limpieza
│   │   ├── cropper.js      → recorte con proporción fija y detección del documento
│   │   └── scanner.js      → escáner en vivo con la cámara (captura automática)
│   ├── tools/
│   │   ├── merge.js        → Unir
│   │   ├── split.js        → Dividir
│   │   ├── organize.js     → Organizar
│   │   ├── sign.js         → Firmar
│   │   ├── compress.js     → Comprimir
│   │   ├── images.js       → Imágenes a PDF
│   │   ├── idcard.js       → Ampliar documento
│   │   └── photo.js        → Foto para documentos (3×4)
│   ├── app.js              → pestañas y navegación por #hash
│   └── vendor/
│       ├── pdf-lib.min.js  → librería para leer y crear PDF
│       ├── fflate.min.js   → leer .docx y crear .zip / .docx (fflate 0.8.2)
│       └── pdfjs/          → pdf.js 4.10.38 (versión «legacy», funciona también en navegadores anteriores a 2024) para las miniaturas
├── tests/                  → pruebas automáticas (ver tests/LEEME.md)
├── package.json            → solo para las pruebas; la página no necesita instalar nada
├── PRODUCT.md              → para quién es y qué debe cumplir
└── README.md
```

No hay módulos ES ni build step: los scripts se cargan en orden y comparten el objeto `window.Fusor`, así la app también abre con doble clic.

## Cómo probarlo en tu computador

**Opción A — VS Code:** instala "Live Server", clic derecho sobre `index.html` → "Open with Live Server".

**Opción B — Python:**
```bash
python -m http.server 8000
```
Luego abre `http://localhost:8000`.

**Opción C — directo:** doble clic en `index.html`.

## Pruebas automáticas

Antes de publicar un cambio, `npm test` abre la página en un navegador y prueba cada herramienta (ver `tests/LEEME.md`). En GitHub se corren solas en cada pull request.

## Cómo publicarlo gratis

- **GitHub Pages:** sube la carpeta a un repositorio → *Settings → Pages* → rama `main`, carpeta raíz.
- **Netlify:** arrastra la carpeta a [app.netlify.com/drop](https://app.netlify.com/drop) (sin `node_modules`, que solo sirve para las pruebas).
- **Vercel:** importa el repositorio; `.vercelignore` deja fuera las pruebas.

En Netlify, Cloudflare Pages y Vercel se aplican además las cabeceras de seguridad de `_headers` / `vercel.json`: la misma política de contenido (CSP) de `index.html` más `frame-ancestors 'none'` (nadie puede meter FUNSOR PRO dentro de otra página), `nosniff`, sin referer, cámara solo para el propio sitio y caché de 30 días para librerías y tipografías. GitHub Pages no permite cabeceras propias; ahí rige solo la CSP de `index.html`.

## Notas técnicas

- pdf.js va como script clásico (`js/vendor/pdfjs/*.min.js`, generados con `node scripts/pdfjs-clasico.js` desde el build «legacy» de pdfjs-dist). Así las páginas se ven también al abrir `index.html` con doble clic: como ahí Chrome no permite workers, pdf.js trabaja en la propia página (algo más lento). Publicada o con un servidor local usa un worker aparte.
- Respeta `prefers-reduced-motion` y se puede usar entero con teclado.
- Exportar a Word, PNG o JPG usa pdf.js, así que (como las miniaturas) necesita abrir la app desde un servidor o publicada.
- Licencias: pdf.js (Apache 2.0, `js/vendor/pdfjs/LICENSE`), Archivo (SIL OFL, `fonts/OFL.txt`), Great Vibes, Dancing Script y Caveat (SIL OFL, `fonts/firma/`), pdf-lib (MIT), fflate (MIT, `js/vendor/fflate.LICENSE`), qrcode-generator (MIT, `js/vendor/qrcode.LICENSE`).
