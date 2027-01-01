# scripts

Gates de verificación del monorepo que no son tests ni build: comprobaciones de
higiene del repo y el asistente del paso pesado de Android del gate pre-commit.
Se corren desde la raíz.

## Qué contiene

- `check-secretos.mjs` — detecta archivos `.env` trackeados por git (`git ls-files`)
  y falla (exit 1) si encuentra alguno. La única excepción es la plantilla
  `.env.example` (solo nombres de variables, sin valores). Codifica la regla de
  "Secretos y configuración sensible" de `AGENTS.md`: ningún secreto se commitea;
  los `.env` reales los ignora `.gitignore` en todo el monorepo.
- `e2e-android.mjs` — el asistente de `pnpm test:android` (paso 9 del gate):
  si el puerto 8081 ya tiene un servidor de desarrollo escuchando lo reutiliza
  (no levanta uno segundo); si no, corre `npx expo start` en `apps/mobile` en
  background y espera hasta que el puerto responda (timeout de 90 segundos).
  Después monta el puente USB (`adb reverse tcp:8081 tcp:8081`) para cada
  dispositivo conectado: el dev build corre en `localhost:8081` del teléfono y
  sin el puente ese localhost no llega a Metro de la máquina (mismo error
  «Unable to load script» aunque el servidor corra). Luego resetea los datos de
  la app en cada dispositivo (`adb shell pm clear` del `appId` leído de
  `apps/mobile/app.json`): el SQLite local del dev build persiste entre corridas
  y el flow usa un nombre de cuenta fijo, así que sin el reset la lista de
  cuentas de la home crece hasta empujar «Nueva cuenta» fuera de la pantalla
  (el `tapOn` de Maestro no scrollea y falla). Después corre
  `maestro test .maestro` y detiene el servidor **solo si él lo había levantado**.
  Si el servidor no puede levantarse (el proceso de Expo muere antes o el puerto
  no responde en el timeout), falla con un error explícito que incluye las
  últimas líneas de su salida. Cubre los huecos que hacían fallar el flow en el
  teléfono: el dev server parado, la falta del puente USB y la acumulación de
  datos entre corridas (cuentas duplicadas empujando «Nueva cuenta» fuera de la
  pantalla).

## Decisiones y reglas

- Autocontenido con Node, cero dependencias: se ejecuta con `node scripts/...`
  o su script pnpm desde la raíz (mismo patrón que `check-secretos.mjs`).
- `e2e-android.mjs` levanta Expo como líder de grupo de procesos (`detached`)
  y lo mata por grupo (`SIGTERM` con gracia de 5 s y `SIGKILL` residual) para
  no dejar huérfanos de la cadena npx → Expo → Metro; un servidor que se
  reutiliza nunca se toca (es el del usuario, en su terminal).
- El puente USB (`adb reverse`) y el reset de datos (`pm clear`) son best-effort:
  si `adb` no está en el PATH o no hay dispositivos, avisa y continua (el flow
  de Maestro dará su propio error). El puente no se desmonta al terminar: es el
  estado estándar del workflow Expo y no interfiere con nada. El `appId` del
  reset se lee de `apps/mobile/app.json` (fuente única del package Android); si
  no se puede leer, falla con error explícito (sin verde silencioso).
- Los errores son explícitos y accionables (motivo + salida del servidor +
  dónde está el prerequisito que falta): el gate debe decir qué falta, no
  fallar con un error críptico del teléfono.
- Forma parte del flujo de verificación documentado en `AGENTS.md`
  ("Convenciones del repo"): el paso 9 del hook corre `pnpm test:android` y el
  comando sigue fallando sin los prerequisitos (Maestro en el PATH, emulador o
  dispositivo Android, dev build instalado) — AC5 de HU-89 no cambia; el
  asistente solo garantiza que el dev server esté corriendo cuando el flow
  lance el dev build.

## Contrato / interfaz pública

- Se invoca desde la raíz del repo (el comando documentado es
  `pnpm test:android`; el script directo es para depurar). Exit 0 si el flow de
  Maestro pasa; exit 1 con error explícito si no se pudo levantar el servidor,
  si `maestro` no está en el PATH o si el flow falla. Sin exports a otros
  paquetes.

## Qué NO va aquí

- Lógica de negocio o tests del dominio/storage: eso vive en `packages/`. Esta
  carpeta solo tiene gates de higiene del repo y el asistente del E2E de
  Android, nunca reglas de dinero ni lógica del producto.