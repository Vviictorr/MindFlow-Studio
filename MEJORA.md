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

## Ronda 2 — revisión tipo XMind: buscar, notas, ramas y esquemas

Rama local `mejora-v2` desde `mejora-v1`. Sin push ni fusión. Marca visible
«MindFlow Studio v2 · 13 dic 2026» y caché `mindflow-studio-v2`, subidas a
la vez. `firebaseConfig`, colecciones (`mindmaps`, `users/<uid>/mindmaps`),
campos existentes y claves locales intactos. Campos nuevos solo opcionales
dentro del nodo: `note`, `link`, `priority`, `done`; un mapa antiguo sin
ellos carga igual y la versión anterior los conserva aunque no los enseñe.

### Inventario previo (ya existía, no se ha quitado nada)

Editor A4 horizontal/vertical con auto-ajuste, 6 distribuciones, arrastrar
nodos y ramas, puntos de conexión, zoom con rueda/pellizco y desplazamiento,
deshacer/rehacer (Ctrl+Z/Y), Tab subtema, Enter hermano, Supr, Ctrl+B,
contraer/expandir ramas, 5 temas, 26 bocadillos, 43 fuentes, colores,
emojis, 9 plantillas, cuentas Firebase con guardado automático y copia
local, recarga reabriendo el mapa, instalar PWA, imprimir/PDF, PNG 2x,
JSON del mapa, copia completa e importación fusionar/sobrescribir y HTML
autónomo.

### Qué faltaba frente a XMind y qué se ha añadido

- **Buscar en el mapa** (botón 🔍 o Ctrl+F): busca en texto, notas y enlaces,
  también en ramas contraídas; resultados con su ruta, resaltado ámbar,
  Enter/Mayús+Enter para saltar y centrar el nodo expandiendo sus ancestros.
- **Datos por nodo** (pestaña «Datos» y botón 📝 en la barra flotante):
  nota larga, enlace con botón Abrir (se rechazan `javascript:` y similares),
  prioridad Alta/Media/Baja y marca de hecho; insignias 📝🔗🔴🟠🟢✅ en el
  nodo y texto tachado si está hecho.
- **Ramas como en XMind:** copiar/cortar/pegar rama (Ctrl+C/X/V, pegar como
  subtema con ids nuevos), duplicar (Ctrl+D y ⧉), promover con Mayús+Tab,
  reordenar hermanos con Ctrl+↑/↓, navegación con flechas entre padre,
  hijos y hermanos, F2 para editar, y editando un nodo Enter crea hermano y
  Tab crea subtema sin soltar el teclado. Contraer/expandir todo y encajar
  el mapa entero en pantalla (botón «Mapa» junto al zoom).
- **Esquemas:** exportar Markdown (.md, con notas, enlaces, prioridad y
  hechos) y OPML (.opml, para XMind); importar .md/.opml/.txt como mapa
  nuevo. Lógica pura en `app-core.js` (`treeToMarkdown`, `treeToOpml`,
  `parseMarkdownOutline`, `parseOpml`, `searchTree`,
  `cloneSubtreeWithNewIds`, `countNodes`, `normalizeLink`).
- **Inicio:** buscador de proyectos, ordenar por recientes/nombre/nº de
  nodos, duplicar proyecto (⧉) y nº de nodos en cada tarjeta.
- **Ayuda de atajos** (botón «?» o tecla `?`) y Ctrl+S para guardar ya.
- **Arreglo con las reglas cerradas:** guardar, borrar e importar escriben
  ahora en las dos rutas en paralelo (`Promise.allSettled`); si las reglas
  deniegan una ruta (p. ej. un mapa antiguo de `mindmaps` sin dueño claro),
  la otra ya no se queda sin hacer. Solo se avisa de fallo si fallan las dos.
- Móvil: barra flotante del nodo deslizable sin salirse de pantalla, panel
  de búsqueda y modal de exportar con ancho/alto acotados y scroll.

### No añadido a propósito

Imagen dentro del nodo (inflaría el documento de Firestore), líneas de
relación entre ramas y marcos/resúmenes de XMind: son el siguiente salto si
Víctor los pide, no un arreglo de esta ronda.

### Pruebas

- `node --check` OK: `app-core.js`, `sw.js` y el script módulo de
  `index.html`.
- 185 ids sin duplicados y todos los `getElementById` resuelven.
- 13/13 pruebas de lógica pura en Node: Markdown con hechos/nota, escape
  XML, ida y vuelta OPML con nota y enlace, parseo Markdown con nota y
  hecho, búsqueda en nota y ruta, conteo, clon con ids nuevos, enlaces
  peligrosos rechazados y saneado de copia conservando los campos nuevos.
- `firebaseConfig` idéntica a `mejora-v1` (hash comparado, sin reproducirla).
- Servidor local: raíz, `app-core.js` y `sw.js` responden 200 con la marca v2.

### No probado

- Capturas reales: el Chromium de este entorno no arranca headless
  (`Hatch WebGL domain policy is required`), así que no hay captura de esta
  ronda; queda la prueba visual de Víctor en móvil y ordenador.
- Login/Firestore reales con las reglas cerradas, importar un OPML real de
  XMind y el pegado entre mapas distintos (el portapapeles de rama es
  interno de la pestaña; además se copia el esquema en texto al sistema).

## Ronda 3 — muchísimas más letras y bocadillos

Rama local `mejora-v3` desde `mejora-v2` (v2 ya fusionada en `main`).
Marca «MindFlow Studio v3 · 13 dic 2026», caché `mindflow-studio-v3`.
Sin push ni fusión. Datos intactos: `firebaseConfig`, colecciones y campos
sin tocar; los valores nuevos se guardan en los campos existentes
`fontFamily` y `shape` del nodo, y los mapas antiguos cargan igual.

- **Letras: de 43 a 239** (+196 de Google Fonts). Categorías con contador:
  Escrita 37, Caligrafía 55, Moderna 42, Clásica 36, Titular/Display 53
  (nueva) y Mono 16 (nueva; JetBrains Mono y Space Mono pasan ahí).
  Buscador ya existente, ahora sobre el catálogo completo.
- **Carga perezosa:** al arrancar solo se descarga Inter (antes ~40
  familias de golpe). Cada fuente se pide a Google Fonts solo cuando se
  usa en un nodo o su vista previa entra en pantalla
  (IntersectionObserver), con reintento simple si la familia no tiene
  cursiva/pesos, y remedición automática del nodo al llegar la fuente real.
  NeverMind sigue con su fallback, como antes.
- **Bocadillos: de 26 a 63** (+37 SVG nuevos): estrella, corazón, sol,
  luna, corona, medalla, pentágono, triángulo, trapecio, círculo,
  cuadrado, semicírculo, hoja, gota, huevo, blob, ondulado, festón,
  ticket, sello postal, pergamino, libro, letrero, placa, casa, marcos
  discontinuo/punteado, subrayador, tiza, neón, flechas izquierda/arriba/
  abajo, bocadillo lateral izquierdo/derecho, cómic dentado y redondeado
  asimétrico. Las formas estrechas llevan más relleno interior para que
  el texto se lea y el tamaño se adapte al medir.
- **Buscador de formas** por nombre/grupo, contador de formas y de letras
  por categoría, y botones «Aplicar bocadillo/tipografía a esta rama y
  subramas».
- **Rendimiento del inspector:** las galerías de formas y letras ya no se
  reconstruyen en cada repintado (caché por búsqueda/categoría/actual),
  importante con 239 letras y 63 formas.

Verificación: `node --check` en `app-core.js`, `sw.js` y el módulo de
`index.html`; 189 ids HTML sin duplicados y todos los `getElementById`
resuelven; harness en Node con los catálogos reales: 63 formas y 239
letras únicas, SVG válido sin NaN en 4 tamaños por forma; servidor local
200 con marca v3 y caché v3; diff sin cambios en Firebase.
No probado: captura visual (sin Chromium en este entorno), login/Firestore
reales y descarga real de cada fuente nueva (se asume el catálogo público
de Google Fonts; si una familia fallara, el nodo cae al fallback y la app
sigue funcionando).

Recomendado para otra ronda: imagen/icono en el nodo, líneas de relación
y marcos/resúmenes estilo XMind, temas nuevos aprovechando las formas,
fuentes recientes/favoritas y vista previa con el texto del nodo.

## Ronda 4 — imagen/icono en el nodo y líneas de relación

Rama local `mejora-v4` desde `mejora-v3` (v3 aún sin fusionar; esta ronda la
incluye). Marca «MindFlow Studio v4 · 13 dic 2026», caché
`mindflow-studio-v4`. Sin push ni fusión. Víctor dio visto bueno explícito
para trabajar sobre el código. Datos intactos: `firebaseConfig` idéntica
(hash comparado), colecciones `mindmaps` y `users/<uid>/mindmaps` y campos
existentes sin tocar. Campos nuevos, todos opcionales: `node.image`,
`node.imageSize`, `node.icon` y `relationships[]` en el documento del mapa.
Un mapa antiguo sin ellos carga igual (relaciones = []).

- **Imagen en el nodo** (pestaña «Imagen» y botón 🖼️ en la barra flotante):
  subir foto del móvil u ordenador, reducida en el navegador a 512 px como
  máximo y recomprimida hasta quedar por debajo de ~380 000 caracteres de
  data URL, con aviso si aun así pesa mucho y tamaño aproximado en KB;
  también URL https de imagen. Miniatura redondeada junto al texto, tamaño
  ajustable 28–96 px, vista previa y quitar imagen. El nodo se remide para
  que la foto quepa. Si la URL falla, la miniatura se oculta y el nodo sigue.
- **Icono en el nodo** (pestaña «Icono»): catálogo buscable de 140 iconos
  con palabras clave en español (deporte, dinero, idea…), guardado en
  `node.icon`; convive con el emoji antiguo (al poner icono se limpia el
  emoji y viceversa, para no duplicar). La paleta rápida flotante sigue.
- **Líneas de relación estilo XMind**: botón ⛓️ en la barra flotante o
  «Conectar este nodo con otro…» en Datos; modo conectar con aviso y
  Cancelar/Esc, tocar el nodo destino crea la línea (sin duplicados ni
  autorrelaciones). Curva arqueada con flecha, distinta de las ramas,
  etiqueta editable sobre la línea, color y estilo
  continua/discontinua/punteada, lista de relaciones del nodo en Datos,
  tocar la línea o su etiqueta la selecciona y abre su editor, borrarla
  desde ahí. Se redibuja al mover nodos y con zoom/pan (va en la hoja).
  Criterio con ramas contraídas: si un extremo está dentro de una rama
  contraída, la línea se ancla al ancestro visible que lo contiene; si
  ambos extremos caen en el mismo nodo visible, no se dibuja.
- **Coherencia**: deshacer/rehacer incluye las relaciones; borrar o cortar
  una rama poda sus relaciones; duplicar proyecto y copia completa/JSON las
  conservan; importar copia sanea relaciones (fuera las que apuntan a nodos
  inexistentes). Markdown y OPML añaden sección «Relaciones» e imagen por
  URL (las fotos subidas en data URL no se incrustan en el esquema). PNG
  dibuja las relaciones con flecha y etiqueta; la foto del nodo sale como
  🖼️ en el PNG (no se incrusta la foto real en esta ronda).

Verificación: `node --check` en `app-core.js`, `sw.js` y el módulo de
`index.html`; 218 ids sin duplicados reales y todos los `getElementById`
resuelven; tests de lógica pura en Node (saneado de relaciones, duplicados,
autorrelación, Markdown/OPML con relaciones e imagen URL, data URL fuera
del esquema, copia antigua sin relaciones); servidor local 200 en raíz,
`app-core.js` y `sw.js` con marca y caché v4; tamaños index.html 327 947,
app-core.js 17 130, sw.js 1 832 bytes.

No probado: captura visual ni interacción real en navegador (sin Chromium
en este entorno), subida de foto real desde el móvil, login/Firestore
reales con las reglas cerradas y peso real de un mapa con muchas fotos en
Firestore (cada foto reducida suma al documento, duplicado en las dos
rutas; con muchas fotos convendría Firebase Storage en otra ronda).
