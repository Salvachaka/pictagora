# Contribuir a Pictagora

Antes de enviar cambios, lee obligatoriamente [AGENTS.md](./AGENTS.md):
1. Respeta siempre la **Regla de Oro**: nunca borrar, truncar ni sobrescribir destructivamente la base de datos.
2. Toda cadena de interfaz debe ir en `src/locales/<lang>.ts` (nunca hardcodeada en componentes).
3. Módulos fuera del comunicador principal deben cargarse de forma diferida (`lazy()`).
4. Nunca subir activos propietarios de plataformas cerradas ni empaquetar pictogramas `CC BY-NC-SA` dentro del repositorio.
5. Ejecuta la batería completa antes de abrir un PR: `npx tsc --noEmit`, `npm test`, `npm run build`, `node scripts/check-bundle.mjs` y `npm run test:e2e`.
