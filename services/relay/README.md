# Relay de sync

Servicio delgado (Node, cero lógica de negocio) que expone el camino online de
la web y del móvil: traduce peticiones HTTP a la semántica del contrato
`OnlineAdapter` usando el adapter `postgres` del registry (HU-101, decisión C
del autor dic 26 2026). El backend Rust (`backend/`, HU-105, entregada) ya
expone la misma semántica en su puerto propio (3002) y sustituye al relay con su
auth en HU-106 a HU-108.

## Qué contiene

- `src/index.ts` — el único fuente del relay. Carga el `storage.config.json`
  raíz (vía `validarConfiguracion` + `resolverAdapters` del paquete storage) y
  exige la sección `online`: el relay es el adapter que traduce HTTP a la DB.
  El store local se inyecta como un Proxy que lanza al usarse (`storeLocalNoUsado`):
  el relay es solo-online y no usa el store local. Se conecta con
  `conectar(null)` — sin auth por ahora (self-hosted, decisión 16; el auth
  llega con el backend Rust de HU-105 y su validación de JWT en HU-106).
- Rutas HTTP (puerto `RELAY_PORT`, defecto 3001; CORS `*`):
  - `GET /ultimo-cambio?libroId=…` — el máximo de los `actualizadoEn` del
    libro (el campo barato que el cliente compara contra su `last_synced_at`).
  - `GET /registros?libroId=…` (todos) o con `&desde=<timestamp>` (pull
    "desde timestamp"), y `POST /registros` con una lista de registros (push
    idempotente por registro). `DELETE /registros/<id>`.
  - CRUD por familia para `cuentas`, `tarjetas`, `ingresos-recurrentes`,
    `categorias` y `subcategorias`: `GET <familia>?libroId=…`,
    `POST <familia>` con la entidad y `DELETE <familia>/<id>`.
  - Los errores de validación responden con su código y mensaje; el resto
    se propaga como 500 con el mensaje del adapter (el adapter no traduce
    errores de la DB: regla ya establecida en su README).

## Reglas

- **Cero lógica de negocio en el relay:** solo traduce HTTP ↔ adapter y deja
  que el adapter y las apps hagan los cálculos (regla ⚠️ del monorepo: si el
  servidor calculara, se duplicarían las reglas y aparecería el bug "dos
  implementaciones calculando distinto el mismo dinero").
- El relay es dueño de la conexión a la DB: las credenciales (`POSTGRES_URL`)
  viven en su `.env` (gitignoreado; plantilla `.env.example` con solo el
  nombre). Las apps solo llaman su interfaz HTTP y nunca tocan la DB.
- Sin autenticación por ahora: es self-hosted de una sola persona y el
  `user_id` se pasa como `null` (el sistema asume que toda la DB es de esa
  misma persona). El auth y el membership llegan con el backend Rust (HU-105
  entregada; la validación de JWT es HU-106).
- Cero deps nuevas: solo consume `@saldo-disponible/storage` y
  `@saldo-disponible/storage-adapter-postgres` vía `workspace:*`.

## Comandos

- Build: `pnpm -r build` desde la raíz (el relay está en los workspaces
  pnpm vía `services/*`; su verificación es `tsc` + `pnpm test:integration`,
  que lo levanta en el harness de E2E).
- Typecheck propio: `pnpm --filter @saldo-disponible/relay typecheck`.
- Ejecutar: `pnpm --filter @saldo-disponible/relay start` (lee el `.env` con
  `--env-file-if-exists` y corre `dist/index.js`).

## Notas

- El `globalSetup` de E2E (`apps/web/e2e/global-setup.mjs`) lo levanta de
  forma idempotente junto al Supabase local y un contenedor Postgres
  (`sd-e2e-pg`, puerto 5433): readiness por `GET /ultimo-cambio`.
- No tiene tests propios ni suite de UI: su verificación es la suite de
  conformidad del adapter postgres y la integration sobre el DB real.