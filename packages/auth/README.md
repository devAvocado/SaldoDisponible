# @saldo-disponible/auth

Auth de Supabase con contraseña clásica (email + contraseña): registro, inicio de
sesión, cierre y persistencia de sesión. Infraestructura de las apps, **fuera del
hexágono**: el dominio nunca ve `user_id`, sesión ni JWT (verificado por
`test/frontera.test.ts`, que falla si un archivo del dominio o una dependencia suya
introduce esos términos).

## Qué contiene

- `src/tipos.ts` — el puerto público: `ServicioAutenticacion`,
  `ClienteAutenticacion` (el seam inyectable), `AlmacenamientoSesion`,
  `RespuestaAutenticacion`, `EstadoSesion`, `ResultadoAutenticacion` y los tipos
  de error de apoyo.
- `src/servicio.ts` — `crearServicioAuth`: validación local (correo, longitud
  mínima de contraseña) y traducción de respuestas del cliente a
  `ResultadoAutenticacion`. El cliente se puede inyectar (`crearCliente`) para
  probar sin red; por defecto usa el adapter Supabase.
- `src/adaptador-supabase.ts` — la fábrica por defecto: `createClient` de
  supabase-js con `persistSession: true` y `detectSessionInUrl: false`, y el
  mapeo de `signUp`/`signInWithPassword`/`getSession`/`signOut`/`onAuthStateChange`
  al puerto. El mapeo de la respuesta vive en `mapearRespuestaAuth` (función pura,
  exportada del módulo pero **no** del entry principal: se prueba sin red). El
  login sin sesión activa y sin error devuelve un error, **no** "confirmación
  pendiente": esa semántica es exclusiva del registro (`esperaConfirmacion`)
  (HU-94). `signOut` usa `scope: 'local'`: el cierre de sesión de este device
  nunca depende de la red.
- `src/errores.ts` — los mensajes de apoyo por código y `mapearError` (traduce
  errores del proveedor a códigos sin revelar detalles internos).
- `src/index.ts` — re-exporta el servicio y los tipos (la interfaz pública).
- `test/errores.test.ts` — mapeo de errores y mensajes de apoyo (sin red).
- `test/servicio.test.ts` — ramas del servicio con cliente falso: registro
  (logueado / pendiente de confirmación / error), login, validación local,
  observación y delegación de cierre/refresco; la respuesta vacía del proveedor
  en el login se traduce a error `desconocido`.
- `test/adaptador-mapeo.test.ts` — `mapearRespuestaAuth`: el login sin sesión
  devuelve error (no confirmación), el registro conserva la confirmación, el
  error del proveedor tiene prioridad y se propaga con su estado.
- `test/adaptador-supabase.test.ts` — el adapter Supabase con un fake de
  supabase-js interceptado vía `mock.module` (node:test): las dos variantes de
  opciones de `createClient` (con y sin `almacenamientoSesion`), el error de
  credenciales faltantes de forma directa y los ramos de éxito y error de
  `registrar`/`iniciarSesion`/`cerrarSesion`/`obtenerSesionActual`/
  `obtenerToken`/`observarCambios` y el refresco automático, incluido el mapeo
  HU-94 del login sin sesión y el lanzamiento no-`Error`.
- `test/frontera.test.ts` — la frontera del dominio: ningún archivo de
  `packages/domain/src` ni dependencia menciona identidad ni auth.

## API pública

```ts
import { crearServicioAuth } from '@saldo-disponible/auth';

const servicio = crearServicioAuth({
  url: EXPO_PUBLIC_SUPABASE_URL,
  anonKey: EXPO_PUBLIC_SUPABASE_ANON_KEY,
  almacenamientoSesion, // solo móvil: adapter expo-sqlite (web usa el del navegador)
});

const resultado = await servicio.registrar('yo@ejemplo.com', 'secreta123');
// { tipo: 'logueado', correo } | { tipo: 'pendienteConfirmacion', correo } | { tipo: 'error', mensaje }

await servicio.cerrarSesion();
await servicio.obtenerEstado(); // 'sinSesion' | 'logueado'
servicio.observarSesion((estado) => { /* ... */ });
servicio.iniciarRefrescoAutomatico(); // móvil: al entrar a primer plano (AppState)
servicio.detenerRefrescoAutomatico(); // móvil: al salir de primer plano
```

Dos tipos de estado, a propósito:

- **`EstadoSesion`** (`'sinSesion' | 'logueado'`): lo que se puede *observar*.
  `obtenerSesionActual` y `observarCambios` solo emiten estos dos: la sesión
  persistida o no existe.
- **`ResultadoAutenticacion`**: el resultado de una acción, que sí puede ser
  `'pendienteConfirmacion'` (registro con confirmación de correo activa: la cuenta
  existe pero no hay sesión hasta confirmar).

## Credenciales (secretos)

El adapter es dueño de la conexión: URL y anon key viven en el `.env` de cada app,
nunca commiteados (`.gitignore` los ignora en todo el monorepo). Cada app lleva su
plantilla `.env.example` con solo los nombres de las variables:

- **Móvil:** `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` (solo las
  variables `EXPO_PUBLIC_*` llegan al bundle de Expo).
- **Web:** el script `apps/web/scripts/generar-env.mjs` lee el `.env` y genera
  `src/environments/environment.ts` (gitignored) antes de `ng serve`/`ng build`.

Sin credenciales configuradas, `crearServicioAuth` falla al construirse con un
mensaje claro en español (no en tiempo de ejecución, silencioso).

## Sesión y persistencia

- **Web:** supabase-js persiste la sesión en el `localStorage` del navegador por
  defecto (no se pasa `almacenamientoSesion`). El refresco automático del token lo
  maneja la pestaña (focus del documento).
- **Móvil:** se inyecta un `AlmacenamientoSesion` sobre expo-sqlite
  (`expo-sqlite/localStorage`): la sesión sobrevive al cerrar y reabrir la app.
  El refresco automático se engancha al `AppState`:
  `iniciarRefrescoAutomatico()` al entrar a primer plano y
  `detenerRefrescoAutomatico()` al salir.
- La suscripción `observarSesion` emite el estado inicial al suscribirse (la
  sesión persistida, o `sinSesion`), así que la UI no necesita una consulta extra
  al arrancar.

**Por qué `localStorage` y no cookies HttpOnly (decisión consciente, sin HU futura):** el
flag `HttpOnly` solo lo puede emitir un servidor vía `Set-Cookie`; esta web es una SPA que
habla directo con Supabase y no tiene intermediario servidor que gestione la sesión, así
que HttpOnly no es posible desde el cliente (supabase-js no lo ofrece). Se documenta como
decisión y no se difiere a una HU futura: no es accionable sin un servidor que la
arquitectura no tiene. El riesgo real — un XSS que lea el token — está mitigado por las
capas ya existentes: escaping automático de Angular, cero `innerHTML`/`bypassTrustValue` y
`detectSessionInUrl: false`. El endurecimiento de seguridad disponible sin backend es la
CSP de la web (HU-99, backlog).

## Errores de apoyo

Ningún error del proveedor se muestra tal cual: `mapearError` lo traduce a un
`MensajeApoyo` (`titulo` + `detalle` opcional) con tono de apoyo, nunca de
juzgamiento, y sin revelar detalles internos (p. ej. "Invalid login credentials"
se convierte solo en "Correo o contraseña incorrectos", sin sugerencia de crear
una cuenta nueva que fomenta duplicar cuentas — HU-97; la recuperación de
contraseña es HU-98, futura). La UI renderiza el detalle solo cuando existe.

| Código | Cuándo |
| --- | --- |
| `datosInvalidos` | Correo vacío o mal formado (validación local, no llega al proveedor). |
| `contrasenaCorta` | Menos de 6 caracteres (validación local). |
| `credencialesIncorrectas` | Email o contraseña incorrectos (solo título, sin detalle de apoyo). |
| `correoYaRegistrado` | El correo ya tiene cuenta. |
| `correoNoConfirmado` | La cuenta existe pero el correo no se confirmó. |
| `sinConexion` | Fallo de red (fetch failed, ECONNREFUSED, timeout…). |
| `proyectoPausado` | HTTP 503: el proyecto Supabase se pausó por inactividad (free tier, 7 días sin uso). El mensaje explica que se despierta solo y que los datos no se pierden. |
| `demasiadosIntentos` | HTTP 429: límite de intentos del proveedor. |
| `desconocido` | Cualquier otro caso: mensaje general de reintento. |

## Confirmación de correo

El código maneja los dos casos: con confirmación activa, `registrar` devuelve
`pendienteConfirmacion` (la UI lo muestra como apoyo: "te enviamos un correo,
confírmalo y luego inicia sesión"); con confirmación desactivada, devuelve una
sesión activa. Para desarrollo con el proyecto online, se desactiva "Confirm
email" en el dashboard (Authentication → Providers → Email). El stack local de
Supabase (`supabase/`, gitignored) ya trae `enable_confirmations = false`.

## Qué NO va aquí

- Lógica de negocio (vive en `packages/domain`): el auth no calcula nada.
- Identidad como concepto del dominio: el dominio nunca recibe `user_id` ni estado
  de sesión (la frontera la verifica `test/frontera.test.ts`).
- Datos: no hay adapters de datos todavía; el cableado auth→`OnlineAdapter`
  (cuando existan) es trabajo aparte. El auth solo habilita compartir/sync
  (Modo Pareja, HU en backlog futuro).
- Sign-in social y passkeys: fuera de alcance (HU-90/HU-91, futuro con pedido
  explícito). Solo contraseña clásica.
- Biometría/re-login: eliminada por decisión del autor (no afecta el alcance).

## Uso sin autenticarse (HU-08)

El auth es **opcional** en las apps: una sola persona usa la app sin login (con su
DB propia o una DB online con `user_id = NULL`). No estar logueado no cambia ningún
cálculo ni regla ⚠️ del dominio; solo cambia qué zonas pueden sincronizar. Las apps
montan la UI de auth como capa adicional sobre el flujo principal.

## Cobertura de unit tests (HU-112)

El runner del paquete mide y enforcea la cobertura de `src/adaptador-supabase.ts`
en cada corrida, con flags nativos de Node dentro del script `test`:

```bash
node --test --experimental-test-module-mocks --experimental-test-coverage \
  --test-coverage-include='src/adaptador-supabase.ts' --test-coverage-lines=100 \
  test/*.test.ts
```

- **Alcance:** el reporte se acota al hueco (`src/adaptador-supabase.ts`, que era
  55.97% líneas antes de HU-112); métrica solo de líneas, igual que la medición del
  backlog y el precedente HU-111. Las ramas y funciones se agregan al umbral
  después si se quiere subir el ratchet.
- **Piso vigente: 100** de líneas. La cobertura medida tras los 23 tests nuevos de
  `test/adaptador-supabase.test.ts` es 100.00% (el archivo cierra el hueco
  completo: líneas, ramas y funciones) y el piso se fija con esa medición
  redondeada hacia abajo. Regla del ratchet: el piso solo se sube cuando suban los
  tests, nunca al revés; el runner falla (exit 1) si la cobertura baja del piso.
- **Por qué `mock.module` y no el seam `crearCliente`:** el seam inyectable de
  `OpcionesAuth` se consume en `servicio.ts` **antes** de llegar al adapter, así
  que inyectar un cliente falso prueba el servicio y omite por completo
  `crearClienteSupabase`. Como la HU prohíbe tocar el adapter para darle un seam,
  el fake vive a nivel del módulo supabase-js: `mock.module('@supabase/supabase-js')`
  intercepta el import y el adapter construye contra el fake. El flag
  `--experimental-test-module-mocks` es experimental en Node 24.18.0 (verificado
  funcional); si una versión futura lo cambia o retira, el runner falla con
  mensaje claro y ruidoso — nunca verde silencioso.
- **Verificación por mutación (dic 31 2026, evidencia rojo/verde y restauración):**
  sin el archivo nuevo la cobertura real es 55.97% < 100 → exit 1
  (`55.97% line coverage does not meet threshold of 100%`); quitar un solo test del
  archivo nuevo deja 97.76% < 100 (líneas 19 y 75-76 sin cobertura) → exit 1;
  restaurado → exit 0 con 59/59 y el reporte al 100%.

## Verificación

```bash
pnpm --filter @saldo-disponible/auth test   # 59 condiciones, sin red; mide y enforcea el piso de cobertura de adaptador-supabase.ts (100% líneas)
pnpm --filter @saldo-disponible/auth build  # tsc a dist/
```

Smoke contra el stack local (requiere `supabase start` en `supabase/`): registro,
login, persistencia entre reaperturas, observación, errores de apoyo y cierre,
todo contra la pila real de Supabase en `127.0.0.1:54321`. **Ejecutado el dic
20 2026** en las dos apps vía prueba manual del autor: todo en verde, incluida
la persistencia de sesión en dispositivo real (mobile, matar y reabrir la app) y
tras recargar la página (web). Para probar en un teléfono real la URL del `.env`
de mobile debe apuntar a la IP de la LAN de la máquina, no a `127.0.0.1` (esa IP
en el teléfono es el teléfono mismo y el fetch se traduce a "sin conexión"); el
procedimiento está en `apps/mobile/README.md`.