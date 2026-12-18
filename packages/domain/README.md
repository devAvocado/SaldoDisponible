# @saldo-disponible/domain

Reglas puras TS de la app: el único lugar donde vive la lógica de negocio.

## Qué contiene

- `src/index.ts` — entry point público. Hoy solo `saludoDesdeDominio()`, una
  función trivial del scaffold (HU-01) que verifica que ambas apps importan el
  mismo paquete de dominio; se sustituye por el dominio real desde HU-02.

## Decisiones y reglas

- Fuente de verdad: `Features.md` (raíz del repo). Las reglas marcadas ⚠️ son
  decisiones de producto intocables: nunca se "arreglan", se preservan.
- El dominio es puro y opera sobre datos: no conoce identidad, usuarios, UI ni
  storage. No pasar user-id a las funciones puras, solo datos financieros.
- El tipo de dinero será `Money { currency, amount: entero }` (HU-02): la moneda
  es parte del tipo y ninguna operación mezcla monedas sin una conversión
  explícita como input.

## Contrato / interfaz pública

- Se consume con `import { ... } from '@saldo-disponible/domain'` (workspace
  `workspace:*` desde ambas apps).
- Build a `dist/` con `tsc` (ESM, strict, NodeNext). Sin dependencias de runtime.

## Qué NO va aquí

- UI, storage, auth/membership, `user_id`: todo eso es capa de adapters o de las
  apps. El dominio no sabe quién usa la app.
- Rates de cambio: son infra de adapters. El dominio recibe el rate como dato
  cuando necesita convertir; nunca lo busca ni lo persiste por sí solo.
