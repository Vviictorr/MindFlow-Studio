# Mejoras de MindFlow Studio

Trabajo en rama de prueba, sin tocar `main` ni los datos: `firebaseConfig`,
las colecciones (`mindmaps`, `users/<uid>/mindmaps`), los campos existentes
y las claves de localStorage de los mapas (`mindflow_studio_user_maps_<uid>`)
quedan intactos. Todo campo nuevo sería opcional con defecto; en esta ronda
no se añade ninguno a Firestore.

## Ronda 1 — entrar directo, seguir donde estabas e instalar como app

Rama `mejora-v1`, creada desde `arreglo-404-index` (incluye el renombrado
puro a `index.html` que arregla el 404 de GitHub Pages; ese arreglo sigue
pendiente de fusionar, y esta rama lo lleva dentro).

### Qué se cambió

- **Manifiesto de verdad:** nuevo `manifest.json` completo (name, short_name,
  id, `start_url: ./index.html`, `scope: ./`, `display: standalone`,
  `display_override: ["standalone", "minimal-ui"]`, colores índigo del
  diseño, `lang: "es"`, descripción y categorías) enlazado desde el HTML.
  Fuera la generación dinámica con Blob (`start_url: location.href` e iconos
  data-URL), que no permitía instalar como app independiente y abría dentro
  del navegador. El icono de Apple generado por canvas se conserva.
- **Icono en texto:** nuevo `icon.svg` (degradado índigo-violeta con nodos de
  mapa mental, dentro de la zona segura), declarado 192/512 `any` y 512
  `maskable`. Es SVG porque la vía de subida a GitHub disponible no admite
  archivos binarios nuevos.
- **Service worker** nuevo `sw.js`: network-first con fallback a caché (solo
  respuestas OK; Firebase, fuentes y CDN siempre por red), `skipWaiting` +
  `clients.claim`, actualización al cargar y al volver a primer plano, y
  recarga única cuando un service worker nuevo toma el control. Caché
  `mindflow-studio-v1` y marca visible «MindFlow Studio v1 · 11 dic 2026»
  en la pantalla de inicio, la barra de estado del editor y el modal de
  exportar. **Regla de cada ronda: subir la caché de `sw.js` y la marca de
  versión a la vez**, o el móvil puede seguir sirviendo la versión vieja sin
  forma de saberlo. En `file://` (ZIP) no se registra y la app funciona igual.
- **`app-core.js`** nuevo, script clásico cargado en el `<head>`: captura
  `beforeinstallprompt` temprano (antes de que Firebase termine), registra
  el service worker y guarda la lógica pura (navegación, estado de
  instalación, saneado de copias).
- **Al recargar sigue donde estaba:** se persiste la vista y el mapa abierto
  en claves nuevas (`mindflow_studio_nav_v1_global` como espejo pre-login y
  `mindflow_studio_nav_v1_<uid>` por usuario), aparte de las claves de los
  mapas y sin guardar contenido, solo vista y `mapId`. Se guarda al abrir un
  mapa, al volver a inicio, al borrar el mapa guardado y al
  ocultar/cerrar/recargar. Al recargar con sesión, tras confirmar el usuario
  se reabre el mapa que tuviera abierto; si era de otra cuenta o ya no
  existe, se queda en inicio. El contenido del mapa no se muestra antes de
  confirmar la sesión.
- **Botón «Instalar app»** (inicio y modal PWA/Exportar, los que ya había,
  ahora con estado): lanza el instalador nativo si el navegador lo ofrece;
  si ya está instalada, el botón dice «App instalada» y se desactiva; si no
  se ofrece, abre un modal explicando menú → «Instalar app» (no «Añadir a
  pantalla de inicio», que solo crea un acceso directo que sigue abriéndose
  en Brave o el navegador), borrar antes el acceso viejo, y probar Chrome si
  Brave sigue enseñando su interfaz. En iPhone/iPad y Mac Safari da los pasos
  de Safari; desde el archivo local explica que hay que abrir el enlace web.
- **Copia de seguridad completa:** la app ya exportaba el mapa actual en JSON
  (se conserva). Ahora, en el modal PWA/Exportar, también:
  - «Copia completa (.json)»: exporta **todos** los mapas de la cuenta
    (incluido el abierto con sus últimos cambios) en formato `version: 1`.
  - «Importar copia (.json)»: acepta la copia completa, una lista de mapas o
    la exportación antigua de un solo mapa; valida y sanea cada mapa a los
    campos existentes (descarta los no válidos y lo dice), y pregunta con un
    modal si **fusionar** (añade/actualiza sin borrar nada) o **sobrescribir**
    (deja la cuenta solo con los mapas de la copia, borrando los demás en
    Firestore y en la copia local). Escribe en las mismas rutas de siempre
    (`mindmaps` y `users/<uid>/mindmaps`) con el uid/correo de la cuenta
    actual.
- **Sin quitar nada:** editor de mapas, hoja A4, plantillas, sincronización
  con Firebase, imprimir/PDF, PNG, JSON del mapa y descarga del HTML
  autónomo siguen como estaban. App estática sin build; el ZIP abierto como
  `file://` sigue funcionando (sin service worker ni instalación).

### Archivos

- `index.html` (modificado)
- `app-core.js`, `manifest.json`, `icon.svg`, `sw.js` (nuevos)
- `MEJORA.md` (este documento)

### Pruebas

- `node --check` OK en `app-core.js`, `sw.js` y el script módulo extraído de
  `index.html`.
- Servidor local: `/`, `/index.html`, `/manifest.json`, `/icon.svg`,
  `/sw.js` y `/app-core.js` dan 200; la marca v1 aparece en la raíz.
- Manifest JSON válido.
- Lógica pura en Node: **27/27 pasadas** (navegación válida/inválida y
  serialización, estado de instalación, saneado de copias completa/array/
  mapa único antiguo, mapId inválido regenerado, duplicados, árbol inválido
  rechazado, plan fusionar/sobrescribir y fusión de listas). La prueba cazó
  un caso (editor sin mapId) que se corrigió bajando a inicio.
- 154 ids sin duplicados y todos los `getElementById` resuelven.
- `firebaseConfig` idéntica a `main` (comprobado por hash, sin reproducirla).

### No probado

- Login/Firestore reales (sin credenciales), recarga real reabriendo el mapa
  en el móvil, instalación real en Android con Brave/Chrome ni el aspecto
  del icono SVG en el lanzador. Queda pendiente de prueba manual por Víctor
  una vez fusionada.

### Pasos para Víctor (tras fusionar esta rama)

1. Borrar el acceso directo o instalación vieja de MindFlow Studio de la
   pantalla de inicio; no se convierte sola en app.
2. Abrir el enlace web en **Chrome** —si Brave sigue enseñando su interfaz,
   Chrome es el que mejor instala estas apps en Android; la app no puede
   obligar al navegador a cambiar su forma de instalar—.
   El enlace raíz ya no dará 404: entra directo.
3. Comprobar en la pantalla de inicio que pone «MindFlow Studio v1 ·
   11 dic 2026»; si pone otra cosa o no aparece, cerrar del todo y reabrir
   con conexión.
4. Pulsar **«Instalar app»** en inicio o en PWA/Exportar, o menú del
   navegador → **«Instalar app»** (no «Añadir a pantalla de inicio»).
5. Abrirla desde su icono nuevo: debe entrar solo a la app, sin barra del
   navegador, y el botón debe decir «App instalada».
6. Probar la recarga: abre un mapa, recarga, y debe reabrirse ese mapa.
7. Probar la copia: PWA/Exportar → «Copia completa» y, si quiere,
   «Importar copia» fusionando.

### Pendiente de decisión

- Esta rama incluye el arreglo del 404 (`arreglo-404-index`) que estaba
  pendiente de fusionar: fusionar `mejora-v1` en `main` mete las dos cosas
  de una vez. Alternativa: subirla como rama de prueba y probarla por ZIP
  (sin instalación ni service worker en ese caso).
