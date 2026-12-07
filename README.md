# Pictagora

Plataforma web **100% open source (`AGPL-3.0-or-later`)** de **Comunicación Aumentativa y Alternativa (CAA)**, offline-first (PWA), de carga ultrarrápida y 100% responsiva.

## Características principales
- **Uso inmediato sin registro (*Guest-First*):** abre el navegador y comunícate al instante; todo se guarda en `IndexedDB` con soporte para múltiples perfiles locales.
- **Cuenta opcional y sincronización multi-dispositivo:** guarda tus tableros, configuraciones y medios en tu servidor open source (`server/` en Node.js 24 + SQLite) para cargarlos en otro celular, tablet o computadora.
- **Arquitectura CAA flexible:** separación `PageSet -> Page -> PageLayout -> ElementPlacement -> AacElement` con múltiples cuadrículas (`2x2` a `10x8`), preservación de posiciones motoras, **Visit Mode**, secuencias de comandos, **VocabPlanner** y buscador guiado de palabras.
- **Voz neuronal natural en navegador:** soporte híbrido para modelos neuronales open source (**Kokoro-82M** / **Piper WASM**) en Web Worker con caché instantáneo de audio + respaldo inmediato con `window.speechSynthesis` y excepciones de pronunciación.
- **Accesibilidad integral:** `touch_enter`, `touch_exit`, `auditory_touch`, `mouse_dwell`, barrido (`row_col`, `linear` y `scan_groups`), modo **Alto Contraste (CVI)**, atajo de parada (`Escape`) e impresión limpia de tableros.
- **Interoperabilidad abierta:** importación y exportación en **Open Board Format (`.obf` / `.obz`)** y respaldo completo `.pictagora.json`.
- **Español de arranque + `i18n` extensible:** interfaz en español (`src/locales/es.ts`) preparada para nuevos idiomas.

## Inicio rápido

```bash
npm install
npm run dev
```

Para activar el servidor opcional de cuentas y sincronización en local:

```bash
npm run dev:server
```

## Verificación y pruebas obligatorias

```bash
npx tsc --noEmit
npm test
npm run build
node scripts/check-bundle.mjs
npm run test:e2e
```

## Licencias y atribución
- Código fuente de **Pictagora**: `AGPL-3.0-or-later` ([LICENSE](./LICENSE)).
- Pictogramas base integrados (estilo vectorial limpio): compatibles con `CC BY-SA 4.0` (Mulberry Symbols / SVG locales).
- Proveedor opcional **ARASAAC API** (consultado solo bajo demanda del usuario final): `CC BY-NC-SA 4.0` — Sergio Palao / Gobierno de Aragón (ARASAAC). **No** se distribuyen activos de ARASAAC dentro de este repositorio.
- Motores neuronales opcionales en cliente: **Kokoro-82M** (`Apache-2.0`) y **Piper** (`GPL-3.0`).
