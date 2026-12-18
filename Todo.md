# Todo.md — Sprint 1 (É0 · Fundaciones técnicas + cuenta de usuario)

> Derivado de `Backlog.md` (É0: HU-01 a HU-08) y las decisiones de producto de `AGENTS.md`.
> Orden sugerido de ejecución: HU-01 → HU-02 → HU-03 → HU-04 → HU-05 → HU-06 → (HU-07 y
> HU-08 en paralelo o al final del sprint, por decisión del autor dic 2026).
> Convenciones: ⚠️ = regla intocable (se codifica, no se "arregla").
> **Multi-moneda (dic 2026):** ₡ (defecto, colones enteros sin céntimos) y $ (USD opcional,
> centavos enteros) por registro; amounts enteros en minor units por moneda. Los rates de
> cambio son infra de adapters (fetch automático con cache offline), nunca del dominio.
> Ver `AGENTS.md` "Dinero".
> Referencias: `Backlog.md`, `Features.md`, `AGENTS.md`.

---

## HU-01 · Monorepo con dominio compartido (M · enabler)

- [x] Crear el workspace raíz de pnpm con `package.json` y `pnpm-workspace.yaml`.
- [x] Crear la estructura de carpetas: `packages/domain/`, `packages/storage/`, `apps/mobile/`, `apps/web/`.
- [x] Scaffold de `packages/domain/` como paquete TypeScript puro: sin dependencias de UI ni de storage (diseño hexagonal).
- [x] Scaffold de `packages/storage/` como paquete de contratos + adapters (vacío por ahora, se llena en HU-03/HU-04).
- [x] Scaffold de `apps/mobile/` con Expo (React Native).
- [x] Scaffold de `apps/web/` con Angular.
- [x] Configurar los aliases/importers para que ambas apps importen el mismo paquete de dominio.
- [x] Verificar con un caso mínimo: una función trivial del dominio importada desde las dos apps (sin duplicar lógica de negocio por plataforma).
- [x] Verificar que auth/membership no aparece en el dominio (queda fuera del paquete `packages/domain/`; vive en la capa de adapters).
- [x] Commit inicial del scaffold y actualización de `AGENTS.md` con los comandos que se agreguen en HU-06.

---

## HU-02 · Modelo de dinero multi-moneda en el dominio (M · enabler)

- [ ] Definir en el dominio el tipo de dinero: `Money { currency: 'CRC' | 'USD', amount: entero }` — el amount es entero en **minor units por moneda** (₡ = colones enteros sin céntimos, $ = centavos enteros con 2 decimales). Único para toda la app.
- [ ] Escribir las operaciones básicas sobre el tipo (suma, resta) garantizando que nunca producen decimales **en ninguna de las dos monedas** y que no mezclan monedas sin una conversión explícita como input.
- [ ] Escribir el reparto de períodos sobre el tipo, con redondeo hacia arriba y sin decimales (preparación para HU-27), con el redondeo definido por moneda.
- [ ] Tests del dominio: ninguna operación (suma, resta, reparto de períodos) produce decimales en ₡ ni en $.
- [ ] Tests del dominio: no se puede operar entre monedas distintas sin una conversión explícita como input (el dominio nunca busca ni persiste rates).
- [ ] Documentar en el contrato de storage los tipos por motor: `INTEGER` en SQLite, `BIGINT` en Postgres/SQL Server, `Long` en Mongo (se aplicará en HU-03/HU-04).
- [ ] Verificar que ningún tipo intermedio (`number` con decimales, float) se cuela en las firmas del dominio.
- [ ] Nota: los rates de cambio (₡↔$) son infra de adapters (fetch automático con cache offline), nunca del dominio. El Sprint 1 solo reserva el tipo y el campo `currency`; el fetch se implementa con la primera conversión de montos de distintas monedas (fuente decidida: Frankfurter con `providers=bccr`, ver `AGENTS.md` "Dinero").

---

## HU-03 · Contratos de storage con scope y sync (M · enabler)

- [ ] Definir el contrato `OnlineAdapter` como puerto hexagonal (sin lógica de negocio).
- [ ] Definir el contrato `LocalStore` como puerto hexagonal (sin lógica de negocio).
- [ ] Añadir `book_id` (scope personal o conjunto) a cada registro del contrato de storage, aunque hoy sea usuario único.
- [ ] Añadir `currency` (₡ o $) a cada registro del contrato de storage, con el monto como entero en minor units por moneda (misma reserva "gratis desde el día 1" que `book_id`).
- [ ] Añadir `updated_at` por registro para last-write-wins por registro.
- [ ] Definir el identificador `user_id` del cliente como **nullable**: `null` = uso sin autenticarse (DB personal), caso normal del adapter.
- [ ] Definir la operación pull "desde timestamp": trae registros con `updated_at > last_synced_at`.
- [ ] Definir el push idempotente por registro, **sin transacciones multi-registro** (compatible con Mongo standalone).
- [ ] Verificar cero lógica de negocio en los contratos: el manejo de sync (`last_synced_at` vs `last_change_at`, cola de cambios, aviso de conflicto) lo hace el adapter cliente, no el contrato.
- [ ] Verificar que el dominio nunca ve el `user_id` ni el `book_id` como identidad (solo datos financieros).
- [ ] Redactar el contrato sin asumir identidad implícita ("un miembro confirma", no "el usuario confirma").

---

## HU-04 · Adapter local SQLite + suite de conformidad (M · enabler)

- [ ] Implementar el adapter `LocalStore` sobre expo-sqlite en `packages/storage/adapters/sqlite/` (o nombre equivalente del defecto del móvil).
- [ ] Escribir la tabla de registros con dinero `INTEGER`, `currency`, `book_id`, `updated_at` y campos de sync (`updated_at`, cola de cambios).
- [ ] Implementar pull "desde timestamp" (`updated_at > last_synced_at`) en el adapter local.
- [ ] Implementar push idempotente por registro en el adapter local.
- [ ] Escribir `conformance-tests.ts` como suite única que todo adapter deba pasar:
  - [ ] Dinero entero en minor units por motor y moneda (₡ colones, $ centavos).
  - [ ] `currency` en cada registro.
  - [ ] `book_id` (scope) en cada registro.
  - [ ] `updated_at` por registro para LWW.
  - [ ] Pull desde timestamp.
  - [ ] Push idempotente por registro (sin transacciones multi-registro).
  - [ ] Cero lógica de negocio (persistencia pura).
- [ ] Pasar la suite de conformidad con el adapter local SQLite.
- [ ] Documentar en la suite que se mantiene al día cuando cambie el contrato (regla de AGENTS.md).

---

## HU-05 · Selección de adapter vía config (S · enabler)

- [ ] Crear `storage.config.json` en la raíz del proyecto.
- [ ] Implementar `registry.ts` que resuelve el adapter por nombre desde el config.
- [ ] Registrar el adapter local (`sqlite`) como defecto del móvil.
- [ ] Verificar que **sin sección `online`** en el config, el móvil opera 100% offline con el adapter local.
- [ ] Documentar la estructura para agregar adapters futuros en `packages/storage/adapters/<nombre>/` (postgres, mongo, mssql; la DB se aprovisiona por fuera del repo).

---

## HU-06 · Tests automatizados con comando documentado (S · enabler)

- [ ] Configurar el runner de tests en el monorepo (dominio + storage), coherente con pnpm workspaces.
- [ ] Escribir los tests dedicados de las reglas ⚠️ del dominio en `packages/domain/` (se rompen en CI si alguien las "arregla").
- [ ] Escribir los tests dedicados de las reglas de moneda del dominio: sin decimales en ninguna operación y sin mezclar monedas sin conversión explícita.
- [ ] Escribir los tests de la capa de storage que cubran la suite de conformidad (HU-04) y el contrato de dinero entero por moneda (HU-02).
- [ ] Ejecutar la suite completa y verificar que pasa en verde.
- [ ] Documentar en `AGENTS.md` los comandos exactos de build/test, incluyendo el orden de verificación (regla de "Convenciones del repo").
- [ ] Configurar que CI (o el comando de verificación documentado) falle si los tests de reglas ⚠️ o de moneda se rompen.

---

## HU-07 · Cuenta para compartir: registro, sesión y re-login biométrico (M · 🆕 · enabler)

> Solo aplica cuando hay auth configurado (compartir o sync entre dispositivos). El uso de
> una sola persona sigue funcionando sin autenticarse (HU-08). Auth = Supabase, en la capa de
> adapters/infraestructura, fuera del hexágono.

### Registro y sesión
- [ ] Integrar Supabase como capa de auth (registro, login, JWT) en la capa de adapters — nunca en el dominio.
- [ ] Implementar el registro de cuenta desde la app con datos nuevos y el flujo de confirmación/validación del proveedor.
- [ ] Implementar inicio de sesión explícito con credenciales; error claro sin revelar detalles internos si son incorrectas.
- [ ] Persistir la sesión entre aperturas de la app: al reabrir, el usuario sigue logueado sin re-ingresar credenciales.

### Cierre de sesión y re-login
- [ ] Implementar cierre de sesión explícito.
- [ ] Implementar re-login rápido con biometría (huella / Face ID) vinculada a la cuenta, sin re-escribir usuario y contraseña (móvil).
- [ ] En web (sin biometría nativa): re-login con credenciales — paridad móvil/web por cuenta/sesión, no por mecanismo.

### Fronteras y caveats
- [ ] Verificar que el dominio nunca ve el `user_id` ni el estado de sesión (mismo criterio de HU-08).
- [ ] Verificar que el uso de una sola persona sigue funcionando sin autenticarse (HU-08).
- [ ] Manejar y documentar el caveat de Supabase free tier: se pausa tras 7 días de inactividad; con uso normal no se duerme (abrir la app genera actividad); la app comunica el estado de la cuenta sin romper el flujo local.

---

## HU-08 · Uso sin autenticación para una sola persona (M · 🆕 · enabler)

- [ ] Verificar que la app funciona sin autenticarse: la DB es personal, el adapter se instancia con `user_id = null` (caso normal del contrato de HU-03).
- [ ] Verificar que sin pareja configurada la UI es la de hoy (monousuario), sin cambios.
- [ ] Verificar con tests que no estar logueado no cambia ningún cálculo ni regla ⚠️: el dominio nunca ve el `user_id`; solo cambia qué zonas pueden sincronizar.
- [ ] Documentar el comportamiento "sin auth" como el camino principal (self-hosted: el usuario es dueño de su DB).

---

## Verificación de cierre del Sprint 1

- [ ] Las 8 historias de É0 tienen sus criterios de aceptación cubiertos por tests o verificación manual.
- [ ] `pnpm build` y `pnpm test` (comandos documentados en `AGENTS.md`) pasan en verde.
- [ ] Las reglas ⚠️ del dominio tienen tests dedicados y no se pueden "arreglar" sin romper CI.
- [ ] Las reglas de moneda (sin decimales por moneda, sin mezclar monedas sin conversión explícita) tienen tests dedicados.
- [ ] `AGENTS.md` actualizado con los comandos exactos y su orden de verificación.
- [ ] El monorepo compila con dominio puro compartido entre `apps/mobile` y `apps/web` (sin duplicar lógica de negocio).