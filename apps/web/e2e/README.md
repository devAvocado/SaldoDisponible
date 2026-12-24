# E2E de web (Playwright)

E2E de la app web con Playwright sobre Chromium real (HU-88, enabler de É1).
Vive fuera de `src/` a propósito: los tsconfigs de Angular y el scope de
Vitest solo enganchan `src/`, así que el E2E no afecta `ng build` ni `ng test`.

## Qué contiene

- `smoke.spec.ts` — el smoke de la Fase 1 de HU-88: el saludo del dominio
  (`Hola desde el dominio`, verificación de consumo de `@saldo-disponible/domain`)
  visible y una cuenta creada vía la UI de cuentas de HU-09 aparece en la lista
  con su saldo inicial y su total por moneda. Los selectores de cuentas se
  acotan a `app-cuentas` porque el `.env` local tiene credenciales de Supabase y
  el formulario de auth renderiza un segundo botón "Crear cuenta".
- `flujo-dorado.spec.ts` — el flujo dorado de la Fase 2 de HU-88: cuenta +
  gasto con comercio → historial. Crea una cuenta vía la UI, registra un gasto
  (monto `4500`, categoría "Comestible", comercio "Supermercado", fecha fija
  `2026-01-15`) y verifica la fila del historial (fecha, monto, categoría y
  comercio), el total por moneda del historial y la sección "Por comercio".
  Los selectores se acotan a `app-cuentas`/`app-gastos` y a los `data-testid`
  mínimos de `gastos.html` (`gasto-monto`, `gasto-comercio`, `gasto-fecha`,
  `gasto-guardar`, `gasto-fila`, `comercio-fila`, `historial-totales`).
  No verifica saldo en web: las cuentas son en memoria hasta HU-101 y la
  verificación de saldo contra el adapter real es la futura HU-102.

## Decisiones y reglas

- El `webServer` (config en la raíz de la app) levanta `pnpm start` en el puerto
  4200 con `reuseExistingServer: true` y timeout de 120 s: no duplica el server
  si el autor ya tiene uno abierto.
- El browser es el Chromium de Playwright (default); para usar el Chrome del
  sistema es una sola línea (`channel: 'chrome'` en el config). Prerequisito
  único en máquina nueva: `pnpm exec playwright install chromium`.
- Los specs **no verifican el saldo persistido**: las cuentas de web son en
  memoria y son transicionales hasta HU-101 (el adapter `postgres` les da
  persistencia). La verificación de saldo en la UI web al Build es la futura
  HU-102. El flujo dorado verifica el gasto en el historial y la sección por
  comercio, no el saldo de la cuenta.
- Cero lógica de negocio en el spec: solo navega y lee lo que la UI muestra. El
  dinero que se ve lo calcula el dominio en la app.

## Contrato / interfaz pública

- Comando: `pnpm test:e2e` desde la raíz del repo o `pnpm --filter web test:e2e`
  desde esta carpeta. No corre dentro de `pnpm -r test`: las suites de UI viven
  en el gate del pre-commit (HU-88/HU-89 de É1), no en el runner rápido.

## Qué NO va aquí

- Tests de presentación unitarios (viven en `src/` y corren con `ng test`).
- Integration tests del cableado app + dominio + storage (viven en
  `packages/integration-tests`, sin navegador).
- E2E de Android (Maestro, HU-89): vive en el gate del pre-commit con su propio
  setup.