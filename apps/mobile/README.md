# mobile

App Expo (React Native). Híbrida offline-first: las escrituras van a SQLite
local y se pushea al server cuando hay conexión; pull al abrir/entrar a primer
plano. Sin sección `online` en `storage.config.json`, funciona 100% offline.

## Qué contiene

- `App.tsx` — componente raíz; importa `saludoDesdeDominio()` de
  `@saldo-disponible/domain` (verificación HU-01 de que la app consume el dominio
  compartido sin duplicar lógica por plataforma).
- `index.ts`, `app.json`, `tsconfig.json` — scaffold de Expo (blank-typescript).
- `AGENTS.md` — instrucciones locales de Expo (comandos, router, EAS); se
  consulta antes de tocar APIs de Expo, sus versiones cambian cada SDK.
- `assets/` — iconos y splash.

## Decisiones y reglas

- Typecheck obligatorio antes de dar cualquier tarea mobile por terminada:
  `npx tsc --noEmit` en esta carpeta (lo exige su `AGENTS.md` local).
- Escrituras offline en modo pareja se encolan (cola de cambios) y se push al
  reconectar; las contribuciones recurrentes y los aportes automáticos de ahorro
  se generan determinista e idempotentemente por período al abrir la app (sin
  scheduler en background).
- Backups: export completo desde SQLite local con schema versionado; el mismo
  mecanismo sirve para restore.
- Los datos manuales del usuario (simuladores) solo se usan para el cálculo:
  nunca se persisten como transacciones ni entran al historial.

## Contrato / interfaz pública

- Consume el dominio con `@saldo-disponible/domain` (workspace `workspace:*`).
- Correr la app: `npx expo start` (o `pnpm start`).

## Qué NO va aquí

- Lógica de negocio: vive en `packages/domain` y se importa, no se reimplementa.
- Crear o editar `ios/` y `android/` a mano: se generan por Continuous Native
  Generation; el comportamiento nativo se configura en `app.json` y config
  plugins.
