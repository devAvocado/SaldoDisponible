# Integration tests

Suite de integration del monorepo (HU-88, enabler de É1): el cableado real de
app + dominio + storage sobre los adapters de storage, sin navegador y sin UI:
verifica que las piezas se componen como las apps las usan, no que las reglas
del dominio sean correctas (eso lo hacen los tests de `packages/domain`).

## Qué contiene

- `test/integration.test.ts` — las 10 condiciones de integration sobre el
  adapter SQLite con driver `node:sqlite` en memoria, con `node --test` sobre
  `.ts` (mismo runner nativo que el resto del monorepo, cero deps de test):
  1. El config de la app (`validarConfiguracion({ local: { adapter: 'sqlite' } })`
   más `resolverAdapters` con la fábrica headless inyectada) resuelve el store
   SQLite y escribe/lee un gasto.
  2. Un gasto se escribe, se lee exacto y se pulla con
   `obtenerCambiosDesde` contra el timestamp del cliente.
  3. LWW e idempotencia del gasto: un push más viejo no sobrescribe y el mismo
   push no duplica.
  4. Cuentas e ingresos del store se calculan con las funciones del dominio
   (`saldosPorMoneda` y `totalDeIngresosPorMoneda`): el cableado storage →
   dominio que usan las apps.
  5. Cuentas y registros en ₡ y $ conviven y los totales del dominio no mezclan
   monedas: cada total es entero de su moneda y nunca hay un total mezclado.
  6. Un gasto con los campos v4 del contrato (`comercio`, `detalle`,
   `subcategoria`) se escribe, se lee exacto y se pulla sin perder ninguno:
   round-trip crear → mapear como las apps → guardar → obtener exacto +
   `obtenerCambiosDesde` (espeja el mapeo `crearGasto` → `Registro` de las
   apps, verificado contra el adapter SQLite).
  7. Los totales de gastos del store se calculan por moneda vía
   `totalDeGastosPorMoneda` del dominio: gastos en ₡ y $ conviven, cada total
   es entero de su moneda y nunca hay un total mezclado.
  8. (HU-14, adaptada en HU-15) Una tarjeta de crédito y una de débito del
   store se cablean con las funciones del dominio (`crearTarjeta` → fila del
   contrato con el mapeo `filaDeTarjeta` de las apps): el crédito liga su pool
   (`poolId`) con separación estricta de campos (sin cuenta ligada) y el
   débito se liga a una cuenta que existe de verdad en el store y nunca lleva
   pool ni gracia.
  9. (HU-14) LWW e idempotencia de la tarjeta: un push más viejo no sobrescribe
   y el mismo push no duplica.
  10. (HU-15) Un pool de crédito con dos tarjetas ligadas se escribe y se lee
   exacto (round-trip del pool y de las filas del store) y el límite disponible
   se calcula con las funciones del dominio (`limiteDisponibleDelPool` con el
   gasto de la tarjeta hermana: disponible = límite − gasto de las tarjetas
   del pool; con cero gastos, el límite entero del pool).
- `test/pg.test.ts` (HU-101) — la suite del contrato `OnlineAdapter` contra
  PostgreSQL real: levanta `postgres:17-alpine` en un contenedor efímero en el
  puerto 5433 (libre del stack de Supabase), corre las **25 condiciones** de
  `conformidadOnlineAdapter` (importadas de
  `@saldo-disponible/storage/conformance-tests`, se llaman al importarse con la
  fábrica del adapter real del subpath
  `@saldo-disponible/storage-adapter-postgres/pg`) más las 4 condiciones de
  driver real:
  1. Round-trip exacto de `BIGINT` en ₡ y $: montos que superan el entero de
   32 bits se escriben y se leen exactos (`Number.isSafeInteger`).
  2. Los CHECKs del esquema rechazan datos inválidos: un `diaDeCorte` fuera de
   1–28, un límite de pool negativo, una crédito sin pool y una débito con
   pool fallan contra la DB real (CHECK estructural tipo↔poolId en ambas
   direcciones) y no se persiste nada.
  3. LWW contra la DB real: un push más viejo no sobrescribe el registro con
   `actualizadoEn` mayor (guard `>=` del upsert).
  4. Las tablas `tarjetas` y `pools` solo tienen las columnas del allow-list
   (sin número de tarjeta ni CVV): la verificación contra
   `information_schema.columns`.
- `test/backend-http.test.ts` (HU-108, corte 3) — la suite del contrato
  `OnlineAdapter` del lado TS **corrida literalmente contra el backend real**
  vía el adapter cliente HTTP de TS
  (`@saldo-disponible/storage-adapter-backend`, corte 2): levanta
  `postgres:17-alpine` en un contenedor efímero con **puerto de host dinámico**
  (`127.0.0.1:0` y lectura del puerto asignado con `docker port`), compila el
  backend con `cargo build` y hace spawn de `backend/target/debug/backend` con
  su config propio (puerto 3005 y secreto `SUPABASE_JWT_SECRET` de pruebas).
  El puerto dinámico existe porque `sd-backend-dev` (DB de desarrollo, puerto
  5434) lo exige levantado el paso `coverage-backend` del gate y un puerto
  fijo colisionaría con él de forma determinista. Corre las **25 condiciones** de
  `conformidadOnlineAdapter` más las 8 del camino HTTP:
  1. Round-trip exacto de montos mayores a 2³¹ por push y pull del camino HTTP
     (₡ 5 000 000 000 y $ 3 000 000 000 sobreviven el camino
     HTTP → JSON → Rust → `BIGINT` de Postgres y se leen exactos).
  2. Los CHECKs del esquema llegan verbatim por el camino HTTP: una tarjeta con
     `diaDeCorte` 29, un límite de pool negativo, una crédito sin pool y una
     débito con pool fallan con el error de constraint del contrato y no se
     persiste nada (CHECK estructural tipo↔poolId en ambas direcciones).
  3. LWW por el camino HTTP: un push más viejo no sobrescribe.
  4. El push doble es idempotente por el camino HTTP.
  5. El CRUD de las 6 familias (registros, cuentas, series de ingresos,
     categorías/subcategorías, pools y tarjetas) viaja por el camino HTTP.
  6. `usuarioId` null sin header es el caso normal por el camino HTTP (modo
     anónimo) y un JWT con `sub` (HS256 mintado por el test con el secreto de
     pruebas, sin stack Supabase) acota los datos: otro usuario no ve el libro
     anónimo.
  7. OPTIONS responde 204 por el camino HTTP (el protocolo no cambió con el
     corte al backend).
  8. Los fallos por HTTP se mapean a texto de apoyo o verbatim restringido:
     red muerta → «No pudimos conectar con el backend de datos»; JWT firmado
     con otro secreto → texto de apoyo (cero detalles internos).

## Decisiones y reglas

- El paquete es **solo de tests**: no tiene `src/` y **no tiene script `test`**,
  así `pnpm -r test` lo salta y el runner rápido del monorepo queda intacto y
  sin nada de UI. La suite corre con su comando propio: `pnpm test:integration`.
- El wiring de la condición 1 de la suite SQLite espeja `apps/mobile/src/storage.ts`:
  el registry resuelve por nombre con la fábrica que inyecta la app; aquí la
  fábrica es headless (`new SqliteLocalStore(abrirSqliteMemoria())` del subpath
  `@saldo-disponible/storage-adapter-sqlite/node-driver`).
- **Prerequisitos de las suites que tocan DB: Docker** con la imagen
  `postgres:17-alpine` (el `globalSetup` del E2E de web la levanta igual que
  estas suites). Sin Docker fallan con un mensaje de apoyo claro. La suite del
  backend además requiere el toolchain Rust (`cargo`): compila el backend antes
  de correr (mismo mensaje de apoyo si falta). Los contenedores son efímeros y
  se borran al terminar (teardown en el `after` del runner): cada corrida
  arranca con una DB fresh, como el contrato exige.
- La readiness del contenedor PG se verifica por el camino real que usa el
  adapter: un handshake completo desde el host al puerto publicado (conectar +
  `SELECT 1`) con reintento cada 500 ms y límite de 90 s, en las dos suites con
  DB (`pg.test.ts` y `backend-http.test.ts`). No se usa `pg_isready` dentro del
  contenedor como señal única: el entrypoint de la imagen levanta un servidor
  temporal solo por socket durante la inicialización y ese check responde antes
  de que el puerto del host acepte conexiones reales — la ventana cortaba las
  conexiones con «Connection terminated unexpectedly» bajo la carga del gate
  (los 3 archivos de test corren en paralelo con `node --test`).
- Las suites usan puertos libres del stack de Supabase local (54321/54323): la
  PG usa **5433** y la del backend un puerto de host **dinámico** (DB: Docker
  asigna un puerto libre con `127.0.0.1:0` y el test lo lee con `docker port`)
  + **3005** (HTTP del backend). El puerto dinámico de la suite del backend
  evita la colisión determinista con `sd-backend-dev` (5434), que el gate exige
  levantada para su paso `coverage-backend`.
  Conecta con `usuarioId = null` (el caso normal del contrato: sin
  autenticación, toda la DB es de esa misma persona); el JWT de la suite del
  backend lo mintea el propio test con el secreto de pruebas (sin stack
  Supabase).
- Cero lógica de negocio nueva: los tests solo componen funciones del dominio
  existentes y pasan la suite única de conformidad. El dinero sigue entero en
  minor units por moneda y los totales nunca mezclan monedas (las condiciones
  4 y 5 lo verifican sobre datos reales del store; la suite PG lo verifica
  sobre la DB real con los type parsers de int8/numeric del adapter).
- Los fixtures usan el contrato v6 de `Registro` y las entidades de tarjeta y
  pool (esquema actual desde HU-15: la tabla `pools` y el `poolId` de las
  tarjetas de crédito). Las
  condiciones 6 y 7 (HU-88 Fase 2) integran los campos v4 (`comercio`,
  `detalle`, `subcategoria`): el round-trip exacto del gasto con comercio y los
  totales por moneda del store. El adapter ya persistía esos campos desde el
  esquema v4 — cero cambios de código del adapter en la Fase 2 (solo la mutación
  temporal de evidencia, ya restaurada).
- El mapeo storage → dominio de cuentas es
  `crearCuenta(c.id, c.nombre, crearMoneda(c.moneda, c.saldoInicial))`: el
  contrato de storage guarda el saldo inicial como entero de su moneda y el
  dominio lo recibe como `Money` puro.

## Contrato / interfaz pública

- No hay interfaz pública: paquete privado de tests, sin exports.
- Verificación: `pnpm -r build` primero (los imports resuelven de `dist/`,
  incluido el adapter PostgreSQL y su subpath `/pg`) y luego
  `pnpm test:integration` (script raíz) o
  `pnpm --filter @saldo-disponible/integration-tests test:integration`.
  Total: **72 condiciones** (10 del adapter SQLite + 29 de la suite PG — 25 de
  conformidad + 4 de driver real — + 33 del camino HTTP del backend — 25 de
  conformidad + 8 del camino HTTP).
- Protocolo de mutación (manual): para verificar que la suite detecta
  regresiones, romper una regla ⚠️ del dominio o del adapter (p. ej. quitar el
  guard LWW del upsert o permitir mezclar monedas en `saldosPorMoneda`), correr
  la suite y confirmar que falla; revertir la mutación después. La mutación no
  se automatiza: es un paso del gate manual.
  - Evidencia de la Fase 2 de HU-88 (mutaciones ejecutadas en el Build):
    - (a) `guardar()` de `apps/web/src/app/gastos.ts` sin la llamada a
      `agregarGastos` → `pnpm test:ui` queda rojo: el spec del flujo dorado
      falla con `gasto-fila` en 0 elementos (el gasto no se agrega al estado).
      El smoke sigue verde (no toca gastos). Mutación restaurada.
    - (b) quitar `comercio` del `GUARDAR_SQL` del upsert de
      `packages/storage/adapters/sqlite/src/sqlite.ts` → `pnpm test:integration`
      queda rojo con la condición 6 (6 pass / 1 fail, el diff muestra el
      `comercio: 'Supermercado'` perdido en el round-trip). Mutación restaurada.

## Qué NO va aquí

- Reglas del dominio (viven en `packages/domain` y sus tests dedicados,
  incluido el verificado por mutación de `reglas-criticas.test.ts`).
- Pruebas de UI (E2E de web con Playwright y de Android con Maestro): cada una
  con su comando propio en el gate del pre-commit (HU-88/HU-89 de É1).
- La suite de conformidad del contrato de storage (`packages/storage`): el
  contrato no cambia en HU-88; la suite PG de HU-101 y la del backend de HU-108
  la consumen, no la define.
