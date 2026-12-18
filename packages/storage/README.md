# @saldo-disponible/storage

Contratos de almacenamiento (puertos hexagonales) y adapters de datos.

## Qué contiene

- `src/index.ts` — scaffold vacío a propósito. Los contratos `OnlineAdapter` y
  `LocalStore` se definen en HU-03.
- `adapters/<nombre>/` — previsto desde HU-04: `postgres`, `mongo` y `mssql`.
  El nombre se selecciona en `storage.config.json` vía `registry.ts`.
- `conformance-tests.ts` — suite única que todo adapter debe pasar (se agrega
  con los contratos, HU-03).

## Decisiones y reglas

- Cero lógica de negocio aquí: persistencia pura. El manejo de sync
  (`last_synced_at` vs `last_change_at`, cola de cambios, aviso de conflicto) y
  de rates lo hace el adapter cliente, no el contrato.
- Dinero entero en minor units por moneda y motor: SQLite `INTEGER`, Postgres
  `BIGINT`, SQL Server `BIGINT`, Mongo `Long`/int64 (₡ = colones enteros,
  $ = centavos enteros). Ningún adapter introduce decimales por accidente.
- Cada registro lleva `currency`, `book_id` y `updated_at` (para LWW) desde el
  día 1, aunque hoy sea usuario único: retrofitarlo después es migrar todo.
- Push idempotente por registro, sin transacciones multi-registro (resuelve el
  caveat de Mongo standalone, que no tiene transacciones).
- El `user_id` que pasa el cliente al adapter es **nullable**: `null` = el
  usuario decidió usar la app sin autenticarse (DB personal, el caso normal).
  El dominio nunca ve el `user_id`.
- El adapter es dueño de la conexión: driver, credenciales y las rarezas de cada
  motor viven dentro del adapter.

## Contrato / interfaz pública

- Dos contratos, no uno: `OnlineAdapter` (DBs en la nube) y `LocalStore` (store
  offline). Todo adapter debe pasar la suite de conformidad.

## Qué NO va aquí

- Cálculos de negocio (viven en `packages/domain`).
- Identidad/membership como concepto del dominio: el auth (Supabase) es
  infraestructura de los adapters y de las apps, fuera del hexágono.
