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
  al puerto. `signOut` usa `scope: 'local'`: el cierre de sesión de este device
  nunca depende de la red.
- `src/errores.ts` — los mensajes de apoyo por código y `mapearError` (traduce
  errores del proveedor a códigos sin revelar detalles internos).
- `src/index.ts` — re-exporta el servicio y los tipos (la interfaz pública).
- `test/errores.test.ts` — mapeo de errores y mensajes de apoyo (sin red).
- `test/servicio.test.ts` — ramas del servicio con cliente falso: registro
  (logueado / pendiente de confirmación / error), login, validación local,
  observación y delegación de cierre/refresco.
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

## Errores de apoyo

Ningún error del proveedor se muestra tal cual: `mapearError` lo traduce a un
`MensajeApoyo` (`titulo` + `detalle`) con tono de apoyo, nunca de juzgamiento, y
sin revelar detalles internos (p. ej. "Invalid login credentials" se convierte en
"Correo o contraseña incorrectos" con sugerencia de crear cuenta nueva).

| Código | Cuándo |
| --- | --- |
| `datosInvalidos` | Correo vacío o mal formado (validación local, no llega al proveedor). |
| `contrasenaCorta` | Menos de 6 caracteres (validación local). |
| `credencialesIncorrectas` | Email o contraseña incorrectos. |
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

## Verificación

```bash
pnpm --filter @saldo-disponible/auth test   # 26 condiciones, sin red
pnpm --filter @saldo-disponible/auth build  # tsc a dist/
```

Smoke contra el stack local (requiere `supabase start` en `supabase/`): registro,
login, persistencia entre reaperturas, observación, errores de apoyo y cierre,
todo contra la pila real de Supabase en `127.0.0.1:54321`.