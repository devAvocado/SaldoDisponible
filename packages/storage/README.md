# @saldo-disponible/storage

Contratos de almacenamiento (puertos hexagonales) y adapters de datos.

## Qué contiene

- `src/registro.ts` — el tipo `Registro` que lleva todo registro del contrato y
  el tipo `UsuarioId` nullable. Desde HU-10 cada registro lleva además
  `tipoDeMovimiento` (`'ingreso' | 'gasto'`), `fecha` (milisegundos UTC de
  medianoche del día calendario) y `cuentaId` (la cuenta destino, no nullable).
  Desde HU-12 los gastos llevan cuatro campos opcionales de texto (`categoria`,
  `subcategoria`, `detalle` y `comercio`); los ingresos los omiten. Sin cambios
  de firmas en los puertos: solo se enriquece el tipo `Registro`.
- `src/cuentas.ts` — el tipo `Cuenta` del contrato (HU-09): `id`, `libroId`,
  `nombre`, `moneda`, `saldoInicial` entero, `tasaAnualPorCiento` y
  `montoMinimo` opcionales y `actualizadoEn` para LWW.
- `src/ingresos-recurrentes.ts` — el tipo `IngresoRecurrente` del contrato
  (HU-10), espejo del `Cuenta`: `id`, `libroId`, `cuentaId`, `monto` entero,
  `moneda`, `frecuencia`, `fechaInicio` y `actualizadoEn` para LWW. La
  generación de instancias la hace el dominio; el contrato solo persiste la serie.
- `src/catalogo.ts` — los tipos `Categoria` y `Subcategoria` del contrato
  (HU-13): catálogo de categorías y subcategorías personalizadas por libro.
  `Categoria`: `id`, `libroId`, `nombre` y `actualizadoEn` para LWW.
  `Subcategoria`: espejo con `categoriaId` (n:1 con su categoría). El gasto
  sigue guardando `categoria`/`subcategoria` como texto libre sin FK: borrar una
  entrada del catálogo no toca el historial.
- `src/pools.ts` — el tipo `Pool` del contrato (HU-15): la línea de crédito
  compartida por libro con `id`, `libroId`, `nombre`, `moneda`, `limite` entero
  (en la moneda del pool, sin conversión implícita) y `actualizadoEn` para LWW.
  El pool es la entidad de la línea de crédito: una tarjeta de crédito se liga a
  él con su `poolId` y una tarjeta sin límite individual queda como pool solo,
  sin compartir. El campo difiere del dominio a propósito: el dominio usa
  `limiteCredito: Money` y los adapters mapean explícitamente a entero.
- `src/tarjetas.ts` — el tipo `Tarjeta` del contrato (HU-14, con el pool de
  HU-15): datos de referencia de tarjetas de crédito/débito por libro. `id`,
  `libroId`, `nombre`, `tipo` (`'credito' | 'debito'`), `moneda`, `diaDeCorte`
  entero (1–28), `poolId` nullable (solo crédito: la tarjeta ligada al pool de
  la línea de crédito desde HU-15, sustituyendo el límite individual de la
  tarjeta), `diasDeGracia` entero nullable (solo crédito) y `cuentaId`
  nullable (solo débito) y `actualizadoEn` para LWW. El tipo no tiene campos
  para números de tarjeta ni CVV: nunca se guardan (regla ⚠️, verificada por el
  test de allow-list de columnas del adapter SQLite, extendida a `pools` y
  `tarjetas`).
- `src/contratos.ts` — los dos puertos: `OnlineAdapter` y `LocalStore`, más el
  tipo `ResultadoPush` del push por registro. El `LocalStore` incluye el CRUD de
  cuenta (`guardarCuenta`/`obtenerCuentasPorLibro`/`eliminarCuenta`), el de
  serie de ingresos recurrentes
  (`guardarIngresoRecurrente`/`obtenerIngresosRecurrentesPorLibro`/
  `eliminarIngresoRecurrente`) y el del catálogo de categorías y subcategorías
  de HU-13 (`guardarCategoria`/`obtenerCategoriasPorLibro`/`eliminarCategoria`
  y `guardarSubcategoria`/`obtenerSubcategoriasPorLibro`/
  `eliminarSubcategoria`) y el de tarjetas de HU-14
  (`guardarTarjeta`/`obtenerTarjetasPorLibro`/`eliminarTarjeta`) y el de pools de HU-15 (`guardarPool`/`obtenerPoolsPorLibro`/`eliminarPool`).
- `src/index.ts` — re-exporta todo (la interfaz pública del paquete).
- `src/registry.ts` — la selección de adapter: valida `storage.config.json` y
  resuelve las instancias por nombre desde fábricas que inyecta la app (el
  registry no importa adapters concretos: son paquetes separados). Sección
  «Selección de adapter» abajo.
- `test/registry.test.ts` — las 12 condiciones del registry y del config raíz
  del repo (corre con `node --test`, sin build previo).
- `src/conformance-tests.ts` — suite única que todo adapter debe pasar, con
  cobertura por condición del contrato (dinero entero por moneda, `currency` por
  registro, `book_id`, LWW con `updated_at`, pull desde timestamp, push
  idempotente por registro y persistencia pura; más las 4 condiciones de cuenta
  de HU-09, las 3 de ingresos de HU-10: roundtrip de los campos nuevos de
  `Registro`, CRUD de serie por libro y CHECKs de entero + LWW de una sola
  sentencia por guardar de serie, las 2 de campos de gasto de HU-12: el
  roundtrip de los cuatro campos nuevos de `Registro` y que un registro sin
  ellos — un ingreso — siga funcionando, y las 5 del catálogo de HU-13: CRUD de
  categoría y de subcategoría por libro con LWW y una sola sentencia por
  guardar de cada una, y que eliminar una categoría/subcategoría no toque el
  historial de gastos que conservan su etiqueta de texto, y las 7 de tarjetas de
  HU-14: roundtrip de los campos de crédito y débito con sus monedas, LWW con la
  escritura vieja que no sobrescribe, idempotencia del upsert y los CHECKs de
  corte 1–28 y enteros ≥ 0 de límite y gracia, y las de pool de HU-15: CRUD de pool por libro, límite no
entero/negativo rechazado, LWW con idempotencia del guardado, varias tarjetas de
crédito compartiendo un pool y el CHECK estructural tipo↔poolId en ambas
direcciones (crédito sin pool y débito con pool). Se consume por el
  subpath `@saldo-disponible/storage/conformance-tests` y **nunca se
  re-exporta desde `src/index.ts`** (trae `node:test`, que rompería los bundles
  de Metro del móvil). Se mantiene al día en la misma edición que cambie el
  contrato: si el puerto o los tipos `Registro`/`Cuenta` cambian, la suite se
  actualiza aquí mismo y se documenta el cambio en el README del adapter que la
  pase.
- `adapters/sqlite/` — adapter `LocalStore` sobre expo-sqlite (módulo propio con
  su README). El nombre se selecciona en `storage.config.json` vía `registry.ts`
  (sección «Selección de adapter»).
- `adapters/postgres/` — adapter `OnlineAdapter` sobre el driver `pg` (módulo
  propio con su README, seam asíncrono `DriverPostgres`, subpaths `.` y `/pg`).
  Es el camino online actual de las apps (HU-101, decisión C del autor dic 26
  2026): su semántica se expone por HTTP vía el **backend Rust** (`backend/`,
  HU-105, con el auth opcional de HU-106), desde HU-107 (entregada dic 28 2026)
  es el camino online de las dos apps y el relay delgado `services/relay/` ya
  jubiló y se eliminó outright. El backend es un crate standalone (fuera de los
  workspaces pnpm y de los gates de `pnpm -r`) que consume la DB con su driver
  propio de sqlx y espeja la superficie del contrato ruta por ruta y mensaje por
  mensaje; los adapters de driver `mongo` y `mssql` quedan diferidos como opción
  futura de conexión directa self-hosted con sus caveats.

## El tipo `Registro`

Todo registro del contrato de storage lleva, desde el día 1 (reserva "gratis"
para que el Modo Pareja y el sync multi-dispositivo sean aditivos y no
reescritura):

| Campo | Tipo | Qué es |
| --- | --- | --- |
| `id` | `string` | Identificador del registro. |
| `libroId` | `string` | Scope del registro: personal o conjunto (`book_id`). |
| `moneda` | `Currency` | `'CRC' \| 'USD'` — el tipo viene del dominio (fuente única). |
| `monto` | `number` | Entero en minor units de la moneda: ₡ = colones enteros sin céntimos, $ = centavos enteros (2 decimales). |
| `actualizadoEn` | `number` | Timestamp (ms desde epoch) para last-write-wins por registro (`updated_at`). |
| `tipoDeMovimiento` | `'ingreso' \| 'gasto'` | Discriminador ingreso/gasto (HU-10). El campo `tipo` queda reservado para categorías de gasto (HU-12/HU-13). El tipo vive en el dominio (`ingresos.ts`) y el storage lo importa como tipo. |
| `fecha` | `number` | Milisegundos UTC de medianoche del día calendario del registro (HU-10): determinista, sin ambigüedad de timezone y CHECKeable en el adapter. |
| `cuentaId` | `string` | Cuenta destino del registro (HU-10), no nullable. |
| `categoria` | `string?` | Categoría del gasto (HU-12), obligatoria para gastos; los ingresos la omiten. El gasto guarda el nombre como texto (la lista por defecto `CATEGORIAS_DEFAULT` vive en el dominio y la UI la consume como selección). |
| `subcategoria` | `string?` | Subcategoría del gasto (HU-12), texto libre opcional. |
| `detalle` | `string?` | Detalle del gasto (HU-12), texto libre opcional. |
| `comercio` | `string?` | Comercio del gasto (HU-12), texto libre opcional; las apps agrupan y filtran por comercio como presentación. |

Los cuatro campos de gasto son opcionales en el tipo (los ingresos no los llevan)
y viajan sin transformación por los dos puertos: la suite de conformidad verifica
el roundtrip de los campos y que un registro sin ellos (ingreso) siga funcionando.
Sin cambios de firmas en los puertos: solo se enriquece el tipo `Registro`.

El monto se valida como entero seguro en los adapters (nunca decimales por
accidente); el contrato es solo el tipo.

## El tipo `Cuenta`

Las cuentas con saldo inicial (HU-09) son un tipo propio del contrato con el
mismo patrón de scope que `Registro`: `id`, `libroId` (scope personal o
conjunto, desde el día 1), `nombre`, `moneda` (`Currency` del dominio),
`saldoInicial` entero en minor units de la moneda, `tasaAnualPorCiento` y
`montoMinimo` opcionales y `actualizadoEn` para LWW. La tasa es solo
informacional (⚠️ HU-100): el contrato la persiste como dato del usuario, pero
la estimación que se muestra se calcula en el dominio y nunca se guarda como
registro. El monto mínimo se guarda y se muestra; sin regla de alerta en esta
HU.

## El tipo `IngresoRecurrente`

Las series de ingresos recurrentes (HU-10) son un tipo propio del contrato con
el mismo patrón de scope que `Registro` y `Cuenta`: `id`, `libroId`, `cuentaId`
(cuenta destino, no nullable), `monto` entero en minor units de la moneda,
`moneda`, `frecuencia` (`'semanal' | 'quincenal' | 'mensual'`), `fechaInicio`
(mismo formato UTC que `fecha`) y `actualizadoEn` para LWW. El contrato solo
persiste la serie: la generación de instancias vencidas es lógica del dominio
(`instanciasVencidas`), y las instancias se guardan como `Registro` normales
con id determinista `${serieId}#${indice}`. El `OnlineAdapter` **no cambia**: el
sync solo mueve `Registro`; la sincronización de la serie en modo pareja es una
HU futura, fuera de alcance.

## El tipo `Pool`

El pool de crédito compartido (HU-15) es la entidad de la línea de crédito con
mismo patrón de scope que `Registro`, `Cuenta`, `IngresoRecurrente` y `Tarjeta`:
`id`, `libroId`, `nombre`, `moneda`, `limite` entero en minor units de la moneda
del pool (sin conversión implícita) y `actualizadoEn` para LWW. Una tarjeta de
crédito se liga al pool con su `poolId`; varias tarjetas pueden compartir el
mismo pool y el límite disponible se calcula en el dominio (nunca en el
contrato). El campo difiere del dominio a propósito: el dominio usa
`limiteCredito: Money` y los adapters mapean explícitamente a entero plano.

## El tipo `Tarjeta`

Las tarjetas de crédito y débito (HU-14, con el pool de HU-15) son un tipo propio del contrato con el
mismo patrón de scope que `Registro`, `Cuenta` y `IngresoRecurrente`: `id`,
`libroId`, `nombre`, `tipo` (`'credito' | 'debito'`), `moneda`, `diaDeCorte`
entero 1–28, `actualizadoEn` para LWW y los campos por tipo: crédito lleva
`poolId` nullable (la línea de crédito a la que liga, desde HU-15 sustituyendo
el límite individual) y `diasDeGracia` entero nullable y débito lleva `cuentaId`
nullable (la cuenta ligada). El contrato solo guarda datos de referencia:
**nunca** hay campos para números de tarjeta ni CVV (regla ⚠️ verificada por el
test de allow-list de columnas del adapter, extendido a `pools` y `tarjetas`).
El tipo se construye y valida en el dominio (`crearTarjeta`); la validación de
las UI (pool de otra moneda, gracia negativo, liga de débito sin cuenta) se mira
contra este tipo plano.

## El catálogo de categorías (`Categoria`/`Subcategoria`)

El catálogo de categorías y subcategorías personalizadas (HU-13) son tipos
propio del contrato con el mismo patrón de scope que `Registro`, `Cuenta` y
`IngresoRecurrente`. `Categoria`: `id`, `libroId`, `nombre` y `actualizadoEn`
para LWW (renombrar es el mismo `id` con un `nombre` nuevo y un
`actualizadoEn` nuevo). `Subcategoria`: espejo con `categoriaId` (n:1 con su
categoría). El contrato solo persiste el catálogo: la semilla desde
`CATEGORIAS_DEFAULT` del dominio la hace la UI al abrir la pantalla de gestión
(sin regla nueva en el contrato). El gasto sigue guardando `categoria` y
`subcategoria` como texto libre (sin FK al catálogo): eliminar una entrada del
catálogo no toca el historial de gastos.

## Los puertos

### `LocalStore` (store offline)

- `guardar(registro)` — upsert por `id`: idempotente por registro.
- `obtenerPorLibro(libroId)` — todos los registros de un scope.
- `obtenerCambiosDesde(libroId, desdeTimestamp)` — registros con
  `actualizadoEn > desdeTimestamp` (pull "desde timestamp" del lado local).
- `eliminar(registroId)` — borra por `id`.
- `guardarCuenta(cuenta)` — upsert por `id` con LWW de `actualizadoEn`, una sola
  sentencia por llamada (mismo patrón que `guardar`; HU-09).
- `obtenerCuentasPorLibro(libroId)` — todas las cuentas de un scope.
- `eliminarCuenta(cuentaId)` — borra una cuenta por `id`.
- `guardarIngresoRecurrente(serie)` — upsert por `id` con LWW de
  `actualizadoEn`, una sola sentencia por llamada (mismo patrón que `guardar`;
  HU-10).
- `obtenerIngresosRecurrentesPorLibro(libroId)` — todas las series de un scope.
- `eliminarIngresoRecurrente(serieId)` — borra una serie por `id`.
- `guardarCategoria(categoria)` — upsert por `id` con LWW de `actualizadoEn`,
  una sola sentencia por llamada (mismo patrón que `guardar`; HU-13).
- `obtenerCategoriasPorLibro(libroId)` — todas las categorías de un scope.
- `eliminarCategoria(categoriaId)` — borra una categoría por `id` (las
  subcategorías que la referencian quedan huérfanas en el store; la cascada la
  hace la UI al eliminar una categoría del catálogo).
- `guardarSubcategoria(subcategoria)` — upsert por `id` con LWW de
  `actualizadoEn`, una sola sentencia por llamada (mismo patrón que `guardar`;
  HU-13).
- `obtenerSubcategoriasPorLibro(libroId)` — todas las subcategorías de un scope.
- `eliminarSubcategoria(subcategoriaId)` — borra una subcategoría por `id`.
- `guardarTarjeta(tarjeta)` — upsert por `id` con LWW de `actualizadoEn`, una
  sola sentencia por llamada (mismo patrón que `guardar`; HU-14).
- `obtenerTarjetasPorLibro(libroId)` — todas las tarjetas de un scope.
- `eliminarTarjeta(tarjetaId)` — borra una tarjeta por `id`.
- `guardarPool(pool)` — upsert por `id` con LWW de `actualizadoEn`, una sola
   sentencia por llamada (mismo patrón que `guardar`; HU-15).
- `obtenerPoolsPorLibro(libroId)` — todos los pools de un scope.
- `eliminarPool(poolId)` — borra un pool por `id`.

### `OnlineAdapter` (DBs en la nube)

- `conectar(usuarioId)` — el identificador de usuario que pasa el cliente es
  **nullable**: `null` = el usuario decidió usar la app sin autenticarse; el sistema
  asume que toda la DB (online o personal) es de esa misma persona — el caso normal.
  El adapter no lo exige ni lo valida; el auth (Supabase) es infraestructura del
  adapter y solo se requiere al compartir.
- `desconectar()` — cierra la conexión (el adapter es dueño del driver y las
  credenciales).
- `ultimoCambioEn(libroId)` — el `last_change_at` del libro en el server (el
  máximo de los `actualizadoEn` de sus registros); `null` si el libro no
  existe. El contrato lo expone como dato; nunca lo calcula con lógica de
  negocio.
- `pull(libroId, desdeTimestamp)` — trae los registros del libro con
  `actualizadoEn > desdeTimestamp`. El cliente llama por libro con su
  `last_synced_at` propio.
- `push(registros)` — aplica los registros de forma **idempotente por registro**
  y devuelve un `ResultadoPush` por registro (`registroId` + `aplicado`). Sin
  transacciones multi-registro (compatible con Mongo standalone, que no las
  tiene).
- Y espeja el resto del CRUD del `LocalStore` (26 métodos en total):
  `guardar`/`eliminar`/`obtenerPorLibro` para registros y el
  `guardar*`/`obtener*PorLibro`/`eliminar*` de cuentas, tarjetas, series de
  ingresos recurrentes, categorías y subcategorías. El adapter postgres
  (HU-101) implementa la misma semántica y se verifica con la suite de
  conformidad online (`conformidadOnlineAdapter`, 25 condiciones) y con la
  integration contra la DB real en Docker.

## Selección de adapter (storage.config.json + registry)

El config vive en la raíz del repo (`storage.config.json`) y **solo selecciona**:
cada sección lleva el nombre del adapter y opciones no sensibles.

- `local` es **obligatorio**: el store offline es la base de todo (local-first).
- `online` es **opcional**: sin la sección, la app opera 100% offline con el
  adapter local. El camino online actual (HU-101, decisión C del autor dic 26
  2026) es el **adapter `postgres`** (`adapters/postgres/`, driver `pg`), cuya
  semántica expone por HTTP el **backend Rust** (`backend/`, HU-105, con el auth
  opcional de HU-106): las apps hablan con el API del backend y ningún cliente
  toca la DB; el backend consume la DB con su driver sqlx y su adapter propio.
  Desde HU-107 (entregada) es el camino online de las dos apps; el relay delgado
  (`services/relay/`, puerto 3001) ya jubiló y se eliminó outright, con cero
  cambios de protocolo (el backend espeja ruta por ruta y mensaje por mensaje al
  relay). Los adapters de driver `mongo` y `mssql` quedan diferidos como opción
  futura de conexión directa self-hosted con sus caveats — en la web es imposible
  desde un navegador. El config raíz del repo lleva `online.adapter: "backend"`
  (renombrado de `postgres` con HU-108, corte 4): mobile lo consume desde HU-108,
  opt-in por `EXPO_PUBLIC_BACKEND_URL` del `.env` (sin la URL queda 100% offline
  sin crashear, AC1 de HU-101 y de HU-108); la web habla con el backend vía su
  propio `BACKEND_URL` y no pasa por este config.
- **Cero secretos**: la validación rechaza cualquier clave que no sea `adapter`
  u `opciones`, ni al nivel del config ni dentro de una sección. Las
  credenciales de las DB las lee el adapter del `.env`; la plantilla sin valores
  es la raíz del repo (`.env.example`) y los `.env` reales los ignora
  `.gitignore` en todo el monorepo.

El registry (`src/registry.ts`) expone `validarConfiguracion` (valida el JSON
parseado del config) y `resolverAdapters` (resuelve e instancia por nombre). Los
adapters son paquetes separados del storage, así que el registry **no los
importa**: la app inyecta las fábricas por nombre.

```ts
const { local, online } = resolverAdapters(validarConfiguracion(config), {
  local: { sqlite: crearSqliteLocalStore },
  online: { postgres: crearPostgresOnlineAdapter },
});
```

El adapter online (`postgres`) es la semántica del camino online (desde HU-107
expuesta por el backend Rust sobre la DB; el relay ya jubiló). Este módulo TS se
consume en las integration tests contra una DB real de Docker (la URL se
inyecta directo por `opciones.url` o `POSTGRES_URL`); la forma de la inyección
por nombre es la del ejemplo. El backend Rust tiene su propio adapter de DB en
Rust (sqlx) y no usa este registro TS.

Sin `online` en el config el resultado solo trae `local`: el móvil funciona 100%
offline sin tocar código de las apps. Los errores son claros y en español:
adapter no registrado (lista los registrados), config sin `local`, nombres de
adapter vacíos o claves extra (posible secreto).

Para agregar un adapter futuro: carpeta `packages/storage/adapters/<nombre>/`
con su README, pasar la suite de conformidad única y que la app lo registre con
su nombre en las fábricas del registry. La DB se aprovisiona por fuera del repo
y las credenciales van al `.env`.

Config del repo: el `storage.config.json` raíz selecciona `local: sqlite` y
`online: postgres` (la semántica del adapter se sirve por HTTP vía el backend
Rust, el camino online desde HU-107). El adapter SQLite exporta la
fábrica `crearSqliteLocalStore` (subpath `/expo`) con firma compatible con el
registry (`opciones.nombreBaseDatos`, defecto `saldo.db`). El adapter postgres
exporta `crearPostgresOnlineAdapter` (subpath `/pg` con el seam del driver; el
subpath `.` es la fábrica con el driver `pg` real).

Verificación: `pnpm --filter @saldo-disponible/storage test` (12 condiciones del
registry, incluida la config raíz del repo).

## Decisiones y reglas

- Cero lógica de negocio aquí: persistencia pura. El manejo de sync
  (`last_synced_at` vs `last_change_at`, cola de cambios, aviso de conflicto al
  reconectar) y de rates lo hace el adapter cliente, no el contrato.
- Dinero entero en minor units por moneda y motor: SQLite `INTEGER`, Postgres
  `BIGINT`, SQL Server `BIGINT`, Mongo `Long`/int64 (₡ = colones enteros,
  $ = centavos enteros). Ningún adapter introduce decimales por accidente.
- Cada registro lleva `currency`, `book_id` y `updated_at` (para LWW) desde el
  día 1, aunque hoy sea usuario único: retrofitarlo después es migrar todo.
- Push idempotente por registro, sin transacciones multi-registro (resuelve el
  caveat de Mongo standalone, que no tiene transacciones).
- El `user_id` que pasa el cliente al adapter es **nullable**: `null` = el
  usuario decidió usar la app sin autenticarse; el sistema asume que toda la DB es de
  esa misma persona (el caso normal). El dominio nunca ve el `user_id`.
- El contrato se redacta sin asumir identidad implícita: opera sobre datos
  (`libroId`, `usuarioId` como dato nullable), no sobre quién ejecuta la acción.
  El dominio es puro y no conoce identidad; auth y membership viven en la capa
  de infraestructura (adapters y apps).
- El backend Rust es dueño de la conexión: consume la DB con su driver sqlx y
  las credenciales viven en su `.env` (el backend lo corre el autor en su propio
  hardware); las rarezas de cada motor (p. ej. Mongo guarda el dinero como
  `Long`/int64) viven en su adapter de DB en Rust. Las apps hablan con el API
  del backend y no tocan la DB. Las credenciales se leen del `.env`, nunca se
  hardcodean ni se commitean. La conexión directa app→DB vía driver queda como
  opción futura self-hosted documentada con sus caveats (en la web es imposible
  desde un navegador). El adapter cliente de cada app (cola de cambios +
  pull/push contra el API del backend) pasa la suite del contrato del lado del
  cliente; en el backend la semántica se verifica con la suite de conformidad
  portada a Rust y con integration sobre la DB real en Docker.
- El tipo `Currency` se importa del dominio como tipo (el dominio se escribe una
  sola vez; el storage no lo duplica). La dependencia es solo de tipos: el
  dominio no conoce el storage (frontera hexagonal).

## Qué NO va aquí

- Cálculos de negocio (viven en `packages/domain`).
- Identidad/membership como concepto del dominio: el auth (Supabase) es
  infraestructura de los adapters y de las apps, fuera del hexágono.
- Rates de cambio: los fetch y su cache con timestamp los hace el adapter
  cliente con la primera conversión de montos de distintas monedas; el contrato
  no los calcula ni los persiste.