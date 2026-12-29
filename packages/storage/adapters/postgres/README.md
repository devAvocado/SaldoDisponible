# Adapter online Postgres

Adapter `OnlineAdapter` sobre PostgreSQL para el camino online de las apps
(HU-101, decisión C del autor dic 26 2026): su semántica se expone por HTTP vía
el **backend Rust** (`backend/`, HU-105, con el auth opcional de HU-106) y desde
HU-107 (entregada) es el camino online de las dos apps; el relay delgado
(`services/relay/`) que lo consumía vía el registry ya jubiló y se eliminó
outright con cero cambios de protocolo. Dinero entero en `BIGINT` por
moneda; el adapter es infraestructura (fuera del hexágono): el dominio nunca
ve el `user_id` ni el estado de sesión.

## Qué contiene

- `src/driver.ts` — el seam del driver: la interfaz mínima `DriverPostgres`
  (`ejecuta`, `escribe` → `Promise<readonly Fila[]>`, `lee`, `cierra`). El
  seam es **asíncrono** (a diferencia del de SQLite, que es sync sobre
  expo-sqlite/node:sqlite): Postgres vive en otro proceso y el driver real es
  `pg.Pool`. Tipos `Parametro` (string | number | boolean | null) y `Fila`.
- `src/postgres.ts` — `PostgresOnlineAdapter`: implementa el puerto
  `OnlineAdapter` completo del contrato (23 métodos: los 6 CRUD de registros,
  cuentas, series de ingresos recurrentes y categorías/subcategorías, el de
  tarjetas de HU-14 y el de sync `pull`/`push`/`ultimoCambioEn`) sobre el seam
  del driver. El esquema espeja el v5 de SQLite en 6 tablas + la tabla de
  control `sd_esquema`: dinero y timestamps `BIGINT`, `moneda`, `libroId`,
  `user_id TEXT NULL` y `actualizadoEn` por registro en las seis tablas, con
  los mismos CHECKs de entero y rango que el adapter SQLite. El bootstrap es
  idempotente (`CREATE TABLE IF NOT EXISTS` + `INSERT INTO sd_esquema ... ON
  CONFLICT DO NOTHING` en `conectar`).
- `src/pg.ts` — el driver real sobre `pg.Pool`: registra type parsers de los
  OIDs 20 (`BIGINT`) y 1702 (`NUMERIC`) a `Number` (el driver de `pg` los
  devuelve como string por defecto y el contrato trabaja con números). Exporta
  la fábrica `crearPostgresOnlineAdapter(opciones)`: lee la URL de conexión de
  `POSTGRES_URL` (`.env`, nunca hardcodeada ni commiteada) y la pasa al pool.
  Se consume por el subpath `@saldo-disponible/storage-adapter-postgres/pg`
  para que la entrada principal quede libre de la dependencia del driver.
- `src/index.ts` — entrada principal: el adapter y los tipos del driver, sin
  `pg`.
- `test/postgres.test.ts` — corre la suite de conformidad online
  (`@saldo-disponible/storage/conformidadOnlineAdapter`, 20 condiciones) con
  un **driver falso** en memoria + las condiciones unitarias del adapter.

## El driver falso y las desviaciones documentadas

El test usa un driver falso que comparte estado a nivel de módulo entre
instancias de adapter dentro de una corrida (la condición de visibilidad cruzada
adapterA/adapterB/`null` sobre el mismo libro lo necesita) y que despacha por la
forma del texto del SQL registrado por `ejecuta`. El driver falso **no es la
verdad de la DB**: la suite contra PostgreSQL real con Docker vive en
`packages/integration-tests` (`pnpm test:integration`), que es el que valida el
esquema y el SQL de verdad.

Desviaciones del seam conocidas y acceptadas:

- **`push` detecta `aplicado` con `filas.length > 0` del `RETURNING id` del
  upsert**: el contrato pide saber si el registro se aplicó o el guard LWW lo
  rechazó. En PG real el upsert es una sola sentencia con
  `ON CONFLICT (id) DO UPDATE SET ... WHERE excluded.actualizadoEn >=
  registros.actualizadoEn RETURNING id`: si el guard rechaza, `RETURNING` no
  emite fila y el driver devuelve `[]`. El falso replica esa semántica.
- El falso valida los CHECKs de las tablas que la suite ejercita (moneda
  CRC/USD, tipo de movimiento, frecuencia, `diaDeCorte` 1–28, límites
  no-negativos) y lanza errores con forma PG (`violates check constraint`); el
  adapter **no traduce** errores de la DB: se propagan tal cual.
- Los parámetros viajan como números hacia el driver en todos los campos
  enteros (dinero, tasa, timestamps): el adaptador valida enteros seguros con
  el mismo mensaje de SQLite **antes** de tocar la DB, así que el driver nunca
  recibe un no-entero de este adapter.

## Decisiones y reglas

- Esquema espejo del v5 de SQLite (aditivo en PG, versionado en `sd_esquema`
  con `VERSION_ESQUEMA = 1`): las 6 tablas con sus CHECKs y ordenamientos,
  columnas camelCase y `user_id` nullable en las seis. La tabla `tarjetas`
  **nunca** lleva números de tarjeta ni CVV (regla ⚠️ de Features.md §2): el
  test de allow-list deriva las columnas del texto del DDL registrado por
  `ejecuta` y falla por mutación si alguien agrega una columna
  `numero`/`numeroTarjeta`/`cvv`/similar (mismo patrón que el test de
  migración del adapter SQLite).
- El guard LWW es `>=` (timestamps iguales re-aplica; más viejo no aplica): es
  la regla de sync ya establecida en AGENTS.md aplicada en la capa de datos, en
  una sola sentencia por llamada (sin transacciones multi-registro, requisito
  del contrato).
- `usuarioId` se pasa a `conectar(usuarioId)` y se mantiene por conexión: con
  `null` (el caso normal de una sola persona, sin auth) las lecturas ven toda
  la DB con el filtro `($2::text IS NULL OR user_id = $2)` y las escrituras
  guardan `user_id = NULL`. Con usuario, las escrituras lo acotan y las lecturas
  filtran por él. El dominio nunca ve el `user_id`.
- `guardarTarjeta` **no** valida `diaDeCorte` en el adapter: el CHECK del
  esquema (1–28) es el guard, igual que los de límite y días de gracia.
- Los rates de cambio son infraestructura de adapters, nunca del dominio: el
  adapter los cachea con su timestamp; el contrato no los calcula.
- Cero lógica de negocio en el adapter (persistencia pura): el manejo de sync
  (cola de cambios, avisos de conflicto, `last_synced_at` vs `last_change_at`)
  lo hace el adapter cliente, no este store.

## Secretos y configuración

- El backend Rust es dueño de la conexión: la URL se lee de `POSTGRES_URL` del
  `.env` del backend (`backend/.env`, gitignoreado en todo el monorepo) y la
  plantilla `backend/.env.example` lleva solo el nombre de la variable (más
  `BACKEND_PORT` y `SUPABASE_JWT_SECRET`). Las apps no leen la URL de la DB:
  hablan con el API del backend. El adapter TS se usa en las integration
  tests contra una DB de Docker con la URL inyectada directo (`url`), y el
  `storage.config.json` raíz selecciona el adapter y no guarda secretos.

## Comandos

- `pnpm --filter @saldo-disponible/storage-adapter-postgres build` — compila
  `src/` a `dist/` (los tests consumen la suite de conformidad de
  `@saldo-disponible/storage/dist`, así que el build del monorepo va primero).
- `pnpm --filter @saldo-disponible/storage-adapter-postgres test` — la suite
  con el driver falso (rápida, sin DB).
- `pnpm test:integration` desde la raíz — la suite contra PostgreSQL real con
  Docker (24 condiciones online; el gate completo la corre en su paso 6).