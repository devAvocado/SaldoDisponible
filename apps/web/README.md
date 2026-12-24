# web

App Angular. Solo online: sin store local; sin conexión la app lo comunica (no
hay fallback).

## Qué contiene

- `src/app/app.ts` + `src/app/app.html` — componente raíz; muestra
  `saludoDesdeDominio()` de `@saldo-disponible/domain` (verificación HU-01 de
  consumo del dominio compartido) y la UI mínima de auth (HU-07): formulario de
  registro/login con mensajes de apoyo, vista de sesión activa con cierre de
  sesión, y el saludo del dominio siempre visible (una sola persona funciona
  sin cuenta, HU-08).
- `src/app/cuentas.ts` + `src/app/cuentas.html` + `src/app/cuentas.css` — cuentas
  con saldo inicial (HU-09): lista con saldo por cuenta, totales por moneda vía
  `saldosPorMoneda`, formulario crear/editar/eliminar con selector de moneda
  ₡/$ y la estimación anual como texto de apoyo (tasa ⚠️ solo informativa, nunca
  se suma al saldo ni se guarda como registro). El estado vive en signals en
  memoria y es **transicional hasta HU-101** (el adapter `postgres` de
  `OnlineAdapter` le da persistencia vía `storage.config.json`).
- `src/app/estado-memoria.ts` — el estado compartido en memoria de la app
  (signals de cuentas, ingresos, gastos y del catálogo de categorías/
  subcategorías, generador de ids `nuevaId(prefijo)`, `agregarIngresos` con
  dedupe por id — que también sirve de upsert para editar un ingreso
  existente —, `eliminarIngreso(id)`, `agregarGastos` con dedupe por id y
  `eliminarGasto(id)`, y los helpers del catálogo `guardarCategoria`,
  `eliminarCategoria`, `guardarSubcategoria` y `eliminarSubcategoria` — el
  guardar es upsert por id y el eliminar no toca el historial de gastos, que
  conserva sus etiquetas de texto libre; al cargar el módulo corre
  `sembrarCatalogoDefault()` con los nombres de `CATEGORIAS_DEFAULT` del
  dominio): es lo que hoy hace de "persistencia" transicional de web; cuando
  llegue HU-101 se sustituye por el adapter `postgres` del `OnlineAdapter`. El
  sembrado y todo el estado se reinician en cada recarga de la página.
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
  pasivo de corrección de datos reales antes de guardar. El estado también es
  **transicional hasta HU-101**; la edición de cualquier ingreso (sin restricción
  de instancias de serie, que solo aplica en mobile) es la divergencia
  transicional documentada de HU-11.
- `src/app/gastos.ts` + `src/app/gastos.html` + `src/app/gastos.css` — gastos con
  comercio (HU-12, con edición y eliminación de HU-13, cableado como
  `<app-gastos />` en `app.html`): lista con fecha, cuenta, categoría y
  comercio, totales por moneda vía `totalDeGastosPorMoneda`, botones
  Editar/Eliminar por gasto (la eliminación es en dos pasos: primer tap marca
  "¿Seguro?", segundo tap elimina; si el gasto eliminado está en edición se
  limpia el formulario), formulario de alta y edición (cuenta que paga el
  gasto, monto, categoría obligatoria con picker del catálogo de
  `estado-memoria` —sembrado de `CATEGORIAS_DEFAULT`— y subcategoría opcional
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
  espejan localmente como en `ingresos.ts`. El estado es **transicional hasta
  HU-101** (signals en memoria, se pierden al recargar la página); la
  persistencia real llega con el adapter `postgres`.
- `src/app/categorias.ts` + `src/app/categorias.html` + `src/app/categorias.css`
  — gestión del catálogo de categorías y subcategorías (HU-13): lista de
  categorías con sus subcategorías, alta/edición/eliminación de ambas (el
  guardar es upsert por id con `actualizadoEn` nuevo; renombrar es el mismo id
  con nombre nuevo), la eliminación de una categoría arrastra sus
  subcategorías en la UI y nunca toca el historial de gastos (los gastos
  conservan sus etiquetas de texto libre, sin FK), y los mensajes de error son
  de apoyo al tono de mobile. El estado es **transicional hasta HU-101**.
- `src/app/servicio-auth.ts` — servicio Angular que instancia el servicio de
  auth (`@saldo-disponible/auth`) con las credenciales del environment; sin
  credenciales queda `null` y la app funciona sin cuenta.
- `src/environments/environment.ts` — **generado**, gitignoreado:
  `scripts/generar-env.mjs` lo crea desde el `.env` local en cada
  `prestart`/`prebuild`/`pretest`; nunca se commitea.
- `src/styles.css` — importa las CSS variables de la línea gráfica
  (`@saldo-disponible/design-tokens/css/variables.css`) y fija el fondo/texto/fuente
  base del documento; el dark mode conmuta por `prefers-color-scheme` sin lógica de
  la app (HU-96).
- `.env.example` — nombres de las variables de Supabase (URL + anon key); el
  `.env` real está gitignoreado y nunca se commitea.
- `playwright.config.ts` + `e2e/` — E2E con Playwright sobre Chromium real: dos
  specs de smoke de HU-88 (`smoke.spec.ts`, `flujo-dorado.spec.ts`) más las cinco
  de cobertura de É1 de HU-104 (`ingresos.spec.ts`, `gastos-correcciones.spec.ts`,
  `cuentas-categorias.spec.ts`, `validaciones.spec.ts` y `auth.spec.ts`): 23
  tests en total. El flujo dorado verifica cuenta + gasto con comercio → historial
  y la sección "Por comercio"; los de É1 verifican el historial de ingresos con
  fechas y totales, la edición/eliminación de gastos con comercio y su drill-down,
  las cuentas con su estimación anual de apoyo, el catálogo de categorías y los
  mensajes de validación de cada formulario. Las specs de É1 son UI-only: las
  cuentas de web son en memoria hasta HU-101, así que la verificación del saldo
  queda para la futura HU-102 y los specs se remueñan cuando el adapter `postgres`
  dé persistencia. `auth.spec.ts` requiere el stack local de Supabase
  (`global-setup.mjs` lo levanta con `supabase start`, idempotente) y se salta con
  un motivo explícito si la app carga sin credenciales (HU-08). Los selectores se
  acotan a `app-cuentas`/`app-gastos` y a los `data-testid` mínimos de los
  templates porque el `.env` con credenciales de Supabase renderiza un segundo
  «Crear cuenta» del auth. El estado es en memoria y se reinicia en cada recarga,
  así que ningún spec depende de persistencia entre recargas. Vive en la raíz de
  la app, fuera de `src/`: los tsconfigs de Angular solo enganchan `src/**/*.ts`
  y el scope de Vitest, así que no afecta `ng build` ni `ng test`. El `webServer`
  levanta `pnpm start` en el puerto 4200 y reutiliza uno ya existente.
- El resto del scaffold Angular estándar (`src/`, `public/`, configs de
  TypeScript y Angular).

## Decisiones y reglas

- El backend es tonto: auth + persistencia + relay de sync. Cero lógica de
  negocio en el servidor; los cálculos son client-side en ambas apps.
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
- Las cuentas de web (HU-09) son transicionales: el estado vive en memoria y se
  pierde al recargar la página. La persistencia real llega con HU-101 (adapter
  `postgres` + conexión vía `storage.config.json`); hasta entonces no hay store
  local en web (es solo online por diseño). Los ingresos de web (HU-10) heredan
  el mismo caveat transicional. La tasa de interés es ⚠️ solo informativa en las
  dos apps: la estimación es texto de apoyo, nunca se suma al saldo/presupuesto
  ni se persiste como registro.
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

## Qué NO va aquí

- Lógica de negocio: vive en `packages/domain` y se importa.
- Store local/offline: web es solo online por diseño; el `LocalStore` aplica al
  móvil.
