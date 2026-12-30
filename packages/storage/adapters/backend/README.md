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
  puerto `OnlineAdapter` completo del contrato (23 métodos: los 6 CRUD de
  registros, cuentas, series de ingresos recurrentes y
  categorías/subcategorías, el de tarjetas de HU-14 y el de sync
  `pull`/`push`/`ultimoCambioEn`). Opciones: `urlBase` (obligatorio),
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
  `montoMinimo` opcional y `actualizadoEn` de `Cuenta`; `limite` y
  `diasDeGracia` opcionales y `actualizadoEn` de `Tarjeta`). La validación
  client-side lanza el mensaje del backend verbatim (que además matchea el
  patrón `/entero/`), así el error es idéntico cliente y servidor.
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
  `Tarjeta` (`limite`, `diasDeGracia`, `cuentaId`) se **envían siempre**, con
  `null` cuando corresponda.
- Push: array plano de registros en el body y respuesta con las claves
  camelCase `{ registroId, aplicado }`. `guardar`: `PUT /registros/<id>` con el
  objeto único (respuesta 204). `pull`: siempre envía `desde` (incluso
  `desde=0`); `obtenerPorLibro` no lo envía.
- Query `libroId`: todas las rutas de una sola sección (`/registros`,
  `/ultimo-cambio` y las 5 familias) lo llevan en el query, porque el backend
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

## Comandos

- `pnpm -r build` desde la raíz (el adapter se consume de `dist/`).
- `pnpm --filter @saldo-disponible/storage-adapter-backend test` — los tests
  del adapter (11 condiciones sobre el transporte falso, sin red).
- El typecheck del paquete corre con el build (`tsc -p tsconfig.json`); los
  tests no se typecheckean con `tsc` (mismo patrón que el resto del monorepo:
  el runner nativo de Node sobre `.ts` los ejecuta con tipos strip).
