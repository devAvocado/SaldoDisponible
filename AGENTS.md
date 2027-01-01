# AGENTS.md — SaldoDisponible

App de finanzas personales (local-first, open source) para uso del autor y como proyecto de portfolio.
Repo: `github.com/devAvocado/SaldoDisponible` · Licencia **MIT** · Hash del repo: **SHA-1** (decisión final, no cambiar).

## Estado actual

- **Scaffold del monorepo creado (HU-01, dic 2026):** pnpm workspaces con la estructura de
  abajo. `apps/mobile` (Expo, TypeScript) y `apps/web` (Angular). Las apps consumen el
  dominio vía `workspace:*` (`@saldo-disponible/domain`). Sin CI aún.
- **`packages/domain` con el modelo de dinero multi-moneda (HU-02):** tipo `Money`,
  operaciones enteras por moneda, reparto de períodos y conversión con rate como input;
  tests del dominio (no producen decimales ni mezclan monedas sin conversión explícita).
- **`packages/storage` con los contratos de storage (HU-03):** puertos hexagonales
  `OnlineAdapter` y `LocalStore` sobre el tipo `Registro` (con `book_id`, `currency`,
  `updated_at` por registro y `user_id` nullable), pull "desde timestamp" y push
  idempotente por registro sin transacciones multi-registro.
- **Adapter local SQLite + suite de conformidad (HU-04):** `packages/storage/adapters/sqlite/`
  (módulo `@saldo-disponible/storage-adapter-sqlite`, pnpm workspace propio) con
  `SqliteLocalStore` sobre un seam de driver: producción con expo-sqlite
  (`openDatabaseSync` y la API sync del SDK 58), tests headless con `node:sqlite`.
  La tabla `registros` lleva `monto INTEGER` con `CHECK` de entero, `moneda`,
  `libroId` y `actualizadoEn` por registro; `guardar` es un upsert idempotente por
  registro con guard LWW y una sola sentencia por llamada (sin transacciones
  multi-registro). La cola de cambios se deriva con `obtenerCambiosDesde` contra el
  `last_synced_at` del cliente (el manejo de sync lo hace el adapter cliente, no el
  store). La suite única vive en `packages/storage/src/conformance-tests.ts` (7
  condiciones del contrato) y se consume por el subpath
  `@saldo-disponible/storage/conformance-tests`, nunca re-exportada del entry
  principal; pasa 7/7 con el adapter SQLite. Se mantiene al día en la misma edición
  que cambie el contrato (documentado en el README de storage).
- **Selección de adapter vía config (HU-05, dic 2026):** `packages/storage/src/registry.ts`
  con `validarConfiguracion` (rechaza cualquier clave fuera de `adapter`/`opciones`: el
  config no guarda secretos) y `resolverAdapters` (resuelve por nombre con fábricas que
  inyecta la app — el registry no importa adapters concretos, son paquetes separados).
  El `storage.config.json` raíz selecciona `sqlite` sin sección `online` (móvil 100%
  offline por defecto); `local` es obligatorio, `online` opcional. La plantilla
  `.env.example` raíz lleva solo nombres de variables de las DB (sin valores). El
  adapter SQLite exporta la fábrica `crearSqliteLocalStore` (subpath `/expo`) con firma
  de registry. Suite del registry con `node --test` (12 condiciones).
- **Tests automatizados con comando documentado (HU-06, dic 2026):** runner del
  monorepo con `pnpm -r test` (dominio, storage, adapter SQLite, auth y web; runner
  nativo de Node sobre `.ts`, cero deps de test). Tests dedicados de las reglas ⚠️
  del dinero en `packages/domain/test/reglas-criticas.test.ts`: ninguna operación
  produce decimales en ₡ ni en $, la moneda es parte del tipo y no se mezclan sin
  conversión explícita, `convertir` nunca sobrescribe el original (las conversiones
  son solo para agregación/visualización) y la conversión depende solo del rate
  explícito como input (fidelidad histórica; verificado con mutación: la suite
  falla si se "arregla" una regla). Gate anti-filtración de secretos en
  `scripts/check-secretos.mjs` (falla si un `.env` está trackeado por git; solo
  `.env.example` se versiona). Comandos y orden de verificación documentados en
  "Convenciones del repo".
- **Auth Supabase con contraseña clásica (HU-07, dic 2026):** `packages/auth`
  (`@saldo-disponible/auth`, pnpm workspace propio) como capa de infraestructura
  fuera del hexágono — el dominio nunca ve el `user_id` ni el estado de sesión.
  Factory `crearServicioAuth` con cliente inyectable (los tests usan un cliente
  falso; el adapter de Supabase no se exporta del entry principal). Registro,
  login, cierre explícito y observador de sesión; validación local (correo +
  contraseña mínima de 6 caracteres) y errores mapeados a `MensajeApoyo` de
  apoyo sin exponer detalles internos, incluido el estado de proyecto en pausa
  del free tier. Persistencia de sesión: en mobile el polyfill
  `expo-sqlite/localStorage/install` (respaldo SQLite) y el refresco de tokens
  va atado al AppState; en web el almacenamiento del navegador y el
  refresco automático mientras la página está abierta. Las dos apps llevan UI
  mínima de auth (formulario, mensajes de apoyo, estado de cuenta pendiente de
  confirmación y cierre de sesión); sin credenciales en el `.env`, la app sigue
  funcionando sin cuenta (HU-08). Credenciales de Supabase en el `.env` de cada
  app (gitignoreado, nunca commiteado); `.env.example` solo con nombres. La web
  genera `src/environments/environment.ts` desde el `.env` en
  `prestart`/`prebuild`/`pretest` (gitignoreado). Stack Supabase local para
  desarrollo (`supabase/`, gitignoreado): confirmar que "Confirm email" está
  desactivado para probar el registro sin correo. Tests con `node --test` (34
  condiciones). El siguiente paso era HU-08 (verificar el uso sin autenticación), ya
  verificado y É0 cerrado (ver abajo).
- **É0 cerrado (HU-08, dic 2026):** el uso sin autenticación para una sola persona
  verificado en las dos apps — sin credenciales en el `.env`, mobile exporta
  `servicioAuth = null` y la app funciona sin cuenta; web es null-safe y se usa online
  sin login. El camino principal es self-hosted (el usuario es dueño de su DB); el auth
  solo se requiere para compartir. El dominio nunca ve el `user_id` ni el estado de
  sesión (lo verifica `test/frontera.test.ts` del paquete auth: cero términos de
  identidad en los fuentes del dominio y cero deps de auth en su `package.json`).
  Caveat: la validación del camino online contra una DB self-hosted real se difiere a
  **HU-93** (futuro, registrado en `Backlog.md`); el contrato con `usuarioId = null`
  ya está cubierto por la suite de conformidad (conectar sin autenticarse es el caso
  normal) y por el registry. El edge case de sesión del login (respuesta del proveedor
  sin sesión activa y sin error que se interpretaba como "confirmación pendiente")
  quedó registrado como **HU-94** con su fix ya aplicado y cubierto por tests
  (`mapearRespuestaAuth`, función pura del adapter no expuesta del entry principal:
  el login sin sesión devuelve error `desconocido`; el registro conserva
  `requiereConfirmacion`). El smoke manual del flujo real de HU-07 se ejecutó
  contra el stack local (dic 20 2026) en las dos apps, incluyendo teléfono real con
  Expo Go: registro, login, cierre y persistencia de sesión entre aperturas en verde;
  el mapeo `sinConexion` quedó validado contra un fallo de red real. El procedimiento
  para dispositivos reales está documentado en `apps/mobile/README.md`.
- **Línea gráfica implementada (HU-95/HU-96, dic 2026, inicio de É1):**
  `packages/design-tokens` (`@saldo-disponible/design-tokens`) es la fuente única visual:
  paleta dual claro/oscuro por rol de color (hex exactos de `Design.md` §2, congelados y
  verificados por tests contra el CSS de web), espaciado escala 4px, radios 8/12/16,
  Inter 400/500/600/700 y cifras tabulares para montos; CSS variables `--sd-*` vía el
  subpath `/css/variables.css` con el bloque oscuro conmutado por
  `prefers-color-scheme`. Nunca duplicar un hex fuera de este paquete. Las apps consumen
  los tokens vía `workspace:*`: mobile con primitivas propias en `apps/mobile/src/ui/`
  (sobre Pressable/Text/View/TextInput, tema conmutado por `useColorScheme()` y
  `userInterfaceStyle: "automatic"`; sin kit externo ni deps de UI nuevas) y web con las
  variables en `src/styles.css` y `src/app/app.css`. Cero lógica de negocio en los
  estilos; el dominio no conoce la línea gráfica. Pendiente con pedido explícito: el
  ícono/splash de Android (azul actual) se rediseña con la decisión de logo/marca de
  `Design.md` §9 (abierto).
- **Cuentas con saldo inicial (HU-09 + HU-100, dic 2026):** el dominio tiene
  `cuentas.ts` con `crearCuenta`, `saldosPorMoneda` y `estimacionAnual` (Money puro;
  la tasa es un porcentaje opcional, ⚠️ solo informativa — la estimación se redondea a
  entero de la misma moneda, nunca se suma al saldo ni se persiste como registro, y
  las tests lo verifican por mutación). El contrato `LocalStore` se extendió con el
  CRUD de cuenta (`guardarCuenta`/`obtenerCuentasPorLibro`/`eliminarCuenta`): la
  cuenta lleva `libroId`, `moneda`, `saldoInicial` entero y `actualizadoEn` con LWW
  de una sola sentencia por guardar; la suite de conformidad creció a 11 condiciones
  y el adapter SQLite tiene su tabla `cuentas` con CHECKs de entero por columna.
  Mobile navega con **expo-router** (`main: expo-router/entry`, rutas en `src/app/`,
  `App.tsx`/`index.tsx` raíz eliminados) con la UI de cuentas sobre las primitivas
  de `src/ui/`; la UI de cuentas de **web persiste desde HU-101** vía
  `ServicioDatos` contra el backend Rust: ver la entrada de HU-107 abajo.
- **Integration tests y E2E de web (HU-88 Fase 1 y Fase 2, dic 2026, cerrado):**
  `packages/integration-tests` (`@saldo-disponible/integration-tests`, paquete
  privado solo de tests) con **7** condiciones de integration sobre el adapter
  SQLite real con driver `node:sqlite` en memoria (subpath
  `@saldo-disponible/storage-adapter-sqlite/node-driver`): el config de la app
  resuelve el store por el registry, el gasto se escribe/lee/pull-ear exacto,
  LWW e idempotencia del push, cuentas e ingresos del store se calculan con las
  funciones del dominio, las cuentas en ₡ y $ conviven sin mezclar monedas y —
  de la Fase 2— el round-trip exacto de un gasto con los campos v4
  (comercio/detalle/subcategoría) y los totales de gastos del store por moneda
  vía `totalDeGastosPorMoneda`. El paquete **no tiene script `test`**: `pnpm -r
  test` lo salta y el runner rápido queda intacto (los counts no cambian). La
  suite corre con `pnpm test:integration`. El E2E de web vive en `apps/web/e2e/`
  + `playwright.config.ts` (raíz de la app, fuera de `src/`: no afecta ng
  build/test ni Vitest) con **dos specs de HU-88** sobre Chromium: el smoke de la
  Fase 1 (saludo del dominio y cuenta creada vía la UI de HU-09) y el flujo dorado
  de la Fase 2 (cuenta + gasto con comercio → historial y sección "Por comercio",
  fecha fija `2026-01-15`, selectores acotados a `app-cuentas`/`app-gastos` y a
  los `data-testid` mínimos de `gastos.html`). Corre con `pnpm test:ui` (la suite
  creció a 8 specs con HU-104 y HU-14, ver las entradas de HU-104 y HU-14 abajo;
  prerequisito único en máquina nueva: `pnpm exec playwright install chromium`).
  La verificación por mutación se ejecutó en el Build con evidencia roja/verde y
  las mutaciones restauradas: quitar `comercio` del upsert del adapter deja roja
  la condición 6 de integration; romper el `guardar()` de web deja rojo el flujo
  dorado. El adapter **no cambió de código** en la Fase 2 (ya persistía los
  campos v4 desde el esquema v4). La verificación del saldo en la UI web se
  difiere a la futura **HU-102** (decisión del autor dic 2026: las cuentas de
  web son en memoria hasta HU-101). Las AC de HU-88 en el backlog quedan
  cerradas (con el caveat del saldo en la nota de estado).
- **E2E de Android con Maestro y gate pre-commit con lefthook (HU-89, dic 31
  2026, implementado — pendiente del commit del autor):**
  `apps/mobile/.maestro/flujo-dorado.yaml` replica el flujo dorado de É1 (cuenta
  con saldo inicial → gasto con comercio → la home refleja el saldo inicial de la
  cuenta creada y la pantalla de gastos muestra la sección «Por comercio» y el
  historial), con aserciones por visibilidad de strings únicos (nombres creados
  por el flow), no totales exactos (cero lógica de negocio, misma regla que los
  specs de web); el asistente resetea los datos de la app del dispositivo con
  `pm clear` antes de cada corrida (el `appId` se lee de `app.json`, fuente
  única), así que el SQLite local arranca vacío y no se acumulan cuentas
  duplicadas — sin ese reset la lista de la home crece hasta empujar «Nueva
  cuenta» fuera de la pantalla y el `tapOn` de Maestro falla. Los inputs se
  apuntan con `accessibilityLabel={placeholder}` de
  `CampoTexto` (el placeholder de RN es un hint, no texto visible). El hook
  `pre-commit` con **lefthook@2.3.3** (devDep exacta en la raíz, única) corre la
  cadena secuencial de 10 pasos de `lefthook.yml` (`parallel: false`): build →
  tests rápidos → coverage web (`pnpm test:coverage`, HU-110) → secretos → lint
  de mobile → typecheck de mobile → integration → E2E web → E2E Android
  (`pnpm test:android`, root script) → coverage del backend (`cargo llvm-cov`
  con piso 62 líneas, HU-111, requiere la DB de desarrollo `sd-backend-dev`
  levantada; corre los tests con cobertura y sustituye un `cargo test` aparte).
  El hook se auto-instala en `pnpm install` (`allowBuilds: lefthook: true` en
  `pnpm-workspace.yaml`; fallback one-time por máquina: `pnpm exec lefthook
  install`). Escape hatch de git `git commit --no-verify` para casos urgentes.
  Prerequisitos del E2E Android documentados en `apps/mobile/README.md`: Maestro
  con el script oficial (el paquete npm `maestro` es otro proyecto y no se usa;
  Java 11+, instala en `~/.maestro/bin` y ese PATH debe estar en el shell desde
  donde se commitea), Android SDK + emulador y dev build con `npx expo
  run:android` (CNG; el `appId` del flow es `com.devavocado.mobile`, fijado en
  `android.package` de `app.json`). Sin emulador el paso 9 falla y con él el
  commit (AC5). El paso 9 es el asistente `scripts/e2e-android.mjs` (raíz,
  Node autocontenido): gestiona el dev server (reutiliza el de la máquina si
  el puerto 8081 ya escucha, si no lo levanta con `npx expo start` y lo detiene
  solo si él lo levantó) y monta el puente USB `adb reverse tcp:8081
  tcp:8081` para que el dev build del teléfono (que corre en `localhost:8081`)
  alcance Metro; sin el puente el teléfono muestra «no puede cargar el script»
  aunque el servidor esté corriendo. Antes del flow resetea los datos de la
  app del dispositivo (`pm clear` del `appId` leído de `app.json`, fuente
  única): el SQLite local persiste entre corridas y sin el reset las cuentas
  del flow se acumulan hasta empujar «Nueva cuenta» fuera de la pantalla.
  Cero cambios de dominio/storage/esquema/
  backend y cero migraciones; los counts de las suites quedan intactos por esta
  HU. El flow verde sobre el emulador real y la evidencia rojo/verde del paso
  Android se ejecutan en la máquina del autor (en la máquina de la IA no hay SDK
  ni emulador). La verificación de saldo en la UI web al Build es la futura
  **HU-102** (después de HU-101, registrado en el backlog).
- **Lint de mobile en verde (HU-92, dic 2026, cerrado — solo documentación):** la
  config de ESLint ya landed con HU-10 (`apps/mobile/eslint.config.js`, flat config
  con `eslint-config-expo/flat`, deps exactas `eslint` y `eslint-config-expo` en
  `apps/mobile/package.json`, script `"lint": "expo lint"`). Cierre de HU-92: cero
  cambios de código y cero deps nuevas; el lint entra al orden obligatorio de
  verificación como paso 4 (`npx expo lint`, sin `--max-warnings 0`), antes del
  typecheck (que pasa a 5); evidencia del verde del 24 dic 2026 en el backlog. El
  lint de web queda fuera de alcance (si se quiere, sería su propia historia). El
  hook con lefthook llega con HU-89 y encadena el lint sin tocar su config.
- **E2E de web para los flujos de É1 (HU-104, dic 2026, cerrado):** la suite de
  `pnpm test:ui` creció de 2 a **7 specs y 23 condiciones**: los dos de HU-88 más
  los cinco nuevos de É1 (`ingresos`, `gastos-correcciones`,
  `cuentas-categorias`, `validaciones` y `auth`). Cubren ingresos (puntual y
  recurrente semanal/quincenal/mensual, edición con el aviso ⚠️ de corrección de
  monto, borrado y totales por moneda), gastos (edición con aviso ⚠️ y borrado con
  «¿Seguro?»), drill-down por comercio («Ver compras de X» y vuelta), ⚠️
  fidelidad histórica de categorías al renombrar, cuentas (edición con campos
  precargados y borrado; la web borra sin confirmación: divergencia transicional
  documentada en HU-103), ⚠️ tasa solo informativa con su disclaimer (nunca se
  suma al saldo ni se guarda como registro), multi-moneda ₡/$ sin mezclar y
  validaciones negativas con mensajes de apoyo. El spec de auth corre contra el
  stack local de Supabase (`enable_confirmations = false` en `config.toml`); el
  `globalSetup` de Playwright lo levanta de forma idempotente con `supabase start`
  y solo ese spec lo requiere (Docker + CLI). Cero lógica de negocio en los specs
  (misma regla que HU-88): solo navegan y leen lo que la UI muestra. Desde
  HU-101 la web persiste vía el servidor de datos (hoy el backend Rust): los
  specs corren contra una DB real con reset por test (aislamiento); la
  verificación del saldo contra la persistencia es HU-102; el mapa de cobertura
  vive en
  `apps/web/e2e/README.md`. Con HU-104 el **Sprint 2 de É1 queda cerrado** (las 9
  historias del sprint; evidencia de cierre en `Backlog.md`); el Sprint 3
  (tarjetas HU-14 a HU-20 y HU-89) queda abierto. El smoke manual del flujo dorado
  en teléfono real con Expo Go es el paso pendiente del autor (procedimiento en
  `apps/mobile/README.md`).
- **Tarjetas de crédito y débito (HU-14, dic 2026, cerrado):** `packages/domain`
  tiene `tarjetas.ts` con `crearTarjeta`: tipo `credito` | `debito`; día de corte
  entero 1–28 con defecto 15; crédito exige `limiteCredito` y `diasDeGracia`
  (enteros ≥ 0, misma moneda) y débito los rechaza y siempre liga una cuenta; 8
  tests del dominio. El contrato `LocalStore` creció con el CRUD de tarjeta (fila
  plana al estilo de cuenta con `libroId`, enteros, `moneda` separada y LWW de una
  sola sentencia por guardar) y la suite de conformidad LocalStore a **28
  condiciones**; el adapter SQLite pasa al esquema **v5** (aditivo, vía `PRAGMA
  user_version`) con la tabla `tarjetas` y sus CHECKs de entero y rango. ⚠️ La
  regla de Features.md §2 (nunca se guardan números de tarjeta ni CVV) está
  codificada como test de esquema con allow-list de columnas
  (`PRAGMA table_info(tarjetas)`): cualquier columna extra lo rompe — verificado
  por mutación (columna inventada → rojo) y restaurada. Débito sin cuenta
  existente se auto-crea con saldo inicial 0 y se pregunta el nombre. La UI vive
  en mobile (`src/app/tarjetas.tsx` lista + `src/app/tarjeta.tsx` formulario, vía
  expo-router) y en web con signals persistidas vía el servidor de datos
  (**desde HU-101**, la misma nota de las cuentas). La integration creció de 7 a
  **9 condiciones** y el
  E2E de web de 7 a **8 specs y 30 condiciones** con el nuevo `tarjetas.spec.ts`
  (7 condiciones; cero lógica de negocio en los specs). Gate completo en verde:
  `pnpm -r build`, `pnpm -r test` (125 tests rápidos), `pnpm check:secretos`,
  `npx expo lint`, `npx tsc --noEmit` en mobile, `pnpm test:integration` (9/9) y
  `pnpm test:ui` (30/30). El día de corte se cerró como un día entero configurable
  1–28 con defecto 15 por decisión del autor dic 2026, sustituyendo el modelo
  quincenal de dos días (1 y 15): `Features.md` §2 actualizado en la misma
  edición. El smoke manual en teléfono real con Expo Go queda pendiente del autor.
- **Camino online: corte de la web al backend Rust y jubilación del relay
  (HU-107, dic 28 2026, cerrado):** el camino online de las apps es el adapter
  `postgres` del contrato `OnlineAdapter`
  (`packages/storage/adapters/postgres/`, `@saldo-disponible/storage-adapter-postgres`,
  driver `pg`, seam asíncrono `DriverPostgres`, subpaths `.`/`/pg`, 28 tests del
  driver falso) expuesto por el **backend Rust** (`backend/`, HU-105) con su auth
  opcional de HU-106 (JWT de Supabase; sin JWT el backend opera como
  `user_id = null` — una sola persona, sin login; el auth solo se requiere para
  compartir). **Nota de HU-101 (dic 2026, decisión C del autor dic 26 2026):**
  HU-101 estableció el camino online (adapter postgres + relay delgado de
  `services/relay/` como medida transicional, cero lógica de negocio en el
  servidor) y migró la web de `estado-memoria.ts` (eliminado) a `ServicioDatos`
  (`apps/web/src/app/servicio-datos.ts`). **HU-107 cierra la sustitución:** la
  web habla con el backend Rust vía el `BACKEND_URL` del `.env` (campo
  `backendUrl` en `environment.ts`, emitido por `generar-env.mjs`) con **cero
  cambios de protocolo** (AC1: el backend espeja ruta por ruta y mensaje por
  mensaje al relay, `{ mensaje }` verbatim, OPTIONS 204, errores 400/404/405);
  el relay se **elimina outright** (`services/relay/` completo y el glob
  `services/*` sale de `pnpm-workspace.yaml`) y con él `RELAY_URL`. El contrato
  `OnlineAdapter` (23 métodos) espeja al `LocalStore` (19) con el CRUD de cuenta,
  tarjetas, series y catálogo, y la suite de conformidad online tiene 20
  condiciones (`conformidadOnlineAdapter`). La integration tiene **33
  condiciones** (9 SQLite + 24 online sobre DB real en Docker) y el E2E corre
  contra el backend con aislamiento: el `globalSetup` levanta idempotente el
  Supabase local, el contenedor `sd-e2e-pg` (postgres:17-alpine, puerto 5433, DB
  fresh por corrida) y el backend (`cargo build` incremental desde
  `global-setup.mjs`, cwd `backend/`; spawn de `backend/target/debug/backend`
  con el `POSTGRES_URL` del contenedor y `BACKEND_PORT=3002`, sin
  `SUPABASE_JWT_SECRET` → modo anónimo `user_id = null`; AC5: la web no manda
  `Authorization`); readiness a
  `http://127.0.0.1:3002/ultimo-cambio?libroId=e2e`; cada test de datos
  TRUNCATEa las 6 tablas vía `resetearBaseDeDatos()`
  (`apps/web/e2e/aislamiento.ts`) y `workers: 1`. ⚠️ Mobile seguía 100% offline
  (snapshot de esta HU: el config raíz entonces llevaba `online: postgres` y
  mobile no lo consumía — AC6 de HU-101; la opción online de mobile se cerró
  después con HU-108, entregada dic 30 2026 — ver su entrada abajo). La divergencia de HU-103 (web borra cuentas sin confirmación)
  persiste y se redacta como **vigente**. HU-102 (verificación de saldo en la
  UI web al Build) queda desbloqueada por la persistencia y se implementa
  después. Gate completo en verde: `pnpm -r build`, `pnpm -r test` (**155**
  tests rápidos), `pnpm check:secretos`, `npx expo lint`, `npx tsc --noEmit`
  en mobile, `pnpm test:integration` (33/33), `pnpm test:ui` (30/30 en 8 specs)
  y `cargo test` en `backend/` (**56/56**: 27 del lib, 9 de auth de HU-106 y 20
  de conformidad). Verificación por mutación:
  `urlBase` de `ServicioDatos` a un puerto muerto deja rojo el flujo dorado de
  E2E (evidencia roja/verde, restaurado). Los counts de las suites TS no
  cambian (esta HU no toca dominio, storage ni adapters).
- **Backend Rust tonto (HU-105, dic 2026, cerrado — inicio de la sustitución del
  relay):** `backend/` es un crate Rust standalone (fuera de los workspaces pnpm
  y de los gates de `pnpm -r`) que expone la semántica del contrato
  `OnlineAdapter` por HTTP sobre Postgres con su driver propio (`sqlx`,
  runtime-tokio, sin macros `query!` que requieran DB en compilación): axum +
  tokio + sqlx + dotenvy + serde + rust_decimal, con reqwest como dev-dep de los
  tests. Cero lógica de negocio en el servidor (solo SQL de persistencia
  espejado del adapter postgres): el dispatcher único de `src/api.rs` cubre la
  superficie del relay ruta por ruta y mensaje por mensaje (`/ultimo-cambio`,
  `/registros` GET/POST, CRUD de las 5 familias, OPTIONS 204 y errores 400/404/405
  con `{ mensaje }` verbatim del relay y del adapter) más dos adiciones:
  `PUT /registros/<id>` (guardar directo) y el header opcional `X-Usuario-Id`.
  Sin auth: opera como `user_id = null` (una sola persona, HU-08; el JWT es
  HU-106). El esquema v1 se auto-crea de forma idempotente con
  `pg_advisory_xact_lock` (espejo del v1 de `postgres.ts`, sin migración: la
  misma DB sirvió al relay y al backend durante la transición, ya terminada).
  El backend es dueño de la DB vía su `.env` (`POSTGRES_URL`, gitignoreado;
  plantilla `.env.example` solo con nombres) y no lee el `storage.config.json`
  raíz ni consume paquetes TS. Puerto `BACKEND_PORT` defecto **3002**: desde
  HU-107 (entregada) es el camino online de las apps; el relay en 3001 ya
  jubiló y se eliminó. Tests: las **20
  condiciones de la suite de conformidad online portadas a Rust** con reqwest
  sobre el servidor real en puerto efímero (ids únicos por condición — la DB de
  desarrollo es persistente y re-corrible sin reset; caveat aceptado: la suite
  TS no se corre literalmente contra el backend — **sustado por
  HU-108**, entregada dic 30 2026: la integration `backend-http.test.ts` la corre
  literalmente contra el backend real vía el adapter cliente TS) más 6 tests unitarios del lib:
  `cargo test` = 26/26 en verde. Sin `POSTGRES_URL` o DB caída, falla con
  mensaje claro de ayuda del `.env` (sin verde silencioso). **Cero cambios TS:**
  los counts de las suites quedan intactos (155 rápidos, 33 integration, 30 UI)
  y el relay queda operando como el camino online actual (hasta la migración de
  la web, HU-107 — ya entregada: el backend Rust es el camino de las apps y el
  relay se eliminó, ver la entrada de HU-107 arriba). La sustitución se cierra
  con HU-108 (opción online de mobile); HU-106 (auth) y el seam de adapter de
  DB que precede a la cadena ya están entregados (ver la entrada de HU-109
  abajo).
- **Seam de adapter de DB en el backend Rust + config propio (HU-109, dic 28
  2026, cerrado):** todo el SQL de Postgres se extrajo de `main.rs`/
  `almacenamiento.rs` al adapter `backend/src/adapters/postgres.rs` (factory
  `crear_almacenamiento_postgres`: lee `POSTGRES_URL`, conecta, aplica el
  esquema v1 y registra la versión; los mensajes de ayuda del `.env` viven
  ahí). El servidor habla con el motor vía el trait `Almacenamiento`
  (`src/almacenamiento.rs`, las 21 firmas del contrato `OnlineAdapter` + la
  validación de entero seguro del lado del servidor) y recibe
  `Arc<dyn Almacenamiento>`: `main.rs`, `api.rs`, `errores.rs` y `modelos.rs`
  no conocen ningún motor (verificado por grep: cero `sqlx::postgres`, cero
  `POSTGRES_URL` y cero SQL concreto en los fuentes del servidor). La selección
  es por **config propio del backend** (`backend/backend.config.json`,
  commiteable con `{"adapter": "postgres"}`, espejo plano de la validación del
  registry TS: solo `adapter` + `opciones`, sin secretos; el backend no lee el
  config raíz — mantiene la decisión D12 de HU-105). El `resolver` de
  `src/registro.rs` es el punto de extensión: agregar un motor nuevo es agregar
  su archivo en `src/adapters/`, su nombre a la lista registrada y su factory al
  match — nada más, y el código del servidor queda idéntico al cambiar de motor.
  Config ausente o inválido → mensaje de ayuda y `exit(1)` (sin verde
  silencioso). La ruta del config es relativa al CWD (espejo de
  `dotenvy::dotenv()`: se corre desde `backend/`, documentado en el README).
  Tests: `cargo test` = **37/37** (17 unitarios del lib: 3 del esquema del
  adapter, 2 del entero seguro, 3 de los modelos y 9 del config/resolver; más
  las 20 condiciones de conformidad, sin cambiar los mensajes). Verificación
  por mutación con evidencia rojo/verde y restauración: corromper el bind del
  monto en el push del adapter deja rojas las condiciones de round-trip de
  dinero de la conformidad; desactivar el rechazo de claves extra en la
  validación del config deja rojos sus tests. **Cero cambios TS:** los counts
  de las suites quedan intactos (155 rápidos, 33 integration, 30 UI) y el relay
  queda operando como el camino online actual hasta HU-107 (ya entregada: el
  backend Rust es el camino de las apps y el relay se eliminó). Los adapters
  mongo/mssql son trabajo futuro con pedido explícito (entrarían como adapters
  en `src/adapters/` con el mismo patrón). La sustitución del relay se cerró con
  HU-106 (auth), HU-107 (corte de la web y jubilación del relay, ya entregada) y
  queda HU-108 (opción online de mobile); la selección de motor es ortogonal a esa cadena.
- **Mobile online opcional: sync push/pull con el backend (HU-108, dic 30 2026,
  cerrado — cierra la AC6 de HU-101):** mobile opta a online por config y URL: el
  config raíz lleva `online.adapter: "backend"` (renombrado de `postgres`) y
  `apps/mobile` lo consume vía el adapter cliente
  `@saldo-disponible/storage-adapter-backend`
  (`packages/storage/adapters/backend/`: `OnlineAdapter` sobre `fetch` nativo de
  Expo Go, **cero deps de runtime nuevas** en mobile; fábrica `crearBackendAdapter`
  con firma de registry, transporte falso inyectable y errores HTTP mapeados a
  texto de apoyo — verbatim solo con `/entero/` y `/check constraint/i`). Guard
  de AC1: sin `EXPO_PUBLIC_BACKEND_URL` en el `.env` de mobile, `src/storage.ts`
  valida un config **sin** la sección `online` y la app queda 100% offline sin
  crashear; con la URL el push/pull habla con el API del backend Rust (mismo
  camino que la web). El ciclo de sync vive en `src/sync.ts` (trigger en AppState
  `active`, fire-and-forget): generador de ingresos vencidos → push de la cola
  derivada de `obtenerCambiosDesde` → pull desde `last_synced_at` → la marca se
  actualiza solo tras ciclo exitoso; los fallos muestran `Alert.alert` con texto
  de apoyo por familia y reintentan en el siguiente primer plano. El manejo de
  sync vive en el adapter cliente y `sync.ts`, **no en el store** (AC4): cero
  cambios de esquema del store SQLite (sin migración v6). `last_synced_at` por
  libro con la clave `sd:lastSyncedAt:<libroId>` respaldada por el polyfill
  `expo-sqlite/localStorage/install`, y el valor autoritativo de la marca es
  `ultimoCambioEn` del adapter (Features.md §11.5). Metro `watchFolders` appendea
  la raíz del monorepo para leer el config raíz. Cortes del split (4, cada uno
  verde y commiteable por separado): corte 1 — `obtenerToken()` del servicio de
  auth (el `access_token` de la sesión para el header `Authorization: Bearer`;
  sin sesión `null` y el backend opera como `user_id = null`, modo anónimo — el
  caso normal de una sola persona); corte 2 — el adapter cliente; corte 3 — la
  suite del contrato del lado TS **corrida literalmente contra el backend real**
  (`packages/integration-tests/test/backend-http.test.ts`: 20 condiciones de
  conformidad + 8 del camino HTTP sobre contenedor efímero y backend con secreto
  JWT de pruebas — susta el caveat de la entrada de HU-105); corte 4 — cableado
  de mobile y documentación. El fix del pull con `desde` del adapter cliente
  (`desde: desdeTimestamp`) lo detecta el test unitario 5 del adapter (la
  integration usa `desde: 0` y no lo cubre — desviación documentada en el
  backlog). El aviso de conflicto de datos conjuntos de Features.md §11.6 (Modo
  Pareja) **no se implementa**: es futuro (HU-76+) con las decisiones ya tomadas
  en este archivo; el LWW por registro del contrato se mantiene tal cual y la
  cola de cambios es la base que reutilizará el Modo Pareja. **Cero cambios de
  código en `backend/`** (solo se ejecuta con `cargo test` y se consume por
  primera vez desde TS). Cortes 1-2 commiteados en `925dd93`; cortes 3-4
  aplicados y verdes pendientes del commit del autor (un commit por corte). Gate
  completo en verde: `pnpm -r build`, `pnpm -r test` (**168** tests rápidos:
  dominio 36, design-tokens 8, storage/registry 12, SQLite 35, postgres 28,
  adapter backend 11, auth 36 y web 2), `pnpm check:secretos`, `npx expo lint`,
  `npx tsc --noEmit` en mobile, integration **61/61** (9 SQLite + 24 PG + 28
  backend-http; caveat de máquina: el runner paralelo de los 3 archivos falla
  bajo carga por carreras de port-publish de Docker — entornamental, no una
  regresión; la evidencia válida del gate es la ejecución secuencial) y
  `pnpm test:ui` (**30/30** en 8 specs). `cargo test` en `backend/` **56/56**.
  Verificación por mutación con evidencia rojo/verde y restauración sobre el fix
  del pull (detector real: el test unitario 5 del adapter). Pendiente del autor:
  el smoke manual del camino online en dispositivo real con el backend
  (procedimiento completo en `apps/mobile/README.md`).
- **Pool de crédito compartido (HU-15, ene 2027, cerrado — inicio del Sprint 3 de
  tarjetas):** el dominio tiene `packages/domain/src/pools.ts` con `crearPool`,
  `validarLigaduraTarjetaPool` y `limiteDisponibleDelPool` (funciones puras; el
  pool es la entidad de la línea de crédito con límite y moneda propios — una
  tarjeta sin límite individual queda como pool solo sin compartir).
  `crearTarjeta` liga cada crédito con `poolId?` en la posición 6 (sustituye al
  `limiteCredito?` opcional): el crédito exige pool no vacío y `diasDeGracia`, el
  débito rechaza pool y gracia y exige cuenta. El contrato `LocalStore` creció con
  el CRUD de pool y la suite de conformidad a **34 condiciones**; el
  `OnlineAdapter` a **25**. ⚠️ La regla de Features.md §2 (nunca se guardan
  números de tarjeta ni CVV) se extendió: la allow-list de columnas cubre ahora
  `pools` y `tarjetas` y cualquier columna extra la rompe — verificado por
  mutación (columna `numeroTarjeta` inventada → rojo en SQLite y postgres TS,
  restaurada → verde). El CHECK estructural tipo↔poolId está codificado en los
  **3 motores** (SQLite, postgres TS y backend Rust). Los adapters: SQLite al
  esquema **v6** y postgres TS al **v2** (aditivos, vía migración), con la
  migración de datos que crea un pool por cada crédito existente con límite
  (nombre = nombre de la tarjeta, límite viejo, misma moneda); el backend Rust
  espeja el esquema/migración y los 3 métodos de pool al trait `Almacenamiento`
  (`Pool.limite` NOT NULL con `entero_con_campo!`). Ligado por nombre de pool: si
  existe un pool con el mismo nombre (trim) y moneda se reutiliza su `poolId`; al
  editar se conserva el pool propio de la tarjeta (mobile espeja el mismo
  comportamiento). La UI mínima no crea pantalla dedicada: web y mobile crean/ligan
  el pool, agrupan por pool y muestran «límite del pool» con fallback «pool
  eliminado» (`sync.ts` de mobile sin cambios). El campo difiere entre capas a
  propósito: dominio `Pool.limiteCredito` (`Money`) vs storage/backend `Pool.limite`
  entero — los adapters y el backend mapean explícitamente. La integration creció a
  **72 condiciones** (10 SQLite + 29 PG + 33 backend-http, ejecución secuencial) y
  el E2E de web a **31 condiciones en 8 specs** (el spec de tarjetas cubre el pool
  compartido entre dos tarjetas con el mismo nombre y moneda; el aislamiento TRUNCATEa
  las 7 tablas incluyendo `pools`). Gate completo en verde: `pnpm -r build`,
  `pnpm -r test` (**226** tests rápidos: dominio 43, design-tokens 8,
  storage/registry 12, SQLite 42, postgres 33, adapter backend 27, auth 59 y web 2),
  `pnpm test:coverage`, `pnpm check:secretos`, `npx expo lint` + `npx tsc --noEmit`
  en mobile, `pnpm test:integration` (72/72), `pnpm test:ui` (31/31), `cargo test`
  en `backend/` (**62/62**: 28 lib + 25 conformidad + 9 auth) y `cargo llvm-cov`
  con piso 62 líneas (evidencia de mutación nueva: las condiciones 14/18/21
  ejercitan el camino 500 de sqlx — desactivarlas deja `errores.rs` en 43.75% < 62
  → exit 1; restaurado → exit 0). Verificación por mutación con evidencia
  rojo/verde y restauración sobre las reglas nuevas: ignorar el gasto de una
  tarjeta hermana en `limiteDisponibleDelPool` deja rojo dominio e integration.
  **Caveat de AC2:** el descuento del límite disponible con el gasto se cerró solo
  a nivel del dominio puro; el ligador gasto→tarjeta y el descuento en las apps
  llegan con **HU-16** (ya registrado en el backlog con su AC propio).
  `pnpm test:android` no es ejecutable en la máquina de la IA (sin SDK/emulador;
  prerequisito del autor documentado en `apps/mobile/README.md`). Pendiente del
  autor: el smoke manual del camino online en dispositivo real con el backend.

## Fuente de verdad: `Features.md`

- `Features.md` (raíz del repo) es la **única** especificación funcional. Todo el código se deriva de él.
- Las reglas marcadas con **⚠️ son decisiones de producto intocables**: nunca se "arreglan", se preservan (p. ej. el Modo Súper nunca bloquea pero los ahorros extra sí se bloquean; el recálculo de períodos nunca toca `total_ahorrado`; el tono de atraso de deudas nunca juzga).
- Los IDs `(HU-xx)` son referencias históricas al backlog antiguo (`FinWise.md`), que **quedó fuera de este proyecto**. El archivo `FinWise.md` no existe ni debe recrearse aquí.
- Convenciones del doc: 🟢 = MVP actual, ⏳ = futuro, 🆕 = rediseño/nueva, ⚠️ = regla crítica.
- **MVP acordado:** las 🟢 de Features.md **más 3 🆕 base** sin las que el MVP queda incompleto: saldo inicial de cuentas (sin él todo se calcula sobre base falsa), campo comercio en gastos y modo de advertencia configurable de límite. El resto de ⏳/🆕 (sistema de planes de ahorro, deudas, Modo Emergencia, insights de gasto, 50/30/20 y 30%) es futuro: no implementar sin pedido explícito. El **Modo Pareja** (sección 11 de Features.md) es futuro con decisiones ya tomadas (ver abajo).

## Modo Pareja (decisiones de producto ya tomadas — se implementará con pedido explícito)

Mapa de capacidades en `Features.md` sección 11. El alcance está **limitado a parejas**
(2 miembros): sin grupos, sin N usuarios, sin jerarquía de roles. Las reglas ⚠️ del
dominio **no cambian** con el modo pareja: el dominio es puro y opera sobre datos, no
conoce identidad ni usuarios.

- **Libro (book):** cada registro tiene un scope explícito desde el día 1 (`book_id` en el
  contrato de storage, aunque hoy sea usuario único): personal o conjunto. Retrofitearlo
  después es migrar todo; agregarlo ahora es una columna.
- **Quien ejecuta la acción, decide:** las confirmaciones explícitas del producto (atraso
  de deuda, Modo Súper, depósitos extra de ahorro, Modo Emergencia) las hace el miembro que
  está ejecutándolas en ese momento. No hay jerarquía de roles.
- **El otro usuario pre-existente:** para compartir se requiere que el otro usuario ya
  exista en la DB del server (cada quien despliega su server propio con su DB y backend).
  La configuración de pareja (dos cuentas, un libro que las vincula) se hace en el servidor;
  auth/membership es infraestructura de los adapters, **fuera del hexágono** (nunca del dominio).
  El auth **solo se requiere al compartir**: el uso de una sola persona funciona sin
  autenticarse — incluso con una DB online (`user_id = NULL`; el sistema asume que toda
  la DB es de esa misma persona; ver "OnlineAdapter: multi-DB + auth").
- **Contribuciones:** transferencia recurrente de cuenta personal a cuenta de pareja con la
  frecuencia del ingreso; monto fijo por período (default) o % del ingreso de ese período,
  elegido por contribución. La app **sugiere y nunca aplica sola** al detectar cambio de
  ingreso (misma filosofía ⚠️ de sugerencia siempre opcional). El ingreso personal queda en
  el libro personal y no se comparte completo: lo que se comparte es la contribución; el
  dashboard conjunto muestra lo contribuido con aviso de "tu ingreso personal es X".
- **Colchón conjunto:** el usuario no pierde su colchón personal (HU-21) y además puede
  crear uno conjunto: la **misma fórmula** de HU-21 con los datos del libro conjunto.
  Cero regla nueva, solo scope de datos.
- **Qué se comparte:** cuenta de pareja, gastos marcados "compartido" al registrarlos,
  presupuestos/categorías conjuntas, planes de ahorro y deudas conjuntos, Modo Súper marcado
  como compartido al guardarlo. Los datos manuales de los simuladores (tasa 0, modo B, 30%)
  son per-usuario y efímeros: nunca se comparten ni se persisten (regla ya existente).

### Sync y estado de sync en modo pareja ⚠️

- **Datos en pareja requieren conexión:** con otra persona, la información conjunta vive en
  el server. Datos personales sí funcionan offline (local-first): registrar gastos
  personales sin señal es un problema resuelto.
- **El estado de sync NO es un bit:** con 2 miembros un booleano no puede decir desde cuándo
  está viejo ni si hay cambios sin subir. Se maneja **por scope** con dos timestamps:
  - Store local guarda `last_synced_at` por libro (el scope personal no lo necesita: sus
    escrituras son locales y siempre actuales).
  - Server mantiene un campo barato por libro: `last_change_at` (el máximo de los
    `updated_at` de sus registros).
  - **"¿Me faltan datos de pareja?"** = una sola comparación:
    `server.last_change_at > local.last_synced_at` → sí, sin escaneo por registro.
  - **Cola de cambios pendiente** (>0 = cambios propios sin subir).
  - Estados de UI por zona (tri-estado): al día / snapshot con fecha visible / *n* cambios
    pendientes de push. El indicador de datos de pareja no es un check verde: es la fecha
    de la última actualización ("datos de pareja hasta dd/mm/yyyy hh:mm").
- **Banner offline en modo pareja:** visible y tappable; al tap explicar que como hay otra
  persona los datos de pareja necesitan conexión y que lo que se ve corresponde a la
  información obtenida hasta esa fecha. El tono es de apoyo, nunca juzga.
- **Escrituras offline en modo pareja:** se encolan (cola de cambios existente) y se push
  al reconectar; las contribuciones recurrentes se generan determinista e idempotentemente
  al abrir la app, igual que solo.
- **Conflicto al reconectar:** LWW por registro resuelve el registro, pero una pérdida
  silenciosa de un write de dinero es aceptable solo con aviso explícito. Si al push el
  server tiene un registro conjunto con `updated_at` más reciente que la base local, la app
  **avisa** ("tu pareja modificó X después de tu última sincronización — revisa") en vez de
  sobreescribir calladamente. Es un aviso, no un bloqueo: el usuario decide.
- Las escrituras de datos de pareja offline **no** bloquean el flujo personal; cada zona
  muestra su estado de forma independiente.

### Reservado gratis desde el día 1 (para que el sharing sea aditivo, no reescritura)

1. `book_id` (o equivalente) en cada registro del contrato de storage, con scope explícito.
2. `currency` en cada registro del contrato de storage (misma lógica que `book_id`: es una
   columna hoy; retrofitarlo después sería migrar todo). Defecto ₡ (CRC), opcional USD.
3. Redactar reglas ⚠️ sin asumir identidad implícita: "un miembro confirma", "el plan se
   pausa" — el dominio opera sobre datos; no escribir asunciones de identidad en sus textos
   ni en sus firmas (no pasar user-id a las funciones puras, solo datos financieros).
4. Mantener el dominio libre de identidad (ya es así): auth y membership viven en la capa
   de infraestructura/adapters.

## Stack (decidido, no reabrir)

- **Monorepo pnpm workspaces** con dominio TypeScript compartido entre las dos apps:
  ```
  packages/domain/    # reglas puras TS + tests (sin dependencias de UI ni de storage)
  packages/storage/   # contratos + adapters (ver abajo)
  apps/mobile/        # Expo (React Native)
  apps/web/           # Angular
  backend/            # Rust standalone: el backend tonto sobre la semántica del
                      # contrato OnlineAdapter con sqlx (HU-105, sin auth; el
                      # auth JWT opcional de Supabase es HU-106, entregada). Está
                      # fuera de los workspaces pnpm y de los gates de `pnpm -r`
                      # (su verificación es `cargo build`/`cargo test` en la
                      # carpeta). Desde HU-107 (entregada) es el camino online de
                      # las apps en su puerto propio (defecto 3002); el relay
                      # (services/relay/, HU-101) ya jubiló y se eliminó. El motor
                      # se selecciona por config propio del backend vía adapters de
                      # DB en Rust con el código del backend idéntico entre motores
                      # y el adapter dueño de las rarezas (HU-109, entregada dic 28
                      # 2026; hoy el adapter registrado es postgres).
  ```
- El dominio se escribe **una sola vez** y lo consumen ambas apps. Nunca duplicar lógica de negocio por plataforma: es el bug peor posible en una app de dinero.

## Arquitectura de almacenamiento (decidida)

- **Camino online: backend Rust sobre el adapter postgres (decisión C del autor
  dic 26 2026, cerrada en HU-107 dic 28 2026):** el backend Rust `backend/`
  expone la semántica del contrato `OnlineAdapter` por HTTP con su adapter
  `postgres` propio (Rust, sqlx), con **cero lógica de negocio en el servidor**:
  si el servidor calculara, se duplicarían las reglas ⚠️ y aparecería el bug
  "peor posible" (dos implementaciones calculando distinto el mismo dinero).
  Los cálculos son **client-side en ambas apps** — el camino crítico es la
  decisión de compra, que ocurre frecuentemente sin conexión; el servidor no
  puede estar en ese camino. El auth es infraestructura de los adapters, nunca
  del dominio (el diseño es hexagonal: núcleo puro en el centro, puertos =
  contratos de storage, adapters intercambiables). **El camino online de las
  dos apps es el API del backend:** la web (que es solo online y desde un
  navegador no puede abrir una conexión TCP a una DB ni guardar sus
  credenciales) habla con él vía `ServicioDatos` (`BACKEND_URL` del `.env`);
  el backend consume la DB con su driver sqlx y ningún cliente toca la DB. Sin
  JWT el backend opera como `user_id = null` (una sola persona, sin login; el
  auth JWT de Supabase de HU-106 es opcional y solo se requiere para compartir,
  decisión 16 actualizada). El móvil sigue local-first sin cambios:
  SQLite local es el defecto y el API se usa para sync/compartir, no para el
  camino crítico. Mobile es local-first y opta a online por
  `EXPO_PUBLIC_BACKEND_URL` del `.env` (desde HU-108, entregada dic 30 2026,
  que cierra la AC6 de HU-101: sin la URL queda 100% offline sin crashear; con
  la URL el push/pull habla con el API del backend vía el adapter cliente). El
  backend lo corre el autor en su propio hardware (self-hosted); el repo no
  asume dónde ni en qué máquina corre. El relay delgado
  (`services/relay/`, HU-101, decisión C del autor dic 26 2026) fue la medida
  transicional y **jubiló en HU-107: se eliminó outright** (completo, incluido
  el glob `services/*` de `pnpm-workspace.yaml`, y con él `RELAY_URL`); el
  backend espeja ruta por ruta y mensaje por mensaje al relay (AC1: cero
  cambios de protocolo). Su motor se
  selecciona por config propio del backend vía adapters de DB en Rust con el
  código del backend idéntico entre motores y el adapter dueño de las rarezas
  de cada motor (HU-109, entregada dic 28 2026: el motor se selecciona por el
  config propio del backend y el único adapter registrado hoy es postgres). El
  detalle de auth está en "OnlineAdapter: multi-DB + auth" abajo.
- Dos contratos, no uno: `OnlineAdapter` (DBs en la nube) y `LocalStore` (store offline).
- **Móvil (Expo):** híbrido offline-first. Escrituras siempre a SQLite local (expo-sqlite, defecto) → cola de cambios pendiente → push cuando hay conexión; pull al abrir/entrar a primer plano. Con `storage.config.json` sin sección `online` (o sin `EXPO_PUBLIC_BACKEND_URL` en el `.env` de mobile), el móvil funciona 100% offline sin crashear. Con la sección y la URL, el push/pull habla con el API del backend Rust (mismo camino que la web) vía el adapter cliente `@saldo-disponible/storage-adapter-backend` y el ciclo de `src/sync.ts` (generador de ingresos vencidos → push de la cola → pull desde `last_synced_at` → marca solo tras ciclo exitoso; el manejo de sync vive en el adapter cliente, no en el store). Desde HU-108 (entregada dic 30 2026) mobile consume la sección: cierra la AC6 de HU-101.
- **Web (Angular):** solo online, vía el API del backend Rust. Sin store local; sin conexión la app lo comunica (no hay fallback).
- Adapters se agregan en `packages/storage/adapters/<nombre>/`; el nombre se selecciona en `storage.config.json` vía `registry.ts`.
- **Suite de conformidad única** (`conformance-tests.ts`): todo adapter debe pasarla. Mantenerla al día cuando el contrato cambie.
- Conexión a la DB: el backend Rust es dueño de la conexión (su driver sqlx del
  adapter postgres + credenciales en su `.env`). Las apps hablan con el backend vía su
  API HTTP y no tocan la DB. La conexión directa de una app a la DB vía driver queda
  como opción futura documentada con sus caveats (credenciales en el cliente, DB
  alcanzable), no es el defecto — en la web es imposible desde el navegador (ver
  "OnlineAdapter: multi-DB + auth" abajo).
- Conflictos de sync: **last-write-wins por registro** con `updated_at`.
- Backups (móvil): export completo desde SQLite local con schema versionado; el mismo mecanismo sirve para restore. En web el backup es la DB online.
- Aportes automáticos de ahorro y transacciones recurrentes: generación **determinista e idempotente por período** al abrir la app (sin scheduler en background). El push pendiente no debe duplicar generados ya.

### OnlineAdapter: multi-DB + auth (auth desde el inicio del proyecto; adapters de datos, con pedido explícito)

Dos concerns separados, ambos infraestructura (fuera del dominio):

- **Auth / identidad / membership → Supabase** (**opcional**, **no futuro**: se
  implementa desde el inicio del proyecto, por decisión del autor dic 2026): cuentas (dos
  usuarios pre-existentes en el caso de pareja) y el vínculo de la pareja. Supabase
  **no es la definición de online DB**. Es opcional porque la app se puede usar sin
  autenticarse — el caso normal es **una sola persona** (con su DB propia, o con una DB
  online self-hosted con `user_id = NULL` que el sistema asume que es toda suya; sin
  login, ver "La app funciona sin autenticarse" abajo) — y el auth solo se requiere para
  compartir o sincronizar. En el backlog es HU-07 (registro, sesión y cierre con contraseña
  clásica) y HU-08 (uso sin autenticación), en É0 · Sprint 1. **Métodos de auth (decisión del
  autor dic 2026): contraseña clásica como método inicial para todos** (email + contraseña);
  el re-login con biometría se **elimina** por no afectar el alcance de la aplicación. Mejoras
  difieren con pedido explícito: sign-in social Google/Apple → **HU-90 (⏳ futuro)** y passkey
  **solo en web** → **HU-91 (⏳ futuro)**. El passkey en **móvil no se adopta**: en React
  Native exige dev build (no Expo Go) y una librería WebAuthn que supabase-js no ejecuta en
  nativo (`react-native-passkey` requiere desactivar el modo bridgeless en RN 0.88), iOS
  exige cuenta de Apple Developer + archivo AASA hospedado en un dominio HTTPS + entitlement
  `webcredentials` (build vía EAS), Android exige `assetlinks.json` con la huella SHA-256 del
  certificado de firma y device físico, y la API de passkeys de Supabase es experimental
  (opt-in y puede cambiar sin aviso). Caveats del free tier: se pausa tras 7 días de
  inactividad (con uso normal no se duerme: abrir la app genera actividad), backups limitados
  y no pide tarjeta.
  **Almacenamiento de sesión (decisión del autor dic 2026):** la web mantiene el
  `localStorage` por defecto de supabase-js — el flag `HttpOnly` solo lo puede emitir un
  servidor vía `Set-Cookie` y la arquitectura no tiene intermediario servidor (la SPA habla
  directo con Supabase), así que HttpOnly es imposible desde el cliente y **no se difiere a
  una HU futura**: se documenta en `packages/auth/README.md` y queda ahí (el riesgo real,
  XSS que lea el token, está mitigado por el escaping de Angular y cero
  `innerHTML`/`bypassTrustValue`). En mobile la persistencia es el polyfill
  `expo-sqlite/localStorage/install`. El endurecimiento de seguridad real disponible sin
  backend es la CSP de la web → **HU-99 (⏳ futuro)**, registrada al final del backlog con
  su AC de no romper el self-hosting (`connect-src` generado desde el environment, no
  hardcodeado).
- **Conexión de datos → `OnlineAdapter`** (decisión del autor dic 2026): el contrato queda
  como está — es el lenguaje común entre cliente y servidor. La implementación online
  **actual** (desde HU-107, decisión C del autor dic 26 2026) es el **adapter `postgres`**
  del contrato (`packages/storage/adapters/postgres/`, driver `pg`, seam asíncrono `DriverPostgres`,
  subpaths `.`/`/pg`), cuya semántica expone el **backend Rust** por HTTP (pull "desde timestamp",
  push idempotente por registro, LWW con `updated_at`, dinero entero por moneda, `currency` y
  `book_id` por registro, `user_id` nullable). La DB real se aprovisiona **por fuera** del proyecto
  (el autor lo corre en su propio hardware); durante el desarrollo y el E2E se usa **Postgres** por
  facilidad. La flexibilidad multi-DB (`mongo`, `mssql`) queda **diferida como opción futura** (⏳,
  con sus caveats): cada motor que se agregue pasa la misma semántica del contrato y entra como
  adapter con su driver, SQL y tipo de dinero por motor. En el backend Rust la regla es la misma con
  su seam propio (**HU-109**, decisión del autor dic 27 2026): cada motor nuevo entra como **adapter
  de DB en Rust seleccionado por el config propio del backend** (`backend/backend.config.json`, sin
  leer el config raíz — mantiene la decisión D12 de HU-105); el código del backend (superficie HTTP,
  dispatcher y errores) es **idéntico al cambiar de motor** y el adapter vive las rarezas (Money como
  `Long` en Mongo, `BIGINT` en Postgres/MSSQL, driver y credenciales en su `.env`). El relay delgado
  (`services/relay/`, HU-101) fue la medida transicional y **jubiló en HU-107: se eliminó outright**
  (completo, incluido el glob `services/*` de `pnpm-workspace.yaml`, y con él `RELAY_URL`); el
  backend espeja ruta por ruta y mensaje por mensaje al relay (AC1: cero cambios de protocolo). El
  seam de adapter de DB y la selección por config propio del backend ya están
  entregados (HU-109) y el adapter registrado hoy es postgres.
- **El backend es dueño de la conexión**: el driver (sqlx), las credenciales y las rarezas de
  cada motor (p. ej. Mongo guarda el dinero como `Long`/int64, no `double`) viven dentro
  del adapter del backend; las credenciales de la DB nunca salen de él. Las apps solo llaman la
  interfaz HTTP del backend.
- **Quién consume la DB:** el backend Rust, vía su adapter postgres (nunca las apps). La web
  consume el API del backend; el móvil también lo consume desde HU-108 (entregada dic 30
  2026: opt-in por `EXPO_PUBLIC_BACKEND_URL` del `.env`, que cierra la AC6 de HU-101; sin
  la URL queda 100% offline sin crashear). Supabase **no consume adapters**:
  es solo la capa de auth — la sesión se maneja client-side con supabase-js como hoy. Si algún día se
  quiere Supabase como DB de datos (no solo auth), sería un adapter dedicado vía PostgREST — no el
  `postgres` genérico — y es una decisión aparte, no el defecto.
- **La app funciona sin autenticarse:** el defecto es **una sola persona** — no hay
  identidad que verificar para conectar vía adapter, y la app se usa sin login. Esto
  aplica también a **DBs online**: aunque se configure un adapter `online` en
  `storage.config.json`, el usuario puede usar la app sin autenticarse (`user_id = NULL`)
  y el sistema asume que toda la DB online es de esa misma persona. El móvil funciona
  sin login incluso sin sección `online`; la web se usa online sin login. El auth solo
  se requiere para **compartir**: Modo Pareja o sync entre dispositivos vía backend.
  Como el dominio es puro y no conoce identidad, no estar logueado no cambia ningún
  cálculo ni regla ⚠️; solo cambia qué zonas pueden sincronizar.
- **Contrato del adapter — `user_id` opcional:** el identificador de usuario que pasa el
  cliente al adapter es **nullable**. `user_id = null` significa que el usuario decidió
  usar la app **sin autenticarse**: el adapter no lo exige ni lo valida, lo trata como
  el caso normal — **toda la DB (online o personal) es de esa misma persona**. Cuando hay
  auth, el `user_id` viene del JWT de Supabase y el adapter lo usa para acotar registros
  (libros del usuario).
  El dominio nunca ve el `user_id` (regla ya existente): es infraestructura del adapter.
- **Condición que cumple cualquier adapter** (lo que verifica `conformance-tests.ts`):
  1. Dinero entero en minor units por moneda y motor: SQLite `INTEGER`, Postgres `BIGINT`,
     SQL Server `BIGINT`, Mongo `Long`/int64 (₡ = colones enteros, $ = centavos enteros).
  2. `currency` en cada registro (por registro, no por adapter ni por libro).
  3. `book_id` (scope) en cada registro.
  4. `updated_at` por registro para LWW.
  5. Pull "desde timestamp": registros con `updated_at > last_synced_at`.
  6. Push idempotente por registro — sin transacciones multi-registro (resuelve el caveat
     de Mongo standalone, que no tiene transacciones).
  7. Cero lógica de negocio (persistencia pura); el manejo de sync (`last_synced_at` vs
     `last_change_at`, cola de cambios, aviso de conflicto) lo hace el adapter cliente.
     Idem con los rates de cambio: el adapter los cachea con su timestamp, el contrato no
     los calcula.
  8. Pasar la suite de conformidad.
  El adapter postgres implementa la misma semántica: se verifica con integration contra la
  DB real en Docker (24 condiciones online; mismo patrón que la suite de conformidad del
  adapter SQLite); el adapter cliente de cada app (cola de cambios + pull/push contra el
  API) pasa la suite del contrato del lado del cliente.
- **Regla de conexión vigente:** las apps **nunca tocan la DB**; hablan con el API del
  backend Rust (hoy HTTP en localhost; TLS queda pendiente, responsabilidad del autor al
  desplegar). La conexión directa app→DB vía driver queda como opción futura self-hosted
  documentada con sus caveats (credenciales en el cliente, la DB debe ser alcanzable — es
  self-hosted/portfolio, no un SaaS multitenant); en la web es imposible desde el
  navegador, así que el API es el único camino posible y el defecto de las dos apps.
- **Caveat de pareja (documentado, no diseñado aún):** el modo pareja con RLS funciona
  limpio en la ruta **Supabase Postgres** (auth + RLS + datos unificados); con los adapters
  multi-DB self-hosted el membership se maneja aparte. Se confirma al implementar el Modo
  Pareja.
- **Dinero:** `BIGINT` en Postgres/SQL Server y `Long` en Mongo, consistente con la sección
  "Dinero" de arriba.

### Secretos y configuración sensible

- Ningún secreto se commitea: credenciales de Supabase, conexiones de DB de los adapters
  self-hosted (postgres/mongo/mssql) y cualquier dato sensible viven en archivos `.env`.
  El `.gitignore` los ignora en cualquier nivel del monorepo (raíz, apps y
  `packages/storage/adapters/<nombre>/`).
- Cada entorno con secretos lleva su plantilla `.env.example` commiteable: solo nombres de
  variables, sin valores — se sabe qué requiere cada app sin exponer nada.
- `storage.config.json` selecciona el adapter y guarda únicamente configuración no sensible;
  las credenciales las lee el adapter del `.env` (el adapter es dueño de la conexión, regla
  ya establecida).
- Todo adapter que se agregue en `packages/storage/adapters/<nombre>/` hereda esta regla:
  recibe credenciales por config/env, nunca las hardcodea ni las commitea.

## Dinero

- Multi-moneda desde el día 1 (decisión del autor dic 2026): **colones costarricenses (₡)**
  (defecto) y **dólares (USD)** (opcional), por registro. Cada registro lleva su `currency`
  explícita en el contrato de storage.
- Montos siempre **enteros en minor units por moneda**: ₡ = colones enteros sin céntimos,
  $ = centavos enteros (2 decimales). En todo el contrato de storage (INTEGER en SQLite,
  BIGINT en Postgres/SQL Server, Long en Mongo). Ningún adapter introduce decimales por
  accidente.
- El tipo de dinero del dominio es `Money { currency, amount: entero }`; la moneda es parte
  del tipo y ninguna operación mezcla monedas sin una conversión explícita como input.
- **Rates de cambio (₡↔$) son infraestructura de adapters, nunca del dominio:** fetch
  automático de una API pública con cache offline (sin señal se usa el último rate cacheado
  con su timestamp). El dominio recibe el rate como dato cuando necesita convertir; nunca lo
  busca ni lo persiste por sí solo.
- ⚠️ **Fidelidad histórica:** un registro conserva su moneda original y el rate usado al
  registrarse; el recálculo nunca re-convierte datos viejos con el rate de hoy.
- ⚠️ **Las conversiones son solo para agregación/visualización:** el registro original nunca
  se sobrescribe con una versión convertida.
- El rate viejo se muestra con su fecha (mismo patrón que el estado de sync de Modo Pareja:
  estado de datos con fecha visible, no un check verde).
- **Rates (decidido dic 2026):** la fuente es Frankfurter (`api.frankfurter.dev`) con
  `providers=bccr` — gratis, sin API key y con los datos oficiales del BCCR vía endpoint
  de proveedor. (El servicio web gratuito antiguo del BCCR se deshabilitó el 30/06/2026;
  la API oficial SDDE exige registro + token y queda como alternativa documentada, no
  adoptada.) Cadencia: máximo un fetch por día, *lazy* al abrir/entrar a primer plano si
  el rate cacheado es de un día hábil anterior al último publicado; sin scheduler en
  background (mismo patrón que la generación determinista al abrir la app). Si el fetch
  falla se queda el cache. El rate viejo se muestra con su fecha y una advertencia de
  apoyo: "el rate es del dd/mm/yyyy y todavía no se ha sincronizado con el actual"
  (mismo patrón que el banner de sync de Modo Pareja). El fetch se implementa con la
  primera conversión de montos de distintas monedas, no en el Sprint 1.

## Reglas de negocio frecuentes (verificar contra Features.md antes de codificar)

- Datos manuales del usuario (simulador tasa 0, advertencia de límite modo B, regla 30% de deudas) **solo se usan para el cálculo**: nunca se persisten como transacciones ni entran al historial/insights.
- Si el usuario tiene menos de 3 meses de datos reales, la app le pregunta y le indica que el modo manual **no es recomendable**.
- El Modo Emergencia se activa y desactiva **manualmente**; la app nunca lo apaga sola.
- Las deudas con intereses son full manuales: la app no calcula intereses ni genera calendarios de cuotas.

## Convenciones del repo

- Documentación y textos de producto en español.
- **Comandos de verificación del monorepo (orden obligatorio):**
  1. `pnpm -r build` desde la raíz — orden topológico (dominio → storage → adapters
     SQLite y postgres → apps). Va primero porque los tests de conformidad
     del adapter se consumen de `dist/`
     (`@saldo-disponible/storage/conformance-tests`).
  2. `pnpm -r test` (o `pnpm test`) — runner nativo de Node sobre `.ts`, cero deps
     de test: dominio (43), design-tokens (8), storage/registry (12), adapter
     SQLite (42: conformidad + migraciones + CRUDs), adapter postgres (33: driver
     falso), adapter backend (27: driver falso + transporte/lecturas), auth (59) y
     web (2) — **226** en total. `packages/integration-tests` lo salta (no tiene
     script `test`). Si un test de regla ⚠️ o de moneda se rompe, el comando falla
     aquí: no hay forma de mergear con una regla ⚠️ rota sin pasar por este paso.
  3. `pnpm test:coverage` — coverage de web (HU-110): umbral por archivo con piso 12;
     corre fuera del runner rápido y falla si algún archivo baja del piso.
  4. `pnpm check:secretos` (`node scripts/check-secretos.mjs`) — falla (exit 1) si
     algún `.env` está trackeado por git; codifica la regla de "Secretos y
     configuración sensible" (solo `.env.example` se versiona).
  5. Lint de mobile: `npx expo lint` en `apps/mobile` (flat config de ESLint con
     `eslint-config-expo/flat` y deps exactas; HU-92). Sin `--max-warnings 0`: los
     warnings cuentan pero no fallan el gate; los errores sí. El lint no sustituye al
     typecheck (ESLint no chequea tipos).
  6. Typecheck de mobile: `npx tsc --noEmit` en `apps/mobile` (obligatorio antes de
     dar cualquier tarea mobile por terminada, según su AGENTS.md local).
  7. `pnpm test:integration` — suite de integration del cableado app + dominio +
     storage: 10 condiciones sobre el adapter SQLite headless, 29 online sobre el
     adapter postgres y 33 del camino HTTP del adapter cliente TS contra el
     backend real (`backend-http.test.ts`, HU-108) en Docker
     (`packages/integration-tests`, sin navegador; requiere el paso 1 porque los
     imports resuelven de `dist/`; caveat de máquina: el runner de los 3 archivos
     en paralelo falla bajo carga por carreras de port-publish de Docker — la
     evidencia del gate es la ejecución secuencial).
  8. `pnpm test:ui` — E2E de web con Playwright sobre Chromium (8 specs: los dos
     de HU-88 — smoke de Fase 1 y flujo dorado de Fase 2 —, los cinco de HU-104:
     ingresos, correcciones de gastos, cuentas y categorías, validaciones y auth,
     y el de HU-14: tarjetas — alta de crédito y débito con su pool de crédito
     compartido (HU-15), corte 1–28, auto-creación
     de cuenta ligada en débito sin cuentas, edición, borrado, validaciones con
     mensajes de apoyo y multi-moneda ₡/$; desde HU-101 los specs de datos corren
     contra el servidor de datos con una DB real y reset por test, y desde HU-107
     contra el **backend Rust** (`backend/target/debug/backend`, puerto 3002), que el
     `globalSetup` levanta de forma idempotente (con `cargo build` incremental y el
     `POSTGRES_URL` del contenedor `sd-e2e-pg`, puerto 5433) junto al contenedor
     Postgres y el Supabase local; solo el spec de auth requiere el stack local de
     Supabase; requiere el paso 1 y, en máquina nueva, `pnpm exec playwright install
     chromium` y el toolchain Rust (`cargo`) como prerequisitos). Las suites de UI no
     corren dentro de `pnpm -r test`.
  9. `pnpm test:android` — E2E de Android con Maestro (HU-89): el asistente
     `scripts/e2e-android.mjs` gestiona el dev server (reutiliza si el puerto
     8081 ya escucha, si no lo levanta con `npx expo start` y lo detiene solo
     si él lo levantó), monta el puente USB `adb reverse tcp:8081 tcp:8081` y
     corre los flows de `apps/mobile/.maestro/` contra el dev build instalado
     en un emulador Android (o dispositivo). Prerequisitos documentados en
     `apps/mobile/README.md`: Maestro con el script oficial (Java 11+,
     `~/.maestro/bin` en el PATH del shell desde donde se commitea), Android
     SDK + emulador y dev build con `npx expo run:android`. Sin emulador el
     comando falla y con él el commit (AC5 de HU-89).
  10. Coverage del backend desde `backend/`: `cargo llvm-cov --fail-under-file-lines
      62 --ignore-filename-regex 'main\.rs'` (HU-111): corre los tests con cobertura
      y falla si algún archivo baja del piso (requiere la DB de desarrollo
      `sd-backend-dev` levantada, puerto 5434; sustituye un `cargo test` aparte en
      el hook).
- **Gate de pre-commit (HU-89, implementada dic 31 2026 — pendiente del commit del
  autor):** el hook `pre-commit` con **lefthook@2.3.3** (devDep exacta en la raíz del
  `package.json`, única) ya landed: `lefthook.yml` corre la cadena secuencial de los 10
  pasos de arriba (`parallel: false`) en cada commit del autor, **incluido el E2E de
  Android** y los dos coverage (HU-110 web en el paso 3, HU-111 backend al final). El
  hook se auto-instala con `pnpm install` (`allowBuilds: lefthook: true` en
  `pnpm-workspace.yaml`; fallback one-time por máquina: `pnpm exec lefthook install`).
  El tiempo extra por commit está aceptado y documentado; la única salida para casos
  urgentes es el escape hatch de git `git commit --no-verify`. Prerequisitos de los
  pasos pesados: emulador Android + dev build para el paso 9 (sin ellos el commit
  falla, AC5 — prerequisitos completos en `apps/mobile/README.md`) y la DB de
  desarrollo `sd-backend-dev` levantada para el paso 10. `pnpm -r test` sigue siendo
  el runner de tests rápidos y **nunca** corre pruebas de UI; las suites de UI e
  integration tienen sus comandos propios (`pnpm test:integration`, `pnpm test:ui`,
  `pnpm test:android`) y viven en el gate. El hook corre en la máquina del autor (la
  IA nunca commitea) y el flujo de commits existente no se toca. El lint de mobile ya
  vive en su comando propio (`npx expo lint`) desde HU-92: el hook lo encadena sin
  tocar su config.
- **Los commits los crea el autor y solo el autor, siempre:** la IA nunca ejecuta
  `git add`, `git commit` ni `git push`, ni siquiera si se lo piden — al terminar
  una HU se entrega un reporte (título corto con la convención
  `ADD/UPDATE/DELETE/CREATE + objetivo` + resumen + comando listo para pegar) y
  el autor lo ejecuta cuando quiera (ver skill `.opencode/skills/cierre-hu/`).