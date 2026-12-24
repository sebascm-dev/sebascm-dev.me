# Estudio de mockups: paridad con shots.so

Responde a: qué copiamos de shots.so en `/admin/mockups`, qué no y cómo está
montado. El estado de las tareas vive en Notion, no aquí.

## Punto de partida

shots.so se rediseñó después de la primera versión del editor. Medido en Chrome
el 24-12-2026, a 2560 px de ancho:

| Pieza | shots.so |
|---|---|
| Marco general | 6 px de margen; columnas de 220 px; 3 px entre paneles |
| Panel | `#181818`, radio 20, filo de luz arriba y abajo |
| Control | `#0e0e0e`, radio 12-13; activo `#2c2c2c`, radio 9 |
| Texto | Inter 14/500, 11/500 y 10/500; `#f0f0f0` al 100, 60 y 36 % |
| Selección | anillo blanco separado 2 px |
| Mockup al 100 % | cabe en un 82 × 76 % del lienzo |
| Unidad del mockup | `em` = ancho / 34,28; radio 20 = 1,2 em |
| Sombra Spread | cuatro capas: 0,55 · 1,66 · 3,32 · 5,53 em, difuminado 0,66 a 6,6 em, expansión −1 em |

## Decisiones

- **A pantalla completa.** El estudio tapa la barra lateral del panel. Es la
  única forma de tener el mismo espacio y la misma distribución que shots.so.
  «Panel» vuelve al dashboard.
- **Nada de recursos ajenos.** Ni fotos, ni renders, ni iconos de shots.so. De
  allí salen medidas, nombres y comportamiento; lo que se ve es nuestro:
  - Dispositivos: SVG dibujados por funciones puras (`src/lib/mockup/art/`), con
    las medidas reales de cada modelo.
  - Fondos: `scripts/mockup-backgrounds.mjs`. Sombras: `scripts/mockup-shadows.mjs`.
  - Formas 3D: modeladas y renderizadas en Blender (`scripts/mockup-shapes.mjs`).
  - Magic: pinturas con los colores de la captura, dibujadas en WebGL2
    (`magic-backgrounds.ts` y `shaders.ts`). No usa IA.
  - Fotos: una selección de Unsplash servida por Lorem Picsum y el buscador
    libre de Openverse, que admite 10 búsquedas al día.
- **Sigue siendo solo imagen** (alcance acordado el 21-09-2026): sin «Animate»
  ni vídeo.
- **El documento es una lista de diapositivas** y el historial guarda el
  documento entero, así que deshacer también recupera capturas y diapositivas.
- **Se guarda solo en el navegador** (IndexedDB). Ni R2 ni base de datos.
- **Se exporta desde un lienzo aparte**, de tamaño fijo y fuera de pantalla: el
  archivo no depende del tamaño de la ventana ni lleva marcas de edición.

## Fases

1. Modelo: diapositivas, textos, dispositivo por hueco, sombra con dirección,
   encuadre y ángulos equivalentes.
2. Fondos propios generados por código.
3. Armazón visual: paneles, controles, barras y ventanas flotantes.
4. Lienzo: textos, estilos, efectos y dispositivos.
5. Paneles Diapositiva, Mockup y Texto, con sus columnas derechas.
6. Diapositivas, plantillas, exportación, atajos y guardado local.
7. Comparación con shots.so y corrección de diferencias.

## Comparación con shots.so

La primera versión de esta tabla daba por «Igual» partes que no se habían
desplegado. Esta sale de abrir cada menú, cada «…» y cada fila plegada de las
dos webs el 24-12-2026, y de contar lo que hay dentro.

| Parte | shots.so | El nuestro |
|---|---|---|
| Dispositivos | 44 modelos; los físicos, con acabado «Display» | Los 44 con los mismos acabados y 10 más: iPhone 14, 15 Plus y 15 Pro Max, Pixel 7 Pro, iMac Pro… |
| Ventanas de navegador | Safari, Chrome y Arc, claro y oscuro; escala, 8 proporciones y dirección | Igual |
| Encuadres de uno solo | Captura 7, móvil 6, portátil 8, reloj 3 | 10, 10, 8 y 5 |
| Combinaciones | 10, hasta cuatro dispositivos | Igual |
| Magic | Colores 5-7, auroras 21-22, mallas 14-17, texturas 18; paleta editable | 5-7, 22, 16 y 20; paleta editable |
| Fondos | Solid 31, Gradient 21, Glass 11, Cosmic 10, Mystic 15, Radiant 13, Desktop 36, Abstract 24, Earth 22 | 36, 22, 12, 11, 16, 14, 36, 36, 36 y Texture 13 |
| Color de fondo | Plano o degradado propio de tres puntos | Igual |
| VFX y efectos de fondo | 9 efectos, 5 ruidos y filtros | Igual |
| Portrait | 6 modos, enfoque y ajustes de la lente | Igual |
| Marca de agua | Logo, texto o los dos; 4 estilos | Igual |
| Escena | 22 sombras en dos modos; 7 juegos de formas 3D | 23 sombras en dos modos; 7 juegos de 12 piezas |
| Textos | 29 fuentes, 6 resaltados, 15 tintas de Magic, iconos, estilo por palabra | 34 fuentes, 6 resaltados, 16 tintas, 249 iconos, estilo por palabra |
| Plantillas de texto | 11, 12 y 12 | 14, 12 y 12 |
| Tamaños | 9 proporciones, 5 redes y App Store | Igual, y además LinkedIn |
| Biblioteca de capturas | Sugeridas y propias; vista, filtro, selección y borrado | Solo las propias; vista, orden, selección y borrado, sin cuenta |
| Lienzo | Mover, acercar e inclinar con ratón, panel táctil o dedos; visor y guías | Igual |
| Exportar | Todas o una; PNG, JPEG y WebP; 1x, 2x y 3x | Igual, sin marca de agua ni pago |

### Distinto a propósito

- **Vídeo y animación.** Fuera del alcance, y con ellos su «Performance mode».
- **Cuenta y nube.** Los mockups viven en el navegador donde se crean; si se
  borran sus datos, se pierden. «Nuevo» empieza directo y el anterior queda en
  Recientes.
- **Vista previa** a pantalla completa con flechas entre diapositivas; la suya
  solo esconde los paneles.
- **«Avanzado»** suma los ejes X e Y y Restablecer a la perspectiva.
- **«Ordenar» o Intro** devuelve el mockup a su sitio sin tocar zoom ni ángulo.
- **Lienzos verticales**: el texto pasa arriba en lugar de estrecharse al lado.
- **Ventanas estrechas**: el lienzo queda fijo arriba y los ajustes se deslizan
  debajo.

### Lo que se sigue notando

Las imágenes no son las suyas. De cerca, sus dispositivos son fotos y tienen más
textura en el metal, las correas y los teclados.

## Lo que hay que saber de la exportación

`html-to-image` pinta un SVG que no ve las fuentes de la página. Tres trampas
que ya están resueltas y no conviene deshacer:

1. **Las fuentes incrustadas tardan en estar listas**: la primera exportación
   salía con la del sistema. `embedFonts.ts` dibuja una muestra hasta comprobar
   que cada fuente se ve.
2. **La librería descarta las fuentes de respaldo de `next/font`**, con las que
   se miden las flechas y los símbolos. Las incluye `embedFonts.ts`.
3. **La librería encoge hasta 1 px cada tamaño de letra**, y una palabra podía
   subir de línea. `renderSlide.tsx` fija los saltos antes de exportar.

Tampoco admite `backdrop-filter`: el cristal se hace pintando el fondo otra vez
detrás del marco. Y dos más, estas de Chrome:

- **`box-shadow` no difumina más de 256 px reales.** A 4K y 6K la sombra salía
  corta. `splitShadow` aparta las capas grandes y `WideShadow.tsx` las pinta con
  `filter: blur()`.
- **Con «reducir movimiento», las transiciones se quitan con `transition: none`.**
  Dejarlas en 0,01 ms hace pasar un fotograma por el valor anterior, y lo que se
  mide justo entonces sale mal.
