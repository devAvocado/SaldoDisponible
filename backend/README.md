# Backend Rust tonto

Servidor HTTP que expone la semántica del contrato `OnlineAdapter` sobre
Postgres con su driver propio (`sqlx`), **sin auth**: opera como
`user_id = null`, el caso normal de una sola persona (HU-08). **Cero lógica
de negocio en el servidor** (regla ⚠️ del monorepo): persiste y rellaya,
nunca calcula — los cálculos de dinero son client-side en las dos apps y si
el servidor calculara se duplicarían las reglas ⚠️ y aparecería el bug "dos
implementaciones calculando distinto el mismo dinero".

Coexiste con el relay (`services/relay/`, puerto 3001) en un puerto propio
(`BACKEND_PORT`, defecto **3002**) hasta la migración de la web (HU-107). El
backend es Rust standalone: **fuera de los workspaces pnpm y de los gates de
`pnpm -r`** (su verificación es `cargo build` y `cargo test` en esta carpeta).

## Qué contiene

- `src/main.rs` — arranque: carga `backend/.env`, exige `POSTGRES_URL`,
  crea el pool, aplica el esquema y sirve el router con shutdown elegante
  (SIGINT/SIGTERM).
- `src/esquema.rs` — el esquema v1 espejado del adapter postgres
  (`packages/storage/adapters/postgres/src/postgres.ts`): tabla `sd_esquema`
  con su versión y las 6 tablas de datos con sus `CHECK` de entero por moneda.
  Auto-creación idempotente con `pg_advisory_xact_lock` (sin carrera de
  catálogo al aplicar en paralelo).
- `src/modelos.rs` — DTOs JSON espejando los tipos del contrato (`Registro`,
  `Cuenta`, `Tarjeta`, `IngresoRecurrente`, `Categoria`, `Subcategoria`), el
  deserializer de enteros seguros (rechaza no-enteros con el mensaje exacto
  del adapter) y los enums con sus dominios de `CHECK`.
- `src/almacenamiento.rs` — SQL de persistencia por familia espejado del
  adapter: upsert LWW de una sola sentencia por registro (sin transacciones
  multi-registro), pull exclusivo (`updated_at > desde`) y acotado por
  `user_id`.
- `src/api.rs` — dispatcher único con la superficie HTTP (tabla abajo), CORS
  manual y el header opcional `X-Usuario-Id`.
- `src/errores.rs` — mapeo a `{ mensaje }` con los códigos y mensajes
  verbatim del relay y del adapter postgres.
- `tests/conformidad.rs` — las **20 condiciones** de la suite de conformidad
  online (`conformidadOnlineAdapter`, portadas a Rust con reqwest sobre el
  servidor real en un puerto efímero). ids únicos por condición: la DB de
  desarrollo es persistente y re-corrible sin reset.

## Superficie HTTP

Espeja el relay ruta por ruta más dos adiciones (`PUT /registros/<id>` para
la condición 7 y el header `X-Usuario-Id` para la condición 20):

| Ruta | Métodos | Equivalente del contrato |
|------|---------|--------------------------|
| `/ultimo-cambio?libroId=…` | GET | `ultimoCambioEn` (max de los `actualizadoEn` del libro) |
| `/registros?libroId=…[&desde=…]` | GET | `pull` (con `desde`) / `obtenerPorLibro` (sin) |
| `/registros` (lista JSON) | POST | `push` → lista de `{ registroId, aplicado }` |
| `/registros/<id>` (registro JSON) | PUT | `guardar` (adición, condición 7) |
| `/registros/<id>` | DELETE | `eliminar` |
| `/cuentas`, `/tarjetas`, `/ingresos-recurrentes`, `/categorias`, `/subcategorias?libroId=…` | GET / POST | `obtener*PorLibro` / `guardar*` → 204 |
| `/<familia>/<id>` | DELETE | `eliminar*` → 204 |

Errores: 400 (cuerpo no JSON, falta `libroId`, no-entero), 404 (`La ruta
"<ruta>" no existe en el relay.`), 405 (método incorrecto) y 500 con el
mensaje de la DB (p. ej. `violates check constraint`). `OPTIONS` responde
204. El `user_id` viaja como header opcional `X-Usuario-Id` en todas las
rutas (ausente → `null`, sin validación — la validación de JWT es HU-106).

## Reglas

- **Cero lógica de negocio en el servidor:** solo SQL de persistencia
  espejado del adapter. No hay módulos de cálculo; las condiciones 5 y 6 de
  la suite portada verifican el round-trip exacto sin transformación.
- El backend es dueño de la conexión a la DB: las credenciales (`POSTGRES_URL`)
  viven en su `.env` (gitignoreado; plantilla `.env.example` con solo el
  nombre). No lee el `storage.config.json` raíz ni consume paquetes TS.
- Sin auth: es self-hosted de una sola persona y el sistema asume que toda la
  DB es de esa misma persona. El auth (JWT de Supabase) llega con HU-106.
- Dinero entero en minor units por moneda (BIGINT en Postgres); el deserializer
  de enteros seguros rechaza decimales y fuera de rango con el mensaje del
  contrato antes de tocar la DB.
- Cero comentarios en el código y README por carpeta (convenciones del repo).

## Comandos

- Build (funciona con la DB apagada): `cargo build`.
- Tests (requieren la DB de desarrollo, ver abajo): `cargo test`.
- Solo los unitarios puros (sin DB): `cargo test --lib`.
- Ejecutar: `cargo run` (lee el `.env`; `BACKEND_PORT` defecto 3002).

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
```

## Notas

- El port a Rust de las 20 condiciones espeja la suite TS
  (`packages/storage/src/conformance-tests.ts`, suite online): se mantiene al
  día en la misma edición que cambie el contrato (mismo patrón que la regla de
  la suite de conformidad del adapter SQLite en `AGENTS.md`). Caveat aceptado:
  la suite TS no se corre literalmente contra el backend (eso exigiría un
  adapter cliente HTTP de TS, que es trabajo de HU-108).
- La sustitución del relay se cierra con HU-106 (auth), HU-107 (corte de la
  web y jubilación del relay) y HU-108 (mobile online opcional).
- TLS queda fuera de alcance (hoy HTTP en localhost; responsabilidad del
  autor al desplegar).