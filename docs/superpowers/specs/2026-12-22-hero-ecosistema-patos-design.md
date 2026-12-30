# Hero: ecosistema de patos

El Hero de la portada muestra cómo vive una familia de patos en una escena cenital
pixel-art integrada con la página. La actividad de GitHub es el río.

Este documento explica el **cómo**. El estado y las horas están en Notion
(`KUVO · Centro de Proyectos`, proyecto `PRY-10`).

## Reglas de la escena

- Vista estrictamente cenital, también en los assets nuevos.
- El agua usa los colores medidos de `public/images/pond.webp`.
- Lo que toque el río se dibuja siguiendo su cauce y con su paleta (ver
  `terrain.ts`). Nada de dibujos rígidos pegados encima: el cauce cambia con los
  datos y con la pantalla.
- La zona del texto y de los botones queda limpia: el Hero existe para que un
  cliente pulse «Cuéntame tu Proyecto».
- Como máximo dos animales haciendo algo llamativo a la vez.
- La escena de tierra y los patos solo existen a partir de 1280 px.
- El Hero no lleva cuadrícula de fondo: sus líneas planas rompen la vista cenital
  y se transparentan a través del nombre.
- Con movimiento reducido (`prefers-reduced-motion`), la escena queda quieta.
- La portada no muestra commits. En el río solo están los carteles de madera:
  los barquitos de papel se quitaron porque no se reconocían.
- La noche la marca la hora de quien visita: atardece a las 19:30 y amanece a
  las 8:30. De noche no hay salidas al baño, la familia duerme y puede rondar el
  zorro. Para probarlo: `?hora=23`, `?lluvia=1` y `?zorro=1`.
- De vez en cuando viene un ciervo, de día o de noche. Para verlo enseguida:
  `?ciervo=1`, o `?ciervo=solo`, `?ciervo=familia` y `?ciervo=cria` para elegir
  la visita.
- La página de desarrollo nunca se deja rota: primero llega el asset y después
  el código que lo importa.

## Arquitectura

- **Rutina y movimiento separados.** `duck-ai.ts` pasa de las mil líneas. La
  rutina decide qué quiere hacer la pata y el movimiento decide cómo llega.
- **Director de escena.** Un único sitio decide qué animal actúa y cuándo, y
  hace cumplir el límite de dos a la vez.
- **Una capa de sprites común** para los animales pequeños, en vez de un lienzo
  por animal.
- **El camino al baño se calcula sobre el cauce real** (`duck-route.ts`): el río
  cambia con los commits y con la pantalla, así que no hay coordenadas fijas.
- **La vida del estanque trabaja en coordenadas del documento** (`pond-life.ts`,
  sin DOM), para que cada animal siga en su sitio al hacer scroll. Se pintan en
  tres alturas: bajo los nenúfares, entre los nenúfares y los patos, y en el aire.
- **Los patos y la escena de tierra, también.** Se mueven con la página; solo los
  lienzos de animales pequeños son de ventana y convierten al pintar.
- **Por debajo de 1280 px no se arranca nada** (`use-wide-scene.ts`): ni se
  descarga `three` ni se simula a la familia.
- **Los carteles del río se apartan solos** si dos proyectos caen juntos
  (`spreadSigns` en `RiverSign.tsx`).
- Los assets se generan con scripts de `scripts/assets/` y van a
  `public/images/scene/`.

## Rutina diaria

Nido, mamá llama a los patitos, fila por la orilla del río (no por encima del
título), baño en el lago, vuelta nadando en fila río abajo, salida por la playa junto
al prado y otra vez al nido. Los patitos no salen de la zona del nido salvo
para ir al baño con su madre.

- **Mamá:** empolla, vigila y recupera al que se escapa, da de comer, se asea,
  abre las alas si el cursor se acerca a las crías, los refugia cuando pasa la
  cigüeña y duerme de noche.
- **Patitos:** se persiguen, dan saltitos, picotean, uno echa la siesta y otro
  intenta escaparse.
- **En el estanque:** mientras mamá se baña (unos 22 s) juegan a su aire: se
  persiguen, meten la cabeza con el culo en pompa, chapotean y dan vueltas. Antes
  de irse, ella hace «cuac» y vuelven a la fila.

## El ciervo y su cría

Un ciervo entra por cualquier borde que no sea agua, bebe en el lago, pasea por
la pradera y se va por otro lado. Hay tres visitas: solo, con su cría, o la cría
llega perdida y el padre sale a buscarla.

- **`deer-ground.ts`** pone una rejilla de costes sobre el Hero y busca el
  camino, porque el cauce, las losas y el texto cambian con los datos y con la
  pantalla. El agua no se pisa: el río se cruza de un salto, y solo si no hay
  camino por tierra. Las letras no se cruzan; si las roza, pasa por detrás.
- **`deer.ts`** es el movimiento y los gestos. Cada acción es un generador, así
  que los guiones de **`deer-visit.ts`** se leen de arriba abajo.
- **`deer-model.ts`** son los modelos vóxel, con el kit, la cámara y las luces
  de los patos. `HeroDeerLayer.tsx` los pinta y lleva el calendario; entre
  visitas no hay ningún bucle de animación.
- Pide turno al director de escena durante toda la visita: cuenta como uno de
  los dos animales llamativos.
- Mira al cursor si se acerca y, si se le echa encima, se va al trote a otro
  sitio. Cede el paso a los patos, y los peces y la rana se apartan de él.

## Fases

| Fase | Opus 5.6 (nivel medio) | Sonnet 5.6 |
|---|---|---|
| 0 Cimientos | | Commit de partida, separar rutina y movimiento, director y capa de sprites |
| 1 Escenario | Playa, charco, árbol con nido de cigüeña, juncos y flores | Colocación por tamaño de pantalla y densidad según commits |
| 2 Rutina | | Nido, baño, vuelta nadando río abajo y chapoteo |
| 3 Mimos | Poses 3D y efectos (gotas, corazones, «z») | Comportamientos de mamá y patitos |
| 4 Animales | Peces, ranas y nenúfares, tortuga, gorrión, mariposas | Su comportamiento y la relación con los patos |
| 5 Tus proyectos | Carteles de madera | Carteles con enlace |
| 6 Ambiente y noche | Nubes, hojas, chaparrón, luz nocturna, luciérnagas, zorro | Hora real, dormir y defender el nido |
| 7 Remate | | Ajuste a 1280–1440 px, rendimiento, accesibilidad, `next build` y PR |

## Reparto de agentes

- **Opus 5.6**, como subagente: dibujos, poses 3D, efectos y luz.
- **Sonnet 5.6**, en la conversación: comportamiento, integración, pruebas y
  comprobación en el navegador.
- En cada fase entrega primero Opus e integra después Sonnet, sin que los dos
  toquen el mismo archivo a la vez.
- Cada fase termina con `tsc`, `vitest`, `eslint`, capturas y la revisión de
  Sebastián.
