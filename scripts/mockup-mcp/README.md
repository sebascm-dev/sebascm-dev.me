# Mockups y vídeo con agente

Un servidor MCP que clona un proyecto desde GitHub, lo arranca en tu ordenador con datos inventados y saca de ahí mockups y un vídeo promocional. La web que se ve es la real. Los datos, no.

## Instalación

Hacen falta Node 22 o superior, Chrome y Git con acceso de lectura al repositorio. Para el vídeo, además, `ffmpeg`, Python y el proyecto `reels-motion-ai` en la carpeta de al lado, con su narrador instalado.

```
npm ci
npm ci --prefix scripts/mockup-mcp
```

El servidor está declarado en `.codex/config.toml` y `.mcp.json`. Tras actualizarlo, abre una sesión nueva de Codex o Claude Code.

## Uso

1. Guarda la ficha con su repositorio y genera el plan desde GitHub.
2. En Galería pulsa «Crear y copiar prompt» para los mockups, o en la pestaña del vídeo «Crear y copiar prompt de vídeo». Los dos comparten sesión, que dura dos horas. El prompt lleva un token: no lo compartas.
3. Abre el agente en la raíz del portfolio y pega el prompt.
4. Los mockups llegan a la bandeja privada de Galería. El vídeo queda en `out/video`, con sus subtítulos. Tú decides qué se sube.

Los trabajos largos devuelven `pending` y se repite la llamada. La primera preparación de un proyecto tarda unos dos minutos. Las siguientes, unos segundos.

## La demo local

`prepare_demo` clona el último commit en `%LOCALAPPDATA%/portfolio-demos/<dueño>--<repositorio>`, instala las dependencias sin ejecutar sus scripts, crea una base de datos PostgreSQL en memoria, compila y arranca.

- La web no recibe ninguna variable de tu equipo. Las que pide y la receta no define se rellenan con valores falsos.
- Un guardia corta cualquier conexión que no sea local. `prepare_demo` devuelve en `blocked` a qué servicios ha intentado llamar.
- El navegador solo habla con la demo y no entra en rutas de administración.
- Los archivos `.env` del repositorio se borran del clon.

El guardia evita fugas por descuido. No es una jaula para código hostil: úsalo solo con repositorios tuyos.

Para liberar espacio, borra la carpeta del proyecto en `portfolio-demos`.

## Receta

Cada proyecto necesita una receta en `demos/<dueño>--<repositorio>/`, en minúsculas. Las escribe el agente la primera vez. Solo se versiona la del portfolio, porque este repositorio es público.

| Archivo | Para qué |
|---|---|
| `demo.mjs` | Datos y arranque |
| `mocks.mjs` | Respuestas de servicios externos. Opcional |
| `public/` | Imágenes inventadas, que se copian a `public/` del clon. Opcional |
| `promo.json` | Guion del promo. Su formato está en `promo/GUIA.md` |
| `film.json` | Guion de la demo narrada, si se pide. Su formato está en `film/GUIA.md` |

`demo.mjs` exporta un objeto. Todo es opcional:

| Campo | Qué es |
|---|---|
| `env` | Variables que la web necesita con un valor concreto |
| `schema` | `'drizzle'`, la carpeta de las migraciones o el propio SQL. Sin él se buscan en `supabase/migrations`, `drizzle`, `db/migrations` y `prisma/migrations` |
| `seed({ now })` | SQL con los datos inventados. Usa `now` para que las fechas sean siempre recientes |
| `ready` | Expresión que es verdadera cuando la pantalla está lista |
| `hide` | Selectores que no deben salir |
| `build`, `start` | Órdenes, si no es una web Next.js. `start` debe escuchar en `127.0.0.1` y el puerto `PORT` |

`mocks.mjs` exporta por defecto una función que recibe cada `Request` externa y devuelve una `Response`, o nada para bloquearla.

La base de datos es PostgreSQL sin los servicios de Supabase. Si la web llama a su API o a su acceso, contéstalo en `mocks.mjs`.

Los datos tienen que ser creíbles y no parecerse a nadie: nombres, negocios, importes y fotos inventados, correos en `example.com`. Tras cambiar la receta, `prepare_demo({ restart: true })`.

## Mockups

`capture_screen` admite hasta ocho vistas por llamada, con pasos `click`, `hover`, `fill`, `press`, `scroll`, `wait`, `gone` y `pause`. `hover` acepta en `value` un punto del elemento, como `0.7,0.5`.

`create_mockup` elige plantilla y fondo según el propósito y los dispositivos. Cada pieza sale a 2560 × 1440. `detail: [inicio, alto]` amplía una zona del móvil al lado. `apart` separa portátil y móvil cuando uno tapa al otro. Dos ordenadores se componen como díptico. `upload_asset` exige haber revisado la pieza.

## Vídeo

Hay dos formatos:

| Formato | Qué es | Guion | Sale en `out/video` |
|---|---|---|---|
| Promo, por defecto | Anuncio de 25 a 45 s: rótulos grandes, la app en un móvil 3D y cada corte en un golpe de la música | `promo.json` | `<receta>-promo.mp4`, otro `-promo-sin-voz.mp4` y los subtítulos |
| Demo | Explicación narrada paso a paso, solo si se pide | `film.json` | `<receta>.mp4` y los subtítulos |

Las herramientas, en orden: `film_guide`, `scout_app`, `narrate_film`, `record_film`, `film_stills` y `render_film`. `scout_app` recorre la app y devuelve una hoja con sus pantallas y piezas para decidir qué enseñar. También sin agente:

```
node promo/cli.mjs <dueño>/<repositorio> [mira|voz|rueda|cuadros|monta|sonido|todo] [segundos]
node film/cli.mjs <dueño>/<repositorio> [voz|graba|cuadros|monta|video] [escenas]
```

- **Rodaje del promo**: el reloj de la web se para y avanza cuadro a cuadro, así que sus animaciones salen a 60 fps y a cuatro veces la resolución. Una app entera se rueda en medio minuto.
- **Montaje del promo**: unos tres minutos. `sonido` rehace solo la mezcla, en segundos.

- **Voz**: se genera en la gráfica con el narrador de `reels-motion-ai`. Si está en otra carpeta, indícala en `REELS_HOME`. Por defecto usa la voz propia de KUVO, `videos/_voice/kuvo-own-ref.wav` de ese proyecto. La de `film/voice` es una alternativa. Las dos permiten uso comercial.
- **Música y efectos**: originales, compuestos por código. Sin licencias de terceros.
- **Montaje**: Remotion, gratuito para particulares y empresas de hasta tres personas. Con más, necesita licencia.

## Conexión con producción

El MCP usa `https://sebascm-dev.vercel.app/api/mockup-agent` para leer el plan y dejar propuestas. Para otra instalación define `PORTFOLIO_ORIGIN` con un origen HTTPS de confianza o un servidor local con puerto. No sigue redirecciones ni necesita credenciales de la base de datos, R2 o el administrador.

El primer lote crea el esquema privado `portfolio_private` y sus dos tablas. La cuenta de `DATABASE_URL` debe poder crearlo y referenciar `public.projects`. Mantenlo fuera de los esquemas expuestos por Supabase. Se admite un lote por proyecto, con hasta 32 WebP de 4 MB. El cron de mantenimiento elimina los caducados.

Durante dos horas el agente puede leer el plan, listar órdenes y pies, y proponer imágenes. La API guarda solo un resumen SHA-256 del token. Las propuestas quedan siete días en la bandeja y aprobarlas exige sesión de administrador. El servidor valida el formato y los metadatos, pero no puede demostrar el origen de los píxeles: revisa las imágenes antes de aprobarlas.

En desarrollo, los lotes creados desde localhost se guardan en `~/.portfolio-mockups/inbox` y solo valen en la misma máquina.

## Pruebas

`npm test --prefix scripts/mockup-mcp` crea un repositorio mínimo, lo arranca y recorre captura, mockup, bandeja local y el rodaje del vídeo. No usa la red ni sube nada.

Para probar la API con PostgreSQL, usa una base vacía llamada `mockup_test` en `127.0.0.1`, define `MOCKUP_TEST_DATABASE` y ejecuta `npx vitest run remote-inbox`. La prueba revierte su transacción.
