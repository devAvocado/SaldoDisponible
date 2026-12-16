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
- **MVP acordado:** las 🟢 de Features.md **más 3 🆕 base** sin las que el MVP queda incompleto: saldo inicial de cuentas (sin él todo se calcula sobre base falsa), campo comercio en gastos y modo de advertencia configurable de límite. El resto de ⏳/🆕 (sistema de planes de ahorro, deudas, Modo Emergencia, insights de gasto, 50/30/20 y 30%) es futuro: no implementar sin pedido explícito.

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

- Dos contratos, no uno: `OnlineAdapter` (DBs en la nube) y `LocalStore` (store offline).
- **Móvil (Expo):** híbrido offline-first. Escrituras siempre a SQLite local (expo-sqlite, defecto) → cola de cambios pendiente → push cuando hay conexión; pull al abrir/entrar a primer plano. Con `storage.config.json` sin sección `online`, el móvil funciona 100% offline.
- **Web (Angular):** solo online. Sin store local; sin conexión la app lo comunica (no hay fallback).
- Adapters se agregan en `packages/storage/adapters/<nombre>/`; el nombre se selecciona en `storage.config.json` vía `registry.ts`.
- **Suite de conformidad única** (`conformance-tests.ts`): todo adapter debe pasarla. Mantenerla al día cuando el contrato cambie.
- Adapters remotos hablan con un microservicio/API (TLS), **nunca** conexión directa a la DB desde el cliente.
- Conflictos de sync: **last-write-wins por registro** con `updated_at`.
- Backups (móvil): export completo desde SQLite local con schema versionado; el mismo mecanismo sirve para restore. En web el backup es la DB online.
- Aportes automáticos de ahorro y transacciones recurrentes: generación **determinista e idempotente por período** al abrir la app (sin scheduler en background). El push pendiente no debe duplicar generados ya.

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