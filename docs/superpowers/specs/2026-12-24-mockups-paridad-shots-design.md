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
  «Panel» vuelve al dashboard, y el botón de al lado (Ctrl B) saca la barra sin
  salir del estudio. Se recuerda aparte del resto del panel.
- **Nada de recursos ajenos.** Ni fotos, ni renders, ni iconos de shots.so. De
  allí salen medidas, nombres y comportamiento; lo que se ve es nuestro:
  - Dispositivos: SVG dibujados por funciones puras (`src/lib/mockup/art/`), con
    las medidas reales de cada modelo.
  - Fondos: `scripts/mockup-backgrounds.mjs`. Sombras: `scripts/mockup-shadows.mjs`.
  - Formas 3D: modeladas y renderizadas en Blender (`scripts/mockup-shapes.mjs`).
  - Magic: pinturas con los colores de la captura, dibujadas en WebGL2
    (`magic-backgrounds.ts` y `shaders.ts`). No usa IA.
  - VFX: programas del mismo pintor (`overlayShaders.ts`). Los suyos son vídeos.
  - Fotos: una selección de Unsplash servida por Lorem Picsum y el buscador
    libre de Openverse, que admite 10 búsquedas al día.
  - Música y efectos: los toca el propio estudio con Web Audio (`synth.ts`,
    `synthMusic.ts` y `synthEffects.ts`). No hay archivos de audio.
  - Plantillas animadas: montadas aquí (`film-templates.ts`), con cada corte en
    un compás de su música.
- **Imagen y vídeo.** El 21-09-2026 se acordó hacer solo imagen. El 24-12-2026
  Sebastián pidió replicar también lo que shots.so cobra: el modo «Animate», el
  vídeo dentro de los dispositivos, la música y las exportaciones. Aquí no
  tienen precio, marca de agua ni cupo.
- **Sin dependencias nuevas.** Los archivos de vídeo y los GIF se escriben con
  código propio (`src/lib/video/`) y se comprimen con los códecs del navegador.
- **El documento es una lista de diapositivas** y el historial guarda el
  documento entero, así que deshacer también recupera capturas y diapositivas.
- **Se guarda solo en el navegador** (IndexedDB). Ni R2 ni base de datos. Los
  vídeos y los sonidos propios van aparte: el mockup solo lleva su
  identificador.
- **Lo que se ve y lo que se exporta sale del mismo sitio.** `film.ts` son
  funciones puras que dicen cómo está todo en un instante; el lienzo y el
  archivo solo lo dibujan.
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
8. Modo «Animar»: línea de tiempo, cámara, entradas y salidas, textos y
   transiciones.
9. Vídeo en los dispositivos, música y efectos.
10. Exportación a MP4, WebM y GIF.
11. Plantillas animadas y hoja «Nuevo».
12. Efectos, sombras, texturas y tintas que se mueven; modo ligero.
13. Comparación del modo «Animar» y corrección de diferencias.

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
| Magic | Colores 5-7, auroras 21-22, mallas 14-17, texturas 18; paleta editable | 5-7, 22, 16 y 22; paleta editable |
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

### Modo «Animar»

| Parte | shots.so | El nuestro |
|---|---|---|
| Línea de tiempo | Diapositivas en fila y pistas de texto, animación y audio; dos densidades; añadir al pasar el ratón o con Alt | Igual |
| Cámara | Movimientos con rampa y 4 curvas; Intro con encuadre inicial y final; efecto Portrait | Igual |
| Entradas y salidas del mockup | 13 y 13, a la vez o por turnos entre dispositivos | Igual |
| Textos | 16 entradas, 16 salidas y 6 énfasis; por letra, palabra, línea o bloque, en 4 órdenes | Igual |
| Entre diapositivas | 5 transiciones con su duración; fondo quieto o con paralaje | Igual |
| VFX, sombras, texturas y tintas de Magic | Se mueven con la diapositiva | Igual |
| Formas 3D | Entran y salen con el mockup, como una sola pieza | Igual |
| Vídeo en el dispositivo | De 0,5× a 2× y recorte por los extremos | Igual, y con su sonido. Los GIF animados también entran como vídeo |
| Modo ligero («Performance mode») | Lienzo de hasta 1,44 Mpx, vídeos y efectos ligeros y 30 fps | Igual, y se ofrece solo cuando la película va a tirones. No toca los archivos |
| Plantillas animadas | De pago: solo se ven sus portadas | 6 propias, que toman los colores de la captura |
| Música y efectos | Piden cuenta | 10 piezas, 29 efectos y archivos propios |
| Exportar vídeo | De pago. Anuncia hasta 4K, 90 fps y 10 minutos; GIF y vídeo transparente a 1080p | MP4 y WebM hasta 4K y 90 fps, sin límite de duración; WebM transparente; GIF hasta 1080p |

**Sin comparar**, porque exige cuenta o pago: su pestaña de audio con un sonido
puesto, su ventana de exportar vídeo y lo que ocurre al abrir una de sus
plantillas animadas. Lo nuestro sigue ahí el estilo del resto.

### Lo que no está

- **Nube y equipo.** Según el plan, shots.so da 2, 5 o 20 GB y un espacio
  compartido. Los mockups viven en el navegador donde se crean; si se borran sus
  datos, se pierden.

### Distinto a propósito

- **Columnas de 264 px**, y no de 220: Sebastián las pidió más anchas
  (KUVO-1132). Las miniaturas y las tarjetas crecen con ellas.
- **«Nuevo»** abre una hoja con tamaños y plantillas; el anterior queda en
  Recientes.
- **Vista previa** a pantalla completa con flechas entre diapositivas o, en un
  vídeo, con su barra de tiempo; la suya solo esconde los paneles.
- **Las entradas y salidas del mockup se ven en la línea de tiempo**, como un
  fundido sobre el dispositivo, y se alargan arrastrando.
- **Al elegir una transición**, la vista se para justo antes del corte: así se
  puede seguir editando la diapositiva.
- **Borrar una diapositiva** no pide confirmación: se deshace.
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
3. **La librería encoge hasta 1 px cada tamaño de letra y redondea los anchos**:
   un texto de varias líneas salía más pequeño y arrastraba al mockup.
   `renderSlide.tsx` le pasa el tamaño como `FONT-SIZE`, que no reconoce y copia
   tal cual, y fija antes los anchos y los saltos de línea.

Tampoco admite `backdrop-filter`: el cristal se hace pintando el fondo otra vez
detrás del marco. Y cuatro más, estas de Chrome:

- **`box-shadow` no difumina más de 256 px reales.** A 4K y 6K la sombra salía
  corta. `splitShadow` aparta las capas grandes y `WideShadow.tsx` las pinta con
  `filter: blur()`.
- **Con «reducir movimiento», las transiciones se quitan con `transition: none`.**
  Dejarlas en 0,01 ms hace pasar un fotograma por el valor anterior, y lo que se
  mide justo entonces sale mal.
- **Los dibujos en perspectiva salen mal al pintarlos en un lienzo**: los
  degradados se descolocan y los trazos engordan. `Flat.tsx` dibuja antes en
  plano el cuerpo del dispositivo y los iconos de la ventana. Sus lienzos piden
  `willReadFrequently`; sin ello, el vídeo tarda hasta cuarenta veces más.
- **En pantalla, nada se enmascara fuera de la caja de su elemento.** Mientras un
  mockup o un texto se descubre, su caja abarca lo que le sobresale: la sombra,
  las esquinas inclinadas o el resplandor. Se amplía con relleno y margen
  negativo; un borde se redondea a píxeles enteros y mueve el contenido.

### Vídeo

- **Cada fotograma se dibuja con HTML-in-Canvas** (`drawElementImage`), que de
  momento solo tiene Chrome: 12 segundos salen en 4 a 1080p y 30 fps, y en 20 a
  4K y 60 fps. En los demás navegadores se hace una imagen por fotograma, y tarda
  bastante más.
- **Un `<canvas>` dentro de otro pierde su posición** al dibujarlo así: el vídeo
  de los dispositivos necesita su propio `transform`.
- **Lo que se mueve solo depende del segundo de la diapositiva** y de nada más:
  VFX, sombras, texturas y tintas salen iguales en pantalla y en el archivo. Se
  dibujan en un lienzo propio (`LivePicture.tsx`) con un único contexto de WebGL.
  Las tintas se pintan una vez, en espejo para que no haya costura, y lo que
  corre es su posición.
- **Una imagen animada entra como vídeo** (`moving.ts`), sea GIF, APNG o WebP: el
  navegador la mueve a su aire y no deja pararla. De fondo, de marca de agua o
  entre las letras se queda en su primer fotograma.
- **Un WebM de ritmo desigual dice lo que dura cada fotograma** (`BlockDuration`).
  Con una duración por defecto, Chrome enseña el anterior al parar el vídeo.
- **Se comprime por programa** (`prefer-software`). Con la gráfica, los colores
  salían en rango completo y los primeros fotogramas en 4K, borrosos.
- **WebM transparente**: VP9 con dos codificadores, uno para el color y otro para
  la transparencia. MP4 no la admite.
- **GIF transparente**: cada píxel se ve o no se ve, sin término medio. Las
  sombras salen punteadas.
