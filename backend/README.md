# Backend Rust tonto

Servidor HTTP que expone la semántica del contrato `OnlineAdapter` sobre el
motor de datos seleccionado por su config propio vía un seam de adapter de DB
en Rust (hoy Postgres, con su driver propio `sqlx`). El auth es **opcional por
JWT de Supabase (HU-106)**: con `SUPABASE_JWT_SECRET` configurado y un header
`Authorization: Bearer <JWT>` válido los datos se acotan por el `sub` del token;
sin header el servidor opera como `user_id = null`, el caso normal de una sola
persona (HU-08), intacto. **Cero lógica de negocio en el servidor** (regla ⚠️
del monorepo): persiste, nunca calcula — los cálculos de dinero son
client-side en las dos apps y si el servidor calculara se duplicarían las
reglas ⚠️ y aparecería el bug "dos implementaciones calculando distinto el
mismo dinero".

Desde HU-107 (entregada) es el camino online de las apps en su puerto propio
(`BACKEND_PORT`, defecto **3002**); el relay (`services/relay/`, puerto 3001)
ya jubiló y se eliminó outright. El backend es Rust standalone: **fuera de los
workspaces pnpm y de los gates de `pnpm -r`** (su verificación es `cargo build`,
`cargo test` y el gate de coverage de `cargo llvm-cov` en esta carpeta).

## Qué contiene

- `src/main.rs` — arranque genérico: carga `backend/.env`, lee y valida
  `backend.config.json` (ruta relativa al CWD, espejo de `dotenvy::dotenv()`:
  se corre desde `backend/`), resuelve el adapter vía el `resolver` y sirve el
  router con shutdown elegante (SIGINT/SIGTERM). No conoce ningún motor ni
  ninguna credencial de DB.
- `src/registro.rs` — config propio del backend y selección de motor:
  `ConfiguracionBackend` (solo `adapter` + `opciones`, espejo plano de la
  validación del registry TS `packages/storage/src/registry.ts`: rechaza
  claves extra y sin secretos) y el `resolver` con el match de fábricas de los
  adapters registrados (hoy `postgres`; el punto de extensión para agregar un
  motor nuevo es este match y la lista `ADAPTERS_REGISTRADOS`, no `main.rs`).
  Config ausente o inválido → mensaje de ayuda y `exit(1)` (sin verde
  silencioso, patrón HU-105).
- `src/almacenamiento.rs` — el puerto `Almacenamiento` (trait con las 24
  firmas del contrato `OnlineAdapter`: las 21 previas más las 3 de pools de
  HU-15) que habla el servidor con el motor, más
  la validación de entero seguro del lado del servidor (módulo del trait, no
  del adapter). El servidor lo consume de forma genérica; el archivo no conoce
  ningún motor. El `usuario_id` opcional es infraestructura de identidad
  (fuera del dominio): `None` significa usar la app sin autenticarse (una sola
  persona, toda la DB es suya).
- `src/identidad.rs` — resolución de identidad del request (HU-106):
  `resolver_usuario(headers, secreto)` es una función pura que lee el header
  `Authorization: Bearer <JWT>`, valida la firma HS256 con el secreto compartido
  del `.env` y extrae el `sub` del claim. Sin header → anónimo (`None`,
  exactamente el modo de HU-105); JWT válido con `sub` → ese `usuario_id`;
  JWT inválido, expirado, malformado, sin `sub` o con secreto no configurado →
  401 con mensaje de apoyo antes de tocar el almacenamiento (cero escrituras
  parciales). El crate es `jsonwebtoken` (feature `rust_crypto`); el resto de
  los defaults de `Validation` no se tocan y solo se apaga `validate_aud` para
  aceptar los JWT de Supabase (que llevan claim `aud`).
- `src/adapters/postgres.rs` — el adapter Postgres: todo el SQL de persistencia
  por familia espejado del adapter postgres de TS (`packages/storage/adapters/
  postgres/src/postgres.ts`): upsert LWW de una sola sentencia por registro
  (sin transacciones multi-registro), pull exclusivo (`updated_at > desde`) y
  acotado por `user_id`; el esquema **v2** (tabla `sd_esquema` con su versión y
  las 7 tablas de datos con sus `CHECK` de entero por moneda, auto-creación
  idempotente con `pg_advisory_xact_lock`; la tabla `pools` de HU-15 con su
  `limite BIGINT` y la tabla `tarjetas` con el `poolId` y el CHECK estructural
  tipo↔poolId); la migración v1→v2 idempotente (crea la columna `poolId`,
  inserta un pool por cada crédito existente con límite, lleva las crédito a
  `poolId = id` y añade el CHECK si falta) corre en toda apertura antes de
  registrar la versión; la factory
  `crear_almacenamiento_postgres` que lee `POSTGRES_URL` del `.env`, conecta,
  aplica el esquema y registra la versión (los mensajes de ayuda del `.env`
  viven aquí). Las rarezas del motor (SQL/dialecto, `BIGINT` como dinero,
  driver) son del adapter; el servidor no las conoce.
- `src/modelos.rs` — DTOs JSON espejando los tipos del contrato (`Registro`,
  `Cuenta`, `Tarjeta` con su `pool_id`, `Pool`, `IngresoRecurrente`, `Categoria`,
  `Subcategoria`), el deserializer de enteros seguros (rechaza no-enteros con el
  mensaje exacto del adapter) y los enums con sus dominios de `CHECK`.
- `src/api.rs` — dispatcher único con la superficie HTTP (tabla abajo), CORS
  manual y la resolución de identidad por JWT (HU-106): el preflight `OPTIONS`
  responde 204 **antes** de resolver identidad y cada petición real pasa por
  `resolver_usuario` antes de tocar el almacenamiento. Recibe el adapter ya
  resuelto (`Arc<dyn Almacenamiento>`) y el secreto opcional del `.env`; no
  conoce ningún motor concreto.
- `src/errores.rs` — mapeo a `{ mensaje }` con los códigos y mensajes
  verbatim del contrato (espejo del relay ya eliminado y del adapter
  postgres; el 404 conserva «no existe en el relay» por ser verbatim del
  contrato y cero cambios de protocolo en la web).
- `tests/conformidad.rs` — las **25 condiciones** de la suite de conformidad
  online (`conformidadOnlineAdapter`, portadas a Rust con reqwest sobre el
  servidor real en un puerto efímero; las condiciones 13–25 son las de pools y
  tarjetas de HU-15: CRUD, límite no entero/negativo con los patrones `/entero/`
  y `/check constraint/i`, LWW+idempotencia, varias tarjetas compartiendo un
  pool y el CHECK estructural tipo↔pool en ambas direcciones). El entorno de
  pruebas resuelve el motor
  por el config propio del backend (igual que el servidor real: valida el
  config y pide el adapter al `resolver`) y firma los JWT de las condiciones de
  identidad con un secreto de pruebas fijo (no lee el `.env` del autor). ids
  únicos por condición: la DB de desarrollo es persistente y re-corrible sin
  reset.
- `tests/auth.rs` — los tests del auth de HU-106: positivos (JWT válido estampa
  la escritura con el `sub` y acota las lecturas; sin header → anónimo ve todo
  como HU-105) y negativos del rechazo (firma inválida, expirado, malformado,
  sin `sub`, secreto no configurado → 401 con mensaje de apoyo y **cero
  escrituras**: tras el 401 el libro sigue vacío), más el preflight `OPTIONS`
  que responde 204 aun con un `Authorization` inválido.
- `backend.config.json` — el config propio del backend, commiteable (solo
  `adapter`, sin secretos): `{"adapter": "postgres"}`.

## Superficie HTTP

Espeja la superficie del contrato `OnlineAdapter` ruta por ruta y mensaje por
mensaje (cero cambios de protocolo respecto al relay ya eliminado, HU-107) más
dos adiciones (`PUT /registros/<id>` para la condición 7 y el auth por JWT de
Supabase para la condición 25):

| Ruta | Métodos | Equivalente del contrato |
|------|---------|--------------------------|
| `/ultimo-cambio?libroId=…` | GET | `ultimoCambioEn` (max de los `actualizadoEn` del libro) |
| `/registros?libroId=…[&desde=…]` | GET | `pull` (con `desde`) / `obtenerPorLibro` (sin) |
| `/registros` (lista JSON) | POST | `push` → lista de `{ registroId, aplicado }` |
| `/registros/<id>` (registro JSON) | PUT | `guardar` (adición, condición 7) |
| `/registros/<id>` | DELETE | `eliminar` |
| `/cuentas`, `/tarjetas`, `/pools`, `/ingresos-recurrentes`, `/categorias`, `/subcategorias?libroId=…` | GET / POST | `obtener*PorLibro` / `guardar*` → 204 |
| `/<familia>/<id>` | DELETE | `eliminar*` → 204 |

Errores: 400 (cuerpo no JSON, falta `libroId`, no-entero), 404 (`La ruta
"<ruta>" no existe en el relay.`), 405 (método incorrecto), 401 (token de
sesión inválido — ver la matriz abajo) y 500 con el mensaje de la DB (p. ej.
`violates check constraint`). `OPTIONS` responde 204. La identidad viaja como
header opcional `Authorization: Bearer <JWT>` en todas las rutas: ausente →
modo anónimo (`user_id = null`, sin validación — el caso normal de una sola
persona); presente → validación HS256 con el secreto del `.env` y acotado por
el `sub` del claim.

## Matriz de identidad (HU-106)

| Caso | Resultado |
|------|-----------|
| Sin header `Authorization` | Anónimo: `user_id = null`, ve todo, escribe sin stamp (exactamente HU-105) |
| JWT válido con `sub` | Se acota todo al `sub`: solo ve/escribe sus filas |
| JWT con firma inválida o malformado | 401: "El token de sesión no es válido. Vuelve a iniciar sesión." |
| JWT expirado | 401: "Tu sesión expiró. Vuelve a iniciar sesión." |
| JWT válido sin `sub` | 401: "El token de sesión no contiene la identidad del usuario." |
| Token con secreto no configurado | 401 señalando `SUPABASE_JWT_SECRET` del `.env` (el modo anónimo sigue operando) |

El rechazo siempre ocurre **antes de tocar el almacenamiento**: tras un 401 no
hay escrituras parciales (verificado por `tests/auth.rs`).

## Reglas

- **Cero lógica de negocio en el servidor:** solo SQL de persistencia
  espejado del adapter. No hay módulos de cálculo; las condiciones 5 y 6 de
  la suite portada verifican el round-trip exacto sin transformación.
- El backend es dueño de la conexión a la DB: las credenciales (`POSTGRES_URL`)
  viven en su `.env` (gitignoreado; plantilla `.env.example` con solo el
  nombre). No lee el `storage.config.json` raíz ni consume paquetes TS (mantiene la
  decisión D12 de HU-105).
- El motor de DB se selecciona por **config propio del backend**
  (`backend/backend.config.json`, entregado con HU-109) vía adapters de DB en
  Rust: cambiar de motor es solo cambiar el config, el código del servidor
  (`main.rs`, `api.rs`, `errores.rs`, `modelos.rs`) queda **idéntico entre
  motores** y el adapter es dueño de las rarezas del motor (SQL/dialecto,
  driver y tipo de dinero por motor). Agregar un motor nuevo es agregar su
  archivo en `src/adapters/`, su nombre a `ADAPTERS_REGISTRADOS` y su factory
  al match del `resolver` en `src/registro.rs` — nada más. La selección de
  motor es ortogonal a la cadena de sustitución del relay (HU-106 auth, HU-107
  corte de la web y HU-108 mobile online, todas entregadas): ninguna tocó el
  adapter de DB ni cambió el código del backend.
- El auth es **opcional por JWT de Supabase (HU-106)**: el defecto sigue siendo
  self-hosted de una sola persona y sin auth el sistema asume que toda la DB es
  de esa misma persona (modo anónimo intacto). Con el secreto compartido en el
  `.env`, los JWT de Supabase (HS256) acotan los datos por `sub`; el membership
  y los libros compartidos (Modo Pareja) son trabajo futuro con pedido
  explícito, y JWKS/ES256 tampoco (el secreto HS256 es el camino inicial).
- Dinero entero en minor units por moneda (BIGINT en Postgres); el deserializer
  de enteros seguros rechaza decimales y fuera de rango con el mensaje del
  contrato antes de tocar la DB.
- Cero comentarios en el código y README por carpeta (convenciones del repo).

## Comandos

- Build (funciona con la DB apagada): `cargo build`.
- Tests (requieren la DB de desarrollo, ver abajo): `cargo test` — **62**
  condiciones (28 unitarios del lib + 25 de conformidad + 9 de auth).
- Solo los unitarios puros (sin DB): `cargo test --lib` — 28 condiciones.
- Ejecutar: `cargo run` (lee el `.env` y `backend.config.json` desde la
  carpeta; `BACKEND_PORT` defecto 3002).
- Coverage (HU-111, requiere la DB de desarrollo, ver abajo): `cargo llvm-cov
  --fail-under-file-lines 62 --ignore-filename-regex 'main\.rs'`. Prerequisito
  de máquina (una vez, en la máquina del autor): `rustup component add
  llvm-tools` y `cargo install cargo-llvm-cov` (≥ 0.8.6 por el flag
  `--fail-under-file-lines`; instalada la 0.9.4) — **no es dep del crate**
  (cero cambios en `Cargo.toml`). Umbral vigente: **62% de líneas por módulo**,
  el mínimo medido entre los módulos del lib redondeado hacia abajo
  (`errores.rs` 62.50%, medido ene 2027 con los 62 tests y la DB encendida);
  `main.rs` queda excluido del gate por decisión del autor (pegamento de
  arranque que los tests no ejercitan). El comando sale con exit 1 si algún
  módulo queda bajo el umbral — sin mensaje explícito: la señal es el exit
  code y la tabla del reporte, donde el archivo por debajo queda visible
  (verificado por mutación con evidencia rojo/verde y restauración: desactivar
  las condiciones 14, 18 y 21 — las que ejercitan el camino 500 de sqlx — →
  `errores.rs` en 43.75% < 62 → exit 1; restaurado → exit 0). Regla del
  ratchet: el umbral solo se sube cuando suban los tests, nunca al revés.
  Cobertura por módulo (ene 2027): `almacenamiento.rs` 100%, `lib.rs` 100%,
  `identidad.rs` 97.30%, `adapters/postgres.rs` 95.18%, `modelos.rs` 94.69%,
  `registro.rs` 89.83%, `api.rs` 76.28%, `errores.rs` 62.50%.

## DB de desarrollo

Los tests son de integración contra el API real, así que necesitan una DB de
pruebas externa (sin `POSTGRES_URL` o DB caída, `cargo test` falla con un
mensaje claro — no hay verde silencioso). Mismo patrón que el harness de E2E
(imagen `postgres:17-alpine`), con puerto propio para no chocar con el 5433
de E2E/integration:

```bash
docker run -d --name sd-backend-dev -e POSTGRES_PASSWORD=dev -p 5434:5432 postgres:17-alpine
```

Y en `backend/.env`:

```
POSTGRES_URL=postgres://postgres:dev@localhost:5434/sd_backend
BACKEND_PORT=3002
SUPABASE_JWT_SECRET=<valor>
```

`SUPABASE_JWT_SECRET` es opcional: sin él el backend arranca en modo anónimo
(sin auth) y cualquier token se rechaza con el mensaje que señala la variable.

## Secreto del stack Supabase local (paso local del autor, no commiteado)

Para que los JWT que emite el stack local de Supabase validen contra el
backend, el secreto debe ser **el mismo** en las dos partes (procedimiento
confirmado por búsqueda web; issue supabase/cli#4726 para el contexto de JWKS):

1. En la sección `[auth]` de `supabase/config.toml` (gitignoreado): fijar
   `jwt_secret = "env(SUPABASE_JWT_SECRET)"`.
2. En `supabase/.env` del stack: agregar `SUPABASE_JWT_SECRET=<valor>` con el
   **mismo valor** que el `backend/.env`.

Los dos archivos están gitignoreados y no se commitean; el repo solo versiona
la plantilla `backend/.env.example` con el nombre de la variable.

## Notas

- El port a Rust de las 25 condiciones espeja la suite TS
  (`packages/storage/src/conformance-tests.ts`, suite online): se mantiene al
  día en la misma edición que cambie el contrato (mismo patrón que la regla de
  la suite de conformidad del adapter SQLite en `AGENTS.md`). La suite TS ahora
  sí se corre literalmente contra el backend: desde HU-108 existe el adapter
  cliente HTTP de TS (`@saldo-disponible/storage-adapter-backend`, corte 2) y la
  integration (`packages/integration-tests/test/backend-http.test.ts`) corre las
  25 condiciones de conformidad más las 8 del camino HTTP contra el backend real
  en Docker.
- El corte de la web al backend y la jubilación del relay se cerraron con
  HU-107 (entregada: la web habla con el backend vía `BACKEND_URL` del `.env`
  y `services/relay/` se eliminó outright). La opción online de mobile se
  cerró con HU-108 (entregada dic 30 2026): mobile resuelve el adapter cliente
  del backend por config raíz (`online.adapter: "backend"`) +
  `EXPO_PUBLIC_BACKEND_URL` del `.env` — sin la URL queda 100% offline sin
  crashear — y el ciclo de sync corre al entrar a primer plano. El auth por JWT
  está entregado (HU-106) y el seam de adapter de DB que las precede también
  (HU-109): ninguna toca el adapter ni el código del servidor más allá de la
  superficie HTTP (HU-108 tampoco: cero cambios de código en `backend/`).
- TLS queda fuera de alcance (hoy HTTP en localhost; responsabilidad del
  autor al desplegar).