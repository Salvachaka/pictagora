# Pictagora

**Plataforma web 100% open source de Comunicación Aumentativa y Alternativa (CAA)** — rápida, responsiva y *offline-first* (PWA).

Pictagora permite que cualquier persona se comunique con pictogramas, frases rápidas y texto directamente desde el navegador en celular, tablet/iPad o computadora, **sin necesidad de registrarse ni depender de tiendas cerradas**.

[![Licencia AGPL-3.0](https://img.shields.io/badge/licencia-AGPL--3.0--or--later-blue.svg)](./LICENSE)
[![PWA Offline-First](https://img.shields.io/badge/PWA-Offline--First-10b981.svg)](#qué-incluye)
[![Estándar OBF/OBZ](https://img.shields.io/badge/estándar-OBF%20%2F%20OBZ-f59e0b.svg)](#qué-incluye)

---

## ¿Por qué Pictagora?

- **Abre y comunica al instante (*Guest-First*):** no pide cuenta ni descargas pesadas. Todo se guarda automáticamente en el dispositivo (`IndexedDB`), incluso sin conexión a internet.
- **Hecha para personas usuarias, familias y terapeutas:** soporta múltiples perfiles locales en un mismo equipo (ideal para escuelas o clínicas) y protege la edición con PIN.
- **Cuenta en la nube opcional:** si quieres llevar tus tableros a otro celular o tablet, puedes conectar tu propio servidor open source incluido en `server/`.
- **Abierta y portable:** tus tableros son tuyos. Exporta e importa en **Open Board Format (`.obf` / `.obz`)** o respaldo completo `.pictagora.json` en un clic.
- **Privacidad real:** cero rastreadores y cero telemetría externa.

---

## Qué incluye

### 1. Cuatro tableros listos en español
| Tablero | Pensado para | Cuadrículas |
| --- | --- | --- |
| **Núcleo** | Vocabulario base progresivo con carpetas (*Comida*, *Sentimientos*, *Lugares*) y retorno automático (*Visit Mode*) | `2×2`, `4×4`, `6×6` |
| **Exprés** | Frases completas listas para hablar con un toque y mínima navegación | `4×3`, `3×4` |
| **Texto** | Personas alfabetizadas con teclado predictivo y frases rápidas | `4×2` |
| **Afasia** | Adultos con afasia: guiones de apoyo, pizarra de dibujo y agenda | `4×2` |

### 2. Accesibilidad y apoyos visuales
- **Métodos de acceso:** toque al entrar, toque al salir, toque auditivo, permanencia (*dwell*) y barrido (`fila/columna`, `lineal` y `grupos de barrido`).
- **Controles seguros:** avance por teclado (`Espacio`), parada inmediata de voz/barrido (`Escape`) y modo **Alto Contraste (CVI)**.
- **Herramientas de apoyo:** tablero **Primero / Después**, **Temporizador visual**, **Mini-Agenda**, **Pizarra de dibujo**, **Buscador guiado de palabras**, **Planificador de vocabulario** (ocultar/mostrar palabras gradualmente), **impresión limpia** e historial 100% local (*Uso vs. Modelado*).

### 3. Voz, idioma y símbolos
- **Voz en español:** síntesis inmediata con priorización de voces naturales del sistema, excepciones de pronunciación, caché de audio y soporte preparado para motores neuronales en navegador (**Kokoro-82M** / **Piper WASM**).
- **Lenguaje:** barra de mensajes con deshacer/rehacer, inflexión gramatical en español y predicción de palabras. Interfaz lista para añadir más idiomas (`src/locales/`).
- **Pictogramas:** catálogo vectorial local integrado + búsqueda opcional bajo demanda en **ARASAAC API** + carga de fotos propias (comprimidas automáticamente).

---

## Inicio rápido

### Requisitos
- **Node.js 24 o superior** (requerido por `node:sqlite` en el servidor opcional) y `npm`.

### 1. Solo la app web (100% local / offline)
```bash
git clone https://github.com/Salvachaka/pictagora.git
cd pictagora
npm install
npm run dev
```
Abre `http://localhost:5173` en tu navegador.

### 2. Activar también cuentas y sincronización (opcional)
En una segunda terminal:
```bash
npm run dev:server
```
El servidor corre por defecto en `http://127.0.0.1:8787` (Vite redirige automáticamente `/api/*` en desarrollo) y guarda los datos en `./data/pictagora.sqlite`.

#### Variables de entorno (`.env.example`)
| Variable | Valor por defecto | Descripción |
| --- | --- | --- |
| `VITE_SYNC_API_URL` | *(vacío)* | URL del servidor de sync si corre en otro dominio |
| `PORT` | `8787` | Puerto HTTP del servidor opcional |
| `DB_PATH` | `./data/pictagora.sqlite` | Ruta persistente de la base SQLite (modo WAL) |
| `CORS_ORIGIN` | `http://localhost:5173` | Orígenes permitidos por CORS (separados por coma) |
| `MAX_SNAPSHOT_BYTES` | `5242880` | Tamaño máximo de snapshot de sincronización (5 MiB) |

#### Servidor de sincronización con Docker
```bash
docker build -f server/Dockerfile -t pictagora-sync .
docker run -d --name pictagora-sync \
  -p 8787:8787 \
  -v pictagora_data:/data \
  -e CORS_ORIGIN=https://tu-dominio.com \
  pictagora-sync
```

---

## Estructura del proyecto

```text
Pictagora/
├── src/
│   ├── core/            # Motor CAA: modelo OBF/OBZ, voz, accesibilidad, lenguaje, i18n, IndexedDB y sync
│   ├── features/        # Pantallas (comunicador principal inmediato; editor, apoyos y cuenta bajo demanda)
│   ├── locales/         # Textos de la interfaz (es.ts base + extensible)
│   └── data/presets/    # Tableros iniciales organizados por idioma
├── server/              # Servidor opcional de cuentas y sincronización (Node.js 24 + node:sqlite)
│   └── migrations/      # Migraciones SQL aditivas y versionadas
├── scripts/             # Verificación del presupuesto de carga del bundle inicial
└── tests/               # Pruebas unitarias, de servidor/migraciones (Vitest) y E2E (Playwright)
```

---

## Comandos principales

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Levanta el frontend en desarrollo (`http://localhost:5173`) |
| `npm run dev:server` | Levanta el servidor opcional de cuentas y sync (`:8787`) |
| `npm run build` | Compila la PWA para producción en `dist/` |
| `npm run check:bundle` | Verifica que el chunk inicial siga ligero y `/api/*` no se cachee en el Service Worker |
| `npm run typecheck` | Revisa tipos TypeScript en modo estricto |
| `npm test` | Ejecuta pruebas unitarias, de API y migraciones sin pérdida de datos (`Vitest`) |
| `npm run test:e2e` | Ejecuta pruebas reales en navegador, responsividad y modo offline (`Playwright`) |

---

## Tecnología

- **Frontend:** Vite + Preact + `@preact/signals` + TypeScript (`strict`) + Tailwind CSS v4 + `vite-plugin-pwa`
- **Almacenamiento local y empaquetado:** `idb` (IndexedDB) + `fflate` (ZIP `.obz`)
- **Backend opcional:** Node.js 24 nativo (`node:http` + `node:sqlite`, cero dependencias externas)
- **Pruebas:** Vitest + Playwright

---

## Contribuir

¡Las contribuciones son bienvenidas! Antes de enviar un PR, revisa [CONTRIBUTING.md](./CONTRIBUTING.md) y [AGENTS.md](./AGENTS.md).

En resumen:
1. **Nunca borrar ni truncar datos:** toda migración de SQLite o `IndexedDB` debe ser aditiva y preservar el 100% de la información existente.
2. **Textos en `src/locales/`:** no escribir textos de interfaz directamente en componentes.
3. **Mantener el arranque ligero:** cualquier función fuera del comunicador principal debe cargarse de forma diferida (`lazy()`).
4. **Verificación completa en verde:** `npm run typecheck`, `npm test`, `npm run build`, `npm run check:bundle` y `npm run test:e2e`.

---

## Licencias y atribución

- **Código fuente de Pictagora:** [`AGPL-3.0-or-later`](./LICENSE).
- **Pictogramas base integrados:** estilo vectorial limpio compatible con `CC BY-SA 4.0` (Mulberry Symbols / SVG locales).
- **ARASAAC API (opcional, solo bajo demanda del usuario):** `CC BY-NC-SA 4.0` — Sergio Palao / Gobierno de Aragón (ARASAAC). Este repositorio **no** incluye ni redistribuye archivos de ARASAAC.
- **Motores neuronales opcionales en cliente:** Kokoro-82M (`Apache-2.0`) y Piper (`GPL-3.0`).
