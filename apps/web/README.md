# web

App Angular. Solo online: sin store local; sin conexión la app lo comunica (no
hay fallback).

## Qué contiene

- `src/app/app.ts` + `src/app/app.html` — componente raíz; muestra
  `saludoDesdeDominio()` de `@saldo-disponible/domain` (verificación HU-01 de
  consumo del dominio compartido).
- El resto del scaffold Angular estándar (`src/`, `public/`, configs de
  TypeScript y Angular).

## Decisiones y reglas

- El backend es tonto: auth + persistencia + relay de sync. Cero lógica de
  negocio en el servidor; los cálculos son client-side en ambas apps.
- En web el backup es la DB online (no hay export local como en mobile).
- El auth solo se requiere para compartir (Modo Pareja o sync entre
  dispositivos); el uso de una sola persona funciona sin autenticarse.

## Contrato / interfaz pública

- Consume el dominio con `@saldo-disponible/domain` (workspace `workspace:*`).
- Build: `ng build` en esta carpeta, o `pnpm -r build` desde la raíz del repo.

## Qué NO va aquí

- Lógica de negocio: vive en `packages/domain` y se importa.
- Store local/offline: web es solo online por diseño; el `LocalStore` aplica al
  móvil.
