# web

App Angular. Solo online: sin store local; sin conexión la app lo comunica (no
hay fallback).

## Qué contiene

- `src/app/app.ts` + `src/app/app.html` — componente raíz; muestra
  `saludoDesdeDominio()` de `@saldo-disponible/domain` (verificación HU-01 de
  consumo del dominio compartido) y la UI mínima de auth (HU-07): formulario de
  registro/login con mensajes de apoyo, vista de sesión activa con cierre de
  sesión, y el saludo del dominio siempre visible (una sola persona funciona
  sin cuenta, HU-08). Cablea los componentes de datos y arranca su carga con
  `ServicioDatos.iniciar()`.
- `src/app/cuentas.ts` + `src/app/cuentas.html` + `src/app/cuentas.css` — cuentas
  con saldo inicial (HU-09): lista con saldo por cuenta, totales por moneda vía
  `saldosPorMoneda`, formulario crear/editar/eliminar con selector de moneda
  ₡/$ y la estimación anual como texto de apoyo (tasa ⚠️ solo informativa, nunca
  se suma al saldo ni se guarda como registro). El estado se persiste desde
  HU-101 vía el servicio de datos contra el backend (ver el bullet de
  `servicio-datos.ts` abajo).
- `src/app/servicio-datos.ts` — el servicio Angular de datos de la app (HU-101,
  sustituye al `estado-memoria.ts` eliminado): señales de cuentas, ingresos,
  gastos, tarjetas, pools de crédito (HU-15) y del catálogo de
  categorías/subcategorías, más el estado de
  conexión (`sinBackend` cuando el `.env` no lleva `BACKEND_URL` y `avisoCarga`
  con el texto de sin conexión si la carga falla). Persiste vía el API del
  backend Rust (`backend/`): cada escritura es un `fetch` al endpoint de su
  familia y el estado se recarga después; las escrituras devuelven
  `ResultadoEscritura` (exitoso, o error con mensaje de apoyo). Al iniciar
  (`iniciar()`) siembra el catálogo con `CATEGORIAS_DEFAULT` solo si cero
  categorías y genera determinista las instancias nuevas de las series
  recurrentes (ids deterministas que dedupean contra lo ya persistido); la
  etiqueta de las instancias se deriva con `etiquetaDeInstancia` y no se
  persiste. El `backendUrl` lo emite `scripts/generar-env.mjs` desde el `.env`
  local.
- `src/app/ingresos.ts` + `src/app/ingresos.html` + `src/app/ingresos.css` —
  ingresos puntuales y recurrentes (HU-10, con edición y eliminación de HU-11):
  lista con fecha, cuenta destino y totales por moneda vía
  `totalDeIngresosPorMoneda`; botones Editar/Eliminar por ingreso y etiquetas
  "recurrente <frecuencia>" de las instancias generadas con `instanciasVencidas`
  del dominio al guardar una serie (ids deterministas `${serieId}#${indice}`
  dedupean la regeneración); formulario con monto, cuenta destino (la moneda del
  ingreso es la de su cuenta, cero conversión implícita), fecha nativa `<input
  type="date">` y selector puntual/recurrente con frecuencia
  semanal/quincenal/mensual. En modo edición el selector puntual/recurrente se
  oculta y el guardado es un upsert con el mismo id conservando la etiqueta
  original; si el monto modificado difiere del original se muestra un banner
  pasivo de corrección de datos reales antes de guardar. El estado se persiste
  desde HU-101 vía el servicio de datos contra el backend; la edición de
  cualquier ingreso (sin restricción de instancias de serie, que solo aplica en
  mobile) es la divergencia documentada de HU-11 en el backlog.
- `src/app/gastos.ts` + `src/app/gastos.html` + `src/app/gastos.css` — gastos con
  comercio (HU-12, con edición y eliminación de HU-13, cableado como
  `<app-gastos />` en `app.html`): lista con fecha, cuenta, categoría y
  comercio, totales por moneda vía `totalDeGastosPorMoneda`, botones
  Editar/Eliminar por gasto (la eliminación es en dos pasos: primer tap marca
  "¿Seguro?", segundo tap elimina; si el gasto eliminado está en edición se
  limpia el formulario), formulario de alta y edición (cuenta que paga el
  gasto, monto, categoría obligatoria con picker del catálogo del servicio de
  datos —sembrado de `CATEGORIAS_DEFAULT` al iniciar— y subcategoría opcional
  con picker de las subcategorías de la categoría seleccionada; una
  subcategoría guardada fuera del catálogo se conserva y se puede limpiar con
  un botón; detalle/comercio opcionales y fecha nativa `<input type="date">`) y
  el drill-down por comercio como signals del componente (`comercioSel` y
  `verTodoComercio`, sin router): compras del mes actual en UTC con un toggle
  "Ver todas las compras". En modo edición el guardado es un upsert con el
  mismo id conservando los datos; si el monto modificado difiere del original
  se muestra un banner pasivo de corrección de datos reales antes de guardar
  (editar categoría o comercio no lo dispara). Los helpers de presentación
  (`formatearDinero`, `parsearMonto`, `formatearFecha`, `fechaDelInput`) se
  espejan localmente como en `ingresos.ts`. El estado se persiste desde HU-101
  vía el servicio de datos contra el backend.
- `src/app/categorias.ts` + `src/app/categorias.html` + `src/app/categorias.css`
  — gestión del catálogo de categorías y subcategorías (HU-13): lista de
  categorías con sus subcategorías, alta/edición/eliminación de ambas (el
  guardar es upsert por id con `actualizadoEn` nuevo; renombrar es el mismo id
  con nombre nuevo), la eliminación de una categoría arrastra sus
  subcategorías en la UI y nunca toca el historial de gastos (los gastos
  conservan sus etiquetas de texto libre, sin FK), y los mensajes de error son
  de apoyo al tono de mobile. El estado se persiste desde HU-101 vía el
  servicio de datos contra el backend.
- `src/app/tarjetas.ts` + `src/app/tarjetas.html` + `src/app/tarjetas.css` —
  tarjetas de crédito y débito (HU-14, con los pools de crédito de HU-15,
  cableado como `<app-tarjetas />` en
  `app.html`): lista con etiqueta por tipo y día de corte, formulario alta/edición
  con selector crédito/débito y moneda ₡/$, día de corte entero 1–28 con defecto
  15 y su texto de apoyo (febrero no siempre tiene más de 28 días). El límite
  de crédito vive en el **pool** (entidad con nombre, moneda y límite propios,
  HU-15): el formulario pide el nombre del pool y su límite; si existe un pool
  con el mismo nombre (trim) y moneda se reutiliza su `poolId` (varias tarjetas
  comparten línea), al editar se conserva el pool propio de la tarjeta y el
  límite se muestra como «límite del pool» con el nombre del pool en la fila
  (fallback «pool eliminado»); la validación `validarLigaduraTarjetaPool` del
  dominio corre antes de guardar y la app valida moneda tarjeta↔pool (mismo
  mensaje de apoyo que el dominio). Días de gracia solo para crédito y débito
  siempre ligado a una cuenta — si
  no hay cuentas el formulario pregunta el nombre y auto-crea la cuenta con
  saldo inicial 0 (mismo patrón que mobile); débito rechaza pool y gracia;
  validaciones con mensajes de apoyo,
  edición como upsert conservando el id y borrado que limpia el formulario solo
  si el resultado es exitoso. El estado se persiste desde HU-101 vía el servicio
  de datos contra el backend.
- `src/app/servicio-auth.ts` — servicio Angular que instancia el servicio de
  auth (`@saldo-disponible/auth`) con las credenciales del environment; sin
  credenciales queda `null` y la app funciona sin cuenta.
- `src/environments/environment.ts` — **generado**, gitignoreado:
  `scripts/generar-env.mjs` lo crea desde el `.env` local en cada
  `prestart`/`prebuild`/`pretest` y emite también `backendUrl` (para el
  backend); nunca se commitea.
- `src/styles.css` — importa las CSS variables de la línea gráfica
  (`@saldo-disponible/design-tokens/css/variables.css`) y fija el fondo/texto/fuente
  base del documento; el dark mode conmuta por `prefers-color-scheme` sin lógica de
  la app (HU-96).
- `.env.example` — nombres de las variables de Supabase (URL + anon key) y del
  backend (`BACKEND_URL`); el `.env` real está gitignoreado y nunca se commitea.
- `playwright.config.ts` + `e2e/` — E2E con Playwright sobre Chromium real: dos
  specs de HU-88 (`smoke.spec.ts`, `flujo-dorado.spec.ts`), las cinco de
  cobertura de É1 de HU-104 (`ingresos.spec.ts`, `gastos-correcciones.spec.ts`,
  `cuentas-categorias.spec.ts`, `validaciones.spec.ts` y `auth.spec.ts`) y el de
  HU-14 (`tarjetas.spec.ts`): 8 specs y 31 condiciones en total. El flujo dorado
  verifica cuenta + gasto con comercio → historial y la sección "Por comercio";
  los de É1 verifican el historial de ingresos con fechas y totales, la
  edición/eliminación de gastos con comercio y su drill-down, las cuentas con su
  estimación anual de apoyo, el catálogo de categorías y los mensajes de
  validación de cada formulario; el de tarjetas verifica alta de crédito y
  débito, corte 1–28, pool compartido entre dos tarjetas de crédito con el mismo
  nombre y moneda (HU-15), auto-creación de cuenta ligada en débito sin cuentas,
  edición, borrado, validaciones con mensajes de apoyo y multi-moneda ₡/$.
  Desde HU-101 los specs de datos corren con una DB real y reset por test: el
  `globalSetup` (`e2e/global-setup.mjs`) levanta de forma idempotente el stack
  local de Supabase, un contenedor Postgres (`sd-e2e-pg`, puerto 5433, DB fresh
  por corrida) y el backend Rust (build incremental con `cargo`, puerto 3002,
  readiness por `GET /ultimo-cambio`), y cada test de datos TRUNCATEa las 7
  tablas (las 6 de datos + `pools` desde el esquema v2 de HU-15) vía
  `resetearBaseDeDatos()` de `e2e/aislamiento.ts` (`workers: 1`). La
  verificación del saldo contra la persistencia es la futura HU-102. Solo
  `auth.spec.ts` requiere Supabase y se salta con un motivo explícito si la app
  carga sin credenciales (HU-08). Los selectores se acotan a
  `app-cuentas`/`app-gastos`/`app-tarjetas` y a los `data-testid` mínimos de los
  templates porque el `.env` con credenciales de Supabase renderiza un segundo
  «Crear cuenta» del auth. El mapa de cobertura vive en `e2e/README.md`. Vive en
  la raíz de la app, fuera de `src/`: los tsconfigs de Angular solo enganchan
  `src/**/*.ts` y el scope de Vitest, así que no afecta `ng build` ni `ng test`.
  El `webServer` levanta `pnpm start` en el puerto 4200 y reutiliza uno ya
  existente.
- El resto del scaffold Angular estándar (`src/`, `public/`, configs de
  TypeScript y Angular).

## Decisiones y reglas

- El camino online actual de la web es el API del backend Rust (`backend/`,
  crate standalone) sobre el adapter `postgres`, con cero lógica de negocio en el
  servidor: los cálculos son client-side en las apps. La web habla con el API y
  ningún cliente toca la DB (desde un navegador no se puede usar un driver de
  DB). El backend lo corre el autor en su propio hardware (self-hosted); el
  relay de sync se jubiló en HU-107 y la web ya cortó al backend.
- En web el backup es la DB online (no hay export local como en mobile).
- El auth solo se requiere para compartir (Modo Pareja o sync entre
  dispositivos); el uso de una sola persona funciona sin autenticarse.
- Auth (HU-07) es infraestructura, fuera del hexágono: el dominio nunca ve el
  `user_id` ni el estado de sesión. La app es solo online y auth-js usa el
  almacenamiento del navegador para persistir la sesión entre recargas.
- El refresco automático de tokens corre mientras la página está abierta
  (`iniciarRefrescoAutomatico()` al crear el componente).
- Los errores de auth son de apoyo y nunca exponen detalles internos:
  `@saldo-disponible/auth` los mapea a `MensajeApoyo` (título + detalle opcional;
  la UI muestra el detalle solo cuando existe).
- Caveat del plan gratuito de Supabase: el proyecto se pausa tras 7 días de
  inactividad; el servicio lo muestra con un mensaje de apoyo y se despierta
  solo al siguiente intento.
- Para probar en desarrollo el proyecto Supabase debe tener "Confirm email"
  desactivado; el código igualmente maneja el estado `pendienteConfirmacion`
  (solo aparece en el resultado de registrar/iniciar sesión).
- Desde HU-101 la web persiste vía `ServicioDatos` contra el API online y desde
  HU-107 ese API es el backend Rust (el relay se jubiló); sigue sin store local
  por diseño (es solo online). La verificación del saldo
  contra la persistencia en la UI es la futura HU-102. La divergencia de HU-103
  (la web borra cuentas sin confirmación, mobile usa `Alert.alert`) persiste y
  está vigente. La tasa de interés es ⚠️ solo informativa en las dos apps: la
  estimación es texto de apoyo, nunca se suma al saldo/presupuesto ni se
  persiste como registro.
- La estimación anual del formulario de cuentas (`estimacionFormulario()`) es un
  método, no un `computed`: lee propiedades de formulario plain (textoSaldo,
  textoTasa, moneda), así que un `computed` sin dependencias de signal se evaluaría
  una sola vez con los campos vacíos y nunca se invalidaría — el aviso jamás se
  renderizaría. El template lo reevalúa en cada change detection, el mismo patrón
  que `montoModificado()` de `gastos.ts`. La fórmula es la del dominio
  (`estimacionAnual`), sin duplicación.

## Contrato / interfaz pública

- Consume el dominio con `@saldo-disponible/domain`, el auth con
  `@saldo-disponible/auth` y la línea gráfica con `@saldo-disponible/design-tokens`
  (todos workspace `workspace:*`). Los estilos usan solo las variables `--sd-*` del
  paquete: cero hex hardcoded en la UI.
- Build: `ng build` en esta carpeta, o `pnpm -r build` desde la raíz del repo
  (el `prebuild` genera el environment desde el `.env`).
- Tests: `ng test` (builder de Angular con Vitest sobre jsdom) para las
  condiciones de presentación y el smoke del dominio. El E2E de UI tiene su
  comando propio: `pnpm test:ui` (raíz, alias de `pnpm --filter web test:e2e`) —
  Playwright sobre Chromium; prerequisito único en máquina nueva
  `pnpm exec playwright install chromium`. No corre dentro de `pnpm -r test`:
  las suites de UI viven en el gate del pre-commit (HU-88/HU-89 de É1).
- Cobertura unitaria (HU-110): `pnpm test:coverage` (raíz, alias de `pnpm
  --filter web test:coverage`; en esta carpeta `ng test --configuration=coverage`)
  con `@vitest/coverage-v8` (devDep exacta 5.1.2, misma serie que el `vitest`)
  cableada vía el bloque `configurations.coverage` del target `test` de
  `angular.json` — no toca el `ng test` normal ni el runner rápido. Umbral
  vigente: **12% de líneas por archivo** (`coverageThresholds: { perFile: true,
  lines: 12 }`); el builder sale con exit ≠ 0 si algún archivo queda bajo el
  umbral (verificado por mutación con evidencia rojo/verde). El `coverageInclude`
  es una lista explícita que crece cuando se escriban tests: hoy
  `src/app/app.ts` (50% líneas), `src/app/servicio-auth.ts` (100%) y
  `src/app/servicio-datos.ts` (12.42%), medidos en dic 2026 con la config
  definitiva; el piso es el mínimo de los tres redondeado hacia abajo (absorbe
  ruido del provider). Regla del ratchet: el umbral solo se sube cuando suban
  los tests, nunca al revés. No corre dentro de `pnpm -r test` ni entra al gate
  del pre-commit hasta HU-89.

## Qué NO va aquí

- Lógica de negocio: vive en `packages/domain` y se importa.
- Store local/offline: web es solo online por diseño; el `LocalStore` aplica al
  móvil.