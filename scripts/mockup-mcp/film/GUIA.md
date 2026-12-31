# Guion del vídeo

`film.json` va en la carpeta de la receta. De ahí sale todo: la voz se genera en la gráfica, la web clonada se graba en directo y Remotion lo monta en 1080p a 60 fps. Quien lo ve no sabe de informática.

## Orden de trabajo

1. Mira la web con `load_demo` en los dos dispositivos y anota los controles que existen.
2. Escribe el guion y llama a `narrate_film`. Devuelve el segundo de cada palabra.
3. `record_film`. Corrige lo que venga en `failures` y en `late` y repite solo esas escenas con `scenes`.
4. `film_stills` y revisa cada cuadro. Con `seconds` miras un instante concreto.
5. `render_film`. Deja el MP4 y los subtítulos en `out/video`.

## Contar

- De 35 a 60 segundos y de 6 a 9 escenas. Una idea por escena, entre 8 y 25 palabras.
- Empieza por el problema o la idea, no por el nombre. Cierra con una invitación breve.
- Frases que diría una persona. Nada de «plataforma», «solución integral» ni «experiencia».
- La voz cuenta para qué sirve. La imagen enseña cómo. No leas en voz alta lo que ya pone la pantalla.
- Solo lo que se ve. Sin cifras, clientes ni resultados que no estén en la web.
- Escribe los números y las siglas como se dicen.

## Formato

```json
{
  "title": "Nombre del proyecto",
  "mood": "calma",
  "theme": { "dark": "#06110f", "deep": "#0e3533", "accent": "#5eead4", "soft": "#e9c58b" },
  "hide": [],
  "scenes": [
    { "kind": "title", "say": "…", "heading": "Titular corto", "path": "/", "steps": [{ "at": "palabra", "do": "camera" }] },
    { "say": "…", "path": "/", "transition": "fade", "steps": [
      { "at": "agenda", "do": "camera", "target": "main form", "zoom": 1.6 },
      { "at": "hora", "do": "click", "target": "button:has-text('10:30')" },
      { "at": "confirma", "do": "focus", "target": "[role=status]", "text": "Reserva confirmada" } ] },
    { "kind": "cards", "say": "…", "heading": "Tres pasos", "items": [{ "at": "eliges", "title": "Eliges hora" }] },
    { "kind": "end", "say": "…", "path": "/", "text": "Invitación", "chips": ["Next.js"] }
  ]
}
```

- **theme**: colores del proyecto. `dark` y `deep` son el fondo, `accent` resalta y `soft` da calidez.
- **mood**: `calma` o `ritmo`. La música se compone para la duración exacta y no tiene licencia ajena.
- **voice**: `canal` por defecto, la voz propia de KUVO. `libre` es otra voz sintética. Las dos permiten uso comercial.
- **pace**: palabras por minuto como mucho, 190 si no se indica. Bájalo solo si el vídeo pide más calma: frena la voz.
- **hide**: selectores que no deben grabarse, como un cursor propio de la web. El montaje dibuja el suyo.

### Escenas

| `kind` | Para qué |
|---|---|
| `title` | Apertura. Con `path` la web espera detrás, tumbada y a oscuras. Un paso `camera` la pone de frente |
| `screen` | La web en uso, en `ordenador` o `móvil`. `heading` pone un rótulo. En móvil ocupa el lado izquierdo |
| `cards` | Una idea que no se ve en pantalla. Cada ficha entra en su palabra |
| `end` | Cierre con el nombre, `text` y `chips` |

`continues: true` sigue en la página donde acabó la escena anterior. `start` son pasos previos que no se graban, para llegar a un estado.

`transition` es cómo entra la escena: `glide` desliza, `dive` se acerca, `fade` funde y `wipe` pasa una cortina. Usa `wipe` para comparar dos estados de la misma pantalla: hereda el encuadre anterior. Usa `fade` después de un `title` que ya ha puesto la web de frente.

### Pasos

`at` es una palabra de la locución o los segundos desde que empieza. Si la palabra se repite vale la siguiente a la del paso anterior, y `río#2` pide la segunda. El gesto se adelanta 0,35 s. Cámbialo con `before`.

| `do` | Qué hace |
|---|---|
| `camera` | Encuadra uno o varios elementos. Sin `target` vuelve al plano general |
| `move`, `click`, `type`, `press` | Ratón y teclado de verdad. En móvil, el clic es un toque |
| `scroll` | Centra un elemento o baja `value` píxeles en `seconds` |
| `focus` | Oscurece lo demás y pone una etiqueta con `text` |
| `note` | Ficha con `title` y `text` |
| `open`, `wait` | Abre otra ruta o espera |

`target` es un selector de Playwright, una lista de selectores o un punto `[x, y]` en fracciones de la pantalla.

## Criterio de montaje

- Un gesto por idea. Si la voz corre, quita gestos: un paso no empieza hasta que acaba el anterior.
- Acerca la cámara cuando haya que leer. Entre 1,4 y 1,9 en ordenador, hasta 1,5 en móvil.
- `focus` una vez por escena como mucho, y sobre un elemento pequeño.
- Alterna ordenador y móvil. No repitas pantalla salvo para mostrar un cambio.
- Revisa que los subtítulos no tapen lo que se cuenta y que no quede ningún dato real.
