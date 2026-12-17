# AGENTS.md — SaldoDisponible

App de finanzas personales (local-first, open source) para uso del autor y como proyecto de portfolio.
Repo: `github.com/devAvocado/SaldoDisponible` · Licencia **MIT** · Hash del repo: **SHA-1** (decisión final, no cambiar).

## Estado actual

- **Solo documentación.** No hay código todavía: sin `package.json`, sin monorepo scaffolded, sin CI.
- El primer paso cuando se implemente es crear el monorepo con la estructura de abajo y arrancar por `packages/domain` con los tests de las reglas ⚠️.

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
2. Redactar reglas ⚠️ sin asumir identidad implícita: "un miembro confirma", "el plan se
   pausa" — el dominio opera sobre datos; no escribir asunciones de identidad en sus textos
   ni en sus firmas (no pasar user-id a las funciones puras, solo datos financieros).
3. Mantener el dominio libre de identidad (ya es así): auth y membership viven en la capa
   de infraestructura/adapters.

## Stack (decidido, no reabrir)

- **Monorepo pnpm workspaces** con dominio TypeScript compartido entre las dos apps:
  ```
  packages/domain/    # reglas puras TS + tests (sin dependencias de UI ni de storage)
  packages/storage/   # contratos + adapters (ver abajo)
  apps/mobile/        # Expo (React Native)
  apps/web/           # Angular
  ```
- El dominio se escribe **una sola vez** y lo consumen ambas apps. Nunca duplicar lógica de negocio por plataforma: es el bug peor posible en una app de dinero.

## Arquitectura de almacenamiento (decidida)

- **Backend tonto (cuando exista):** auth + persistencia + relay de sync. **Cero lógica de
  negocio en el servidor**: si el servidor calculara, se duplicarían las reglas ⚠️ y aparecería
  el bug "peor posible" (dos implementaciones calculando distinto el mismo dinero). Los
  cálculos son **client-side en ambas apps** — el camino crítico es la decisión de compra, que
  ocurre frecuentemente sin conexión; el backend no puede estar en ese camino. El auth es
  infraestructura de los adapters, nunca del dominio (el diseño es hexagonal: núcleo puro en
  el centro, puertos = contratos de storage, adapters intercambiables). El backend solo se
  justifica como fuente de verdad de la web (que es solo online) y sync opcional del móvil.
- Dos contratos, no uno: `OnlineAdapter` (DBs en la nube) y `LocalStore` (store offline).
- **Móvil (Expo):** híbrido offline-first. Escrituras siempre a SQLite local (expo-sqlite, defecto) → cola de cambios pendiente → push cuando hay conexión; pull al abrir/entrar a primer plano. Con `storage.config.json` sin sección `online`, el móvil funciona 100% offline.
- **Web (Angular):** solo online. Sin store local; sin conexión la app lo comunica (no hay fallback).
- Adapters se agregan en `packages/storage/adapters/<nombre>/`; el nombre se selecciona en `storage.config.json` vía `registry.ts`.
- **Suite de conformidad única** (`conformance-tests.ts`): todo adapter debe pasarla. Mantenerla al día cuando el contrato cambie.
- Adapters remotos hablan con un microservicio/API (TLS), **nunca** conexión directa a la DB desde el cliente.
- Conflictos de sync: **last-write-wins por registro** con `updated_at`.
- Backups (móvil): export completo desde SQLite local con schema versionado; el mismo mecanismo sirve para restore. En web el backup es la DB online.
- Aportes automáticos de ahorro y transacciones recurrentes: generación **determinista e idempotente por período** al abrir la app (sin scheduler en background). El push pendiente no debe duplicar generados ya.

### Backend online: Supabase (plan — se construye con pedido explícito)

Candidato primario para el "backend tonto": **Supabase free** como implementación de
`OnlineAdapter`. No se construye aún; solo se justifica con la app web (que es solo online)
o con el Modo Pareja. El MVP móvil sigue funcionando 100% offline sin backend.

- **Qué da gratis y encaja en el hexágono:** Postgres gestionado (500 MB free sobran: el
  dataset es <2 MB), Supabase Auth (dos cuentas pre-existentes para pareja) y **RLS por
  `book_id`** — el sharing de pareja resuelto en la capa de infraestructura, nunca en el
  dominio. La app habla con PostgREST (API HTTP + TLS sobre Postgres), no con la DB
  directa: se respeta la regla de adapters remotos.
- **El contrato de storage NO cambia:** Supabase es solo un adapter más de `OnlineAdapter`.
  El diseño queda abierto para cualquier DB (fallback: Postgres propio o un backend propio
  con el mismo contrato, sin tocar las apps).
- **Cero lógica de negocio en el server (se preserva la regla ⚠️):** auth y RLS son
  infraestructura; el manejo de sync (`last_synced_at` vs `last_change_at`, cola de cambios,
  aviso de conflicto al reconectar) lo hace el **adapter cliente**, no la DB. Como mucho,
  un trigger trivial de `updated_at`.
- **Caveats del free tier (documentados, aceptados):**
  - El proyecto se **pausa tras 7 días sin actividad en la DB**. Con uso normal no se
    duerme: el pull al abrir/entrar a primer plano cuenta como actividad. El caso borde
    real: una semana sin abrir la app → el primer sync tarda unos minutos en restaurar
    (retraso puntual, no caída).
  - Backups limitados: el mecanismo de export/backup del móvil queda como red de seguridad.
  - No pide tarjeta (a diferencia de las opciones VPS free tipo Oracle).
- **Decisión de Modo Pareja que se revisa con Supabase:** el modelo "cada quien despliega
  su server propio con su DB y backend" pasa a ser **un mismo proyecto compartido** por la
  pareja (2 usuarios de auth, RLS por libro). Se confirma al implementar el Modo Pareja.
- **Dinero:** BIGINT en Postgres, como ya está decidido arriba.

## Dinero

- Moneda única: **colones costarricenses (₡)**, siempre **enteros sin céntimos** en todo el contrato de storage (INTEGER en SQLite, BIGINT en Postgres). Ningún adapter introduce decimales por accidente.

## Reglas de negocio frecuentes (verificar contra Features.md antes de codificar)

- Datos manuales del usuario (simulador tasa 0, advertencia de límite modo B, regla 30% de deudas) **solo se usan para el cálculo**: nunca se persisten como transacciones ni entran al historial/insights.
- Si el usuario tiene menos de 3 meses de datos reales, la app le pregunta y le indica que el modo manual **no es recomendable**.
- El Modo Emergencia se activa y desactiva **manualmente**; la app nunca lo apaga sola.
- Las deudas con intereses son full manuales: la app no calcula intereses ni genera calendarios de cuotas.

## Convenciones del repo

- Documentación y textos de producto en español.
- No hay comandos de build/test aún; cuando se agreguen, documentarlos aquí con el comando exacto (incluyendo el orden de verificación).