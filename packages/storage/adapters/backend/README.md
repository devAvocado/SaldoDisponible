# Adapter cliente del backend Rust

Adapter `OnlineAdapter` que habla con el **backend Rust** (`backend/`, HU-105 con
el auth opcional de HU-106) por su API HTTP: es el camino online del contrato
desde HU-107, y este adapter es la pieza cliente de la opción online de mobile
(HU-108, corte 2). Es infraestructura (fuera del hexágono): el dominio nunca ve
el `user_id` ni el estado de sesión; el adapter no calcula nada, solo traduce
llamadas del contrato a solicitudes HTTP y respuestas de vuelta.

## Qué contiene

- `src/seam.ts` — el seam del transporte: la interfaz mínima `TransportBackend`
  (`solicitud(metodo, ruta, query, cuerpo, token) → Promise<RespuestaHttp>`) y
  el tipo `RespuestaHttp` (`status` + `cuerpo`). El seam es asíncrono: el
  transporte real es `fetch` y el falso registra solicitudes sin red.
- `src/backend.ts` — `crearBackendAdapter(opciones)`: factory que implementa el
  puerto `OnlineAdapter` completo del contrato (26 métodos: los 6 CRUD de
  registros, cuentas, series de ingresos recurrentes,
  categorías/subcategorías, el de tarjetas de HU-14, el de pools de HU-15 y el
  de sync `pull`/`push`/`ultimoCambioEn`). Opciones: `urlBase` (obligatorio),
  `transport` (opcional; por defecto `fetch` nativo) y `obtenerToken`
  (opcional, asíncrono: se aguarda antes de cada solicitud y el token se pasa
  al seam como `Authorization: Bearer`; sin getter el backend opera como
  usuario anónimo `user_id = null`). Cero deps de runtime nuevas.
- `src/fake-transport.ts` — `crearTransporteFalso()`: transporte de tests que
  registra cada solicitud (`metodo`, `ruta`, `query`, `cuerpo`, `token`) y
  responde con un cuerpo configurable (`respuestaExitosa`,
  `respuestaSinContenido`, `respuestaConError`, `falloDeRed`). Se consume por
  el subpath `@saldo-disponible/storage-adapter-backend/fake-transport`.
- `src/index.ts` — entry principal: exporta la factory y los tipos del seam.
  El transporte falso **no** se exporta del entry principal (solo del
  subpath).

## Formato de wire

El adapter espeja el wire del backend (`backend/src/modelos.rs`, autoritativo):

- Dinero y timestamps: enteros seguros (`Number.isSafeInteger`) en las
  escrituras, en las mismas claves que el backend valida (`monto`, `fecha`,
  `actualizadoEn` de `Registro`/`IngresoRecurrente`; `saldoInicial`,
  `montoMinimo` opcional y `actualizadoEn` de `Cuenta`; `limite` obligatorio y
  `actualizadoEn` de `Pool`; `diasDeGracia` opcional y `actualizadoEn` de
  `Tarjeta`). La validación client-side lanza el mensaje del backend verbatim
  (que además matchea el patrón `/entero/`), así el error es idéntico cliente y
  servidor.
- `diaDeCorte` de `Tarjeta` viaja como i32: el cliente no valida su rango (el
  backend sí, y su `check constraint` se propaga verbatim).
- `tasaAnualPorCiento` de `Cuenta` es un número común (Decimal en el wire): sin
  validación de entero en el cliente.
- Moneda: `"CRC"`/`"USD"` mayúsculas, idéntico al tipo de storage (sin
  conversión de caso). Enums en español minúsculas (`gasto`/`ingreso`,
  `credito`/`debito`, `semanal`/`quincenal`/`mensual`).
- Las claves opcionales `undefined` de `Registro` (`categoria`, `subcategoria`,
  `detalle`, `comercio`) y de `Cuenta` (`tasaAnualPorCiento`, `montoMinimo`) se
  **omiten** del body (una sola lectura por campo); las claves nullable de
  `Tarjeta` (`poolId`, `diasDeGracia`, `cuentaId`) se **envían siempre**, con
  `null` cuando corresponda (la crédito liga su pool y nunca cuenta; la débito
  al revés, CHECK estructural tipo↔poolId del backend).
- Push: array plano de registros en el body y respuesta con las claves
  camelCase `{ registroId, aplicado }`. `guardar`: `PUT /registros/<id>` con el
  objeto único (respuesta 204). `pull`: siempre envía `desde` (incluso
  `desde=0`); `obtenerPorLibro` no lo envía.
- Query `libroId`: todas las rutas de una sola sección (`/registros`,
  `/ultimo-cambio` y las 6 familias) lo llevan en el query, porque el backend
  (`backend/src/api.rs`) lo exige antes de despachar el método. En los POST el
  valor es el `libroId` de la entidad guardada (el upsert usa el `libroId` de
  cada registro del body, no el del query) o el del primer registro del lote
  en `push`; un lote vacío no hace ninguna solicitud y devuelve `[]`. Las rutas
  con id (`/registros/<id>`, `/familia/<id>`) no lo llevan.

## Mapeo de errores

- El `mensaje` del servidor se propaga **verbatim** solo cuando matchea los
  patrones de error de dinero/estado (`/entero/` o `/check constraint/i`): son
  los únicos mensajes que el usuario puede accionar.
- Cualquier otro error HTTP (400/404/405/401, respuestas sin `mensaje`) y los
  fallos de red se mapean a textos de apoyo por operación y familia (patrón de
  `apps/web/src/app/servicio-datos.ts`): "No pudimos guardar/eliminar/traer/
  subir … el backend. Revisa tu conexión o inténtalo de nuevo." y
  "No pudimos conectar con el backend de datos…" para la red.
- Las 12 escrituras propagan el error del servidor en vez de descartar la
  respuesta: un fallo de guardar no se pierde en silencio.

## Cobertura de unit tests (HU-113)

El runner del paquete mide y enforcea la cobertura de `src/backend.ts` en cada
corrida, con flags nativos de Node dentro del script `test`:

```bash
node --test --experimental-test-coverage \
  --test-coverage-include='src/backend.ts' --test-coverage-lines=100 \
  test/*.test.ts
```

- **Alcance:** el reporte se acota al hueco (`src/backend.ts`, que era 82.18%
  de líneas antes de HU-113); métrica solo de líneas, igual que la medición del
  backlog y los precedentes HU-111/HU-112. Las ramas y funciones se agregan al
  umbral después si se quiere subir el ratchet.
- **Piso vigente: 100** de líneas. La cobertura medida tras los **15 tests
  nuevos** de `test/backend-lecturas.test.ts` (4, sobre el seam falso) y
  `test/backend-transporte.test.ts` (11, sobre el transporte real interceptado)
  es 100.00% en líneas y el piso se fija con esa medición redondeada hacia
  abajo. HU-15 agregó el test 12 de `backend.test.ts` (round-trip de `Pool` y
  sus 3 métodos sobre el transporte falso) y la cobertura sigue en 100.00%: los
  métodos de pool nuevos (`guardarPool`/`obtenerPoolsPorLibro`/`eliminarPool`)
  quedan cubiertos por esa línea. Regla del ratchet: el piso solo se sube cuando
  suban los tests, nunca al revés; el runner falla (exit 1) si la cobertura baja
  del piso. Como el piso es 100, **toda línea nueva de `backend.ts` exige su
  test** para que el runner quede verde.
- **Por qué `mock.method` y no solo el seam:** el seam de transporte inyectable
  (`crearTransporteFalso`) por definición **no** puede ejercitar
  `cadenaDeQuery`/`transporteDeFetch` (líneas 236-241 y 243-273): son el
  transporte real que el seam sustituye, y el hueco medido incluye esas líneas
  (tensión con la literalidad del AC1, documentada aquí y en el backlog). La
  suite las cubre con `mock.method(globalThis, 'fetch', …)` (API estable de
  `node:test`, **sin ningún flag experimental** — a diferencia del `mock.module`
  de HU-112, este script no lleva flag de mocks) sobre un adapter creado
  **sin** `transport`, que construye el transporte real. Cero deps de test
  nuevas y cero deps de runtime nuevas.
- **Verificación por mutación (dic 31 2026, evidencia rojo/verde y
  restauración):** la mutación «piso artificialmente alto sobre la cobertura
  real» del plan es infeasible con la medición al 100 — Node v24.18.0 rechaza
  pisos mayores que 100 en el parseo (`--test-coverage-lines=101` →
  `RangeError: ... must be >= 0 && <= 100`, exit 1) y entre el piso 100 y el
  100.00% medido no hay headroom — y se adapta con el precedente HU-110/HU-112:
  (a) el archivo nuevo `backend-transporte.test.ts` fuera deja la cobertura real
  en `Error: 91.31% line coverage does not meet threshold of 100%.` → exit 1;
  (b) quitar solo el test 20 deja 99.11% < 100 (líneas 26-28, el ramo
  no-objeto de `mensajeDelCuerpo`, sin cobertura) → exit 1; ambos restaurados →
  exit 0 con 26/26 y el reporte al 100%.

## Comandos

- `pnpm -r build` desde la raíz (el adapter se consume de `dist/`).
- `pnpm --filter @saldo-disponible/storage-adapter-backend test` — los tests
  del adapter (27 condiciones: las 12 de `backend.test.ts` sobre el transporte
  falso — la 12 es el round-trip de `Pool` y sus 3 métodos — más los 15 de
  HU-113 en `backend-lecturas.test.ts` y `backend-transporte.test.ts`); mide y
  enforcea el piso de cobertura de `backend.ts` (sección «Cobertura de unit
  tests» arriba).
- El typecheck del paquete corre con el build (`tsc -p tsconfig.json`); los
  tests no se typecheckean con `tsc` (mismo patrón que el resto del monorepo:
  el runner nativo de Node sobre `.ts` los ejecuta con tipos strip).
