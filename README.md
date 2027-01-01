# SaldoDisponible

App de finanzas personales (local-first, open source, MIT). La fuente de verdad
funcional es `Features.md`; todo el código se deriva de él.

## Qué contiene

- `packages/domain/` — reglas puras TS + tests (sin dependencias de UI ni de storage).
- `packages/design-tokens/` — la línea gráfica de `Design.md` en una sola fuente: paleta
  dual claro/oscuro, espaciado/radios y tipografía como constantes TS (mobile) y CSS
  variables `--sd-*` (web). Nunca duplicar un hex fuera de este paquete.
- `packages/storage/` — contratos (puertos hexagonales) + adapters de datos
  (`adapters/sqlite/` y `adapters/postgres/`).
- `apps/mobile/` — Expo (React Native), híbrido offline-first.
- `apps/web/` — Angular, solo online.
- `backend/` — el backend en Rust (HU-105 + HU-106): API HTTP sobre la semántica
  del contrato `OnlineAdapter` con su driver propio (`sqlx`), cero lógica de
  negocio y auth por JWT opcional (sin token opera como `user_id = null`, una
  sola persona). Es el camino online de las dos apps desde HU-107 (la web, vía
  `BACKEND_URL` del `.env`) y HU-108 (mobile, opt-in por
  `EXPO_PUBLIC_BACKEND_URL`; sin la URL queda 100% offline); el relay de sync se
  jubiló y se eliminó. Fuera de los workspaces pnpm: su verificación es
  `cargo build`/`cargo test`.
- `storage.config.json` — selección de los adapters de storage del repo:
  sección `local` obligatoria y `online` opcional (hoy `online.adapter:
  "backend"`, el camino online de mobile desde HU-108 — opt-in por
  `EXPO_PUBLIC_BACKEND_URL` del `.env`, sin la URL el móvil opera 100% offline
  sin crashear). Solo selección, cero secretos.
- `.env.example` — plantilla de las variables de credenciales que leen los
  adapters (solo nombres, sin valores). Los `.env` reales los ignora
  `.gitignore` en todo el monorepo.
- `scripts/` — gates de verificación del repo (no son tests ni build):
  `check-secretos.mjs` falla si un `.env` está trackeado por git.
- `lefthook.yml` — el gate pre-commit del monorepo (HU-89): cadena secuencial de
  10 pasos (`parallel: false`) que corre en cada commit del autor, incluido el
  E2E de Android y los dos coverage (web y backend). La devDep exacta de
  lefthook va en el `package.json` raíz y el hook se auto-instala con
  `pnpm install` (`allowBuilds: lefthook: true` en `pnpm-workspace.yaml`).
- `AGENTS.md` — reglas globales del repo: stack, dinero multi-moneda, arquitectura de almacenamiento, modo pareja.
- `Features.md` — única especificación funcional (🟢 MVP actual, ⏳ futuro, 🆕 rediseño, ⚠️ regla crítica intocable).
- `Todo.md` / `Backlog.md` — backlog con las historias (HU-xx) y su estado.
  (`Todo.md` es local: está en `.gitignore`, no se comparte en el repo remoto.)
- `.opencode/` — skills usadas en este proyecto (documentación por README,
  cierre de HU). Es local: está en `.gitignore`, no se comparte en el repo remoto.

## Decisiones y reglas

- Monorepo pnpm workspaces. El dominio se escribe **una sola vez** y lo consumen
  las dos apps vía `workspace:*` (`@saldo-disponible/domain`). Nunca duplicar
  lógica de negocio por plataforma: es el bug peor posible en una app de dinero.
- Diseño hexagonal: núcleo puro en el centro, puertos = contratos de storage,
  adapters intercambiables. Auth/membership es infraestructura de los adapters,
  nunca del dominio.
- Camino online actual: el backend Rust (`backend/`) sobre el adapter
  `postgres`, con **cero lógica de negocio en el servidor** — los cálculos son
  client-side en ambas apps. La web habla con su API y ningún cliente toca la
  DB. El relay de sync se jubiló en HU-107 (la web ya cortó al backend); el
  auth por JWT del backend es opcional y sin token opera como `user_id = null`
  (una sola persona, sin login).
- Dinero multi-moneda desde el día 1: ₡ (CRC, defecto) y $ (USD, opcional) por
  registro, montos enteros en minor units. El detalle completo está en `AGENTS.md`
  sección "Dinero" (rates: Frankfurter con `providers=bccr`, fetch lazy diario).
- Documentación por README: cada carpeta con código propio lleva su `README.md`
  y el código no lleva comentarios (ver la skill indicada arriba).

## Contrato / interfaz pública

- Build del monorepo: `pnpm -r build` desde la raíz (orden topológico: dominio →
  storage → apps).
- Typecheck de mobile (obligatorio antes de cerrar cualquier tarea mobile):
  `npx tsc --noEmit` en `apps/mobile`.
- Test del monorepo: `pnpm -r test` desde la raíz (o `pnpm test`) — runner nativo
  de Node sobre `.ts`, cero deps de test (dominio, design-tokens, storage, auth,
  adapters SQLite, postgres y backend, y web): **206** tests.
- Integration tests: `pnpm test:integration` — el cableado app + dominio +
  storage sobre el adapter SQLite headless (9 condiciones), sobre el adapter
  postgres con DB real en Docker (24 condiciones) y el camino HTTP del adapter
  cliente TS contra el backend real (28 condiciones): 61 en total
  (`packages/integration-tests`, sin navegador). No corre dentro de
  `pnpm -r test`.
- E2E de UI web: `pnpm test:ui` — 8 specs y 30 condiciones con Playwright sobre
  Chromium sobre la app web. El `globalSetup` levanta de forma idempotente el
  stack local de Supabase, un contenedor Postgres y el backend Rust (build
  incremental con `cargo`, puerto 3002); cada test de datos empieza con una DB
  limpia. Prerequisitos en máquina nueva: `pnpm exec playwright install
  chromium` y el toolchain Rust (`cargo`). Tampoco corre dentro de
  `pnpm -r test`.
- E2E de Android: `pnpm test:android` — el flujo dorado de mobile con Maestro
  (`.maestro/flujo-dorado.yaml`, HU-89) contra el dev build en un emulador. El
  comando es el asistente `scripts/e2e-android.mjs`: reutiliza el servidor de
  desarrollo si ya hay uno escuchando en el puerto 8081 y si no lo levanta con
  `npx expo start` (deteniéndolo al terminar solo si él lo levantó), monta el
  puente USB (`adb reverse tcp:8081 tcp:8081`) para que el dev build del
  teléfono alcance Metro, resetea los datos de la app del dispositivo
  (`pm clear`: el SQLite local arranca vacío en cada corrida y no se acumulan
  cuentas duplicadas) y corre el flow; si no puede levantar el servidor,
  falla con un error explícito con la salida de Expo. Prerequisitos completos
  en `apps/mobile/README.md` (Maestro con el script oficial, Java 11+, Android
  SDK + emulador, `npx expo run:android`, `adb` en el PATH para el puente).
  Sin emulador el comando falla y con él el commit del gate.
- Gate anti-secretos: `pnpm check:secretos` — falla si un `.env` está trackeado
  por git.
- **Gate pre-commit (HU-89):** el hook con lefthook@2.3.3 (`lefthook.yml`,
  cadena secuencial de 10 pasos) corre en cada commit del autor el orden completo
  de verificación: build → tests rápidos → coverage web → secretos → lint de
  mobile → typecheck de mobile → integration → E2E web → E2E Android → coverage
  del backend. El detalle paso a paso está en `AGENTS.md` "Convenciones del
  repo"; los prerequisitos de los pasos pesados (emulador Android, DB de
  desarrollo) y el escape hatch `git commit --no-verify` están documentados en
  `apps/mobile/README.md` y `backend/README.md`.

## Qué NO va aquí

- Lógica de negocio en el backend/servidor: se duplicarían las reglas ⚠️ y
  aparecería el bug "dos implementaciones calculando distinto el mismo dinero".
- El archivo `FinWise.md`: no existe ni debe recrearse (backlog antiguo, fuera
  de este proyecto). Los IDs `(HU-xx)` son referencias históricas.
