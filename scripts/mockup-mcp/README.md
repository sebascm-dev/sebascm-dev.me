# Capturas con agente

El servidor local usa Node 22 o superior, Chrome y Git con acceso de lectura al repositorio. Desde la raíz del portfolio, instala las dependencias con `npm ci` y `npm ci --prefix scripts/mockup-mcp`. Abre una sesión nueva de Codex o Claude Code tras actualizar el MCP. El motor de composición se empaqueta en memoria en el ordenador.

## Conexión con producción

El MCP usa por defecto `https://sebascm-dev.vercel.app/api/mockup-agent`. Para probar otra instalación, configura `PORTFOLIO_ORIGIN` en el entorno del proceso MCP con el origen HTTPS de confianza o un servidor de pruebas HTTP en localhost con puerto. No sigue redirecciones. No necesita credenciales de PostgreSQL, R2 ni del administrador.

El primer lote de producción crea el esquema privado `portfolio_private` y sus dos tablas en la base de datos del portfolio. La cuenta de `DATABASE_URL` debe poder crear ese esquema y referenciar `public.projects`. Mantén el esquema fuera de los expuestos por Supabase. Se admite un lote por proyecto, con hasta 32 WebP QHD de 4 MB cada uno. El cron de mantenimiento elimina los lotes caducados. Cierra el lote al acabar para recuperar espacio antes.

## Uso

1. Guarda la ficha con su repositorio de GitHub y prepara el plan de capturas. En Galería pulsa «Crear y copiar prompt».
2. Abre Codex o Claude Code en la raíz del portfolio con el MCP actualizado y pega el prompt. Contiene un token temporal. Evita compartirlo. El servidor se declara en `.codex/config.toml` y `.mcp.json`.
3. `prepare_demo` clona sin directorio de trabajo y devuelve el commit y las rutas disponibles. `load_demo({path})` compila en memoria la página y sus layouts desde los objetos Git. La interfaz solo admite rutas fijas de Next.js App Router con módulos compatibles. Las dependencias se resuelven desde el estudio. Las acciones de datos admitidas se sustituyen por funciones locales predefinidas. Chromium se mantiene sin red. Los servicios externos como OAuth pueden quedar ocultos. Si falla la compilación, omite esa pantalla y comunica la causa. Nunca reconstruyas el diseño. Para recorrer una secuencia usa una primera ruta y después pasos sin ruta, conservando el estado. Si una vista requiere servicios reales, déjala pendiente. Al terminar llama a `finish_demo` para retirar la copia local. Si el proceso termina abruptamente, puede quedar una carpeta temporal `portfolio-captures-*`.
4. Reabre Galería en el administrador desde cualquier dispositivo. Revisa las propuestas y aprueba las que quieras subir. La biblioteca usa URLs públicas. Elige la portada y guarda la ficha para mostrar la selección. Cerrar el lote revoca el acceso y elimina lo pendiente.

## Qué viaja

Durante dos horas el agente puede leer el plan de una ficha, listar órdenes y pies, y proponer WebP. La API solo guarda un resumen SHA-256 del token. Los archivos enviados y los metadatos de origen quedan en la bandeja privada siete días. La aprobación exige una sesión de administrador. El MCP comprueba las rutas y el commit localmente. El servidor valida el formato y la coherencia de los metadatos, pero no puede demostrar el origen de los píxeles de un cliente modificado. Comprueba las imágenes antes de aprobarlas.

En desarrollo, usa `npm run dev -- --port 3124`. Los lotes creados desde localhost permanecen en `~/.portfolio-mockups/inbox` y requieren la misma máquina. Git usa su autenticación local. El navegador de la demo está aislado, el terminal del agente conserva sus permisos habituales.

## Composición

Usa `get_project_brief` una vez. Si una composición trae `accessory`, usa `create_mockup` con su `order` y una sola captura verificada del dispositivo `capture`. El estudio añade automáticamente un correo de confirmación de ejemplo junto al móvil o un recordatorio de calendario de ejemplo junto al portátil. Nunca recrees la interfaz de la app. Agrupa hasta ocho vistas por dispositivo con `capture_screen`. Con `create_mockup`, omite la plantilla para que se elija en función del propósito y los dispositivos. Crea una composición por cada captura y otra por cada idea. Respeta su contenido, dispositivo y número de orden. Para móvil usa `detail: [inicio, alto]` en porcentajes para ampliar la zona relevante junto al teléfono. Cada mockup es horizontal 16:9 a 2560 × 1440. El escritorio usa una ventana completa de 1600 × 900. El móvil conserva su orientación vertical dentro del lienzo. Evita titulares grandes y comprueba que las cámaras no tapen texto. Revisa el resultado y ajusta zoom, fondo o plantilla si hace falta. `list_templates` ofrece una selección breve y admite `all=true`. `upload_asset` requiere el número de proyecto devuelto por la sesión y una revisión visual. No hace falta exportar al chat.

## Prueba de integración

Para comprobar la API con PostgreSQL, usa una base vacía llamada `mockup_test` en `127.0.0.1`, define `MOCKUP_TEST_DATABASE` con su cadena de conexión y ejecuta `npx vitest run remote-inbox`. La prueba revierte su transacción.

Con el portfolio local en el puerto 3124, ejecuta `npm test --prefix scripts/mockup-mcp`. Para otro puerto define `STUDIO_URL`. La prueba arranca una demo efímera y utiliza el cliente MCP, Chrome y el motor de exportación real. No sube imágenes a la biblioteca pública.
