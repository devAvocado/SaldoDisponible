# Avance HU-108 · Mobile online opcional (sync push/pull)

Registro del 29 dic 2026. Estado general: **investigación y verificación completas; el
split de 4 cortes aprobado y documentado en la entrada de HU-108 de `Backlog.md`; por
pedido del autor no se escribe código hasta validar el split.** El corte 1 (auth
`obtenerToken`) ya está aplicado sin commitear y el corte 2 queda pendiente de arranque.
El adapter existe como draft con defectos confirmados pero sin corregir. Nada commiteado
(todo sobre `main`; el autor commitea). El trabajo previo se concentró en leer y verificar
contratos/wire/suite; el código nuevo aún no funciona de punta a punta.

## Hecho

### Investigación y verificación (completa)
- Leídos enteros `planhu108.md` y `historiahu108.md`. Las **20 condiciones** de la suite de
  conformidad online (`packages/storage/src/conformance-tests.ts`, líneas 484-791) con sus
  expectativas exactas y los helpers (`registro`, `serie`, `cuenta`, `tarjeta`, `categoria`,
  `subcategoria`). La suite importa `node:assert/strict` → `deepEqual` es **estricto**
  (`{}` ≠ `{clave: undefined}`).
- Tipos del contrato confirmados: `OnlineAdapter` (23 métodos), `LocalStore` (19),
  `ResultadoPush`, y los tipos de dominio (`Registro`, `Cuenta`, `Tarjeta`,
  `IngresoRecurrente`, `Categoria`, `Subcategoria`).
- Formato wire del backend confirmado desde `backend/src/modelos.rs` + `api.rs` +
  `identidad.rs`: moneda `"CRC"`/`"USD"` (UPPERCASE); `tipoDeMovimiento` en el registro;
  tarjeta con `limite`/`diasDeGracia`/`cuentaId` opcionales-nullable (**claves siempre
  presentes**, valor `null` cuando aplica); cuenta con `tasaAnualPorCiento` (Decimal →
  número plano, **no** entero seguro) y `montoMinimo` opcionales; errores `{ mensaje }`
  que se propagan verbatim solo para `/entero/` y `/check constraint/i` (resto → texto de
  apoyo). Rutas: `/ultimo-cambio`, `/registros` GET (con/sin `desde`) y POST (push),
  `PUT|DELETE /registros/<id>`, y las 5 familias.
- Auth: ya aplicado (sin commitear) el accessor **`obtenerToken`** en `packages/auth`
  (servicio, tipos y adapter Supabase) — prerequisito del `obtenerToken` de mobile.
- Patrón del harness Docker de `packages/integration-tests/test/pg.test.ts` revisado para
  replicarlo en el nuevo `backend-http.test.ts` (contenedor PG + spawn del backend).

### Scaffold del adapter (parcial, con defectos confirmados)
- Existe `packages/storage/adapters/backend/` (workspace `@saldo-disponible/storage-adapter-backend`)
  con `package.json`, `tsconfig.json`, `src/seam.ts` y un **draft** `src/backend.ts` (478 líneas).
- El draft es **punto de partida, no código funcional**: tiene **11 defectos confirmados**
  (lista abajo). No se ha corregido nada aún.

## Pendiente (todo lo demás)

1. Reescribir `src/backend.ts` (corregir los 11 defectos), limpiar `src/seam.ts`, escribir
   `src/index.ts`, `src/fake-transport.ts`, tests unitarios con transporte falso y README.
2. `packages/integration-tests/test/backend-http.test.ts` (Docker + spawn del backend, JWT
   HS256 por usuario) + la suite de conformidad sobre HTTP real (AC3 del camino cliente).
3. Cableado de `apps/mobile`: `src/storage.ts`, `src/sync.ts`, hook de AppState en
   `_layout.tsx`, `metro.config.js`, `.env.example`, dep en `package.json`, README.
4. Rename de `online.adapter` en `storage.config.json` raíz (`postgres` → `backend`) y
   `pnpm install`.
5. Gate completo en orden + verificación por mutación (a)/(b) con evidencia rojo/verde y
   restauración.
6. Actualización de `AGENTS.md`/`Backlog.md` y reporte de cierre (skill `cierre-hu`).

## Defectos confirmados del draft `src/backend.ts`

1. `CerraduraDeTransport` referenciado sin import y awaitado aunque está tipado `void`.
2. La fábrica llama `adapter.desconectar()` sin await en la construcción (línea 475, absurdo — quitar).
3. `pull` omite `desde` cuando `desdeTimestamp === 0` (línea 366; debe enviar **siempre**).
4. `conectar` tira cuando `usuarioId !== null && token === null` (debe ser **no-op puro**).
5. Los métodos de escritura `await pedir` pero **descartan la respuesta** — errores HTTP no se propagan.
6. `cuerpoDe` tira todo `mensaje` del servidor verbatim (restringir a `/entero/` y `/check constraint/i`; resto → apoyo).
7. Los mappers de opcionales tiran con `undefined` — campos JSON ausentes son `undefined`, no `null`.
8. `aCuenta`/`deCuenta` no manejan `montoMinimo`, y `deCuenta` valida `tasaAnualPorCiento` como entero seguro innecesariamente (en el wire es Decimal → número plano).
9. `deTarjeta`/`aTarjeta` usan `limiteCredito`, pero el wire y la conformidad usan `limite`; la conformidad afirma `?.limite`/`?.cuentaId`/`?.diasDeGracia` son `null` (claves siempre presentes, no spread condicional).
10. Sin `urlBase`/transport con `fetch` real (en producción siempre tiraría `MENSAJE_SIN_CONEXION`).
11. `proveedorMetadatos` sin usar.

## Estado del repo (sin commitear, todo sobre `main`)

- Modificados: `packages/auth/src/{adaptador-supabase,servicio,tipos}.ts`,
  `packages/auth/test/servicio.test.ts`, `packages/integration-tests/package.json`, `pnpm-lock.yaml`.
- Untracked: `historiahu108.md`, `planhu108.md`, `packages/storage/adapters/backend/`.

## Baseline vigente (a re-confirmar en el gate)

Tests rápidos **157** (auth 36 tras el cambio de `obtenerToken`), integration **33**,
UI **30** en 8 specs, `cargo test` **37/37**. Esta HU aún no rompe ningún baseline.