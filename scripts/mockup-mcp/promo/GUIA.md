# Guion del promo

Un anuncio de la app, no una demostración. Entre 25 y 45 segundos, con música, rótulos enormes, la app real en un móvil 3D y una voz que dice poco. El guion va en `promo.json`, en la carpeta de la receta.

Sale de estudiar cinco promos de referencia. Lo que tienen en común, medido:

- Algo cambia en pantalla cada 0,5–2,5 s. Ningún plano aguanta más de 3 s quieto.
- Manda el texto: de 2 a 5 palabras cada vez, a toda pantalla o al lado del aparato.
- La interfaz se saca del móvil y se enseña gigante. Nunca un móvil entero con letra pequeña.
- Todo cae en el golpe de la música, y una escena se convierte en la siguiente.
- La app aparece antes de 8 s. Antes va el problema.

## Orden de trabajo

1. `scout_app` en los dos dispositivos. Devuelve una hoja con todas las pantallas y las piezas numeradas, con su selector. Mírala entera antes de escribir nada. `missing` son fichas que necesitan un identificador: pide una en `paths`. `redirected` son rutas que llevan a otra.
2. Lee el brief y el código de las pantallas que dudes. Rellena `idea`.
3. Escribe `promo.json` y llama a `narrate_film`. Valida, genera la voz y avisa en `notes` de lo que no parece un promo. Arréglalo.
4. `record_film`. Rueda todo en medio minuto. Si hay `failures`, corrige el selector y repite.
5. `film_stills`. Revisa la hoja como quien monta. Con `seconds` y hasta seis instantes, los cuadros salen grandes.
6. `render_film`. Deja en `out/video` el MP4, otra versión sin voz y los subtítulos.

## Qué enseñar

Elegir bien vale más que cualquier efecto. Responde a esto en `idea`, en este orden:

| Campo | Pregunta | Cómo se encuentra |
|---|---|---|
| `para` | ¿Quién la abre y en qué momento? | El rol con más pantallas, no el administrador |
| `dolor` | ¿Qué hacía antes, sin la app? | Algo que cualquiera ha sufrido. Da el gancho |
| `promesa` | ¿Qué cambia? | Una frase que diría esa persona, sin tecnicismos |
| `momento` | ¿Qué pantalla no tiene nadie más? | La que se mueve, cambia de color o responde al dedo. Es el centro del vídeo |
| `acciones` | ¿Qué 2–4 gestos llevan del problema a la solución? | El camino feliz completo, sin login ni pasos de relleno |
| `fuera` | ¿Qué no se enseña? | Datos reales, administración, pantallas vacías o repetidas |

Y estas decisiones:

- **Un solo recorrido.** Una app con diez funciones vende una. Las demás pasan por el muro.
- **Enseña el resultado, no el botón.** Tras cada gesto, `then` lleva la cámara a lo que ha cambiado.
- **Dispositivo**: el que use su público. Si en ordenador se ve la misma columna centrada, solo móvil.
- **Descarta** listas vacías, formularios largos, ajustes, textos legales y todo lo que tarde en entenderse.
- **No inventes.** Nada de cifras, clientes ni funciones que no estén en la app.

## Estructura

| Parte | Segundos | Escenas |
|---|---|---|
| Gancho: el problema | 0–7 | `hook`, `pains` |
| La app se presenta | 7–11 | `reveal` |
| Las acciones clave | 11–27 | `use` ×3–4, con al menos un `lift` |
| Todo lo demás, de golpe | 27–33 | `beats`, `wall`, `trio`, `cloud` o `word` |
| Cierre | 33–38 | `end` |

Es un punto de partida. Cambia el orden si la app lo pide, pero no repitas la misma composición dos veces seguidas.

## Formato

```json
{
  "title": "Nombre del proyecto",
  "idea": { "para": "…", "dolor": "…", "promesa": "…", "momento": "…", "acciones": ["…", "…"], "fuera": "…" },
  "bpm": 120, "music": "impulso", "voice": "canal",
  "theme": { "accent": "#0092c7", "deep": "#06344f", "soft": "#f2b48c", "paper": "#f3f8fb", "ink": "#08192a" },
  "brand": { "name": "Nombre", "icon": { "path": "/", "target": "img[alt*='ogo']", "device": "móvil" }, "tile": "#ffffff", "url": "dominio.com" },
  "screens": { "citas": { "path": "/citas", "pieces": { "lista": "div.card" } } },
  "shots": [
    { "kind": "hook", "ground": "oscuro", "beats": 8, "lines": ["Te duele la *espalda*.", "Y encima toca *llamar*."], "say": "Te duele la espalda. Y encima, toca llamar." },
    { "kind": "reveal", "ground": "suave", "beats": 9, "screen": "citas", "text": "Tu cita, *en el móvil*" },
    { "kind": "use", "ground": "claro", "path": "/reservar", "side": "izquierda", "steps": [
      { "do": "tap", "target": "text=Seguimiento", "focus": ".card", "text": "Elige *qué necesitas*", "beats": 4 },
      { "do": "lift", "target": [".fila >> nth=0", ".fila >> nth=1"], "text": "Precios *claros*", "beats": 4 } ] },
    { "kind": "end", "ground": "claro", "beats": 10, "text": "Tu espalda, en *buenas manos*", "call": "Pide tu cita" }
  ]
}
```

- **Golpes**: a 120 ppm, dos por segundo. Todo dura golpes enteros para caer con la música.
- **`*asteriscos*`**: lo que va en el color de la marca. Una parte por rótulo.
- **theme**: los colores de la app. `accent` es el de sus botones, `deep` uno oscuro de la misma familia, `soft` un contraste cálido, `paper` su fondo claro e `ink` su tinta.
- **ground**: `claro`, `suave` (tono pastel), `vivo` (el color de la marca a pantalla completa) u `oscuro`. Cambia con cada idea. Entra en círculo desde donde se ha tocado.
- **music**: `impulso` (por defecto), `brillo` (alegre) o `noche` (elegante). `bpm` entre 112 y 128.
- **say**: una frase corta, en escenas sueltas. Si dice lo mismo que el rótulo, las palabras aparecen cuando suenan. Con `"voice": "no"` va solo con música.
- **brand.icon**: si es una imagen se usa su archivo original. `tile` es el color de la ficha: el logotipo tiene que verse sobre él.

### Escenas

| `kind` | Qué se ve | Campos |
|---|---|---|
| `hook` | Una o dos frases a pantalla completa | `lines`, `pieces` |
| `pains` | De dos a cuatro tarjetas con icono, que se caen cuando llega la app | `items: [{ icon, text }]`, `text` |
| `reveal` | El logotipo llena la pantalla, resulta ser la pantalla de un móvil, y el móvil gira hasta ponerse de frente | `screen`, `text` |
| `use` | La app en uso, de cerca y en ángulo | `path` o nada para seguir donde se quedó, `start`, `side`, `steps` |
| `word` | Una palabra enorme detrás del aparato, que da una vuelta con cada una | `words: [{ word, screen }]`, `each` |
| `trio` | El aparato se abre en tres | `screens` (3), `text` |
| `wall` | Muro de móviles en movimiento. El del centro cambia de pantalla con cada golpe | `screens` (3–10), `text` |
| `cloud` | Piezas de la app flotando alrededor de una frase | `pieces`, `lines` |
| `beats` | Una palabra por golpe, cambiando el fondo entero | `words`, `each` |
| `end` | El aparato se encoge y se convierte en el icono. Lema y botón | `text`, `call`, `screens` (2, a los lados) |

Los iconos de `pains` son de Tabler (`IconClock`, `IconPhoneOff`…).

### Pasos de `use`

| `do` | Qué hace |
|---|---|
| `tap` | Toca `target` |
| `drag` | Arrastra de `target` a `to` sin levantar el dedo. Para barras, mapas y carruseles |
| `type`, `press` | Escribe `value` o pulsa una tecla |
| `scroll` | Centra `target` o baja `value` píxeles |
| `lift` | Saca de la pantalla una pieza, o hasta cuatro en abanico, y la pone delante |
| `look` | Solo mueve la cámara |

- `focus` es lo que encuadra la cámara. `then`, lo que encuadra después del gesto.
- `angle`: `frente`, `izquierda`, `derecha`, `picado`, `mesa` o `contrapicado`. Si no se pone, se alternan.
- `zoom` entre 1 y 2,6. Sin él, el elemento llena su lado del cuadro. Si el aparato pisara el texto, se aparta solo.
- `act` es el golpe en el que ocurre el gesto. La cámara llega antes.
- `keep` recorta la pieza de `lift` por abajo: `0.7` enseña el 70 % de arriba. Úsalo si `hide` deja un hueco en blanco.
- `save` guarda la pantalla al acabar el paso, o la pieza de `lift`, para usarla en `wall`, `end` o `cloud`.
- `start` son gestos previos que no se ruedan. Mete ahí los «Continuar» y «Siguiente»: no aportan nada.

`target` es un selector de Playwright, una lista o un punto `[x, y]` en fracciones de la pantalla.

## Revisión antes de montar

Mira la hoja y contesta. Si alguna falla, se corrige y se vuelve a mirar:

1. ¿Se entiende qué es la app sin sonido y sin leer nada más?
2. ¿Está el `momento` en grande, y dura al menos 2 s?
3. ¿Cada rótulo se lee de un golpe y no lo pisa el aparato?
4. ¿Hay dos escenas seguidas con la misma composición y el mismo fondo?
5. ¿Queda algún plano con medio móvil vacío o con el botón en vez del resultado?
6. ¿Sale algún dato real: nombre, calle, teléfono, cara o matrícula? Ese plano se quita.
