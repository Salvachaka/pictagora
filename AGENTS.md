# AGENTS.md — Pictagora

Guía operativa y arquitectónica obligatoria para cualquier agente o colaborador que trabaje en **Pictagora**.

---

## 0. REGLA DE ORO (INQUEBRANTABLE)

> **NUNCA, BAJO NINGUNA CIRCUNSTANCIA, BORRAR, REINICIAR, TRUNCAR NI SOBRESCRIBIR DESTRUCTIVAMENTE LA BASE DE DATOS.**

Esta regla aplica tanto a la **base de datos del servidor** (SQLite de cuentas/sincronización) como a la **persistencia local del usuario** (`IndexedDB` / `OPFS` en el navegador):

1. **Comandos prohibidos sobre bases de datos reales o persistentes:**
   - Prohibido ejecutar `DROP TABLE`, `DROP DATABASE`, `TRUNCATE`, `DELETE FROM ...` sin cláusula `WHERE` acotada, `rm *.db` / `rm *.sqlite*` / `rm -rf` sobre carpetas de datos, o scripts de "reset/wipe DB".
   - *Excepciones acotadas y seguras:* únicamente se permite eliminar tokens de sesión caducados (`DELETE FROM sessions WHERE expires_at < ?`) y aplicar política LRU sobre el caché de audio neuronal regenerable en `OPFS` (nunca sobre tableros, perfiles ni medios subidos por el usuario).
2. **Migraciones siempre aditivas, versionadas y seguras:**
   - Todo cambio de esquema en SQLite debe gestionarse mediante migraciones incrementales (`migrations` / `PRAGMA user_version`) que únicamente agreguen tablas/columnas (`ADD COLUMN` con default) o migren datos preservando el 100% de los registros existentes.
   - Toda migración de `IndexedDB` (`onupgradeneeded`) debe conservar los perfiles, tableros, configuraciones, fotos y audios locales del usuario.
   - Antes de aplicar cambios críticos sobre datos del usuario (ej. restaurar desde la nube o importar un paquete `.obz`), crear un respaldo automático local recuperable (`backups` en `IndexedDB`) y requerir confirmación explícita del usuario.
3. **Ruta persistente fuera del código y entorno SQLite:**
   - El servidor lee `DB_PATH` (por defecto `./data/pictagora.sqlite`, fuera del código fuente y montado como volumen persistente en contenedores), con `PRAGMA journal_mode = WAL;` y `PRAGMA foreign_keys = ON;`.
   - `data/`, `*.sqlite*` y `.env*` deben permanecer en `.gitignore`.
4. **Aislamiento estricto en pruebas:**
   - Los tests automatizados (`Vitest`, `Playwright`, pruebas de API) **JAMÁS** pueden conectarse ni escribir en la base de datos de desarrollo o producción. Deben usar exclusivamente SQLite en memoria (`:memory:`) o directorios temporales efímeros (`os.tmpdir()`).
5. **Borrado lógico (*Soft Delete*):**
   - En sincronización multi-dispositivo, los tableros o elementos eliminados por el usuario se marcan con `deletedAt` / *tombstone* y `syncHash` para resolver conflictos sin destruir información silenciosamente.

---

## 1. Descripción del Proyecto

**Pictagora** es una plataforma de **Comunicación Aumentativa y Alternativa (CAA)** basada en símbolos y texto, diseñada para ser:
- **100% Web (PWA offline-first):** funciona directo en el navegador en móvil, tablet/iPad y escritorio, e instalable sin depender de tiendas cerradas.
- **Carga ultrarrápida:** arranque inmediato al modo comunicador sin bloqueo de login ni descarga pesada inicial.
- **100% Responsiva:** adaptable desde teléfonos en vertical (`375px`) hasta iPads y monitores de escritorio sin scroll accidental en el tablero.
- **100% Open Source (`AGPL-3.0-or-later`):** motor, UI, servidor opcional y herramientas auditables y libres.
- **Guest-First + Múltiples Perfiles + Cuenta Opcional Multi-Dispositivo:** cualquier persona puede entrar y usarla sin registrarse (e incluso gestionar múltiples perfiles locales en un dispositivo compartido de escuela/clínica); opcionalmente puede crear una cuenta para guardar su configuración/tableros en la nube y restaurarlos al iniciar sesión en otro dispositivo.
- **Voz neuronal natural:** síntesis de voz en español más natural que las voces robóticas locales tradicionales mediante modelos neuronales open source en el navegador (**Kokoro-82M** / **Piper WASM**) + caché instantáneo de frases frecuentes.
- **Idioma inicial Español + i18n extensible:** interfaz y tableros base en español desde el arranque, preparados para añadir traducciones sin modificar lógica.

*Nota de diseño y limpieza legal (Clean-Room):* Pictagora toma inspiración funcional de plataformas CAA consolidadas (como TD Snap) mediante implementación **clean-room**: replica capacidades clínicas y de accesibilidad usando estándares abiertos (`.obf`/`.obz`) y activos open source. **Queda estrictamente prohibido copiar, subir o redistribuir en el repositorio archivos `.sps`, `.db3`, binarios, voces o pictogramas propietarios extraídos de TD Snap.**

---

## 2. Stack Tecnológico

- **Frontend:** Vite + **Preact** + **`@preact/signals`** + TypeScript (`strict: true`) + Tailwind CSS v4
- **Almacenamiento cliente y empaquetado:** `idb` (IndexedDB), OPFS (caché de audio), `fflate` (ZIP `.obz`), `vite-plugin-pwa`
- **Motor de voz:** Web Worker (ejecución single-thread o compatible con `credentialless` para no bloquear carga de imágenes externas) con **Kokoro-82M** (`Apache-2.0`, WebGPU/WASM) y **Piper Neural WASM** (`GPL-3.0`), más fallback inmediato con `window.speechSynthesis`
- **Pictogramas:** **Mulberry Symbols** (`SVG`, `CC BY-SA 4.0`) por defecto dentro del proyecto + proveedor opcional **ARASAAC API** (consultado únicamente bajo demanda del usuario final con atribución y aviso explícito de licencia `CC BY-NC-SA`; **nunca** almacenar ni empaquetar activos de ARASAAC en el repositorio ni en el bundle) + fotos/imágenes propias
- **Backend opcional de Cuentas y Sync (`server/`):** Node.js 24 (`node:sqlite` nativo, HTTP estándar sin frameworks pesados) detrás de una interfaz `SyncProvider` desacoplada
- **Testing:** `Vitest` (unit + API + migraciones) y `Playwright` (E2E + matriz responsiva + offline)

---

## 3. Arquitectura del Proyecto

```text
Pictagora/
├── AGENTS.md                     # Reglas del repositorio, arquitectura y gates de despliegue
├── LICENSE                       # AGPL-3.0-or-later
├── package.json
├── vite.config.ts                # Code-splitting + PWA (excluyendo /api/* del caché)
├── index.html
├── public/
├── scripts/
│   └── check-bundle.mjs          # Verificación automatizada de presupuesto del chunk inicial
├── server/                       # Servidor open source opcional (Auth + Cloud Sync)
│   ├── index.mjs                 # API HTTP (/api/auth/*, /api/sync/*, /api/health) + CORS
│   ├── db.mjs                    # Conexión SQLite (WAL + FK) + migraciones aditivas
│   └── migrations/               # Migraciones SQL versionadas e idempotentes
├── src/
│   ├── main.tsx                  # Entrada ligera (solo Shell Comunicador)
│   ├── core/
│   │   ├── i18n/                 # Diccionarios tipados (es.ts inicial + carga dinámica)
│   │   ├── model/                # PageSet, Page, PageLayout, ElementPlacement, Commands, OBF/OBZ
│   │   ├── language/             # MessageWindow (tokens), Inflector ES (extensible), Predictor
│   │   ├── speech/               # SpeechEngine, PronunciationExceptions, AudioCache, NeuralWorker
│   │   ├── access/               # TouchEnter, TouchExit, AuditoryTouch, Dwell, Scanning/ScanGroup
│   │   ├── storage/              # IndexedDB local-first, multi-perfil y respaldos automáticos
│   │   └── sync/                 # SyncProvider, resolución de conflictos (syncHash/updatedAt)
│   ├── features/                 # Chunks diferidos (lazy) excepto el comunicador principal
│   │   ├── communicator/         # Shell 100dvh, MessageBar, BoardGrid, ToolBar
│   │   ├── editor/               # Modo edición con PIN, buscador de símbolos, ajustes de voz
│   │   ├── account/              # Login/Registro opcional, cierre de sesión en equipo compartido y sync
│   │   ├── search/               # Buscador guiado de palabras (BFS sobre enlaces)
│   │   ├── vocab-planner/        # Listas para ocultar/mostrar vocabulario gradualmente
│   │   ├── supports/             # Primero/Después, Temporizador, Mini-Agenda, Pizarra Afasia
│   │   ├── print/                # Estilos @media print para tableros físicos
│   │   └── analytics/            # Historial 100% local (Uso vs. Modelado)
│   ├── locales/                  # es.ts (base) + futuros idiomas (solo textos de la UI)
│   └── data/presets/es/          # Tableros iniciales en español (Núcleo, Exprés, Texto, Afasia)
└── tests/
    ├── unit/                     # Vitest: modelo, OBF, inflector, acceso, voz, i18n, sync
    ├── server/                   # Vitest: auth, snapshots, migraciones sin pérdida de datos
    └── e2e/                      # Playwright: responsividad, offline, guest-first, sync multi-dispositivo
```

### Principios de Diseño Interno
1. **Separación Elemento vs. Colocación (`ElementPlacement`):** cada `Page` soporta múltiples `PageLayout` (ej. `2x2`, `4x4`, `6x6`, `10x8`), preservando posiciones motoras al cambiar de densidad o al ocultar celdas (`visible: false`).
2. **Presupuesto de carga inicial:** el *chunk* de entrada solo carga el comunicador; Editor, Cuenta/Sync, Apoyos Visuales, Pizarra, Buscador y Motores Neuronales se cargan de forma diferida (`lazy()`), validado automáticamente tras el build.
3. **Signals granulares:** durante el barrido o toque rápido, solo se re-renderizan las celdas afectadas.
4. **Portabilidad total sin depender del servidor:** exportación/importación manual en 1 clic a `.obz` y copia completa `.pictagora.json` en todo momento.

---

## 4. Consideraciones Críticas que Siempre Deben Cuidarse

- **Privacidad, seguridad y dispositivos compartidos:**
  - Contraseñas hasheadas con `crypto.scrypt` + salt aleatorio por usuario; tokens de sesión seguros; *rate limiting* en login/registro; `CORS` explícito cuando frontend y `server/` corran en orígenes distintos; límite estricto de tamaño en payloads de sincronización; **cero rastreadores o telemetría externa**.
  - En dispositivos compartidos (escuelas/clínicas), soportar múltiples perfiles locales y ofrecer al cerrar sesión la opción explícita de mantener la copia local o retirar la sesión activa del dispositivo.
- **Protección contra edición accidental:**
  - El acceso a Editor, Cuenta y Ajustes del sistema debe poder bloquearse mediante PIN o pulsación prolongada (*hold*), evitando que el usuario modifique su tablero por error.
- **Ergonomía táctil, accesibilidad web y móviles (`iOS` / `iPadOS` / `Android`):**
  - Aplicar `touch-action: manipulation` (evita zoom por doble toque), `100dvh` + `env(safe-area-inset-*)`, soporte a `prefers-reduced-motion`, foco visible en barrido y atajo/botón de parada inmediata de voz o pausa de barrido (`Escape`).
  - Desbloquear `AudioContext` y `speechSynthesis` en el primer gesto táctil del usuario y manejar timeouts/colgados de `speechSynthesis` para que la voz nunca deje de responder.
- **PWA segura con API y WASM:**
  - Excluir siempre `/api/*` del precaché y fallback de navegación del Service Worker (`navigateFallbackDenylist: [/^\/api\//]`, estrategia `NetworkOnly`).
  - Nunca recargar la página abruptamente a mitad de una interacción comunicativa; aplicar actualizaciones del Service Worker de forma controlada.
  - Evitar exigir headers `COOP/COEP` restrictivos en el servidor web que rompan imágenes externas si el motor WASM puede ejecutarse en Web Worker single-thread (o usar `credentialless` si se habilita multithreading).
- **Límites de Almacenamiento Offline:**
  - Solicitar `navigator.storage.persist()`, comprimir automáticamente imágenes subidas desde cámara/galería (ej. WebP/JPEG máx. 512 px) y aplicar política LRU al caché de audio neuronal.
- **Licencias y Atribución:**
  - Mantener una vista visible de "Acerca de y Licencias" con `AGPL-3.0`, atribución de Mulberry (`CC BY-SA 4.0`), aviso `CC BY-NC-SA` si se habilita ARASAAC, y créditos de Kokoro/Piper.

---

## 5. Tests y Compilación Obligatorios en Cada Despliegue

**Ningún cambio puede desplegarse ni darse por terminado** sin que la siguiente batería completa pase en verde (y en CI/CD en cada PR o `push` a `main`):

### 1. Verificación Estática, Compilación y Presupuesto de Bundle
```bash
npx tsc --noEmit
npm run build
node scripts/check-bundle.mjs
```
- **Qué garantiza:** cero errores de tipos en modo estricto, compilación limpia del cliente, generación válida del Service Worker PWA (`sw.js`) y `manifest.webmanifest`, exclusión correcta de `/api/*`, y control automatizado de que el bundle inicial no incluya módulos pesados diferidos ni supere el presupuesto definido.

### 2. Tests Unitarios, Motor CAA, Base de Datos y API (`Vitest`)
```bash
npm test
```
Debe cubrir obligatoriamente:
- **Modelo y `.obf`/`.obz`:** ida y vuelta (*roundtrip*) sin pérdida de celdas, colores ni comandos; consistencia de posiciones en múltiples `PageLayout`.
- **Navegación y `VisitMode`:** enlaces normales, retorno automático tras visita, `extend_visit` y `cancel_visit`.
- **Lingüística e `i18n`:** diccionario completo en `src/locales/es.ts`, reglas de `MessageWindow` (*undo/redo*, tokens), conjugación e inflexión en español (`spanishInflector`).
- **Accesibilidad:** máquina de estados de barrido (`row_col`, `linear`, `scan_groups`) y `mouse_dwell`.
- **Voz:** excepciones de pronunciación, claves de caché y cola de cancelación.
- **Servidor y Base de Datos (en DB temporal aislada):** registro, login, *rate limit*, subida y descarga de snapshots, resolución de conflictos por `syncHash`, limpieza acotada de sesiones expiradas, y **prueba de migración aditiva verificando explícitamente que ningún registro previo se pierde ni se corrompe**.

### 3. Pruebas End-to-End en Navegador Real (`Playwright`)
```bash
npm run test:e2e
```
Debe verificar en cada despliegue:
- **Responsividad sin desbordamiento (`scrollWidth <= innerWidth`):** en `375x667` (móvil), `768x1024` (iPad vertical), `1024x768` (iPad horizontal) y `1440x900` (escritorio).
- **Flujo Guest-First sin registro:** entrar directo al comunicador -> formar frase -> activar voz -> editar celda -> recargar página -> confirmar persistencia local en IndexedDB.
- **Flujo Offline / PWA:** desconectar red -> recargar -> confirmar apertura y funcionamiento local completo.
- **Flujo Cuenta + Multi-Dispositivo:** editar configuración como invitado -> registrarse -> abrir segundo navegador limpio -> iniciar sesión -> verificar carga íntegra de tableros y ajustes.
- **Accesibilidad básica:** barrido con teclado (`Espacio`), parada inmediata (`Escape`), modo Alto Contraste (CVI) y `aria-label` en controles clave.

---

## 6. Flujo de Trabajo para Agentes

1. Antes de editar código, lee los módulos afectados y verifica que no violas la **Regla de Oro**.
2. **Dudas técnicas (`MCP / context7`):** ante cualquier duda sobre APIs, configuración o buenas prácticas de las librerías y herramientas del proyecto (Preact, `@preact/signals`, Tailwind CSS v4, Vite, `vite-plugin-pwa`, `idb`, `fflate`, `kokoro-js`, Piper WASM, Vitest, Playwright, Node.js `node:sqlite`), consulta obligatoriamente la documentación actualizada mediante el servidor MCP **`context7`** (`resolve-library-id` -> `query-docs`) antes de asumir sintaxis o comportamiento.
3. **Diseño web (`Skill / frontend-design`):** toda pantalla, componente visual, paleta de color, tipografía, jerarquía espacial y microinteracción debe diseñarse siguiendo las mejores prácticas del skill **`frontend-design`** (identidad visual intencional y limpia, cero estética genérica de plantilla, máxima legibilidad y usabilidad real para personas usuarias de CAA, familias y terapeutas).
4. **Separación de textos (`i18n` vs. `presets`):** todo texto visible de la interfaz de la aplicación debe provenir de `src/locales/<lang>.ts` (jamás textos hardcodeados en componentes); el vocabulario de ejemplo de los tableros vive organizado por idioma en `src/data/presets/<lang>/`.
5. Cualquier feature nueva fuera del tablero comunicador principal debe cargarse de manera diferida (`lazy()`) para proteger el tiempo de carga inicial.
6. Al terminar cambios, ejecuta `npx tsc --noEmit`, `npm test`, `npm run build`, `node scripts/check-bundle.mjs` y `npm run test:e2e` (cuando aplique UI/servidor) y reporta únicamente resultados observados tras la última edición.
