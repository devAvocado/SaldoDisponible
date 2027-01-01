# Adapter local SQLite

Adapter `LocalStore` sobre expo-sqlite para el móvil y `node:sqlite` para los
tests headless: la persistencia offline del dispositivo, dinero entero en
`INTEGER` por moneda.

## Qué contiene

- `src/driver.ts` — el seam del driver: la interfaz mínima `DriverSqlite`
  (`ejecuta`, `escribe`, `lee`, `cierra`) que abstraé el motor. El store habla
  con el driver, nunca con el motor directo.
- `src/sqlite.ts` — `SqliteLocalStore`: implementa el puerto `LocalStore` del
  contrato (`guardar`, `obtenerPorLibro`, `obtenerCambiosDesde`, `eliminar`, el
  CRUD de cuenta de HU-09, el de serie de ingresos de HU-10:
  `guardarIngresoRecurrente`, `obtenerIngresosRecurrentesPorLibro`,
  `eliminarIngresoRecurrente` y el del catálogo de categorías y subcategorías
  de HU-13: `guardarCategoria`, `obtenerCategoriasPorLibro`,
  `eliminarCategoria`, `guardarSubcategoria`, `obtenerSubcategoriasPorLibro`,
  `eliminarSubcategoria`, el de tarjetas de HU-14: `guardarTarjeta`,
  `obtenerTarjetasPorLibro` y `eliminarTarjeta` y el de pools de HU-15:
  `guardarPool`, `obtenerPoolsPorLibro` y `eliminarPool`) y crea el esquema de
  las tablas `registros`, `cuentas`, `ingresos_recurrentes`, `categorias`,
  `subcategorias`, `pools` y `tarjetas`. La tabla `pools` (HU-15) lleva
  `monto` como `INTEGER` con CHECK de entero por columna (`limite` ≥ 0),
  `moneda` por pool y LWW de una sola sentencia por guardar. La tabla
  `tarjetas` (v6) sustituye el límite individual de crédito por el `poolId`
  con el CHECK estructural tipo↔poolId (crédito con pool, débito sin pool).
  La tabla `registros` lleva desde HU-12 las cuatro
  columnas de gasto (`categoria`, `subcategoria`, `detalle` y `comercio`, todas
  nullable TEXT).
- `src/expo.ts` — `abrirSqliteExpo(nombreBaseDatos)`: el driver de producción
  sobre expo-sqlite (`openDatabaseSync` y la API sync del SDK 58: `execSync`,
  `runSync`, `getAllSync`, `closeSync`, verificada contra docs.expo.dev). Se
  consume por el subpath `@saldo-disponible/storage-adapter-sqlite/expo` para
  que la entrada principal quede libre de dependencias nativas. También exporta
  `crearSqliteLocalStore(opciones)`: la fábrica del store con el driver de
  producción, con la firma que espera el registry del storage
  (`opciones.nombreBaseDatos`, defecto `saldo.db`).
- `src/index.ts` — entrada principal: el store y los tipos del driver, sin
  expo-sqlite.
- `src/node-driver.ts` — driver de test sobre `node:sqlite`
  (`DatabaseSync(':memory:')`): exporta `abrirSqliteMemoria` y `driverDe`. Se
  consume por el subpath `@saldo-disponible/storage-adapter-sqlite/node-driver`
  (mismo patrón que `/expo`: la entrada principal queda libre de dependencias
  nativas). Lo usan los tests del adapter y la suite de integration de
  `packages/integration-tests`.
- `test/sqlite.test.ts` — corre la suite de conformidad única del storage
  (`@saldo-disponible/storage/conformance-tests`) contra el adapter con el
  driver en memoria.
- `test/migracion.test.ts` — las condiciones de las migraciones de esquema: una
  DB creada con el esquema v1 se abre, se migran las columnas nuevas de
  `registros` con sus defaults y `PRAGMA user_version` queda en la versión
  final (v6 desde HU-15); una DB v2 (pre-HU-12) se migra a v6 con las cuatro
  columnas de gasto nullable (sin defaults falsos); una DB v3 (pre-HU-13) se
  migra a v6 con las tablas `categorias` y `subcategorias` y el historial de
  gastos intacto; una DB v4 (pre-HU-14) se migra a v6 con la tabla `tarjetas` y
  los datos de `registros` y `cuentas` preservados; una DB v5 (pre-HU-15) se
  migra a v6 con la tabla `pools` y cada tarjeta de crédito existente con límite
  se lleva a un pool solo con su nombre, límite viejo y moneda (todas las crédito
  reciben `poolId = id`, débito `NULL`; una crédito con límite NULL queda con
  `poolId` sin fila de pool); una DB fresh ya nace en la versión actual y
  reabrir una DB ya migrada no re-ejecuta nada. Estas condiciones incluyen el
  ⚠️ de HU-14/HU-15 codificado como test de allow-list:
  `PRAGMA table_info(tarjetas)` y `PRAGMA table_info(pools)` devuelve **exactamente** las columnas del
  contrato (`id`, `libroId`, `nombre`, `tipo`, `moneda`, `diaDeCorte`, `poolId`,
  `diasDeGracia`, `cuentaId`, `actualizadoEn` en tarjetas y `id`, `libroId`,
  `nombre`, `moneda`, `limite`, `actualizadoEn` en pools). La condición falla por
  mutación si alguien agrega una columna `numero`/`cvv`/similar a cualquiera de
  las dos tablas (verificado con evidencia roja/verde en el Build de la HU y
  restaurada).

## Decisiones y reglas

- El esquema de `registros` lleva desde el día 1 las reservas del contrato:
  `monto INTEGER` con `CHECK (typeof(monto) = 'integer')` (ningún adapter
  introduce decimales por accidente), `moneda TEXT` por registro (`currency`),
  `libroId TEXT` por registro (`book_id`) e `actualizadoEn INTEGER` por registro
  para last-write-wins (`updated_at`). Índice `(libroId, actualizadoEn)` para
  las consultas por libro. Desde HU-10 además `tipoDeMovimiento TEXT` con CHECK
  de `'ingreso' | 'gasto'`, `fecha INTEGER` con CHECK de entero (ms UTC de
  medianoche del día calendario) y `cuentaId TEXT NOT NULL`. Desde HU-12 las
  cuatro columnas de gasto `categoria`, `subcategoria`, `detalle` y `comercio`
  (todas `TEXT` nullable, sin CHECK de valor: la lista por defecto vive en el
  dominio y el gasto guarda el texto).
- `guardar` es un upsert por `id` (`ON CONFLICT(id) DO UPDATE`): idempotente por
  registro y sin transacciones multi-registro (cada llamada es una sola
  sentencia, requisito del contrato).
- Last-write-wins en la escritura: el upsert solo sobrescribe si el registro
  entrante tiene `actualizadoEn >=` el almacenado. Es la regla de sync ya
  establecida en AGENTS.md ("last-write-wins por registro con `updated_at`")
  aplicada en la capa de datos: un pull que traiga un registro viejo nunca pisa
  un cambio local más reciente.
- La tabla `cuentas` (HU-09) sigue el mismo patrón: `saldoInicial INTEGER NOT
  NULL` con CHECK de entero por columna (₡ colones enteros, $ centavos
  enteros), `montoMinimo INTEGER` con CHECK de entero que admite NULL,
  `tasaAnualPorCiento REAL` con CHECK de mayor o igual a cero que admite NULL
  (la tasa es un porcentaje, no dinero), `moneda` y `libroId` por cuenta y
  `actualizadoEn` para LWW. `guardarCuenta` es un upsert de una sola sentencia
  con el mismo guard `excluded.actualizadoEn >= cuentas.actualizadoEn`; índice
  `(libroId)` para la lectura por scope.
- La tabla `ingresos_recurrentes` (HU-10) espeja el patrón: `monto INTEGER`
  con CHECK de entero, `frecuencia TEXT` con CHECK de las tres frecuencias del
  dominio, `fechaInicio INTEGER` con CHECK de entero (mismo formato UTC que
  `fecha` de `registros`), `cuentaId TEXT NOT NULL`, `moneda` y `libroId` por
  serie y `actualizadoEn` para LWW. `guardarIngresoRecurrente` es un upsert de
  una sola sentencia con el mismo guard LWW; índice `(libroId)`.
- Las tablas `categorias` y `subcategorias` (HU-13) espejan el patrón de cuenta:
  `id TEXT PRIMARY KEY`, `libroId TEXT NOT NULL`, `nombre TEXT NOT NULL`,
  `actualizadoEn INTEGER` con CHECK de entero y índice `(libroId)` para la
  lectura por scope. La subcategoría lleva además `categoriaId TEXT NOT NULL`
  (n:1 con su categoría). `guardarCategoria` y `guardarSubcategoria` son upserts
  de una sola sentencia con el mismo guard LWW
  (`excluded.actualizadoEn >= <tabla>.actualizadoEn`). Sin FK entre tablas ni
  con `registros`: el gasto conserva su etiqueta de texto al borrar del catálogo
  (borrado lógico) y la cascada de subcategorías al borrar una categoría la hace
  la UI, no el store.
- La tabla `pools` (HU-15) espeja el patrón con los CHECKs de tipo de datos:
  `id TEXT PRIMARY KEY`, `libroId` y `nombre TEXT NOT NULL`, `moneda` por pool,
  `limite INTEGER NOT NULL` con CHECK de entero ≥ 0 (en la moneda del pool, sin
  conversión implícita) y `actualizadoEn` con CHECK de entero para LWW.
  **No hay columna para número de tarjeta ni CVV**: el allow-list de columnas
  está codificado en el test de migración (regla ⚠️ de la HU, extendido a
  `pools`). `guardarPool` es un upsert de una sola sentencia con el mismo guard
  LWW; índice `(libroId)` para la lectura por scope.
- La tabla `tarjetas` (HU-14, reescritada en v6 por HU-15) espeja el patrón con
  los CHECKs de tipo de datos: `tipo TEXT` con CHECK de `'credito' | 'debito'`,
  `diaDeCorte INTEGER` con CHECK de entero entre 1 y 28 (válido en cualquier
  mes), `poolId TEXT` nullable (solo crédito lo usa: la línea de crédito a la
  que liga, sustituyendo el límite individual de la tarjeta),
  `diasDeGracia INTEGER` con CHECK de entero ≥ 0 que admite NULL (solo crédito
  lo usa), `cuentaId TEXT` nullable (solo débito lo usa), `moneda` y `libroId`
  por tarjeta y `actualizadoEn` con CHECK de entero para LWW. El CHECK
  estructural tipo↔poolId exige crédito con pool y débito sin pool. **No hay
  columna para número de tarjeta ni CVV**: el allow-list de columnas está
  codificado en el test de migración (regla ⚠️ de la HU). `guardarTarjeta` es un
  upsert de una sola sentencia con el mismo guard LWW; índice `(libroId)` para
  la lectura por scope.
- La migración de esquema usa `PRAGMA user_version` (v6 desde HU-15): una DB
  fresh ya nace en v6. Una DB v1 (pre-HU-10) se abre con las columnas nuevas de
  `registros` vía `ALTER TABLE ... ADD COLUMN ... DEFAULT ...` (las tres columnas
  en una sola sentencia: `tipoDeMovimiento` default `'gasto'` porque los
  registros existentes son gastos, `fecha` default 0 y `cuentaId` default `''`),
  una DB v2 (pre-HU-12) se migra a v3 con las cuatro columnas de gasto nullable
  en una sola sentencia (`ALTER TABLE ... ADD COLUMN categoria/subcategoria/
  detalle/comercio TEXT`, sin defaults falsos: los registros existentes son
  ingresos o gastos sin comercio y no se inventa un valor), una DB v3
  (pre-HU-13) se abre con las tablas del catálogo nuevas — `ESQUEMA` se ejecuta
  incondicionalmente en toda apertura, así que `CREATE TABLE IF NOT EXISTS`
  crea `categorias` y `subcategorias` en todo camino y `user_version` sube a 4,
  una DB v4 (pre-HU-14) se abre con la tabla `tarjetas` nueva por el mismo
  camino aditivo (`CREATE TABLE IF NOT EXISTS`) y `user_version` sube a 5, y una
  DB v5 (pre-HU-15) se abre con la migración v5→v6 en una sola sentencia: crea
  la tabla `pools` e inserta un pool por cada tarjeta de crédito existente con
  límite (nombre de la tarjeta, límite viejo, misma moneda), reescribe `tarjetas`
  con la tabla nueva que sustituye `limite` por `poolId` (crédito con
  `poolId = id`, débito `NULL`; una crédito con límite NULL queda con `poolId`
  sin fila de pool) y `user_version` sube a 6.
  `user_version` queda en la versión final y reabrir una DB ya migrada no
  ejecuta nada. La mecánica se verificó con probes de `node:sqlite` y queda
  cubierta por `test/migracion.test.ts`.
- Validación de enteros en el adapter (`Number.isSafeInteger` para `monto` y
  `actualizadoEn`; el error contiene la palabra "entero" y la suite la
  verifica): el dinero va en minor units enteras por moneda y los timestamps en
  milisegundos desde epoch. Es validación de tipos de datos, cero lógica de
  negocio.
- La cola de cambios **no** es una tabla del store: el cliente guarda su
  `last_synced_at` por libro y deriva los cambios pendientes con
  `obtenerCambiosDesde` (regla de AGENTS.md: el manejo de sync lo hace el adapter
  cliente, no el contrato ni el store). Los tombstones de eliminaciones sin
  subir son trabajo del motor de sync del cliente (futuro).
- El seam del driver existe para correr la suite de conformidad headless en
  `node:sqlite` (desarrollo y CI) mientras la producción usa expo-sqlite. Mismo
  código de store en ambos caminos.
- `skipLibCheck` en el tsconfig: los tipos de react-native (vía expo-sqlite)
  entran en conflicto con `lib.dom` y `@types/node` dentro de los archivos `.d.ts`
  (mismo patrón que `expo/tsconfig.base` de apps/mobile). El código propio se
  typecheckea completo; solo se saltan las librerías de tipos de terceros.

## Contrato / interfaz pública

- `@saldo-disponible/storage-adapter-sqlite` exporta `SqliteLocalStore`
  (implementa `LocalStore`) y los tipos del driver (`DriverSqlite`, `Fila`,
  `Parametro`).
- `@saldo-disponible/storage-adapter-sqlite/expo` exporta `abrirSqliteExpo` para
  el móvil: `new SqliteLocalStore(abrirSqliteExpo('saldo.db'))`.
- El mismo subpath exporta la fábrica `crearSqliteLocalStore` que la app
  registra en el registry como el adapter local `sqlite` (el defecto del móvil,
  seleccionado por el `storage.config.json` raíz):
  `resolverAdapters(config, { local: { sqlite: crearSqliteLocalStore } })`.
- `@saldo-disponible/storage-adapter-sqlite/node-driver` exporta
  `abrirSqliteMemoria` (driver sobre `node:sqlite` en memoria) y `driverDe` para
  consumers de test y de la suite de integration:
  `new SqliteLocalStore(abrirSqliteMemoria())`.
- Verificación: `pnpm -r build` y luego
  `pnpm --filter @saldo-disponible/storage-adapter-sqlite test` (la suite se
  consume desde `dist`, el build va primero).

## Qué NO va aquí

- Lógica de negocio y reglas de dinero (viven en `packages/domain`).
- Manejo de sync (cola de cambios, `last_synced_at` vs `last_change_at`, aviso
  de conflicto al reconectar): lo hace el adapter cliente del móvil, no este
  store.
- Rates de cambio: infra del adapter cliente con su cache y timestamp; el store
  solo persiste lo que recibe.
- Los demás adapters (`postgres`, `mongo`, `mssql`): cada uno en su carpeta con
  su README, todos pasando la misma suite de conformidad única.