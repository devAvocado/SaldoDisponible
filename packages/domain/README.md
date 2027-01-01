# @saldo-disponible/domain

Reglas puras TS de la app: el único lugar donde vive la lógica de negocio.

## Qué contiene

- `src/money.ts` — modelo de dinero multi-moneda (HU-02): tipo `Money { currency:
  'CRC' | 'USD', amount: entero }`, constructor validado por moneda, suma y
  resta que se niegan a mezclar monedas, reparto de períodos con redondeo hacia
  arriba y conversión que exige el rate como input explícito.
- `src/index.ts` — entry point público; reexporta el módulo de dinero y conserva
  `saludoDesdeDominio()`, la función trivial del scaffold (HU-01) que verifica
  que ambas apps importan el mismo paquete. Se retirará cuando las apps
  consuman el dominio real.
- `test/money.test.ts` — tests del modelo de dinero (runner nativo de Node, cero
  dependencias): sin decimales en ₡ ni en $, sin mezclar monedas sin conversión
  explícita, reparto con redondeo hacia arriba y conversión no destructiva.
- `test/reglas-criticas.test.ts` — tests dedicados de las reglas ⚠️ del dinero
  (HU-06): ninguna operación produce decimales en ₡ ni en $, la moneda es parte
  del tipo y no se mezclan sin conversión explícita, `convertir` nunca sobrescribe
  el original (las conversiones son solo para agregación/visualización) y la
  conversión depende solo del rate explícito como input (fidelidad histórica).
  Se rompen si alguien "arregla" una regla ⚠️.
- `src/cuentas.ts` — cuentas con saldo inicial (HU-09): tipo `Cuenta`
  (nombre, `saldoInicial: Money`, tasa opcional y monto mínimo opcional),
  `crearCuenta` validado (saldo ≥ 0, tasa ≥ 0, id y nombre no vacíos),
  `saldosPorMoneda` (agrega por moneda sin mezclar) y `estimacionAnual`
  (pura: `saldo × tasa/100` redondeada a entero de la misma moneda, nunca toca
  el saldo original).
- `test/cuentas.test.ts` — tests de cuentas (validaciones, agregación por
  moneda, pureza de la estimación) y la regla ⚠️ de que la tasa nunca entra en
  operaciones de dinero ni se persiste como registro.
- `src/ingresos.ts` — ingresos periódicos y puntuales (HU-10): tipo
  `TipoDeMovimiento` (`'ingreso' | 'gasto'`; el campo `tipo` queda reservado
  para categorías de gasto), tipo `Frecuencia`
  (`'semanal' | 'quincenal' | 'mensual'`), tipos `IngresoPuntual`,
  `IngresoRecurrente` e `InstanciaIngreso`. Constructores validados (monto
  entero > 0, cuenta con id no vacío, fecha es un día calendario válido y se
  normaliza a medianoche UTC), `instanciasVencidas` (el motor puro del
  generador: semanal `fechaInicio + 7k` días; quincenal anclada a los días 1 y
  15 del calendario; mensual con clamp al último día del mes, incluido año
  bisiesto; horizonte desde `fechaInicio` hasta hoy + fin del mes actual; ids
  deterministas `${serieId}#${indice}` con índice 0-based),
  `esInstanciaDeSerie(id, serieId)` (HU-11: reconoce la convención de id del
  generador con `startsWith(`${serieId}#`)`, para que la UI distinga instancias
  de series) y `totalDeIngresosPorMoneda` (agrega por moneda sin mezclar, misma
  técnica que `saldosPorMoneda`).
- `test/ingresos.test.ts` — tests de ingresos: validaciones de los
  constructores, las tres frecuencias (anclaje de calendario quincenal, clamp
  mensual con bisiesto), horizonte fin-del-mes, determinismo de ids y fechas,
  estabilidad de las instancias regeneradas y la convención de ids de
  `esInstanciaDeSerie`.
- `src/gastos.ts` — gastos con comercio (HU-12): tipo `Gasto` con `crearGasto`
  (valida id, cuenta, categoría y monto entero positivo; la fecha se normaliza a
  medianoche UTC del día calendario, mismo patrón que los ingresos). `categoria`
  es obligatoria y se guarda como texto; `subcategoria`, `detalle` y `comercio`
  son opcionales (texto libre en HU-12) y solo se incluyen como keys si se
  proveen. `CATEGORIAS_DEFAULT` es la constante congelada con las 11 categorías
  por defecto del doc — el gasto guarda el nombre como texto, sin catálogo
  persistente ni CRUD de categorías (esa gestión es HU-13); la UI de las apps la
  consume como lista de selección. `totalDeGastosPorMoneda` agrega por moneda
  sin mezclar, misma técnica que `saldosPorMoneda`.
- `test/gastos.test.ts` — tests de gastos: validaciones del constructor,
  normalización de fecha, presencia/ausencia de los opcionales y agregación por
  moneda.
- `src/pools.ts` — pool de crédito compartido (HU-15): tipo `Pool` con
  `nombre`, `moneda` y `limiteCredito: Money` (línea de crédito con límite y
  moneda propios), `crearPool` validado (id y nombre no vacíos, límite entero
  ≥ 0 de la misma moneda del pool, `actualizadoEn` entero seguro),
  `validarLigaduraTarjetaPool(tarjeta, pool)` (la tarjeta de crédito solo se
  liga a un pool de la misma moneda; el check estructural tipo↔poolId vive
  también en el esquema de los 3 motores) y `limiteDisponibleDelPool(pool,
  tarjetas, gastosDeTarjeta)` puro: límite del pool menos la suma de los
  gastos de las tarjetas ligadas al mismo pool (cero lógica de negocio por
  tarjeta suelta; verificado por mutación en la suite del dominio).
- `src/tarjetas.ts` — tarjetas de crédito y débito (HU-14): tipo
  `TipoDeTarjeta` (`'credito' | 'debito'`), tipo `Tarjeta` y `crearTarjeta`
  validado. El día de corte es un entero 1–28 con defecto 15 y aplica a ambos
  tipos (válido en cualquier mes). Crédito exige `poolId` no vacío (liga la
  tarjeta a un pool desde HU-15, sustituyendo el límite individual) y
  `diasDeGracia` (entero ≥ 0) y no lleva cuenta obligatoria; débito exige
  `cuentaId` no vacío y rechaza pool y gracia. El dominio solo guarda datos de
  referencia de la tarjeta: nunca ve números de tarjeta ni CVV (esa regla vive
  en las apps y en el esquema del adapter, con su test de allow-list de
  columnas extendida a `pools` y `tarjetas`).

- `test/pools.test.ts` — tests del pool (HU-15): validaciones de `crearPool`,
  la ligadura tarjeta↔pool por moneda y el límite disponible del pool con
  varias tarjetas ligadas y gastos de tarjetas de hermanas del mismo pool.
- `test/tarjetas.test.ts` — tests de tarjetas (validaciones por tipo, día de
  corte 1–28 con defecto 15 y la ligadura al pool desde HU-15).

## Decisiones y reglas

- Fuente de verdad: `Features.md` (raíz del repo). Las reglas marcadas ⚠️ son
  decisiones de producto intocables: nunca se "arreglan", se preservan.
- El dominio es puro y opera sobre datos: no conoce identidad, usuarios, UI ni
  storage. No pasar user-id a las funciones puras, solo datos financieros.
- Dinero multi-moneda (HU-02): ₡ (CRC, defecto, colones enteros sin céntimos) y
  $ (USD, centavos enteros). El `amount` es siempre entero en minor units de su
  moneda; el constructor rechaza decimales, así que decimales no existen en el
  modelo y ninguna firma intermedia los arrastra.
- La moneda es parte del tipo: suma/resta entre monedas distintas lanzan error.
  La única ruta entre monedas es `convertir`, que exige el rate como input
  explícito. El dominio nunca busca ni persiste rates: son infra de adapters
  (Frankfurter con `providers=bccr` y cache offline).
- ⚠️ Fidelidad histórica: el recálculo nunca re-convierte datos viejos con el
  rate de hoy; un registro conserva su moneda original y el rate usado al
  registrarse.
- ⚠️ Las conversiones son solo para agregación/visualización: `convertir`
  devuelve un `Money` nuevo y nunca sobrescribe el registro original
  (`Money` es inmutable, congelado).
- El reparto de períodos (preparación para HU-27) redondea hacia arriba por
  período, siempre en minor units de la moneda: sin decimales en ₡ ni en $.
- ⚠️ La tasa de interés de una cuenta es **solo informativa** (HU-100, regla de
  Features.md §1): es un porcentaje opcional, nunca un `Money`; la estimación
  anual es texto de apoyo para las pantallas, se redondea a entero de la misma
  moneda y nunca se suma al saldo/presupuesto ni se persiste como registro.
- El `rate` de `convertir` se expresa en mayor-units de la moneda destino por
  cada 1 mayor-unit de la moneda origen (la forma que devuelve Frankfurter); el
  resultado se redondea a entero en minor units de destino.

## Contrato / interfaz pública

- Se consume con `import { ... } from '@saldo-disponible/domain'` (workspace
  `workspace:*` desde ambas apps).
- API de dinero: `crearMoneda(currency, amount)`, `sumar`, `restar`,
  `repartirEnPeriodos(monto, periodos)`, `convertir(monto, rate, destino)`.
- API de cuentas: `crearCuenta(id, nombre, saldoInicial, tasa?, montoMinimo?, actualizadoEn?)`,
  `saldosPorMoneda(cuentas)` y `estimacionAnual(saldo, tasaPorCiento)`.
- API de ingresos (HU-10): `crearIngresoPuntual(id, monto, cuentaId, fecha, actualizadoEn?)`,
  `crearIngresoRecurrente(id, monto, cuentaId, frecuencia, fechaInicio, actualizadoEn?)`,
  `instanciasVencidas(serie, fechaHoy)`, `esInstanciaDeSerie(id, serieId)` y
  `totalDeIngresosPorMoneda(ingresos)`.
  La moneda del ingreso es la moneda de su cuenta destino: cero conversión
  implícita al asignar.
- API de gastos (HU-12): `crearGasto(id, monto, cuentaId, fecha, categoria,
  subcategoria?, detalle?, comercio?, actualizadoEn?)`, la constante
  `CATEGORIAS_DEFAULT` y `totalDeGastosPorMoneda(gastos)`. El gasto se vincula
  a una cuenta y toma su moneda de ahí (cero conversión implícita al asignar).
- API de pools (HU-15): `crearPool(id, nombre, moneda, limiteCredito,
  actualizadoEn?)`, `validarLigaduraTarjetaPool(tarjeta, pool)` y
  `limiteDisponibleDelPool(pool, tarjetas, gastosDeTarjeta)` (todos puros; el
  límite del pool se expresa en la moneda del pool sin conversión implícita).
- API de tarjetas (HU-14, con el pool de HU-15): `crearTarjeta(id, nombre, tipo,
  moneda, diaDeCorte?, poolId?, diasDeGracia?, cuentaId?, actualizadoEn?)`. La
  tarjeta de crédito se liga a un pool por `poolId` (la app valida la moneda
  tarjeta↔pool antes de guardar; el CHECK estructural tipo↔poolId está en los
  esquemas de los 3 motores); el día de corte aplica defecto 15 si se omite y se
  valida como entero 1–28. La tarjeta es un dato de referencia del contrato de
  storage, no un registro del historial.
- Build a `dist/` con `tsc` (ESM, strict, NodeNext). Sin dependencias de runtime.
- Tests: `pnpm --filter @saldo-disponible/domain test` (runner nativo de Node,
  cero deps) o `pnpm test` desde la raíz (runner del monorepo, HU-06; el orden de
  verificación completo está en `AGENTS.md` "Convenciones del repo").

## Qué NO va aquí

- UI, storage, auth/membership, `user_id`: todo eso es capa de adapters o de las
  apps. El dominio no sabe quién usa la app.
- Rates de cambio: son infra de adapters. El dominio recibe el rate como dato
  cuando necesita convertir; nunca lo busca ni lo persiste por sí solo.