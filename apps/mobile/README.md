# mobile

App Expo (React Native). Híbrida offline-first: las escrituras van siempre a
SQLite local y, con señal, se sincronizan con el API del backend Rust (push de
la cola de cambios / pull desde `last_synced_at` al abrir/entrar a primer
plano). El camino online es **opt-in** (HU-108, cerrada dic 30 2026): el config
raíz del repo lleva una sección `online` (`online.adapter: "backend"`), pero
mobile solo resuelve el adapter del backend si el `.env` tiene
`EXPO_PUBLIC_BACKEND_URL`; sin la URL, mobile queda 100% offline (la sección se
ignora, sin crashear). El camino online de las dos apps es el backend Rust (la
web lo habla desde HU-107); el relay delgado (`services/relay/`) ya jubiló y se
eliminó outright (HU-107). El sync es de una sola persona entre sus dispositivos;
el Modo Pareja (UI por zonas, avisos de conflicto) es futuro (HU-76+).

## Qué contiene

- `src/app/` — rutas de **expo-router** (la navegación de toda la app):
  `_layout.tsx` (Stack con las pantallas, restauración de sesión y el ciclo de
  sync al entrar a primer plano — HU-108 — y `userInterfaceStyle: "automatic"`),
  `index.tsx` (lista de
  cuentas con totales por moneda del dominio y estimación anual como texto de
  apoyo, ⚠️ informativa; cada tarjeta es tappable y abre la edición de su cuenta
  con `/cuenta?id=…` — HU-103; al entrar a primer plano corre el generador de
  ingresos vencidos y tiene botones a las pantallas de ingresos, gastos y
  categorías), `cuenta.tsx`
  (alta/edición/eliminación con selector de moneda ₡/$ y campos opcionales de
  tasa y monto mínimo; la eliminación pide confirmación con el mini-diálogo
  `Alert.alert` de React Native, mismo patrón que los gastos — sin deps nuevas y
  compatible con Expo Go — y avisa que el historial de movimientos ligados queda
  intacto), `ingresos.tsx` (lista de ingresos con totales por
  moneda del dominio, sección "Series recurrentes" con editar/eliminar y
  botones de editar/eliminar por ingreso — el de eliminar se oculta en las
  instancias de una serie, que solo se editan; etiquetas "recurrente
  <frecuencia>" de las instancias generadas) y `ingreso.tsx` (alta y edición
  de ingresos — edición con el parámetro `id`: monto, cuenta destino, fecha
  con `@react-native-community/datetimepicker` y selector puntual/recurrente
  con frecuencia semanal/quincenal/mensual, oculto al editar; al editar una
  serie se ajusta solo la frecuencia y el monto, y si el monto parseado
  difiere del original se muestra un banner pasivo de corrección de datos
  reales antes de guardar; al guardar una serie corre el generador),
  `gastos.tsx` (lista de gastos con totales por moneda del dominio, cada gasto
  con fecha, cuenta, categoría y comercio, y una sección "Por comercio" que
  agrupa los comercios con compras y lleva un botón a la pantalla de comercio;
  botones Editar/Eliminar por gasto — la eliminación confirma con el
  mini-diálogo `Alert.alert` de React Native, sin deps nuevas y compatible con
  Expo Go; botón "Nuevo gasto"), `gasto.tsx` (alta y edición de gasto — edición
  con el parámetro `id`: el guardado es un upsert con el mismo id y un
  `actualizadoEn` nuevo; cuenta que paga el gasto, monto, categoría obligatoria
  del catálogo con picker de botones y subcategoría opcional con picker de las
  subcategorías de la categoría seleccionada — una subcategoría guardada fuera
  del catálogo se muestra como botón propio y se puede limpiar; detalle/comercio
  opcionales de texto libre; fecha con
  `@react-native-community/datetimepicker` en modo `date`, hoy por defecto. Al
  editar se muestra un banner pasivo de corrección de datos reales solo si el
  monto difiere del original — editar categoría o comercio no lo dispara),
  `categorias.tsx` (gestión del catálogo de categorías y subcategorías, HU-13:
  alta/edición/eliminación de categorías con el picker de subcategorías de cada
  una y de subcategorías sueltas; eliminar una categoría arrastra sus
  subcategorías en la UI y nunca toca el historial de gastos — los gastos
  conservan sus etiquetas de texto libre; el sembrado del catálogo por defecto
  corre al abrir la pantalla con foco) y `semillas.ts`
  (`sembrarCatalogoDefault(store, libroId)`: idempotente, solo si el catálogo
  del libro está vacío, con los nombres de `CATEGORIAS_DEFAULT` del dominio) y
  `comercio.tsx` (drill-down por comercio: compras del mes actual en UTC con un
  toggle "Ver todas las compras" como estado local del componente) y
  `auth.tsx` (la UI mínima de auth de HU-07: registro/login,
  mensajes de apoyo, estado de cuenta pendiente y cierre de sesión; el uso sin
  cuenta sigue funcionando, HU-08). El entry es `expo-router/entry`; `App.tsx`
  y `index.tsx` raíz del scaffold fueron eliminados.
- `src/ui/` — primitivas de diseño propias (HU-96): `Pantalla`, `Titulo`, `Texto`,
  `Aviso`, `Formulario`, `CampoTexto` y `Boton` (primario/secundario) estilizadas desde
  los tokens de `@saldo-disponible/design-tokens`, sin kit externo de componentes.
  `Pantalla` es un `ScrollView` con `keyboardShouldPersistTaps="handled"`: todas las
  pantallas scrollean (el formulario de gasto desborda en pantallas físicas pequeñas y
  sin scroll sus campos de abajo no son alcanzables) y con el teclado abierto los
  botones sí reciben el tap en vez de ser absorbidos por el scroll.
  `tema.ts` (`useTema()`, nombre de hook para la regla de lint de React) resuelve
  el tema con `useColorScheme()` de `react-native`:
  la app sigue el tema del sistema (`userInterfaceStyle: "automatic"` en `app.json`) y
  dark mode desde el día 1. Cero hex hardcoded en la UI: el único valor de texto sobre
  relleno de marca (`TEXTO_SOBRE_MARCA`) también es un token del paquete.
- `src/auth.ts` — instancia el servicio de auth (`@saldo-disponible/auth`) con las
  credenciales del `.env`; sin credenciales exporta `null` y la app funciona sin
  cuenta. Importa el polyfill `expo-sqlite/localStorage/install` que persiste la
  sesión en SQLite.
- `types/globales.d.ts` — declaración de `process.env` y del módulo del polyfill
  (su exports map no trae tipos).
- `.env.example` — nombres de las variables de Supabase (URL + anon key) y de
  `EXPO_PUBLIC_BACKEND_URL`; el `.env` real está gitignoreado y nunca se
  commitea.
- `src/storage.ts` — wiring del storage del móvil: lee el `storage.config.json`
  raíz del repo (Metro lo empaca vía `watchFolders` de `metro.config.js`) y
  resuelve los adapters vía el registry del dominio. El local es siempre
  `crearSqliteLocalStore` del subpath `/expo` del adapter SQLite (libro fijo
  `personal`, ids nuevos generados con `nuevaId()`). El online es **opt-in**
  (HU-108): la fábrica `crearBackendAdapter` de
  `@saldo-disponible/storage-adapter-backend` se registra solo si el `.env`
  tiene `EXPO_PUBLIC_BACKEND_URL` — sin la URL, `resolverAdapters` resuelve solo
  `local` y mobile queda 100% offline (AC1 de HU-101 y de HU-108, sin crashear).
  La fábrica recibe `urlBase` y `obtenerToken` del servicio de auth (sin sesión
  el token es `null` y el backend opera como `user_id = null`, el caso normal de
  una sola persona).
- `src/sync.ts` — ciclo de sync con el backend (HU-108): fire-and-forget desde
  el listener de AppState en `_layout.tsx`, sin bloquear ninguna escritura
  personal (regla ⚠️ §11.5). Guard `cicloEnCurso` contra solapamientos y
  no-op puro si no hay adapter online (sin `EXPO_PUBLIC_BACKEND_URL`). Orden del
  ciclo: generador de ingresos vencidos → push de la cola derivada del store
  (`obtenerCambiosDesde` contra la marca del libro) → `ultimoCambioEn` del
  servidor (valor autoritativo de la marca, §11.5) → pull desde la marca y
  guardado LWW registro por registro → la marca se actualiza **solo tras el
  ciclo exitoso**. La marca `last_synced_at` por libro vive en la clave
  `sd:lastSyncedAt:<libroId>` del `localStorage` del polyfill
  `expo-sqlite/localStorage/install`: sin tocar el store ni el contrato
  (condición 7 de conformidad, el manejo de sync es del lado del cliente). Los
  fallos se muestran con `Alert.alert` con el mensaje del adapter cliente
  (texto de apoyo por familia) y se reintentan en el siguiente primer plano.
- `src/dinero.ts` — `formatearDinero(monto)` (presentación de `Money` en ₡/$ sin
  lógica de negocio) y `parsearMonto(texto, moneda)` (texto del usuario a entero
  de minor units: colones enteros, dólares en centavos; rechazo de decimales en
  ₡).
- `src/fechas.ts` — `formatearFecha(ms)`: presentación de fechas del dominio con
  getters UTC (las fechas se normalizan a medianoche UTC en el dominio). El
  formulario mantiene un `Date` local y se lo pasa a los constructores del
  dominio (que usan getters locales).
- `src/generador.ts` — el generador de ingresos vencidos (HU-10):
  `generarIngresosVencidos(store, libroId, fechaHoy)` lee las series del
  `LocalStore`, calcula las instancias con `instanciasVencidas` del dominio y
  las guarda como `Registro` normales con id determinista `${serieId}#${indice}`
  y `actualizadoEn = fecha` de la instancia (la regeneración es un no-op de
  LWW; una edición del usuario con timestamp posterior gana). Desde HU-11 lee
  los registros del libro una vez y **salta las instancias ya persistidas**,
  así editar una serie solo afecta las instancias futuras y las ya generadas
  conservan sus datos tal como se guardaron. Se corre al entrar a primer plano
  y desde HU-108 también dentro del ciclo de sync (`src/sync.ts`), antes del
  push: las instancias nuevas entran en la cola del ciclo y las llamadas
  directas de las pantallas quedan como no-ops por idempotencia (ids
  deterministas + LWW). Sin scheduler en background, mismo patrón que los
  aportes automáticos.
- `metro.config.js` — appendea la raíz del monorepo a `watchFolders` de la
  config por defecto de Expo: ahí viven el `storage.config.json` que lee
  `src/storage.ts` y los paquetes workspace que consumes (HU-108).
- `eslint.config.js` — config flat de ESLint de Expo (`eslint-config-expo`) con
  `dist/` ignorado; deps exactas en `devDependencies`. Corre con
  `npx expo lint` (script `pnpm lint`), parte del gate de mobile junto con el
  typecheck.
- `.maestro/flujo-dorado.yaml` — el flujo E2E de Android con Maestro (HU-89):
  replica el flujo dorado de É1 (cuenta con saldo inicial → gasto con comercio →
  la home refleja el saldo inicial de la cuenta creada y la pantalla de gastos
  muestra la sección «Por comercio» y el historial). Los campos y el botón de
  abajo de la pantalla se alcanzan con `hideKeyboard` + `scrollUntilVisible` +
  `tapOn`. Ver la sección «E2E de Android con Maestro» abajo para prerequisitos
  y comandos.
- `app.json`, `tsconfig.json`, `package.json` — configuración de Expo: entry
  `expo-router/entry`, `scheme: "mobile"`, `typedRoutes` y el alias `@/*` →
  `./src/*`.
- `AGENTS.md` — instrucciones locales de Expo (comandos, router, EAS); se
  consulta antes de tocar APIs de Expo, sus versiones cambian cada SDK.
- `assets/` — iconos y splash.

## Decisiones y reglas

- Typecheck obligatorio antes de dar cualquier tarea mobile por terminada:
  `npx tsc --noEmit` en esta carpeta (lo exige su `AGENTS.md` local).
- Auth (HU-07) es infraestructura, fuera del hexágono: el dominio nunca ve el
  `user_id` ni el estado de sesión. El uso de una sola persona funciona sin
  autenticarse (HU-08): sin credenciales en el `.env`, la app muestra el dominio
  y un aviso; auth solo se requiere para compartir.
- La sesión persiste entre reaperturas de la app: auth-js 2.x usa
  `globalThis.localStorage` por defecto y el polyfill
  `expo-sqlite/localStorage/install` lo instala respaldado por SQLite. No hace
  falta inyectar almacenamiento de sesión.
- El refresco automático de tokens va atado al AppState:
  `iniciarRefrescoAutomatico()` al entrar a primer plano y
  `detenerRefrescoAutomatico()` al ir a background (sin scheduler en background).
- Caveat del plan gratuito de Supabase: el proyecto se pausa tras 7 días de
  inactividad; el servicio lo muestra con un mensaje de apoyo ("Servicio en
  pausa") y se despierta solo al siguiente intento. No se pierden datos.
- Los errores de auth son de apoyo y nunca exponen detalles internos:
  `@saldo-disponible/auth` los mapea a `MensajeApoyo` (título + detalle opcional;
  la UI muestra el detalle solo cuando existe).
- Para probar en desarrollo el proyecto Supabase debe tener "Confirm email"
  desactivado; el código igualmente maneja el estado `pendienteConfirmacion`
  (solo aparece en el resultado de registrar/iniciar sesión).
- Escrituras offline en modo pareja se encolan (cola de cambios) y se push al
  reconectar; las contribuciones recurrentes y los aportes automáticos de ahorro
  se generan determinista e idempotentemente por período al abrir la app (sin
  scheduler en background).
- Backups: export completo desde SQLite local con schema versionado; el mismo
  mecanismo sirve para restore.
- Los datos manuales del usuario (simuladores) solo se usan para el cálculo:
  nunca se persisten como transacciones ni entran al historial.
- Eliminar una cuenta no toca el historial (fidelidad histórica, misma filosofía que
  categorías — HU-103): los ingresos y gastos ligados conservan su `cuentaId` y su
  label pasa a «cuenta eliminada» en las listas de ingresos, gastos y por comercio.
  La confirmación del borrado es el `Alert.alert` de React Native (Cancelar /
  Eliminar destructivo); la web borra directo sin confirmación y la divergencia
  está vigente (persiste tras HU-101, documentada en el backlog).
- El date picker de los ingresos es `@react-native-community/datetimepicker`
  en modo `date` (instalado con `npx expo install`, versión exacte fijada y
  config plugin añadido a `app.json` por el instalador). En **Expo Go** el
  diálogo nativo no se puede estilizar con la línea gráfica de la app; el
  estilizado se difiere a un dev build con el plugin del paquete (opción
  documentada, no implementada). El `onValueChange` está estabilizado con
  `useCallback` (igual que en `gasto.tsx`): el componente headless de Android
  reabre el diálogo cuando sus deps cambian, y una identidad inline en el
  callback lo volvía a abrir en cada render.

## Probar auth en dispositivo real con el stack local

El stack de Supabase local (`supabase start`) corre en la máquina de desarrollo y
Kong escucha en todas las interfaces (`0.0.0.0:54321`), pero el teléfono solo lo
alcanza con una dirección de la red, no con loopback:

- Con `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` en el `.env` de mobile, en
  el teléfono esa IP es el propio teléfono → el fetch se rechaza y el servicio lo
  traduce correctamente a "sin conexión" (el mapeo de error funciona; lo que
  apunta al lugar equivocado es la URL).
- Para un dispositivo real: apuntar el `.env` a la IP de la LAN de la máquina
  (`EXPO_PUBLIC_SUPABASE_URL=http://<IP-LAN>:54321`; obtenerla con `hostname -I`,
  ignorando los bridges `172.x` de Docker). El stack ya está bound a todas las
  interfaces y no hay firewall bloqueando entrantes por defecto.
- **Reiniciar el dev server tras editar el `.env`** (Ctrl+C y `pnpm start`): las
  variables `EXPO_PUBLIC_*` se inlinean en el bundle al arrancar Metro; el hot
  reload solo no toma el nuevo valor. Luego recargar la app en Expo Go.
- Caveats: la IP es DHCP y puede cambiar (si de pronto vuelve "sin conexión",
  verificar `hostname -I`); teléfono y máquina deben estar en la misma red (sin
  aislamiento de clientes del router). Funciona igual en Expo Go de Android e iOS.
- Alternativa inmune a cambios de IP (solo Android, por cable USB): mantener
  `127.0.0.1` en el `.env` y redirigir el puerto con
  `adb reverse tcp:54321 tcp:54321` con el debugging USB activo.
- El web se queda con `127.0.0.1` (el navegador vive en la misma máquina y esa
  dirección es más estable que la IP DHCP).

## Probar el camino online en dispositivo real con el backend

El backend corre en la máquina de desarrollo y el teléfono solo lo alcanza con
una dirección de la LAN, no con loopback (mismo problema que el stack de
Supabase de la sección anterior, misma solución):

- Levantar la DB de desarrollo si está detenida (`docker start sd-backend-dev`;
  para crearla desde cero: `docker run -d --name sd-backend-dev -e
  POSTGRES_PASSWORD=dev -p 5434:5432 postgres:17-alpine`). El `.env` del
  backend ya apunta a ella
  (`POSTGRES_URL=postgres://postgres:dev@localhost:5434/sd_backend`) y el
  puerto es `BACKEND_PORT` (defecto 3002).
- Correr el backend con `cargo run` desde `backend/` (lee `.env` y
  `backend.config.json` del CWD). Sin `SUPABASE_JWT_SECRET` en el `.env` el
  backend opera como `user_id = null` (modo anónimo, una sola persona): es el
  caso normal del smoke y no requiere auth.
- En el `.env` de mobile fijar `EXPO_PUBLIC_BACKEND_URL=http://<IP-LAN>:3002`
  (la IP se obtiene con `hostname -I`, ignorando los bridges `172.x` de Docker;
  la IP es DHCP y puede cambiar). **Reiniciar el dev server tras editar el
  `.env`** (Ctrl+C y `pnpm start`): las variables `EXPO_PUBLIC_*` se inlinean
  en el bundle al arrancar Metro y el hot reload solo no las toma.
- Flujo del smoke: registrar un gasto **sin señal** (queda escrito en SQLite
  local y en la cola del ciclo) → reconectar la señal y entrar a primer plano
  → el ciclo pushea la cola; el dato aparece en el backend y lo pullan los
  demás dispositivos de la misma persona (verificar con un segundo Expo Go o
  consultando la DB). El aviso de conflicto de datos conjuntos de Modo Pareja
  (§11.6) no existe todavía: es futuro (HU-76+) y el sync actual es de una sola
  persona entre sus dispositivos, con LWW por registro sin aviso de
  sobreescritura.
- Smoke negativo (AC1): sin `EXPO_PUBLIC_BACKEND_URL` en el `.env` de mobile la
  app corre 100% offline sin crashear y el ciclo de sync es un no-op puro.

## E2E de Android con Maestro (HU-89)

El flujo dorado de mobile vive en `.maestro/flujo-dorado.yaml` y corre con el
comando del monorepo `pnpm test:android` desde la raíz. Ese comando es el
asistente `scripts/e2e-android.mjs`: si el puerto 8081 ya tiene un servidor de
desarrollo escuchando lo reutiliza y si no lo levanta con `npx expo start`
(espera hasta que el puerto responda, con timeout de 90 segundos), monta el
puente USB (`adb reverse tcp:8081 tcp:8081`) para cada dispositivo conectado,
resetea los datos de la app del dispositivo (`pm clear` del `appId` de
`app.json`) para que el SQLite local no acumule cuentas entre corridas, corre
`maestro test .maestro` y detiene el servidor solo si él lo había levantado. El puente USB es necesario porque el dev build corre en
`localhost:8081` del teléfono: sin él ese localhost no llega a Metro de la
máquina y el teléfono muestra «no puede cargar el script» / «Unable to load
script» aunque el servidor esté corriendo. Si el servidor no puede levantarse
(el proceso de Expo muere o el puerto no responde en el timeout), el asistente
falla con un error explícito que incluye las últimas líneas de su salida. Es el
paso 9 del gate pre-commit (`lefthook.yml`): **sin emulador Android el commit
falla** (AC5 de HU-89); la única salida para casos urgentes es el escape hatch
de git `git commit --no-verify`.

Prerequisitos (todos en la máquina desde donde se corre el flow o se commitea):

1. **Maestro con el script oficial** de instalación:
   `curl -fsSL https://get.maestro.mobile.dev | bash` (requiere Java 11+). El
   paquete npm `maestro` es otro proyecto y **no se usa**. El instalador deja el
   binario en `~/.maestro/bin`: ese PATH debe estar en el shell desde donde se
   corre el flow o se commitea (si el hook dice `command not found`, añadir la
   línea al perfil del shell, p. ej. `export PATH="$HOME/.maestro/bin:$PATH"`).
2. **Android SDK + emulador** (Android Studio o SDK standalone con un AVD
   creado); el flow corre contra el emulador por defecto o un dispositivo físico
   con debugging USB activo.
3. **Dev build instalado**: `npx expo run:android` desde `apps/mobile`
   (Continuous Native Generation; el `appId` del flow es `com.devavocado.mobile`,
   fijado en `android.package` de `app.json` — ese mismo campo lee el asistente
   para resetear los datos). El SQLite del emulador persiste entre corridas,
   pero el asistente lo resetea con `pm clear` antes de cada una: cada run
   arranca con la app vacía y no se acumulan cuentas duplicadas en el
   dispositivo.

El servidor de desarrollo y el puente USB ya no son prerequisitos manuales:
el asistente levanta y detiene el servidor solo si él lo levantó (si ya había
uno en el puerto 8081, lo reutiliza y no lo toca) y monta el `adb reverse` por
su cuenta. El caveat que el asistente **no** resuelve: si el teléfono se
conecta por Wi-Fi (sin USB) el dev build usa la IP de la máquina y si esa IP
cambió por DHCP el teléfono no reconecta aunque el servidor corra — la ruta
USB con el puente es la que queda blindada contra el cambio de IP. Para el
puente hace falta `adb` en el PATH (`$ANDROID_HOME/platform-tools`); sin él el
asistente avisa y continua.

El flow usa strings únicos creados por él mismo («Cuenta E2E Dorado», «Super E2E
Dorado») y asserta por visibilidad de texto, **nunca totales exactos** (cero
lógica de negocio en los specs, misma regla que los specs de web). Con el
`pm clear` de cada corrida la home arranca vacía y el botón «Nueva cuenta»
queda a la vista desde el primer run; sin el reset, la lista de cuentas
acumulada entre corridas empuja el botón fuera de la pantalla y el `tapOn` de
Maestro (que no scrollea) falla. Los inputs se apuntan con el `accessibilityLabel` del
placeholder de `CampoTexto` en `src/ui/primitivas.tsx`: el placeholder de React
Native es un hint, no texto visible, y el selector `text` de Maestro no lo
matchea. El date picker nativo del gasto abre solo al montar el formulario y el
paso `CANCELAR` del flow lo cierra y se queda cerrado: su callback está
estabilizado con `useCallback` en `gasto.tsx` e `ingreso.tsx` — con una
identidad inline el `useEffect` del componente headless de
`@react-native-community/datetimepicker` volvía a abrir el diálogo en cada
render y tapaba el formulario. El picker usa `onValueChange` y no el
`onChange` deprecated: el warning de deprecación montaba el banner de
dev-tools «Open debugger to view warnings» solapado sobre «Guardar gasto» en
pantallas físicas y el banner absorbía el `tapOn` del flow, así que el gasto
no se guardaba y el assert de «Por comercio» fallaba.

En pantallas físicas pequeñas el formulario de gasto desborda la pantalla: el
campo de comercio y el botón «Guardar gasto» quedan abajo de la pantalla y sin
scroll no entran en la jerarquía de accesibilidad. El flow los alcanza con
`hideKeyboard` (cierra el teclado abierto por el input anterior, en Android es
el evento back estándar y no navega) + `scrollUntilVisible` + `tapOn`: el
`tapOn` de Maestro no scrollea solo y en contenedores scrolleables puede «exitar
sin tap en nada». El `ScrollView` de `Pantalla` con
`keyboardShouldPersistTaps="handled"` es lo que hace que el botón sí reciba el
tap con el teclado abierto (el default `never` lo absorbe el scroll y cierra el
teclado sin disparar el botón).

## Contrato / interfaz pública

- Consume el dominio con `@saldo-disponible/domain`, el auth con
  `@saldo-disponible/auth`, la línea gráfica con `@saldo-disponible/design-tokens`
  y el storage con `@saldo-disponible/storage`,
  `@saldo-disponible/storage-adapter-sqlite` y
  `@saldo-disponible/storage-adapter-backend` (todos workspace `workspace:*`).
  La dep del adapter backend es la única que entró con HU-108: cero deps de
  runtime nuevas de npm y cero libs con código nativo que rompan Expo Go.
- Correr la app: `npx expo start` (o `pnpm start`).

## Qué NO va aquí

- Lógica de negocio: vive en `packages/domain` y se importa, no se reimplementa.
- Crear o editar `ios/` y `android/` a mano: se generan por Continuous Native
  Generation; el comportamiento nativo se configura en `app.json` y config
  plugins.
