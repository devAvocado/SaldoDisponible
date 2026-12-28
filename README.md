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
- `services/relay/` — el relay de sync delgado (Node, cero lógica de negocio):
  traduce HTTP a la semántica del contrato `OnlineAdapter` con el adapter
  postgres. Es el camino online actual de las apps (HU-101); el backend Rust
  lo sustituye con su auth (HU-106 a HU-108).
- `backend/` — el backend tonto en Rust (HU-105): API HTTP sobre la semántica
  del contrato `OnlineAdapter` con su driver propio (`sqlx`), sin auth
  (`user_id = null`) y cero lógica de negocio. Coexiste con el relay en su
  puerto propio (defecto 3002) hasta la migración de la web (HU-107). Fuera
  de los workspaces pnpm: su verificación es `cargo build`/`cargo test`.
- `storage.config.json` — selección de los adapters de storage del repo:
  sección `local` obligatoria y `online` opcional (sin ella el móvil opera
  100% offline; el relay exige la sección). Solo selección, cero secretos.
- `.env.example` — plantilla de las variables de credenciales que leen los
  adapters (solo nombres, sin valores). Los `.env` reales los ignora
  `.gitignore` en todo el monorepo.
- `scripts/` — gates de verificación del repo (no son tests ni build):
  `check-secretos.mjs` falla si un `.env` está trackeado por git.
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
- Camino online actual: el relay `services/relay/` (Node, delgado) sobre el
  adapter `postgres`, con **cero lógica de negocio en el servidor** — los
  cálculos son client-side en ambas apps. Las apps hablan con el API del relay
  y ningún cliente toca la DB. El backend Rust (`backend/`, HU-105 entregada)
  ya expone la misma semántica en su propio puerto y sustituye al relay con su
  auth en HU-106 a HU-108 (misma regla de cero lógica de negocio en el
  servidor).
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
  adapters SQLite y postgres y web): 155 tests.
- Integration tests: `pnpm test:integration` — el cableado app + dominio +
  storage sobre el adapter SQLite headless (9 condiciones) y sobre el adapter
  postgres con DB real en Docker (24 condiciones): 33 en total
  (`packages/integration-tests`, sin navegador). No corre dentro de
  `pnpm -r test`.
- E2E de UI web: `pnpm test:ui` — 8 specs y 30 condiciones con Playwright sobre
  Chromium sobre la app web. El `globalSetup` levanta de forma idempotente el
  stack local de Supabase, un contenedor Postgres y el relay; cada test de datos
  empieza con una DB limpia. Prerequisito único en máquina nueva: `pnpm exec
  playwright install chromium`. Tampoco corre dentro de `pnpm -r test`.
- Gate anti-secretos: `pnpm check:secretos` — falla si un `.env` está trackeado
  por git. El orden de verificación completo (build → test → secretos → lint de
  mobile → typecheck de mobile → integration → E2E web) está en `AGENTS.md`
  "Convenciones del repo".

## Qué NO va aquí

- Lógica de negocio en el backend/servidor: se duplicarían las reglas ⚠️ y
  aparecería el bug "dos implementaciones calculando distinto el mismo dinero".
- El archivo `FinWise.md`: no existe ni debe recrearse (backlog antiguo, fuera
  de este proyecto). Los IDs `(HU-xx)` son referencias históricas.
