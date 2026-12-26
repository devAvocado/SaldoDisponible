# Features.md — Mapa de funcionalidades de SaldoDisponible

> Documento de producto: qué puede hacer el usuario. Es la capa estable del proyecto y
> sobrevive a cualquier rediseño de UI, stack o arquitectura. Es **autocontenido**: no
> depende de ningún otro archivo para entenderse. Los IDs entre paréntesis (HU-xx) son
> etiquetas históricas heredadas del proyecto anterior y sirven solo como referencia.
> La **numeración actual** de las historias de usuario está en `Backlog.md` (HU-01 en
> adelante): ese archivo es la referencia viva del backlog.
> Las reglas de negocio marcadas con ⚠️ son decisiones de producto que **no deben
> perderse** en un rediseño.

**Convenciones**
- 🟢 = parte del MVP actual
- ⏳ = fase futura (Should/Could Have)
- 🆕 = funcionalidad nueva o rediseñada (rediseño del ahorro, insights de gasto, simulador de tasa 0 y modo emergencia, dic 2026)
- ⚠️ = regla de negocio crítica que debe preservarse
- Multi-moneda por registro (dic 2026): **colones costarricenses (₡)** (defecto) y
  **dólares (USD)** (opcional). Montos siempre enteros en minor units por moneda (₡ =
  colones enteros sin céntimos, $ = centavos enteros; BIGINT en Postgres/SQL Server,
  INTEGER en SQLite, Long en Mongo). Cada registro lleva su `currency`. Las conversiones
  ₡↔$ son solo para agregación/visualización y un registro conserva su moneda original y
  el rate usado al registrarse (recálculo nunca re-convierte datos viejos).

---

## 1. Cuentas y dinero (HU-01, HU-02)

- 🟢 Registrar cuentas bancarias o efectivo con nombre, tasa de interés y monto mínimo opcional (crear / editar / eliminar) (HU-01)
  - 🆕 Al registrar la cuenta, el usuario indica el **saldo inicial** con el que arranca: sin eso, toda la app (Plata por Día, colchón, riesgo) calcula sobre una base falsa
  - ⚠️ La tasa de interés de una cuenta es **solo informativa**: le da al usuario una idea de cuánto puede generar con lo que tiene (la app muestra una estimación como texto de apoyo), pero **nunca se suma al saldo ni al presupuesto**, por dos razones: (1) suele ser muy baja y (2) hay tantas variables que el cálculo rara vez coincide con lo que paga el banco. La estimación nunca se guarda como registro ni entra al historial (misma filosofía que los datos del simulador).
- 🟢 Añadir ingresos (salario o extra), periódicos o puntuales, asignarlos a una cuenta y marcarlos como recurrentes (ej. quincenal) (HU-02)
- 🆕 **Editar o eliminar** ingresos registrados
  - ⚠️ La edición está pensada para **corregir errores con datos reales**: la app lo advierte al editar montos — no se debe editar números para "mejorar" el historial, porque contaminaría los insights de gasto y las comparativas

## 2. Gastos y tarjetas (HU-03, HU-04, HU-05)

- 🟢 Registrar un gasto rápido con fecha automática, monto, categoría, subcategoría opcional y detalle (HU-03)
  - 🆕 El gasto puede registrar el **comercio/establecimiento** (opcional): es la base para saber "en qué tienda" se gasta y buscar gastos por comercio
  - 🆕 **Editar o eliminar** gastos registrados y **gestión de categorías** personalizadas
    - ⚠️ La edición está pensada para **corregir errores con datos reales**: la app lo advierte al editar montos — no se debe editar números para "mejorar" el historial, porque contaminaría los insights de gasto y las comparativas
- 🟢 Guardar tarjetas de crédito/débito con fecha de corte, días de gracia y límite de crédito (HU-04)
  - ⚠️ **Nunca se guardan números de tarjeta ni CVV** (solo encriptación en tránsito)
  - 🆕 La fecha de corte es **configurable por día** (del día 1 al 28, defecto 15). El picker solo ofrece días 1–28: así el corte cabe en cualquier mes sin conversiones (decisión del autor dic 2026)
- 🟢 Compartir límites entre varias tarjetas (pool de crédito compartido) (HU-04)
- 🟢 Seleccionar la forma de pago (cuenta o tarjeta) al registrar un gasto, con descuento automático del límite disponible (HU-05)
- 🆕 **Advertencia configurable de utilización del límite de crédito** (reemplaza el 90% fijo): el usuario elige el modo de disparo de la advertencia, con 3 opciones:
  - **A) % personalizado**: el usuario fija el % del límite usado que dispara la advertencia (sugerencia por defecto: 30%)
  - **B) % basado en ingresos**: la advertencia se dispara cuando el saldo pendiente alcanza X% del ingreso mensual del usuario (ratio deuda/ingreso) — responde "¿esta deuda es sostenible con mi ingreso?". Sugerencia por defecto del estándar de la industria: **30%** del ingreso mensual (BBVA: "las deudas no deben superar el 30% de los ingresos mensuales"). Si el usuario tiene menos de 3 meses de datos de ingresos en la app, se le **pregunta** por sus ingresos recurrentes
    - ⚠️ Mismas reglas que el simulador de tasa 0: los datos manuales **no son recomendables** (se prefieren datos reales del uso de la app) y **solo se usan para el cálculo** de la advertencia
  - **C) Recomendado**: preset basado en los estándares de la industria (Experian, CFPB, NerdWallet, Chase, Amex): el 30% del límite es el tope que recomiendan los expertos y quienes tienen los mejores scores se quedan bajo el 10%. Dos niveles: **amarillo al usar 30%** del límite y **rojo al acercarse al límite**
  - ⚠️ La evaluación es **por tarjeta y en total** (pool de límites compartidos): una sola tarjeta acercándose a su límite es señal de riesgo aunque el total esté sano
- 🆕 Ver el **estado de cuenta** de cada tarjeta (monto pendiente y próxima fecha de corte) y recibir un **recordatorio del corte**
  - ⚠️ La app **no rastrea compra por compra qué está pagado y qué no**: una compra cercana al corte no siempre entra en ese período y marcarlo individualmente sería impreciso. El recordatorio del corte es el apoyo; el pago del estado se hace como lo hace el banco
  - 🆕 El recordatorio del corte incluye la orientación: **pagar el estado completo, no el mínimo** — pagar solo el mínimo genera intereses y erosiona beneficios (estándar de la industria: BBVA, Banco de España, CONDUSEF). Es solo texto de orientación al pagar; no implica rastreo de compras
- ⏳ Ver alertas cuando la fecha de corte está cerca (badge amarillo) o se alcanza la advertencia de utilización configurada (badge rojo) (HU-18) — 🆕 el badge rojo sigue el modo configurado por el usuario en lugar del 85% fijo

## 3. Modo Súper — la funcionalidad estrella (HU-06, HU-07, HU-07B, HU-08)

- 🟢 Activar el "Modo Súper" y añadir productos con precio e importancia (1 = esencial … 5 = prescindible), con suma dinámica del carrito (HU-06)
- 🟢 Recibir sugerencias de qué productos quitar si el carrito supera el presupuesto de la categoría, ordenadas por menor importancia y mayor precio como desempate (HU-07)
- 🟢 Ver una alerta **obligatoria** al exceder el presupuesto, con opciones: eliminar productos sugeridos (recalculando en vivo) o "Continuar de todos modos" (HU-07B)
  - 🆕 La alerta también muestra el impacto en la **"Plata por Día" (HU-20)**: el usuario debe ver ambos efectos (presupuesto de la categoría y plata diaria), no solo uno
- 🟢 Finalizar la compra y convertirla en una sola transacción con el detalle de los ítems (HU-08)
  - 🆕 Al finalizar se selecciona la **forma de pago** (cuenta, tarjeta o tasa 0): es la misma decisión que el usuario toma en cualquier gasto
  - ⚠️ La app **nunca bloquea la compra** aunque se supere el presupuesto: solo obliga a mostrar la advertencia y exige una decisión explícita del usuario
  - ⚠️ Si tras quitar productos el carrito sigue excedido, la alerta **reaparece** (no se puede silenciar dentro de la misma sesión de compra)
  - ⚠️ **Asimetría intencional con los ahorros**: el Modo Súper nunca bloquea (el gasto es libertad del usuario, con advertencia), pero los aportes y depósitos extra de ahorro sí se bloquean cuando el presupuesto no alcanza (5.3/5.4) — el gasto es decisión del usuario; el ahorro solo crece contra dinero real que existe. Si un rediseño "arregla" esta inconsistencia, se rompen ambas reglas

## 4. Tasa 0 — compras a plazos (HU-09, HU-10, HU-11)

- 🟢 Configurar una compra en "Tasa 0" con meses, monto y fee si el comercio no es asociado; múltiples planes activos por tarjeta (HU-09)
- 🆕 **Simulador de decisión previo a una tasa 0**: antes de confirmar un plan, la app le muestra al usuario, en una sola pantalla:
  - Cuota mensual por escenario (3/6/9/12 meses) y el **fee** si el comercio no es asociado
  - Cómo queda el **límite de crédito disponible** tras comprometer el plan
  - Cuándo cae la **primera cuota** respecto a la fecha de corte de la tarjeta
  - **Impacto en el presupuesto y en la alerta de riesgo de endeudamiento (HU-23)**: "con este plan tu gasto del período subiría a ₡X y la alerta pasaría a amarillo/rojo" — la información más útil para decidir, porque tasa 0 + gasto alto es la combinación que produce endeudamiento
  - Comparación con la **"Plata por Día" (HU-20)**: ¿puedo pagar la cuota sin comprometer el mes?
  - **Datos de base del cálculo de impacto**: el impacto se calcula con datos reales del usuario de **al menos los últimos 3 meses** de gastos esenciales e ingresos
    - ⚠️ Si el usuario **no tiene datos suficientes** en la app, el simulador no improvisa: le **pregunta** por sus ingresos recurrentes y sus gastos esenciales por categoría, y hace el cálculo con esos datos
    - ⚠️ En ese modo manual, la app se lo indica claramente: **esta opción no es recomendable** — lo recomendable es usar datos reales proporcionados por el usuario al usar la app regularmente (cuanto más historial, mejor sea la proyección del impacto), pero el cálculo con datos manuales **sí se puede hacer**
    - ⚠️ Los datos manuales de este modo **solo se usan para el cálculo del simulador**: no se guardan como transacciones reales ni entran al historial de gastos/ingresos (son estimaciones del usuario, y contaminar el historial degradaría los insights de gasto y las comparativas)
- 🆕 **Crear directo desde el simulador**: si al revisar la información el usuario quiere el plan, puede crearlo **sin recapturar nada** — se usa exactamente la combinación de parámetros que estaba viendo en pantalla (meses, monto, fee si aplica, tarjeta). El simulador es la pantalla de decisión y creación al mismo tiempo, no una vista separada.
- 🟢 Ver el detalle de cuotas pendientes y **adelantar** el pago total de un plan (HU-10, ⏳ Should Have)
- 🟢 El límite de crédito se restaura automáticamente al pagar cada cuota (HU-11)

## 5. Ahorros y presupuestos (HU-12, HU-12B, HU-13, HU-14, HU-14B) 🆕

### 5.1 Tipos de ahorro 🆕

El ahorro se divide en **2 tipos**:

| Tipo | Qué es | Compras |
|---|---|---|
| **SIMPLE** 🆕 | Una meta fija de monto y ya | Retiro manual libre (HU-13) |
| **LISTA** 🆕 | Una lista de elementos (ej. juegos), cada uno con **precio esperado** y **precio final** (opcional hasta conocerlo). Cada elemento se puede comprar por aparte. | Elemento por elemento, con flujo especial (ver 5.4) |

- 🆕 El **Ahorro General** (HU-12B) sigue existiendo como un ahorro **SIMPLE**, creado automáticamente, renombrable pero **no eliminable**
  - ⚠️ Es el destino por defecto de aportes libres y de sobrantes de presupuesto configurados así (HU-14B)
- 🆕 Se elimina la opción de aportes **diarios**: la frecuencia de todos los ahorros es **semanal, quincenal o mensual** (la opción original "diario" queda fuera de alcance)

### 5.2 Plan de ahorro y períodos 🆕

- 🆕 El usuario elige el **modo de arranque** del plan:
  - **A) Fija la cantidad de períodos** (N semanas/quincenas/meses) → la app deriva cuánto ahorrar por período
  - **B) Fija cuánto ahorrar por período** → la app deriva cuántos períodos se necesitan
- 🆕 **Una vez iniciado el ahorro, la cantidad de períodos (N) queda fija en ambos modos.** Lo que varía es el **monto por período (X)**. El plan solo termina cuando se compran todos los elementos de la lista (o se alcanza la meta en un SIMPLE).
- 🆕 El monto por período se recalcula automáticamente al: agregar/quitar un elemento, fijar o cambiar un precio final, comprar un elemento, o depositar. La fórmula (conceptual):

  ```
  precio_efecto(elemento) = precio_final si existe, si no precio_esperado
  total_restante          = suma de precio_efecto de elementos NO comprados
  periodos_restantes      = N − períodos completados
  monto_por_período (X)   = total_restante − total_ahorrado, repartido entre
                            los períodos restantes (redondeo hacia arriba)
  ```

- ⚠️ El recálculo **nunca toca el monto ya ahorrado** (`total_ahorrado`). Comprar un elemento más barato reduce X, pero los ahorros previos quedan intactos.
- ⚠️ Si el recálculo da un monto ≤ 0 (sobres de ahorro), los aportes automáticos se pausan y el extra queda disponible para retiro (HU-13).

### 5.3 Aportes automáticos y ahorro manual 🆕

- 🆕 **Todos los ahorros tienen aportes automáticos** (semanal / quincenal / mensual), que se registran como transacciones (egreso de la cuenta, ingreso a la bóveda de ahorros)
- 🆕 **Montos extraordinarios**: en cualquier ahorro (SIMPLE o LISTA) el usuario puede agregar un monto extra cuando decide ahorrar más de lo planificado en ese período. El depósito extra **no cambia N ni el monto base del plan**: solo suma al `total_ahorrado`.
  - ⚠️ Los montos extraordinarios **están sujetos a validación de presupuesto** (misma regla que la compra de elementos, ver 5.4): deben caber en la plata disponible del período. La idea rector: **no se permite un ahorro extra cuando el presupuesto no lo permite** — el ahorro solo crece cuando el dinero existe de verdad.
- 🆕 **Opción de "ahorro manual"** configurable por ahorro o global, con esta explicación al activarla: *es para usuarios que necesitan separar el dinero en sobres o cuentas para evitar tentaciones*
  - Cuando llega un **ingreso recurrente**, la app muestra una **sugerencia de reparto** (cuánto aportar a cada ahorro) — **nunca aplica nada sola**
  - El usuario escoge manualmente qué ahorros aplicar y cuánto: **total o parcial por ahorro**
  - Caso típico soportado: ahorros con período mensual e ingresos quincinales → aportar la mitad en cada quincena y acumular hasta completar el aporte del mes
  - Si el usuario no activa esta opción → aportes automáticos normal, sin intervención

### 5.4 Compra de un elemento de la lista 🆕

Flujo al comprar un elemento:

1. La app **muestra primero cuánto hay ahorrado** y el precio del elemento
2. **Si el ahorro alcanza:** se marca el elemento comprado, se crea una transacción de retiro vinculada al ahorro (sin tocar presupuestos, comportamiento HU-13) y el monto ahorrado se reduce con el precio del elemento (típicamente queda en 0)
3. **Si el ahorro no alcanza**, el usuario elige entre 3 opciones:
   - **A. Cubrir la diferencia ahora:** antes de aceptar, la app valida cuánto **presupuesto queda disponible** para cubrir el extra, usando la "Plata por Día" (HU-20) y el presupuesto del período:
     - **Idealmente** el depósito extra se cubre con la plata diaria disponible (lo que cubre el presupuesto del día)
     - Si no alcanza del todo, la app **indica cómo se modificaría el presupuesto diario** (ej. "tu Plata por Día bajaría de ₡X a ₡Y") antes de confirmar
     - ⚠️ Si la diferencia **no cabe en el presupuesto del período actual**, la opción queda **bloqueada** y se le informa al usuario que no le alcanza dentro del presupuesto del período actual para comprar el elemento
     - Cuando sí cabe, es un depósito extra **puntual** del período actual: los períodos siguientes se recalculan dinámicamente con la fórmula de 5.2 (los elementos comprados salen de la suma, así que el monto baja solo), y el depósito **no modifica** el monto base del plan de forma permanente
   - **B. No hacer la compra:** el elemento queda pendiente en la lista
   - **C. Comprar con tarjeta y devolver en el siguiente período:** el elemento se marca comprado y se registra la transacción con la tarjeta (respetando sus reglas de corte y límite). El aporte del período actual queda **normal**, y se agenda un **aporte extra para el siguiente período** que cubre la diferencia. Esta opción solo está disponible si la tarjeta elegida tiene **fecha de corte dentro del siguiente período** del ahorro.
     - ⚠️ Ese aporte extra del siguiente período está **sujeto a la misma validación de presupuesto** que la opción A: la app comprueba que la diferencia quepa en la plata disponible de ese período (lógica de presupuesto diario). Si no alcanza, la opción queda **bloqueada** y se le informa al usuario que no le alcanza. No se permite un ahorro extra cuando el presupuesto no lo permite.
     - Cuando sí cabe, la diferencia queda registrada como pendiente, ligada al ahorro y al período destino

### 5.5 Retiros y ahorros simples (HU-13)

- 🟢 Retirar dinero de un ahorro para una compra (ej. lentes) sin que afecte el presupuesto operativo mensual, solo reduciendo el saldo del ahorro
- ⚠️ El retiro **no afecta** el cálculo de "Plata por Día" (HU-20)
- 🟢 Si el ahorro queda en 0, se desactiva hasta nuevo aporte
- 🆕 **Pausar un plan de ahorro** (SIMPLE o LISTA): los aportes automáticos se detienen y el plan queda congelado (montos, elementos y dinero ahorrado intactos) hasta reactivarlo
- 🆕 **Eliminar un ahorro**: un SIMPLE se puede eliminar libremente; en un LISTA con elementos ya comprados, el dinero ya retirado **permanece retirado** (fue gasto real del usuario) y el plan se cierra con una advertencia explícita antes de borrar

### 5.6 Presupuestos por categoría (HU-14, HU-14B)

- 🟢 Definir un presupuesto máximo mensual por categoría, con alerta roja al superarlo (HU-14)
- 🟢 Configurar el **destino del sobrante** al cerrar el período: plata libre, Ahorro General o un ahorro específico, con fallback automático al Ahorro General si la meta elegida se elimina (HU-14B)

### 5.7 Interacciones sin cambios

- El **Colchón de Emergencia** (HU-21) sigue sumando el `total_ahorrado` de **todos** los ahorros del usuario, incluidos los de tipo LISTA
- Los sobrantes de presupuesto (HU-14B) pueden seguir entrando como aportes normal a cualquier ahorro

### 5.8 Ahorro asistido por la app 🆕

- 🆕 **Sugerencia de aporte con el sobrante**: cuando la "Plata por Día" (HU-20) indica holgadura, la app sugiere cuánto mandar a cada ahorro **sin comprometer el mes**, con acción de un clic (usa el mecanismo de monto extraordinario de 5.3). ⚠️ Nunca aplica nada sola: la sugerencia es opcional.
- 🆕 **Progreso con ETA por ahorro**: barra de progreso de cada ahorro + "completarías esta meta en N meses al ritmo actual", derivado de la fórmula de períodos de 5.2
- 🆕 **Simulador "¿qué pasa si compro esto ahora?"**: para un elemento de la lista, proyecta **antes de comprar** cómo quedarían el monto por período (X) y los períodos restantes (modo lectura de la fórmula de 5.2, sin registrar nada)
- 🆕 **Guía del colchón**: si el colchón de emergencia está por debajo de la meta (HU-21B), la app sugiere de qué categorías recortar, priorizando las de mayor gasto **no esencial** (usa el desglose de HU-21D, que ya existe)

---

## 9. Modo Emergencia 🆕

Para el caso extremo en que el usuario necesita vivir solo de su colchón de emergencia (ej. se queda sin ingreso):

- 🆕 **Activar el Modo Emergencia**: el usuario lo activa manualmente y la app cambia el foco a **gastar solo del Colchón de Emergencia** (HU-21), sin tocar los demás ahorros ni los presupuestos operativos
- 🆕 Al activarlo, el usuario indica el estado de sus **ingresos recurrentes**:
  - Si se **pausan** (ej. despido): la app deja de proyectar ingresos y recalcula la situación con solo el colchón
  - Si **siguen activos**: se indica **cuáles** ingresos recurrentes continúan (ej. otro trabajo, alquiler que se recibe) y se siguen usando en los cálculos
- 🆕 El usuario elige el comportamiento ante gastos **no esenciales**:
  - **Bloquear**: la app no permite registrar gastos no esenciales mientras dure el modo
  - **Solo recordar**: la app permite el gasto pero se lo recuerda al usuario en cada uno
- ⚠️ **Alerta cuando los gastos esenciales aumentan** durante el Modo Emergencia: el gasto esencial es el que deprime el colchón, así que cualquier alza se señaliza (conecta con el desglose esencial de HU-21D)
- ⚠️ El Modo Emergencia se **desactiva manualmente** cuando la situación se resuelve; la app nunca lo apaga sola
- 🆕 **Reponer el colchón tras el modo**: al desactivar el Modo Emergencia, la app muestra cuánto bajó el colchón durante el modo y sugiere cómo reponerlo (vía montos extraordinarios de 5.3 o sobrantes de presupuesto de HU-14B) — reponer el fondo de emergencia después de usarlo es clave de la salud financiera (BBVA): no quedar desprotegido ante la próxima crisis

---

## 10. Deudas 🆕

- 🆕 **Registrar deudas manualmente** (préstamos, saldos de tarjeta de crédito, cualquier deuda con el banco): monto total, cuota mensual, cantidad de cuotas y fecha de pago; la tasa de interés es opcional y solo informativa
  - ⚠️ **Las deudas con intereses son full manuales**: la app no conoce la tasa real ni el método de cálculo del banco, así que **no calcula intereses ni genera calendarios de cuotas** — el usuario registra todo y lo mantiene al día. Mismo criterio que con cashback: no se promete precisión que no se puede garantizar
  - 🆕 Los planes tasa 0 (sección 4) son deudas que la app ya conoce: entran a la vista de deudas **sin recapturar** los datos
- 🆕 **Pago extra de una deuda (adelanto)**: cuando el usuario paga más de la cuota mensual, la app le **pregunta cómo quedó la deuda**: ¿la cuota bajó? ¿hay menos cuotas? El usuario indica el efecto y la deuda se actualiza con ese dato
  - ⚠️ La app **no asume** cómo se recalculan las cuotas con intereses: el usuario indica el efecto real (como lo hace el banco o el préstamo), y la app solo lo registra y lo muestra
- 🆕 **Recordatorios de pago recurrente de deudas**: cuando llega la fecha de pago, la app muestra el recordatorio (dentro de la app, en el panel de alertas) y **al tocarlo se entra a la pantalla de esa deuda**, con la opción de indicar:
  - **Ya pagado**: se registra el pago y la deuda se actualiza
  - **No pagado**: se muestra la simulación de atraso (ver siguiente punto)
  - Nota: son recordatorios internos ligados a la fecha de pago de la deuda; los push personalizados (HU-17) siguen fuera de alcance
- ⚠️ **Primer atraso = ver la nueva situación de inmediato (sin regaño)**: si el usuario indica "No pagado" (o vence la fecha de pago sin atender el recordatorio), la app muestra la simulación de cómo se modifica la deuda si el **monto mensual sube** y/o si las **cuotas cambian** (renegociar / alargar el plazo): saldo restante, nuevo esquema de pagos y el impacto en el análisis del 30% y en el panel de alertas. La deuda se marca como "en atraso" y se refleja en el panel de alertas. **No se exige confirmación en el primer atraso**: el usuario puede continuar; la información es apoyo, no un bloqueo
  - ⚠️ **El tono nunca juzga**: los textos del atraso son de acompañamiento ("vamos a ver cómo queda tu deuda y cómo salir de esto"), nunca de culpa o regaño. La investigación sobre estigmatización de la deuda muestra que el usuario que siente vergüenza **oculta la deuda y evita buscar ayuda** — un tono punitivo en el primer atraso empuja al usuario a cerrar la app justo cuando más ayuda necesita
- ⚠️ **Atraso repetido = simulación + confirmación de la nueva situación**: cuando el atraso se repite (segundo atraso consecutivo, o una fecha vencida que sigue sin resolverse), la app escala: muestra la misma simulación y **se le pide al usuario confirmar la nueva situación de la deuda** — la deuda se actualiza solo con el estado que el usuario confirma, nunca con una suposición de la app. La firmeza se reserva para el patrón, no para el tropiezo: el primer atraso es un tropezón, el repetido es un problema que requiere decisión explícita
- 🆕 **"Analizar mis deudas con la regla del 30%"** como opción del menú de salud financiera: compara la deuda total (deudas registradas + saldo pendiente de tarjetas + cuotas tasa 0 activas) contra el ingreso mensual. Saludable: **≤30%** del ingreso (BBVA)
  - ⚠️ Mismas reglas de datos que el simulador de tasa 0 (sección 4): se usan datos reales de **al menos los últimos 3 meses**; si no hay suficientes, se pregunta al usuario y se le indica claramente que **no es recomendable**, usándose los datos manuales **solo para el cálculo**

---

## 6. Planificación futura (HU-15, HU-16)

- 🟢 Registrar gastos futuros (ej. factura del agua) marcándolos como **Esenciales o No esenciales**, que ya afectan la proyección de liquidez desde su creación (HU-15)
- 🟢 Crear transacciones recurrentes (ej. internet mensual) que se generan automáticamente al vencer cada instancia (HU-16)

## 7. Dashboard y salud financiera (HU-19, HU-20, HU-21/21B/21C/21D, HU-22, HU-23)

- 🟢 Ver gráfico de gastos por categoría con drill-down a subcategorías y toggle anual/mensual, actualizado en tiempo real (HU-19)
- 🟢 Ver la **"Plata por Día"**: dinero disponible ÷ días restantes del mes, tras restar gastos futuros esenciales (HU-20)
- 🟢 Ver el **Colchón de Emergencia**: meses de respaldo que cubren sus ahorros vs. su gasto esencial mínimo (HU-21)
- 🟢 Definir su meta de meses de colchón (ej. 6 meses) (HU-21B)
  - 🆕 La app sugiere **3–6 meses** como meta por defecto (estándar de la industria: Fidelity, NerdWallet, CFPB, CONDUSEF) y muestra un hito **"primer mes"** como progreso inicial — empezar con una meta pequeña y accesible evita desmotivar (NerdWallet, Canada.ca)
- 🟢 Usar el **simulador** del colchón con slider (1, 3, 6, 12 meses…) y guardar el valor como nueva meta (HU-21C)
- 🟢 Abrir el **desglose de gastos esenciales** usado en el cálculo y cambiar la marca Esencial/No esencial de cada transacción, con recálculo inmediato (HU-21D)
- ⏳ Ver la proyección de saldo a 30 días con alertas si baja de ₡0 (HU-22) — candado: solo se implementa si la infraestructura de gastos futuros (HU-15/HU-16) ya está sólida
- 🟢 Ver la alerta de **"Peligro Alto" en rojo** cuando los gastos del período superan los ingresos, con período configurable (mensual o quincenal) y persistente en el dashboard hasta resolverse (HU-23)
- 🆕 **Panel de alertas priorizado**: las alertas coexistentes (presupuesto rojo HU-14, utilización del límite configurada en sección 2, deuda sobre el 30% del ingreso en sección 10, corte cercano HU-18, peligro alto HU-23, colchón bajo meta 5.8) se muestran en un panel con orden de prioridad (rojo > amarillo > info), con el patrón de persistencia de HU-23: se mantiene visible hasta resolverse
- 🆕 **"Analizar mi presupuesto con la regla 50/30/20"** como opción del menú de salud financiera: la app muestra la distribución real de sus ingresos (esenciales / no esenciales / ahorro) y la compara contra la regla elegida — por defecto **50/30/20** (BBVA, Banco de España, CONDUSEF, State Farm), con variantes soportadas **70/20/10** y **50/20/30** — más la comparativa con el período anterior. Usa los datos que ya existen: marca esencial/no esencial (HU-21D), importancia 1–5 del Modo Súper y los ahorros. Responde "¿mi reparto es sano?" sin que el usuario deba saber la regla de memoria

## 8. Insights de gasto — entender el patrón, no solo el dato 🆕

El gráfico de categorías (HU-19) muestra el dato; esta sección lo **explica**, para que el usuario sepa cuánto gasta, en qué, cómo lo paga y si su patrón es sano para él:

- 🆕 **Comparativa temporal**: el total del período y el de cada categoría contra el período anterior, con variación en porcentaje (ej. "este mes gastaste 18% más que el anterior en Comestibles"). Sin comparación, el usuario no sabe si un monto es alto o normal *para él*.
- 🆕 **Desglose por medio de pago** (efectivo / débito / crédito) por período: responde "¿cómo son mis gastos?" y es el mejor indicador de riesgo — el gasto con tarjeta es el que puede generar deuda, y conecta directo con la alerta de riesgo (HU-23).
- 🆕 **Búsqueda y filtrado de gastos** por categoría, rango de monto, fecha, comercio y medio de pago: responde la pregunta del usuario "¿qué fue ese gasto de ₡25,000 hace 3 semanas?" y usa el campo comercio de HU-03.
- 🆕 **Destacados automáticos**: "tu mayor gasto del mes", "esta categoría subió 3 meses seguidos", gastos inusuales (monto atípico para su categoría histórica).
- 🆕 **Top comercios del período**: ranking de los comercios con mayor gasto (usa el campo comercio de HU-03) — responde "en qué tiendas se va mi dinero" sin esfuerzo extra.
- 🆕 **"Buscar gastos hormiga"** como opción del menú de gastos: gastos chicos con alta frecuencia y su **total anualizado** (ej. "tus gastos de ₡2,000 o menos sumaron ₡X este año") — el gasto hormiga parece insignificante individualmente pero al anualizarlo impacta mucho (BBVA). Usa monto, categoría y comercio de los gastos ya registrados.

---

## 11. Modo Pareja ⏳ (fase futura — no implementar sin pedido explícito)

Modo de operación para parejas (2 usuarios). El alcance está limitado a parejas: sin
grupos, sin N usuarios, sin jerarquía de roles. Las decisiones de producto ya están
tomadas y se registran en `AGENTS.md`; esta sección es el mapa de capacidades.

### 11.1 Configuración de la pareja

- 🆕 **El uso de una sola persona no requiere autenticación**: la app funciona sin
  login con la DB propia del usuario — **y también con una DB online self-hosted**
  (`user_id = NULL`; el sistema asume que toda la DB es de esa misma persona). El auth
  (cuentas y vínculo de pareja) solo se requiere al **compartir**: configurar la pareja
  o sincronizar datos entre dispositivos. Sin pareja configurada, la UI es la de hoy
  (monousuario).
- 🆕 **Métodos de auth:** contraseña clásica como método inicial para todos los usuarios
  (registro con email y contraseña, sesión persistente entre aperturas y cierre explícito).
  El sign-in social (Google/Apple) y el passkey **solo en web** son futuros, con pedido
  explícito (HU-90/HU-91 del backlog, ⏳); el passkey en móvil no se adopta y el re-login
  con biometría se eliminó por no afectar el alcance de la app (decisión del autor dic 2026).
- 🆕 Para compartir datos se requiere que **el otro usuario ya exista en la DB del server**
  (el proyecto se despliega con server propio: cada quien trae su DB y su backend). La
  configuración de pareja se hace en el servidor (dos cuentas, un libro que las vincula);
  el dominio no se entera de la configuración.
- 🆕 Al configurar la pareja, **la interfaz cambia**: el dashboard pasa a mostrar dos zonas
  claramente etiquetadas — **datos personales** y **datos en pareja** — porque el usuario
  debe poder distinguir qué número es suyo y qué es de los dos. Sin pareja configurada,
  la UI es la de hoy (monousuario), sin cambios.
- ⚠️ **Quien ejecuta la acción, decide**: las confirmaciones explícitas del producto
  (atraso de deuda, Modo Súper, depósitos extra de ahorro, Modo Emergencia) las hace el
  miembro que está ejecutándolas en ese momento. No hay jerarquía de roles entre miembros.

### 11.2 Contribuciones (ingreso personal → cuenta en pareja)

- 🆕 El usuario define cuánto de su ingreso va a la cuenta en conjunto y cuánto se queda
  para gastos personales (modelo híbrido estándar de parejas: visibilidad conjunta de lo
  compartido + autonomía personal).
- 🆕 La contribución es una **transferencia recurrente** de cuenta personal a cuenta de
  pareja, con la frecuencia del ingreso (semanal / quincenal / mensual).
- 🆕 Puede definirse como **monto fijo por período** (default) o como **% del ingreso de
  ese período**; el usuario elige por contribución.
- ⚠️ La app **sugiere y nunca aplica sola**: al detectar un cambio de ingreso recurrente,
  sugiere actualizar la contribución (monto nuevo o %); el usuario confirma.
- ⚠️ El ingreso personal se registra en el libro personal de cada usuario y **no se
  comparte completo**: lo que se comparte es la contribución. El dashboard conjunto muestra
  lo contribuido, con aviso de "tu ingreso personal es X" para dar contexto sin exponer
  el libro personal.

### 11.3 Qué se comparte y qué queda personal

| Compartido (libro de pareja) | Personal (queda como hoy) |
|---|---|
| Cuenta de pareja | Cuentas personales |
| Gastos con marca "compartido" al registrarlos | Gastos personales |
| Presupuestos y categorías conjuntas | Presupuestos y categorías personales |
| Planes de ahorro conjunto | Planes de ahorro personales |
| Deudas conjuntas | Deudas personales |
| Colchón conjunto (11.4) | Colchón personal (HU-21, sin cambios) |
| Modo Súper marcado como compartido al guardarlo | Modo Súper normal |

- 🆕 **Modo Súper en pareja**: lo abre el usuario que lo inicia y a él le salen las alertas
  (quien ejecuta la acción decide); al guardarlo puede marcarlo como **compartido** y
  entonces queda como transacción del libro de pareja. Las reglas ⚠️ del Modo Súper (nunca
  bloquea, la alerta reaparece, asimetría con ahorros) no cambian.
- ⚠️ Los **datos manuales de los simuladores** (tasa 0, advertencia de límite modo B, regla
  30%) son per-usuario y efímeros por diseño: nunca se comparten ni se persisten.

### 11.4 Colchón en pareja

- 🆕 El usuario **no pierde su colchón personal**: sigue con el suyo (HU-21) y además puede
  crear un **colchón conjunto**: la misma fórmula de HU-21 (ahorro vs. gasto esencial
  mínimo) con los datos del libro conjunto (ahorro de pareja ÷ gasto esencial conjunto).
- La meta de meses (HU-21B/C), el simulador con slider y el desglose esencial (HU-21D)
  aplican igual, con scope conjunto. Es la misma función del dominio con distinto scope de
  datos: cero regla nueva.

### 11.5 Modo Pareja y offline ⚠️

- ⚠️ **Los datos en pareja requieren conexión**: al haber otra persona, la información
  conjunta vive en el server. Los datos personales sí funcionan offline (local-first):
  el usuario puede registrar gastos personales sin señal sin problema.
- ⚠️ En modo pareja con el teléfono offline, la app muestra un **banner visible y tappable**
  que explica qué pasa y por qué: *"estás en modo pareja; como hay otra persona, los datos
  de tu pareja necesitan conexión. Lo que ves de tu pareja corresponde a la información
  obtenida hasta dd/mm/yyyy hh:mm"*.
- ⚠️ El estado de sync de datos en pareja **no es un bit** (con 2 miembros un booleano no
  puede decir desde cuándo está viejo ni si hay cambios sin subir). Se maneja **por scope**
  con dos timestamps: el store local guarda `last_synced_at` por libro y el server mantiene
  `last_change_at` por libro. Faltan datos de pareja = `server.last_change_at >
  local.last_synced_at`; más la cola de cambios pendiente (>0 = cambios sin subir).
  Estados de UI por zona: al día / snapshot con fecha visible / *n* cambios pendientes.
  El detalle de implementación está en `AGENTS.md`.
- Las escrituras a datos en pareja offline se **encolan** (cola de cambios existente) y se
  suben al reconectar; las contribuciones recurrentes se generan determinista e
  idempotentemente al abrir la app, igual que solo.

### 11.6 Conflicto al reconectar ⚠️

- ⚠️ Si al hacer push el server tiene un registro conjunto con `updated_at` más reciente
  que la base local, la app **avisa** ("tu pareja modificó X después de tu última
  sincronización — revisa") en vez de sobreescribir calladamente con last-write-wins.
  Es un aviso, no un bloqueo: el usuario decide. El tono es de apoyo, nunca juzga
  (mismo criterio que las secciones 9 y 10).

### 11.7 El resto de las funcionalidades en modo pareja

- **Regla 30% de deudas** (sección 10): la deuda conjunta se evalúa contra el ingreso
  conjunto (sumas de contribuciones); la deuda personal contra el ingreso personal.
- **50/30/20** (sección 7): se corre sobre el libro conjunto con el ingreso conjunto.
- **Modo Emergencia** (sección 9): se activa por usuario (quien lo activa decide); si un
  miembro pausa sus ingresos, sus contribuciones se pausan y las alertas conjuntas
  (peligro alto, presupuesto conjunto) reaccionan con los datos reales del período.
- **Insights de gasto** (sección 8): personales por usuario; el libro conjunto tiene los
  suyos (gasto compartido, top comercios conjunto, comparativas).
- **Panel de alertas** (sección 7): cada alerta lleva su origen (personal / pareja), para
  que el usuario sepa a qué apelar.

---

## Notas de sincronización con otros documentos

- Las secciones marcadas 🆕 **rediseñan o amplían** el alcance del producto:
  - El punto 5 (ahorro) reescribe las HUs de ahorro existentes (HU-12, HU-12B, HU-13): tipos SIMPLE/LISTA, plan de períodos, compra con tarjeta/diferencia pendiente, ahorro manual, montos extraordinarios y pausa/eliminación de planes. El HU-21 (colchón) solo cambia su texto descriptivo, no su lógica.
  - El simulador de tasa 0 (punto 4), los insights de gasto (punto 8), el campo comercio (punto 2) y el ahorro asistido (5.8) son **funcionalidades nuevas sin HU asignada todavía**: los IDs se definirán cuando se vuelva a planear el proyecto sobre este documento.
  - También nuevas sin HU: saldo inicial de cuentas, estado de cuenta + recordatorio de corte (con la orientación "pagar el estado completo, no el mínimo"), fecha de corte configurable por día (1–28, defecto 15), edición/borrado con aviso de datos reales, gestión de categorías, panel de alertas priorizado, forma de pago en el Modo Súper, **advertencia configurable de utilización del límite (3 modos, reemplaza el 90% fijo de HU-05/HU-18)**, **Modo Emergencia (sección 9) + reposición del colchón al desactivarlo**, **Deudas (sección 10: registro manual, recordatorios de pago con opción ya pagado/no pagado, adelanto con efecto de cuotas indicado por el usuario y simulación de atraso desde el primer atraso con tono de apoyo —confirmación de la nueva situación solo cuando el atraso se repite)**, **"Analizar mi presupuesto con la regla 50/30/20"** (sección 7), **"Analizar mis deudas con la regla del 30%"** (sección 10) y **"Buscar gastos hormiga"** (sección 8).
- **Modo Pareja (sección 11)** es una funcionalidad futura nueva sin HU asignada todavía:
  las decisiones de producto ya están tomadas (quién decide, contribuciones con monto fijo
  o %, colchón conjunto, comportamiento offline con fecha de snapshot, sync por scope con
  timestamps, aviso de conflicto al reconectar y uso sin autenticación para una sola
  persona). Se documenta aquí como mapa de
  capacidades y se implementará después, con pedido explícito.
- **Eliminaciones de alcance aplicadas en este documento**:
  - HU-17 (recordatorios personalizados con push + snooze): fuera de alcance — el menor valor para los objetivos del producto y el más costoso de implementar.
  - Aportes de ahorro **diarios**: eliminados en el rediseño (frecuencias válidas: semanal, quincenal, mensual).
  - **Cashback**: fuera de alcance — la clasificación que hace el banco de un comercio es impredecible (p. ej. un supermercado que el banco no considera supermercado), así que prometer o acumular cashback sería impreciso. La app **no lo promete ni lo gestiona**; se retira de los "beneficios" de las tarjetas y del simulador de tasa 0.
  - Rastreo de **compras pagadas/no pagadas** del estado de cuenta: fuera de alcance (ver sección 2) — queda solo el recordatorio del corte.
- Este documento se mantiene como mapa estable de capacidades: cuando el app cambie de
  UI o arquitectura, primero se actualiza aquí lo que el usuario puede hacer, y después
  se derivan las HU.
