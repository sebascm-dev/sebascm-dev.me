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
- **Nada de recursos ajenos.** Ni fotos, ni renders, ni iconos de shots.so. Los
  fondos los genera `scripts/mockup-backgrounds.mjs` y los dispositivos son CSS.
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

Revisado en Chrome el 24-12-2026: a 2560 px con los dos editores abiertos, y
el nuestro además a 1440, 1280, 820 y 390 px.

| Parte | Resultado |
|---|---|
| Distribución, medidas, colores y tipografía | Igual |
| Pestañas Diapositiva, Mockup y Texto, con su columna derecha en vivo | Igual |
| Zoom, inclinación, pad, perspectiva y composiciones | Igual |
| Estilos del marco, bordes, sombra con dirección de luz | Igual |
| Combinaciones y dispositivo distinto en cada hueco | Igual |
| Fondos, Magic, looks, VFX, Portrait, marca de agua y escena | Mismas opciones, dibujadas por nosotros |
| Textos: fuentes, degradados, posición y plantillas | Igual, con textos en español |
| Diapositivas, plantillas, recientes, vista previa y atajos | Igual |
| Exportar en PNG, JPEG y WebP a 1x, 2x y 3x, y copiar | Igual, sin marca de agua ni pago |
| Ventanas estrechas | Propio: el lienzo queda fijo arriba y los ajustes se deslizan debajo |

Lo que sigue siendo distinto:

- **Dispositivos.** Los de shots.so son fotos; los nuestros son CSS. De frente
  se parecen mucho; de cerca, los suyos tienen más textura en el metal, las
  correas y los teclados.
- **Fondos y sombras.** Los suyos son fotos y renders; los nuestros, formas
  generadas por código. El estilo es el mismo, no las imágenes.
- **Vídeo y animación.** Fuera del alcance.
- **Cuenta y nube.** Los mockups viven en el navegador donde se crean; si se
  borran sus datos, se pierden.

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
detrás del marco.
