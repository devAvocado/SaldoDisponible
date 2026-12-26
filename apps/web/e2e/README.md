# E2E de web (Playwright)

E2E de la app web con Playwright sobre Chromium real (HU-88, enabler de É1;
expansión a los flujos de É1 con HU-104). Vive fuera de `src/` a propósito: los
tsconfigs de Angular y el scope de Vitest solo enganchan `src/`, así que el E2E
no afecta `ng build` ni `ng test`.

## Mapa de cobertura (8 specs)

### HU-88 (Fases 1 y 2)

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

### É1 (HU-104)

- `ingresos.spec.ts` — ingresos de É1: ingreso puntual y recurrente registrados
  y editados/borrados vía la UI (filas con `ingreso-fila`, botones con
  `ingreso-editar`/`ingreso-eliminar`/`ingreso-guardar`), el aviso de
  corrección de monto y el orden de validación del formulario.
- `gastos-correcciones.spec.ts` — correcciones de gastos: editar un gasto
  (precarga del formulario y aviso ⚠️ de "Estás corrigiendo el monto de un
  gasto ya registrado"), borrado con confirmación ("¿Seguro?") y drill-down por
  comercio con su total del período visible (este mes ↔ todas las compras).
- `cuentas-categorias.spec.ts` — cuentas y categorías de É1: edición y borrado
  de cuenta (el borrado solo existe mientras se edita y no pide confirmación),
  los avisos ⚠️ de la estimación anual por tasa (nunca se suma al saldo ni se
  guarda como registro), la fidelidad histórica del renombrado de categorías
  (el gasto conservado mantiene su etiqueta original) y la visualización
  multi-moneda ₡/$ con totales por moneda sin mezclar.
- `validaciones.spec.ts` — validaciones negativas de los cuatro formularios
  (gastos, ingresos, cuentas, categorías): datos incompletos o inválidos
  (montos vacíos/negativos/no enteros, cuenta o categoría faltante, nombre
  vacío, fecha inválida, tasa inválida) se rechazan con su mensaje de apoyo
  literal y nada se registra; con datos válidos sí se registra.
- `auth.spec.ts` — auth E2E contra el stack Supabase local que sube el
  globalSetup: registro con correo único → sesión directa (en el stack local
  "Confirm email" está desactivado), cierre de sesión, validación local
  (correo → contraseña de menos de 6 caracteres) y login con un correo no
  registrado → "Correo o contraseña incorrectos". Si la app carga sin
  credenciales de Supabase (notice de "falta configurar Supabase"), el spec se
  salta con una razón explícita: la app funciona sin cuenta (HU-08).

### É1 · Sprint 3 (HU-14)

- `tarjetas.spec.ts` — tarjetas de crédito y débito vía la UI de `app-tarjetas`:
  una tarjeta de crédito con su límite, días de gracia y día de corte
  (select 1–28 con su texto de apoyo), la liga de una tarjeta de débito a una
  cuenta existente y la cuenta creada con saldo inicial 0 cuando no hay ninguna
  (verificada en `app-cuentas`), la edición con precarga del formulario y el
  borrado, las validaciones negativas (límite y días de gracia negativos con su
  mensaje de apoyo literal) y la convivencia multi-moneda ₡/$ con sus montos por
  moneda sin mezclar. El texto de apoyo de la sección verifica que nunca se
  guardan números de tarjeta ni CVV. Las tarjetas de web son en memoria hasta
  HU-101 (mismo caveat que las cuentas): los specs verifican comportamiento de
  la UI y son reworkables tras HU-101. No requiere Supabase.

## Decisiones y reglas

- El `webServer` (config en la raíz de la app) levanta `pnpm start` en el puerto
  4200 con `reuseExistingServer: true` y timeout de 120 s: no duplica el server
  si el autor ya tiene uno abierto.
- El `globalSetup` (`global-setup.mjs`) levanta el stack local de Supabase de
  forma idempotente (`supabase start` sale 0 sin tocar nada si ya está
  corriendo). Lo requiere el spec de auth; el resto de los specs funciona sin
  él. Prerequisitos para el auth spec: CLI de Supabase + Docker corriendo.
- El browser es el Chromium de Playwright (default); para usar el Chrome del
  sistema es una sola línea (`channel: 'chrome'` en el config). Prerequisito
  único en máquina nueva: `pnpm exec playwright install chromium`.
- Los specs **no verifican el saldo persistido**: las cuentas de web son en
  memoria y son transicionales hasta HU-101 (el adapter `postgres` les da
  persistencia). La verificación de saldo en la UI web al Build es la futura
  HU-102. Los specs de É1 verifican comportamiento de la UI y son
  **reworkables tras HU-101**: cuando las cuentas persistan, las assertions de
  saldo y de round-trip se pueden endurecer sin reescribir los flujos.
- El banner offline de Modo Pareja está fuera de alcance (no hay modo pareja
  aún): los specs no lo cubren.
- Cero lógica de negocio en el spec: solo navega y lee lo que la UI muestra. El
  dinero que se ve lo calcula el dominio en la app.
- Los testids de los templates son mínimos y de acceso (cuentas, ingresos,
  categorías, gastos, tarjetas): cero lógica en los templates, solo
  identificadores para los selectores del E2E. Los botones de fila de gastos
  (Editar/Eliminar) no llevan testid y se selectean por rol dentro de la fila.

## Contrato / interfaz pública

- Comando desde la raíz del repo: `pnpm test:ui` (alias de
  `pnpm --filter web test:e2e` → `playwright test`). Desde esta carpeta:
  `pnpm test:e2e`. No corre dentro de `pnpm -r test`: las suites de UI viven
  en el gate del pre-commit (HU-88/HU-89 de É1), no en el runner rápido; los
  counts del runner de tests rápidos quedan intactos.

## Qué NO va aquí

- Tests de presentación unitarios (viven en `src/` y corren con `ng test`).
- Integration tests del cableado app + dominio + storage (viven en
  `packages/integration-tests`, sin navegador).
- E2E de Android (Maestro, HU-89): vive en el gate del pre-commit con su propio
  setup.