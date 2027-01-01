# Backlog.md — Historias de usuario de SaldoDisponible

> Backlog derivado de `Features.md` (fuente de verdad funcional) y de las decisiones de
> producto de `AGENTS.md`. Redactado y validado con la skill `historias-de-usuario`
> (formato Como/quiero/para + validación INVEST).
>
> **Nota sobre los IDs:** los `HU-xx` entre paréntesis dentro de `Features.md` son
> etiquetas **históricas** del proyecto anterior y solo sirven como referencia. Los IDs
> de este archivo (`HU-01` en adelante) son la numeración actual del backlog y **no** se
> corresponden con las históricas.
>
> Convenciones: 🟢 MVP · ⏳ futuro · 🆕 nueva/rediseñada · ⚠️ regla crítica preservada
> como criterio de aceptación (no se "arregla", se codifica).
> Tamaños: **S** ≤½ día · **M** 1-2 días · **L** ~3 días (proyecto de un solo autor: sin
> story points; el tamaño guía la agrupación en sprints).
>
> **Sprints de 3 semanas** (proyecto de tiempos libres: se asume ~3 días de trabajo
> efectivo por semana → ~7-9 días de trabajo por sprint). El orden de sprints es la
> guía; el ancho se ajusta al ritmo real sin cambiar el orden de dependencias.
>
> **Paridad móvil/web:** todo lo que se puede hacer en la app móvil se puede hacer en
> la web — mismo dominio compartido (HU-01), y la UI de cada plataforma cubre las
> mismas funcionalidades de su épica.
>
> **Multi-moneda (decisión del autor dic 2026):** la app soporta ₡ (CRC, defecto; colones
> enteros sin céntimos) y $ (USD, opcional; centavos enteros) por registro. El campo
> `currency` se reserva en el contrato de storage desde el día 1 (HU-03), igual que
> `book_id`. Los rates de cambio son infra de adapters (fetch automático con cache
> offline), nunca del dominio. Las 3 reglas ⚠️ de conversión están en `AGENTS.md`
> "Dinero" y se codifican en HU-02/HU-03/HU-06. Las HUs futuras (HU-09 en adelante) no
> cambian de alcance, pero cuando implementen una agregación que sume montos de
> distintas monedas deberán decidir moneda/rate según esas reglas ⚠️ (conversión solo
> para agregación/visualización; fidelidad histórica del registro original).

## Índice de épicas (orden de dependencias)

| Épica | Nombre | Features.md | Sprints | Depende de |
|---|---|---|---|---|
| É0 | Fundaciones técnicas + cuenta de usuario (auth) | AGENTS.md (stack/arquitectura) | 1 | — |
| É1 | Cuentas, ingresos, gastos y tarjetas | §1 y §2 | 2-3 | É0 |
| É2 | Presupuestos y liquidez | §5.6 y §6 | 4 | É1 |
| É3 | Ahorros | §5.1-5.5, 5.7 | 4-6 | É1, É2 |
| É4 | Modo Súper | §3 | 6-7 | É2, É1 |
| É5 | Tasa 0 | §4 | 7-8 | É1, É2 |
| É6 | Dashboard y salud financiera | §7 | 7-10 | É1, É2, É3 |
| É7 | Insights de gasto | §8 | 10 | É1 |
| É8 | Ahorro asistido | §5.8 | 10-11 | É3, É2, É6 |
| É9 | Deudas | §10 | 11-12 | É1, É5, É6 |
| É10 | Modo Emergencia | §9 | 13 | É3, É6 |
| É11 | Modo Pareja ⏳ | §11 (pedido explícito) | futuro | todo |

Los enablers de É0 son historias técnicas cuyo beneficiario es el autor del proyecto y su
valor habilitar el resto del backlog; son legítimas como technical stories (el Product
Owner es el autor). El resto de las épicas sigue el orden de dependencias: datos
fundamentales → reglas del dominio ⚠️ → features que las consumen. Las historias que se
descubren después se appendean con el siguiente número libre para no renumerar las
existentes y viven en la sección que les corresponde: los enablers de É1 (línea gráfica
HU-95/HU-96, pruebas de UI y lint HU-88/HU-89/HU-92) dentro de É1, y las mejoras y fixes
de auth y la seguridad web (HU-90 en adelante) en sus secciones al final del archivo.

**MVP (acordado en AGENTS.md):** las 🟢 de `Features.md` más 3 🆕 base: saldo inicial de
cuentas (HU-09), campo comercio en gastos (HU-12) y modo de advertencia configurable de
límite (HU-17/HU-18). El resto de ⏳/🆕 es futuro y se planea por sprints sin implementar
sin pedido explícito (en particular É11, Modo Pareja).

---

## É0 — Fundaciones técnicas y cuenta de usuario · Sprint 1 · ✅ cerrado (dic 2026)

> Las 2 historias de auth (HU-07, HU-08) son **iniciales del proyecto** por decisión del
> autor (dic 2026). No bloquean las fundaciones técnicas: se pueden hacer en paralelo o
> al final del sprint si la capacidad se ajusta (É0 suma ~10,5 días de trabajo).

### HU-01 · Monorepo con dominio compartido (M · enabler)
**Como** autor del proyecto **quiero** un monorepo pnpm con un dominio TypeScript
compartido entre la app móvil (Expo) y la web (Angular) **para** escribir las reglas de
negocio una sola vez y que ambas apps calculen el mismo dinero con el mismo código.

**Criterios de aceptación**
- [x] Estructura: `packages/domain/`, `packages/storage/`, `apps/mobile/`, `apps/web/`.
- [x] El dominio es TS puro: sin dependencias de UI ni de storage (diseño hexagonal).
- [x] Ambas apps importan el mismo paquete de dominio; no hay lógica de negocio duplicada por plataforma.
- [x] Auth/membership no aparece en el dominio (vive en la capa de adapters).

*Traza: AGENTS.md "Stack" y "Arquitectura de almacenamiento".*

### HU-02 · Modelo de dinero multi-moneda en el dominio (M · enabler)
**Como** autor del proyecto **quiero** que el dominio represente el dinero como un tipo
`Money { currency, amount: entero }` con moneda por registro (₡ defecto, $ opcional) y
amounts enteros en minor units por moneda **para** que nunca aparezcan errores de
redondeo ni decimales en ningún cálculo, y que la multi-moneda sea parte del modelo desde
el día 1 sin retrofit.

**Criterios de aceptación**
- [x] El tipo de dinero del dominio es `Money { currency: 'CRC' | 'USD', amount: entero }`: el amount es entero en **minor units por moneda** (₡ = colones enteros sin céntimos, $ = centavos enteros) y es único para toda la app.
- [x] La moneda es parte del tipo: ninguna operación (suma, resta, reparto de períodos) mezcla monedas sin una conversión explícita como input.
- [x] Tests del dominio verifican que ninguna operación produce decimales en ₡ ni en $.
- [x] El dominio recibe el rate de cambio como dato cuando convierte; nunca lo busca ni lo persiste (rates = infra de adapters, con cache offline).
- [x] ⚠️ Fidelidad histórica: el recálculo nunca re-convierte datos viejos con el rate de hoy (un registro conserva su moneda original y el rate usado al registrarse).
- [x] ⚠️ Las conversiones son solo para agregación/visualización: el registro original nunca se sobrescribe con una versión convertida.
- [x] El contrato de storage usa enteros por moneda (INTEGER en SQLite, BIGINT en Postgres/SQL Server, Long en Mongo).

*Traza: AGENTS.md "Dinero" (multi-moneda dic 2026, reglas ⚠️ de conversión);
Features.md convención de moneda (pendiente de actualización: aún dice "moneda única").*

### HU-03 · Contratos de storage con scope y sync (M · enabler)
**Como** autor del proyecto **quiero** dos contratos de almacenamiento (`OnlineAdapter` y
`LocalStore`) con `book_id`, `updated_at` y `user_id` nullable desde el día 1
**para** que el Modo Pareja y el sync multi-dispositivo sean aditivos (sin reescritura) y
la app pueda funcionar sin autenticarse.

**Criterios de aceptación**
- [x] Contratos `OnlineAdapter` y `LocalStore` definidos como puertos (hexagonal), sin lógica de negocio.
- [x] Cada registro del contrato de storage lleva `book_id` (scope personal o conjunto, aunque hoy sea usuario único).
- [x] Cada registro del contrato de storage lleva `currency` ('CRC' o 'USD', defecto 'CRC'), con el monto como entero en minor units por moneda (misma reserva "gratis desde el día 1" que `book_id`; retrofitarlo después sería migrar todo).
- [x] Cada registro lleva `updated_at` para last-write-wins por registro.
- [x] Pull "desde timestamp": trae registros con `updated_at > last_synced_at`.
- [x] Push idempotente por registro, sin transacciones multi-registro (compatible con Mongo standalone).
- [x] El identificador `user_id` del cliente es **nullable**: `null` = uso sin autenticarse — el sistema asume que toda la DB (online o personal) es del mismo usuario —, caso normal del adapter.
- [x] Cero lógica de negocio en el contrato: el manejo de sync lo hace el adapter cliente.

*Traza: AGENTS.md "OnlineAdapter: multi-DB + auth" y "Reservado gratis desde el día 1".*

### HU-04 · Adapter local SQLite + suite de conformidad (M · enabler)
**Como** autor del proyecto **quiero** un adapter `LocalStore` sobre expo-sqlite con una
suite de conformidad única que todo adapter deba pasar **para** garantizar que el
almacenamiento del móvil es confiable y que cualquier adapter online es intercambiable.

**Criterios de aceptación**
- [x] Adapter `LocalStore` con expo-sqlite (adapter por defecto del móvil).
- [x] `conformance-tests.ts` como suite única: todo adapter la pasa (dinero entero en minor units por motor y moneda —₡ colones, $ centavos—, `currency` en cada registro, `book_id`, `updated_at`, pull desde timestamp, push idempotente, cero lógica de negocio; el adapter cachea los rates con su timestamp, el contrato no los calcula).
- [x] La suite se mantiene al día cuando cambia el contrato.

*Traza: AGENTS.md "Arquitectura de almacenamiento" (híbrido offline-first, suite única).*

### HU-05 · Selección de adapter vía config (S · enabler)
**Como** autor del proyecto **quiero** seleccionar el adapter de storage desde un
`storage.config.json` mediante un registry **para** que el móvil funcione 100% offline
sin sección `online` y pueda conmutar a DBs self-hosted (postgres/mongo/mssql) sin tocar
el código de las apps.

**Criterios de aceptación**
- [x] `storage.config.json` + `registry.ts` resuelven el adapter por nombre.
- [x] Sin sección `online` en el config, el móvil opera 100% offline con el adapter local.
- [x] Los adapters se agregan en `packages/storage/adapters/<nombre>/` (a futuro: `postgres`, `mongo`, `mssql`; la DB se aprovisiona por fuera del repo).
- [x] Las credenciales de las DB las lee el adapter del `.env`; el `storage.config.json` solo
  selecciona el adapter y no guarda secretos (plantilla `.env.example` sin valores).

*Traza: AGENTS.md "Arquitectura de almacenamiento" y "Secretos y configuración sensible".*

### HU-06 · Tests automatizados con comando documentado (S · enabler)
**Como** autor del proyecto **quiero** una suite de tests automatizada para el dominio y
la capa de storage con los comandos exactos documentados **para** verificar cualquier
cambio antes de mergearlo y no regressar las reglas ⚠️.

**Criterios de aceptación**
- [x] Runner de tests configurado en el monorepo (dominio + storage).
- [x] Los comandos de build/test quedan documentados en `AGENTS.md` con el orden de verificación.
- [x] Las reglas ⚠️ del dominio tienen tests dedicados (se rompen en CI si alguien las "arregla").

*Traza: AGENTS.md "Convenciones del repo" y "Estado actual".*

> Anti-filtración de secretos: el flujo de verificación de esta HU (comando documentado o CI)
> debe detectar archivos `.env` trackeados por git y fallar si algún secreto se intenta
> commitear — la regla de "Secretos y configuración sensible" de AGENTS.md se codifica, no solo se escribe.

### HU-07 · Cuenta para compartir: registro, sesión y cierre con contraseña (M · 🆕 · enabler)
**Como** usuario que quiere compartir su información con otra persona (pareja) o entre
dispositivos **quiero** crear mi cuenta con email y contraseña, mantener mi sesión
abierta entre usos y poder cerrarla explícitamente **para** que el auth no me frene el
uso de la parte de la app que requiere compartir.

**Criterios de aceptación**
- [x] Registro: el usuario puede crear su cuenta desde la app con email y contraseña
  nuevos y el flujo de confirmación/validación del proveedor.
- [x] Inicio de sesión explícito: el usuario entra con su email y contraseña; credenciales
  incorrectas muestran un error claro sin revelar detalles internos.
- [x] Sesión abierta: la sesión persiste entre aperturas de la app; al reabrirla, el
  usuario sigue logueado sin volver a ingresar credenciales.
- [x] Cierre de sesión explícito: el usuario puede salir de sesión en cualquier momento.
- [x] El auth vive en la capa de adapters/infraestructura (fuera del hexágono): el
  dominio nunca ve el `user_id` ni el estado de sesión (mismo criterio de HU-08).
- [x] El uso de una sola persona sigue funcionando sin autenticarse (HU-08): esta HU
  solo aplica cuando hay auth configurado (compartir o sync entre dispositivos).
- [x] Caveat de Supabase free tier manejado y documentado: se pausa tras 7 días de
  inactividad; con uso normal (abrir la app) no se duerme, y la app comunica el estado
  de la cuenta sin romper el flujo local.
- [x] Las credenciales de Supabase (URL + anon key) viven en el `.env` de cada app (móvil y
  web — cada framework carga sus variables de su manera, detalle de implementación) y nunca
  se commitean; la plantilla `.env.example` documenta los nombres de variables sin valores.

*Traza: AGENTS.md "OnlineAdapter: multi-DB + auth" y "Secretos y configuración sensible";
decisión del autor (dic 2026): el auth es inicial del proyecto (É0) con contraseña
clásica. El re-login con biometría se elimina por no afectar el alcance de la aplicación;
el sign-in social se difiere a HU-90 (⏳) y el passkey solo en web a HU-91 (⏳); el
passkey en móvil no se adopta (caveats documentados en AGENTS.md).*
Smoke manual del flujo real contra el stack local ejecutado el dic 20 2026 en las dos
apps (web y teléfono real con Expo Go): todo en verde, incluido la persistencia de
sesión entre aperturas en móvil y el mapeo de errores de apoyo contra fallos reales;
ver la evidencia de cierre al final de la sección É0.

### HU-08 · Uso sin autenticación para una sola persona (M · 🆕 · enabler)
**Como** usuario de una sola persona **quiero** usar la app sin login
**para** que no haya identidad que verificar para conectar vía adapter: con mi DB propia
**o con una DB online self-hosted** (`user_id = NULL`; el sistema asume que toda la DB
es mía) y el auth solo se requiere al compartir (pareja o sync entre dispositivos).

**Criterios de aceptación**
- [x] La app funciona sin autenticarse — **incluida una DB online**: adapter con
  `user_id = null` (caso normal del contrato de HU-03); el sistema asume que toda la DB
  es del mismo usuario.
- [x] Sin pareja configurada, la UI es la de hoy (monousuario), sin cambios.
- [x] No estar logueado no cambia ningún cálculo ni regla ⚠️ (el dominio nunca ve el
  `user_id`); solo cambia qué zonas pueden sincronizar.

*Traza: Features.md §11.1 🆕; AGENTS.md "La app funciona sin autenticarse"; decisión del
autor (dic 2026): parte del inicio del proyecto (É0), más la corrección (dic 2026): una
DB online también se usa sin autenticarse (`user_id = NULL`; toda la DB es de un solo
usuario).*

**Evidencia de cierre de É0 (dic 2026):** las 8 historias (HU-01 a HU-08) entregadas y
verificadas.

- Gates del monorepo en verde en el orden documentado de las convenciones del repo:
  `pnpm -r build` → `pnpm -r test` (dominio, storage/registry, adapter SQLite de
  conformidad, auth y web) → `pnpm check:secretos` → typecheck de mobile
  (`npx tsc --noEmit`).
- Smoke manual del flujo real de auth contra el stack local en las dos apps (dic 20 2026),
  incluido teléfono real con Expo Go: registro, login, cierre y persistencia de sesión
  entre aperturas en verde; el mapeo `sinConexion` validado contra un fallo de red real
  (procedimiento para dispositivos reales en `apps/mobile/README.md`).
- Uso sin autenticación verificado en las dos apps (HU-08): sin credenciales en el `.env`,
  mobile exporta `servicioAuth = null` y la app funciona sin cuenta; web es null-safe y se
  usa online sin login. La frontera dominio-auth la verifica `test/frontera.test.ts` del
  paquete auth (cero términos de identidad en los fuentes del dominio y cero deps de auth
  en su `package.json`).
- Caveats diferidos con registro propio: la validación del camino online contra una DB
  self-hosted real se difiere a **HU-93** (futuro; el contrato con `user_id = null` ya está
  cubierto por la suite de conformidad y el registry); el edge case de sesión del login
  quedó registrado como **HU-94** con su fix ya aplicado y cubierto por tests
  (`mapearRespuestaAuth`: el login sin sesión devuelve error `desconocido`; el registro
  conserva `requiereConfirmacion`).

---

## É1 — Cuentas, ingresos, gastos y tarjetas · Sprints 2-3

> Los enablers de pruebas de UI de esta épica (**HU-88** y **HU-89**) y el enabler de lint
> de mobile (**HU-92**) se numeraron al final de la secuencia para **no renumerar las
> historias existentes** y viven aquí porque É1 es la primera épica con pantallas reales
> que probar y que mantener con calidad (flujo dorado: cuentas → gastos → saldo/historial);
> su sprint va en el título de cada historia. La línea gráfica (**HU-95** y **HU-96**) se
> implementó al inicio de É1 (dic 2026, ✅ hechas) y queda registrada aquí, antes de HU-09,
> porque las primeras pantallas de É1 se construyen sobre los tokens y las primitivas.

### HU-95 · Paquete `packages/design-tokens` con la paleta de Design.md (S · enabler · inicio de É1)
**Como** autor del proyecto **quiero** que la línea gráfica de `Design.md` viva en un solo
paquete del monorepo **para** que ambas apps consuman los mismos tokens y cambiar la
paleta actualice móvil y web a la vez (paridad visual garantizada, sin hex duplicados).

**Criterios de aceptación**
- [x] `packages/design-tokens` es un workspace pnpm (`@saldo-disponible/design-tokens`) con
      build `tsc` (mismo patrón que domain/auth), integrado al orden de `pnpm -r build` y al
      runner `pnpm -r test`.
- [x] Constantes TS: paleta dual (claro/oscuro por rol de color), espaciado en escala base
      4px, radios 8/12/16, tipografía Inter con pesos 400/500/600/700 y el token de cifras
      tabulares para montos.
- [x] CSS variables (`--sd-*`) para web vía el subpath `/css/variables.css`, con el bloque
      oscuro conmutado por `prefers-color-scheme`.
- [x] Tests que comparan los hex exactos de `Design.md` con el CSS de web: si se cambia la
      paleta sin sincronizar las dos fuentes, la suite falla.
- [x] Los checkboxes de `Design.md` §9 que esta HU cierra quedan cerrados (logo/marca queda
      abierto con pedido explícito).

**Definición de terminado**
- [x] Tests del paquete en verde (8 condiciones) y `pnpm -r build`/`pnpm -r test` en verde.

*Traza: Design.md §2/§3/§4/§7 (fuente de verdad visual); AGENTS.md "Stack" (monorepo
pnpm workspaces, dominio escrito una sola vez — la línea gráfica sigue el mismo principio).*

### HU-96 · Primitivas de diseño propias y UI de auth sobre los tokens (M · enabler · inicio de É1)
**Como** autor del proyecto **quiero** primitivas de diseño propias estilizadas desde los
tokens en ambas plataformas (sin kit externo de componentes) y la UI de auth migrada a
ellas **para** que la UI actual deje de tener colores hardcoded que contradicen
`Design.md` y el dark mode conmute desde el día 1 en las dos apps.

**Criterios de aceptación**
- [x] Mobile: primitivas en `apps/mobile/src/ui/` (Pantalla, Titulo, Texto, Aviso,
      Formulario, CampoTexto, Boton con variante primario/secundario) sobre
      Pressable/Text/View/TextInput estilizadas con `PALETA`/`ESPACIADO`/`RADIO`/`PESO`;
      el tema se resuelve con `useColorScheme()` de `react-native` (hook estable en
      RN 0.88/Expo 58, verificado contra la documentación versionada). Sin dependencias
      nuevas de UI ni de navegación.
- [x] `App.tsx` migrado a las primitivas: cero hex hardcoded en la UI (el texto del botón
      primario blanco vive como token `TEXTO_SOBRE_MARCA`, Design.md §5); estados
      implementados según §5: presionado = verde más oscuro, deshabilitado = gris muted.
- [x] `app.json` con `"userInterfaceStyle": "automatic"`: la app sigue el tema del
      sistema.
- [x] Web: `src/styles.css` importa las variables del paquete y `src/app/app.css` usa
      solo `--sd-*` (eliminado el azul `#1a73e8`, el rojo `#b00020`, el borde `#ccc` y el
      gris `#e8e8e8`); botones según Design.md §5 (primario relleno verde con texto
      blanco, secundario contorno verde); dark mode vía `prefers-color-scheme` del CSS
      del paquete, sin lógica extra en la app.
- [x] Cero lógica de negocio en los estilos: las primitivas solo presentan datos del
      dominio/auth; el dominio no conoce la línea gráfica.

**Definición de terminado**
- [x] Gate completo en verde: `pnpm -r build` → `pnpm -r test` → `pnpm check:secretos` →
      typecheck de mobile (`npx tsc --noEmit`). El build de web incluye las variables del
      paquete en el CSS generado.

*Traza: Design.md §2/§3/§5/§7; HU-95 (tokens que consumen); decisión del autor dic 2026
(primitivas propias en ambas plataformas, ajustes locales aceptados; sin kit externo).*

**Nota pendiente (fuera de alcance):** el ícono/splash de Android es azul y contradice la
paleta verde; se rediseña con la decisión de logo/marca de `Design.md` §9 (abierto).

### HU-09 · Cuentas con saldo inicial (M · 🟢+🆕 · Sprint 2)
**Como** dueño de mis cuentas bancarias y efectivo **quiero** registrar cada cuenta con
su saldo inicial, nombre, tasa de interés y monto mínimo opcional (y poder editarla o
eliminarla) **para** que toda la app (Plata por Día, colchón, riesgo) calcule sobre una
base real y no sobre una base falsa.

**Criterios de aceptación**
- [x] Crear/editar/eliminar cuentas con: nombre, tasa de interés y monto mínimo opcional.
- [x] 🆕 Al registrar la cuenta se indica el **saldo inicial** con el que arranca (sin él todo se calcula sobre base falsa).
- [x] El saldo inicial alimenta los cálculos de liquidez y colchón desde el primer día.

*Traza: Features.md §1 (HU-01 histórica). 🆕 base del MVP acordado. Implementada (dic 2026): dominio (`crearCuenta`/`saldosPorMoneda`/`estimacionAnual`), contrato de storage con CRUD de cuenta, adapter SQLite con LWW por cuenta, mobile con expo-router y web en memoria (hasta la persistencia vía el relay de **HU-101**, dic 2026). El AC1 de mobile se completó con **HU-103** (dic 2026): la UI de mobile solo exponía creación — la pantalla de edición/borrado ya existía pero ninguna ruta pasaba un `id`; HU-103 adds el tap sobre la tarjeta y la confirmación `Alert.alert` del borrado.*

### HU-10 · Ingresos periódicos y puntuales (M · 🟢 · Sprint 2)
**Como** quien recibe salario o ingresos extra **quiero** añadir ingresos (periódicos o
puntuales), asignarlos a una cuenta y marcarlos como recurrentes (ej. quincenal)
**para** que la app conozca mi flujo de dinero real y pueda proyectar mi liquidez.

**Criterios de aceptación**
- [x] Registrar ingresos puntuales o periódicos con monto y fecha.
- [x] Asignar el ingreso a una cuenta existente.
- [x] Marcar ingresos como recurrentes con frecuencia (semanal / quincenal / mensual).
- [x] Los ingresos recurrentes se generan determinista e idempotentemente al vencer cada instancia, al abrir la app (sin scheduler en background).

*Traza: Features.md §1 (HU-02 histórica); AGENTS.md (generación determinista). Implementada (dic 2026): dominio (`crearIngresoPuntual`/`crearIngresoRecurrente`/`instanciasVencidas`/`totalDeIngresosPorMoneda`, quincenal anclada a días 1 y 15, mensual con clamp al último día del mes, ids deterministas `${serieId}#${indice}`), contrato de storage con los campos nuevos de `Registro` (`tipoDeMovimiento`/`fecha`/`cuentaId`) y CRUD de `IngresoRecurrente` con su suite de conformidad (14 locales + 1 online), adapter SQLite con esquema v2 y migración de v1, mobile con generador al entrar a primer plano y formulario con date picker, web en memoria (hasta la persistencia vía el relay de **HU-101**, dic 2026).*

### HU-11 · Corregir ingresos registrados (M · 🆕 · Sprint 2)
**Como** usuario que comete errores al registrar **quiero** editar o eliminar ingresos
ya registrados **para** corregir datos, con la app advirtiendo cuando se editan montos.

**Criterios de aceptación**
- [x] Editar y eliminar ingresos registrados.
- [x] ⚠️ Al editar un **monto**, la app advierte que la edición está pensada para corregir errores con datos reales y que no se debe editar números para "mejorar" el historial, porque contaminaría los insights de gasto y las comparativas.
- [x] El aviso de edición de montos se muestra antes de guardar el cambio.

*Traza: Features.md §1 ⚠️.*

### HU-12 · Gastos rápidos con comercio (M · 🟢+🆕 · Sprint 2)
**Como** quien compra cosas a diario **quiero** registrar un gasto rápido con fecha
automática, monto, categoría, subcategoría opcional, detalle y el comercio/establecimiento
(opcional) **para** saber qué gasté y en qué tienda, base para los insights de gasto.

**Criterios de aceptación**
- [x] Registro rápido de gasto: fecha automática, monto, categoría, subcategoría opcional y detalle.
- [x] 🆕 Campo **comercio/establecimiento** opcional en cada gasto.
- [x] Los gastos se pueden buscar/filtrar por comercio (habilita HU-56 y HU-58).

*Traza: Features.md §2 (HU-03 histórica). 🆕 base del MVP acordado. Implementada (dic 2026): dominio (`crearGasto`/`CATEGORIAS_DEFAULT`/`totalDeGastosPorMoneda`, categoría obligatoria y subcategoría/detalle/comercio opcionales, 11 categorías default con "Streaming" normalizado), contrato de storage con los 4 campos opcionales de `Registro` y suite de conformidad al día (16 locales + 6 online), adapter SQLite con esquema v3 y migración v2→v3 (4 ALTER nullable sin defaults falsos), mobile con `gastos.tsx`/`gasto.tsx`/`comercio.tsx` (drill-down por comercio con toggle de mes actual) y web en memoria (hasta la persistencia vía el relay de **HU-101**, dic 2026).*

### HU-13 · Corregir gastos y gestionar categorías (M · 🆕 · Sprint 2)
**Como** usuario con historial imperfecto **quiero** editar o eliminar gastos y gestionar
mis categorías personalizadas **para** mantener mi historial correcto sin contaminar los
insights.

**Criterios de aceptación**
- [x] Editar y eliminar gastos registrados.
- [x] Crear/editar/eliminar categorías y subcategorías personalizadas.
- [x] ⚠️ Al editar un **monto** de gasto, la app advierte que la edición está pensada para corregir errores con datos reales y que editar números para "mejorar" el historial contaminaría los insights de gasto y las comparativas.

*Traza: Features.md §2 ⚠️. Implementada (dic 2026): contrato de storage con el CRUD de
`Categoria`/`Subcategoria` (trío `guardar`/`obtenerPorLibro`/`eliminar` por entidad,
`categoriaId` n:1 en subcategoría y `actualizadoEn` con LWW por guardar), suite de
conformidad al día (26 condiciones), adapter SQLite con esquema v4 (tablas
`categorias`/`subcategorias` con CHECKs de entero y migración v3→v4), mobile con
`categorias.tsx` (gestión del catálogo; el sembrado de `CATEGORIAS_DEFAULT` corre al
abrir la pantalla, idempotente por libro), edición de gastos en `gasto.tsx` (upsert con
el mismo id; el banner ⚠️ pasivo se muestra solo al cambiar el monto — editar categoría
o comercio no lo dispara — y los pickers del catálogo guardan el `nombre` seleccionado;
la subcategoría fuera del catálogo se conserva y se puede limpiar) y borrado con
confirmación en `gastos.tsx` (`Alert.alert`, sin deps nuevas); web en memoria
(hasta la persistencia vía el relay de **HU-101**, dic 2026) con la misma
gestión, edición y borrado en dos pasos. El dominio no cambia: los gastos conservan
sus etiquetas de texto libre y eliminar una
categoría no toca el historial. La ruta `/gastos` de mobile tenía un hueco de navegación
desde HU-12: `index.tsx` ahora tiene los botones a Gastos y Categorías.*

### HU-14 · Tarjetas de crédito y débito (M · 🟢+🆕 · Sprint 3)
**Como** usuario con tarjetas **quiero** guardar mis tarjetas con fecha de corte
(quincenal configurable, días 1 y 15 por defecto), días de gracia y límite de crédito
**para** que la app conozca mi riesgo de endeudamiento sin que yo tenga que hacerlo.

**Criterios de aceptación**
- [x] Guardar tarjetas con fecha de corte, días de gracia y límite de crédito.
- [x] La fecha de corte puede ser **quincenal configurable** (días 1 y 15 por defecto). *(Refinada por decisión del autor dic 2026: un solo día entero configurable 1–28 con defecto 15 — sustituye el modelo de dos días; `Features.md` §2 actualizado en la misma edición.)*
- [x] ⚠️ **Nunca se guardan números de tarjeta ni CVV** (solo encriptación en tránsito); verificar que el contrato de storage y el adapter local no tienen campos para esos datos. *(Codificada como test de esquema con allow-list de columnas vía `PRAGMA table_info(tarjetas)` en el adapter; verificado por mutación.)*

*Traza: Features.md §2 (HU-04 histórica).*

> Estado (dic 2026): **entregada** — `packages/domain/src/tarjetas.ts` con
> `crearTarjeta`: tipo `credito` | `debito`; día de corte entero 1–28 con defecto
> 15; crédito exige `limiteCredito` y `diasDeGracia` (enteros ≥ 0, misma moneda) y
> débito los rechaza y siempre liga una cuenta; 8 tests del dominio. El contrato
> `LocalStore` creció con el CRUD de tarjeta (fila plana al estilo de cuenta con
> `libroId`, enteros, `moneda` separada y LWW de una sola sentencia por guardar) y
> la suite de conformidad LocalStore a **28 condiciones**; el adapter SQLite pasa
> al esquema **v5** (aditivo, vía `PRAGMA user_version`) con la tabla `tarjetas` y
> sus CHECKs de entero y rango. ⚠️ La AC3 está codificada como test de esquema:
> `PRAGMA table_info(tarjetas)` debe devolver exactamente las columnas del
> allow-list — cualquier columna extra (número de tarjeta, CVV, etc.) lo rompe;
> verificado por mutación (columna inventada → rojo, restaurada → verde). Débito
> sin cuenta existente: se auto-crea una cuenta con saldo inicial 0 y se pregunta
> el nombre (mobile y web, con la misma validación y los mismos mensajes de apoyo).
> La UI vive en mobile (`src/app/tarjetas.tsx` lista + `src/app/tarjeta.tsx`
> formulario, vía expo-router) y en web en memoria con signals (**hasta la
> persistencia vía el relay de HU-101**, dic 2026, la misma nota de las
> cuentas). La integration creció de 7 a
> **9 condiciones** y el E2E de web de 7 a **8 specs y 30 condiciones** con el
> nuevo `tarjetas.spec.ts` (7 condiciones; cero lógica de negocio en los specs:
> solo navega y lee lo que la UI muestra). Gate completo en verde: `pnpm -r build`,
> `pnpm -r test` (125 tests rápidos), `pnpm check:secretos`, `npx expo lint`,
> `npx tsc --noEmit` en mobile, `pnpm test:integration` (9/9) y `pnpm test:ui`
> (30/30, con el spec de auth contra el stack local de Supabase). El día de corte
> se cerró como **un día entero configurable 1–28 con defecto 15** por decisión del
> autor dic 2026 — sustituye el modelo quincenal de dos días (1 y 15) de la
> historia — y `Features.md` §2 se actualiza en la misma edición. Pendiente del
> autor: el smoke manual del flujo de tarjetas en teléfono real con Expo Go
> (procedimiento en `apps/mobile/README.md`).

### HU-15 · Pool de crédito compartido (S · 🟢 · Sprint 3)
**Como** usuario con varias tarjetas que comparten límite **quiero** compartir límites
entre tarjetas (pool de crédito) **para** que la app evalúe mi riesgo real en conjunto y
no tarjeta por tarjeta aislada.

**Criterios de aceptación**
- [x] Agrupar tarjetas en un pool de límite compartido. *(Entregada en el dominio, los
  3 adapters TS y el backend Rust; la UI mínima en ambas apps crea/liga el pool y
  muestra su límite.)*
- [x] El límite disponible del pool se descuenta con el gasto en cualquiera de sus
  tarjetas. *(Cerrada **solo a nivel del dominio puro** con caveat: `limiteDisponibleDelPool`
  descuenta los gastos de todas las tarjetas del pool, verificado por mutación. El
  ligador gasto→tarjeta y el descuento en las apps no existen aún: llegan con **HU-16**
  (forma de pago al registrar gastos), que ya los tiene como AC propio.)*

*Traza: Features.md §2 (HU-04 histórica).*

> Estado (ene 2027): **entregada** — `packages/domain/src/pools.ts` con `crearPool`,
> `validarLigaduraTarjetaPool` y `limiteDisponibleDelPool` (funciones puras);
> `crearTarjeta` liga cada crédito con `poolId?` (posición 6, sustituye al
> `limiteCredito?` opcional) y el crédito exige pool no vacío + `diasDeGracia`, el
> débito rechaza pool y gracia y exige cuenta. El contrato `LocalStore` creció con el
> CRUD de pool y la suite de conformidad a **34 condiciones**; el `OnlineAdapter` a
> **25**. ⚠️ La regla de Features.md §2 (nunca se guardan números de tarjeta ni CVV)
> se extendió: la allow-list de columnas cubre ahora `pools` y `tarjetas` y cualquier
> columna extra la rompe — verificado por mutación (columna `numeroTarjeta`
> inventada → rojo en SQLite y postgres TS, restaurada → verde). El CHECK estructural
> tipo↔poolId está codificado en los **3 motores** (SQLite, postgres TS y backend
> Rust). Migración de datos: cada tarjeta de crédito existente con límite migra a un
> pool solo (nombre = nombre de la tarjeta, límite viejo, misma moneda); SQLite pasa
> al esquema **v6** y postgres TS/backend Rust al **v2** (aditivos, sin perder datos).
> Ligado por nombre de pool: si existe un pool con el mismo nombre (trim) y moneda se
> reutiliza su `poolId`; al editar se conserva el pool propio de la tarjeta (mobile
> espeja el mismo comportamiento). La UI mínima no crea pantalla dedicada: web
> (`tarjetas.ts`/`tarjetas.html`) y mobile (`tarjeta.tsx`/`tarjetas.tsx`) crean/ligan
> el pool, agrupan por pool y muestran «límite del pool» con fallback «pool
> eliminado». La integration creció a **72 condiciones** (10 SQLite + 29 PG + 33
> backend-http) y el E2E de web a **31 condiciones en 8 specs** (el spec de tarjetas
> ahora cubre el pool compartido entre dos tarjetas). Gate completo en verde:
> `pnpm -r build`, `pnpm -r test` (**226** tests rápidos), `pnpm test:coverage`,
> `pnpm check:secretos`, `npx expo lint` + `npx tsc --noEmit` en mobile,
> `pnpm test:integration` (72/72, ejecución secuencial), `pnpm test:ui` (31/31),
> `cargo test` en `backend/` (**62/62**: 28 lib + 25 conformidad + 9 auth) y
> `cargo llvm-cov` con piso 62 líneas. Verificación por mutación con evidencia
> rojo/verde y restauración (dos mutaciones: ignorar el gasto de una tarjeta hermana
> en `limiteDisponibleDelPool` y columna extra en `pools`). `pnpm test:android` no
> es ejecutable en la máquina de la IA (sin SDK/emulador; prerequisito del autor
> documentado en `apps/mobile/README.md`). El smoke manual del camino online en
> dispositivo real con el backend queda pendiente del autor.

### HU-16 · Forma de pago al registrar gastos (M · 🟢 · Sprint 3)
**Como** quien paga con cuenta o tarjeta **quiero** seleccionar la forma de pago al
registrar un gasto, con descuento automático del límite disponible **para** que mis
utilizaciones de crédito se reflejen sin trabajo extra.

**Criterios de aceptación**
- [ ] Al registrar un gasto se selecciona la forma de pago: cuenta o tarjeta.
- [ ] El límite disponible de la tarjeta/pool se descuenta automáticamente con el gasto.
- [ ] El gasto queda ligado a su medio de pago (habilita el desglose de pago de É7).

*Traza: Features.md §2 (HU-05 histórica).*

### HU-17 · Advertencia de límite: modos A y C (M · 🆕 · Sprint 3)
**Como** usuario con tarjetas **quiero** configurar el modo de disparo de la advertencia
de utilización del límite de crédito —% personalizado o preset recomendado por los
estándares de la industria— **para** recibir la señal de riesgo que se ajuste a mi forma
de endeudarme, en lugar del 90% fijo de antes.

**Criterios de aceptación**
- [ ] Modo **A) % personalizado**: el usuario fija el % del límite usado que dispara la advertencia (sugerencia por defecto: 30%).
- [ ] Modo **C) Recomendado**: preset de la industria (Experian, CFPB, NerdWallet, Chase, Amex): amarillo al usar **30%** del límite y rojo al acercarse al límite.
- [ ] ⚠️ La evaluación es **por tarjeta y en total** (pool): una sola tarjeta acercándose a su límite es señal de riesgo aunque el total esté sano.
- [ ] El modo elegido se persiste como configuración del usuario (no como dato financiero del historial).

*Traza: Features.md §2 🆕 (reemplaza el 90% fijo de HU-05/HU-20 históricas). 🆕 base del MVP acordado.*

### HU-18 · Advertencia de límite: modo B basado en ingresos (M · 🆕 · Sprint 3)
**Como** usuario que quiere saber si su deuda es sostenible **quiero** una advertencia
que se dispare cuando el saldo pendiente de mis tarjetas alcance X% de mi ingreso mensual
**para** responder "¿esta deuda es sostenible con mi ingreso?" sin memorizar estándares.

**Criterios de aceptación**
- [ ] Modo **B) % basado en ingresos**: la advertencia se dispara cuando el saldo pendiente alcanza X% del ingreso mensual (sugerencia por defecto del estándar de la industria: **30%**, BBVA).
- [ ] Si el usuario tiene menos de 3 meses de datos de ingresos en la app, se le **pregunta** por sus ingresos recurrentes.
- [ ] ⚠️ Con datos manuales la app se lo indica claramente: **no es recomendable** (se prefieren datos reales del uso de la app).
- [ ] ⚠️ Los datos manuales **solo se usan para el cálculo** de la advertencia: nunca se guardan como transacciones ni entran al historial/insights.

*Traza: Features.md §2 ⚠️ (mismas reglas que el simulador de tasa 0).*

### HU-19 · Estado de cuenta y recordatorio de corte (M · 🆕 · Sprint 3)
**Como** usuario con tarjetas **quiero** ver el estado de cuenta de cada tarjeta (monto
pendiente y próxima fecha de corte) y recibir un recordatorio del corte **para** pagar mi
estado cuando el banco lo pide, con la orientación de pagar el estado completo y no el mínimo.

**Criterios de aceptación**
- [ ] Ver por tarjeta el monto pendiente y la próxima fecha de corte.
- [ ] Recordatorio del corte al aproximarse la fecha.
- [ ] El recordatorio incluye la orientación: **pagar el estado completo, no el mínimo** (pagar solo el mínimo genera intereses y erosiona beneficios — estándar de la industria: BBVA, Banco de España, CONDUSEF). Es solo texto de orientación al pagar.
- [ ] ⚠️ La app **no rastrea compra por compra qué está pagado y qué no**: una compra cercana al corte no siempre entra en ese período. El recordatorio es el apoyo; el pago del estado se hace como lo hace el banco.

*Traza: Features.md §2 ⚠️ y 🆕.*

### HU-20 · Badges de alerta de tarjeta (S · ⏳ · Sprint 3)
**Como** usuario con tarjetas **quiero** ver badges de alerta cuando la fecha de corte
está cerca (amarillo) o se alcanza la advertencia de utilización configurada (rojo)
**para** ver el riesgo de mis tarjetas de un vistazo en el dashboard.

**Criterios de aceptación**
- [ ] Badge amarillo cuando la fecha de corte está cerca.
- [ ] Badge rojo cuando se alcanza la advertencia de utilización **siguiendo el modo configurado por el usuario** (A/B/C de HU-17/HU-18), no un porcentaje fijo.

*Traza: Features.md §2 ⏳ (HU-20 histórica, rediseñada).*

### HU-88 · Pruebas de UI web (Playwright) e integration tests (M · enabler · Sprint 2)

**Como** autor del proyecto **quiero** tener pruebas automáticas de la UI web y del
cableado app + dominio + storage ya montadas antes de entregar pantallas de É1,
**para** que cada pantalla nueva se verifique contra un flujo dorado que ya sé que
debe pasar y los cambios posteriores no rompan lo entregado sin que nadie lo note.

Enabler que corre **primero** en el Sprint 2: los tests de UI del resto de la épica
se apoyan en esta base.

**Criterios de aceptación**
- [x] `@playwright/test` en `apps/web` con versión exacta y un flujo dorado de É1 sobre Chrome real (registrar un gasto → verlo reflejado en el saldo y el historial), con la app levantada automáticamente por la config del runner (`webServer`). *(La verificación del saldo en la UI web se difiere a HU-102 por decisión del autor dic 2026: el flujo dorado de la Fase 2 verifica el gasto en el historial y la sección por comercio; desde la persistencia de HU-101 (dic 2026, la web persiste vía el relay) HU-102 queda desbloqueada para verificar el saldo contra la DB real.)*
- [x] Tests de **integration** (nivel intermedio, headless y sin navegador) del cableado **app + dominio + storage** sobre el adapter SQLite real: escribir un gasto y verificar que el dominio lo lee y calcula el saldo correcto.
- [x] Comando documentado de pruebas de UI **fuera** de `pnpm -r test`: el runner de tests rápidos no corre nada de UI; la suite de UI vive en el gate del pre-commit (HU-89 y convenciones del repo).
- [x] Verificación por mutación como las reglas ⚠️ del dominio: si se rompe el flujo dorado, la suite de Playwright falla; si se rompe el cálculo del saldo en el cableado, el integration test falla.
- [x] Sin lógica de negocio nueva: las reglas ⚠️ se prueban a través de las funciones del dominio, nunca re-implementadas en el test.

**Definición de terminado**
- [x] Suite de Playwright y suite de integration en verde por comando documentado.
- [x] README de `apps/web` documenta el nivel y cómo correrlo; las convenciones del repo (AGENTS.md) se actualizan con el comando nuevo.
- [x] Versión de Playwright exacta en `apps/web/package.json` (sin rangos).

*Traza: HU-06 (orden de verificación del repo), HU-04 (adapter SQLite sobre el que el integration test verifica el cableado real), Features.md §1-§2 (el flujo dorado de É1).*

> Estado (dic 2026): **Fase 1 y Fase 2 entregadas** — `packages/integration-tests`
> con las 7 condiciones de integration headless sobre el adapter SQLite real
> (`pnpm test:integration`): las 5 de la Fase 1 más el round-trip exacto de un
> gasto con los campos v4 (comercio/detalle/subcategoría) y los totales de
> gastos por moneda del store. El E2E de web con Playwright sobre Chromium
> (`pnpm test:ui`) tiene dos specs: el smoke de la Fase 1 (saludo del dominio y
> cuenta creada vía la UI de HU-09) y el flujo dorado de la Fase 2 (cuenta +
> gasto con comercio → historial + sección "Por comercio", con fecha fija
> `2026-01-15`). La verificación por mutación se ejecutó en el Build con
> evidencia roja/verde: romper el upsert del adapter (quitar `comercio`) deja
> roja la condición 6 de integration, y romper el `guardar()` de web (sin
> `agregarGastos`) deja rojo el flujo dorado; ambas mutaciones restauradas. La
> verificación del saldo en la UI web se difiere a **HU-102** (decisión del autor
> dic 2026: las cuentas de web eran en memoria y transicionales hasta HU-101, ya
> entregada (dic 2026: la web persiste vía el relay); el saldo contra la
> persistencia real se verifica en HU-102, desbloqueada con la persistencia).

### HU-89 · E2E Android con Maestro y gate pre-commit completo (S · enabler · Sprint 3)

**Como** autor del proyecto **quiero** un flujo E2E sobre Android con Maestro y un
gate que corra todo (incluido este E2E) en cada commit, **para** que ninguna UI de
mobile se entregue con una regresión en el flujo principal sin que el propio sistema
de commits lo impida.

Solo posible cuando É1 entregue pantallas reales de mobile; corre **después** de
HU-88 en el Sprint 3.

**Criterios de aceptación**
- [x] Flow Maestro en `apps/mobile/.maestro/` sobre el flujo dorado de mobile de É1 (registrar un gasto → verlo reflejado en el saldo), con prerequisitos documentados: build de desarrollo + emulador Android disponible. *(El «reflejo en el saldo» se resuelve según la decisión del autor dic 2026: el saldo de la home es el saldo inicial de cuentas vía `saldosPorMoneda` y los gastos no lo modifican — el flow crea la cuenta con saldo inicial y verifica que se refleja en la home, y el gasto se verifica en la sección «Por comercio» y el historial, mismo patrón que el spec de web de HU-88.)*
- [x] Hook `pre-commit` con **lefthook** (devDep exacta en la raíz del monorepo, una sola) que encadena en orden: `pnpm -r build` → `pnpm -r test` → `check:secretos` → typecheck de mobile → suite de integration → E2E web → E2E Android. *(La cadena landed es la de 10 pasos de `planhu89.md`, que expande el orden de AGENTS.md post-HU-92: coverage web (HU-110) tras los tests rápidos, lint de mobile como paso propio entre secretos y typecheck, y coverage del backend (HU-111) al final. `parallel: false` garantiza la secuencia.)*
- [x] El gate corre **todo, incluido el E2E de Android** en cada commit (decisión del autor dic 2026): el tiempo extra por commit está aceptado y documentado, con el escape hatch de git (`git commit --no-verify`) como única salida para casos urgentes.
- [x] El hook corre en la máquina del autor (la IA nunca commitea): el flujo de commits existente no se toca. *(Cero cambios en el flujo de commits; la IA entregó la HU con reporte para que el autor commitee.)*
- [x] Si el emulador Android no está disponible el commit falla y se documenta el prerequisito en el README de `apps/mobile`. *(Verificado en la máquina de la IA: sin Maestro/SDK/emulador el paso falla con `maestro: not found` y el hook bloquea el commit con exit ≠ 0 — evidencia rojo/verde de la mutación del gate con restauración.)*

**Definición de terminado**
- [ ] Flow Maestro verde sobre el emulador con el flujo dorado de mobile de É1. *(Pendiente de la máquina del autor: en la máquina de la IA no hay Java, Android SDK ni emulador, así que el flow verde sobre el emulador se ejecuta allá — el flow y sus prerequisitos ya están entregados y documentados.)*
- [x] README de `apps/mobile` documenta el prerequisito del emulador y el comando del flow; las convenciones del repo (AGENTS.md) documentan el gate completo del pre-commit. *(Sección «E2E de Android con Maestro» en el README de mobile; el orden de 10 pasos y la sección «Gate de pre-commit» en AGENTS.md.)*
- [x] Versión de lefthook exacta en el `package.json` raíz (sin rangos). *(DevDep `"lefthook": "2.3.3"`, única en el repo; el hook se auto-instala con `pnpm install` vía `allowBuilds: lefthook: true` en `pnpm-workspace.yaml`, con fallback one-time `pnpm exec lefthook install`.)*

*Traza: HU-88 (la base de UI de la que esta HU hereda el patrón), HU-06 (orden de verificación del repo), decisión del autor dic 2026 (gate completo en cada commit).*

> Estado (dic 31 2026): implementada y verde en todos los pasos verificables de la
> máquina de la IA — `pnpm -r build`, `pnpm -r test` (206 rápidos), `pnpm
> test:coverage` (web, umbral 12), `pnpm check:secretos`, `npx expo lint`, `npx tsc
> --noEmit` en mobile, `pnpm test:integration` (61/61 en ejecución secuencial: el
> runner paralelo de los 3 archivos falla bajo carga por la colisión del puerto 5434
> con la DB de desarrollo, caveat entornamental ya documentado en AGENTS.md) y `pnpm
> test:ui` (30/30 en 8 specs), más `cargo llvm-cov --fail-under-file-lines 62` en
> `backend/` (94.64% de líneas en `adapters/postgres.rs`). El hook con lefthook@2.3.3
> landed y auto-instalado (`.git/hooks/pre-commit`); verificación rojo/verde por
> mutación del paso de tests rápidos (el hook bloquea con exit ≠ 0 y la mutación
> restaurada vuelve verde el paso). Pendientes de la máquina del autor: el flow verde
> sobre el emulador real y su verificación por mutación (sin SDK ni emulador en la
> máquina de la IA, AC5) y el commit de la HU (la IA nunca commitea). Cero cambios de
> código en dominio, storage, esquema ni backend y cero migraciones; los counts de las
> suites no cambian por esta HU.

### HU-92 · Lint de mobile configurado y en verde (S · enabler · Sprint 2)

> El `AGENTS.md` local de `apps/mobile` exige correr lint antes de dar cualquier tarea por
> terminada (`npx expo lint`), pero el scaffold no tiene config de ESLint y el comando
> falla: el gate vigente que pasa es el typecheck (`npx tsc --noEmit`, "Convenciones del
> repo" del AGENTS.md raíz). Esta historia se numeró al final del backlog para no renumerar
> las existentes y se ubica aquí, junto a HU-88/HU-89, por ser enabler de esta épica
> (mismo patrón que las mejoras de auth HU-90/HU-91, que quedan en su sección al final del
> archivo). La web tampoco tiene lint configurado hoy; queda fuera de alcance de esta
> historia (si se quiere, sería su propia historia).

**Como** autor del proyecto **quiero** que la app móvil tenga un linter configurado con su
comando documentado **para** que los problemas de código (imports rotos, variables sin
usar, inconsistencias de estilo) se detecten antes de los commits y las pantallas de É1
lleguen con calidad consistente desde el inicio, sin depender de que alguien lea el código
línea por línea.

**Criterios de aceptación**
- [x] El comando de lint que documenta el `AGENTS.md` local de mobile (`npx expo lint`)
   corre en verde sobre el código actual de `apps/mobile`. *Evidencia (24 dic 2026):
   `npx expo lint` en `apps/mobile`, exit 0, cero hallazgos.*
- [x] Las dependencias de lint se agregan con versión exacta en `apps/mobile/package.json`
   (sin `^`/`~`; convención del monorepo). *Ya cumplidas desde HU-10 (commit `19a6f25`):
   `eslint: 9.39.5` y `eslint-config-expo: 58.0.4` en devDependencies.*
- [x] El código actual pasa el lint: los hallazgos se arreglan o se documentan como
   excepciones razonadas, no se silencian en masa con un override global. *Cero hallazgos
   y cero overrides en `apps/mobile/eslint.config.js` (solo el ignore de `dist/`).*
- [x] El comando de lint queda documentado en las convenciones del repo (AGENTS.md raíz)
   junto al typecheck vigente y en el README de `apps/mobile`. *README ya lo documentaba;
   el AGENTS.md raíz lo agrega como paso 4 del orden obligatorio (24 dic 2026).*
- [x] El runner de tests rápido (`pnpm -r test`) queda intacto: el lint vive en su comando
   propio y en el gate del pre-commit (mismo patrón que las suites de UI de HU-88/HU-89).
   *Mobile no tiene script `test`; el lint vive en su script `lint`. Conteos sin cambios
   (24 dic 2026: 110 condiciones en verde).*

**Definición de terminado**
- [x] `npx expo lint` en verde y `npx tsc --noEmit` en verde: el typecheck no se sustituye
   (ESLint no chequea tipos; ambos comandos conviven en el gate). *Ambos en verde el
   24 dic 2026 (exit 0).*
- [x] README de `apps/mobile` y AGENTS.md raíz documentan el comando y el orden de
   verificación actualizado. *Orden actualizado el 24 dic 2026: lint como paso 4,
   typecheck pasa a 5.*

*Traza: apps/mobile/AGENTS.md ("Run lint and typecheck before declaring any task done");
AGENTS.md raíz "Convenciones del repo" (typecheck de mobile como gate vigente); HU-89
(cuando implemente el gate del pre-commit, el comando de lint se añade a la cadena sin
reescribir el hook).*

**Nota de cierre (24 dic 2026, ✅ cerrada):** la premisa de la nota original está
desactualizada — desde HU-10 (commit `19a6f25`) el repo ya tiene la config de ESLint
(`apps/mobile/eslint.config.js`, flat config con `eslint-config-expo/flat`), las deps
exactas y el comando `npx expo lint` en verde (verificado además con un probe
`no-unused-vars` en la investigación: el linter chequea de verdad). El cierre es
**solo documentación**: cero cambios de código y cero deps nuevas (decisión #1 del
plan). El lint entra al orden obligatorio de verificación del AGENTS.md raíz como
paso 4, antes del typecheck (que pasa a 5), sin `--max-warnings 0` (decisión #3).
Evidencia del verde del 24 dic 2026: `pnpm -r build` → `pnpm -r test` (110
condiciones) → `pnpm check:secretos` → `npx expo lint` (exit 0, cero hallazgos) →
`npx tsc --noEmit` (exit 0). Sin script `lint` nuevo en la raíz (decisión #5). El
lint de la web queda fuera de alcance (si se quiere, sería su propia historia) y el
hook con lefthook llega con HU-89, que encadena el lint sin tocar su config.

### HU-100 · Tasa de interés de cuentas: informativa y estimación (S · 🆕 · Sprint 2)

**Como** usuario con cuentas que tienen tasa de interés **quiero** ver una estimación de
cuánto podría generar con lo que tengo **para** tener una idea del rendimiento de mis
cuentas, sabiendo que es un apoyo informativo y no una promesa de ganancia.

Se implementa junto con HU-09 (decisión del autor dic 2026): la regla ⚠️ se codifica en
Features.md §1 y la estimación se muestra en las pantallas de cuentas de las dos apps.

**Criterios de aceptación**
- [x] ⚠️ La regla de Features.md §1: la tasa de interés es **solo informativa** — nunca se suma al saldo ni al presupuesto (razones: suele ser muy baja y hay tantas variables que el cálculo rara vez coincide con lo que paga el banco).
- [x] La estimación se muestra en las pantallas de cuentas de las dos apps como texto de apoyo ("podrías generar ~X al año") con su disclaimer; el tono es de apoyo y no juzga.
- [x] La estimación nunca se suma al saldo ni al presupuesto, **nunca se guarda como registro** y no entra al historial (misma filosofía que los datos del simulador).
- [x] Tests de que la tasa nunca entra en operaciones de dinero (no es `Money`: es un porcentaje opcional) y de que la estimación es pura, redondea a entero de la misma moneda y no toca el saldo original.

*Traza: Features.md §1 ⚠️; decisión del autor (dic 2026): se implementa junto con HU-09. Implementada junto con HU-09 (dic 2026).*

### HU-101 · Persistencia de la web vía el adapter online postgres y el relay delgado (M · enabler · Sprint 3)

**Como** autor del proyecto **quiero** que la app web persista los datos del usuario a
través del camino online **para** que las cuentas de la web dejen de ser un estado en
memoria y la app web (solo online) persista sus datos en la DB que el autor
aprovisiona por fuera.

Enabler de Sprint 3 que corre junto a HU-89 y el resto del sprint: cierra el camino
transicional que HU-09 dejó en la web. **Implementada (dic 2026) con la decisión C del
autor (etapar)**: el código verde es el camino online actual — el adapter
`packages/storage/adapters/postgres` (puerto `OnlineAdapter` con driver `pg`, seam
asíncrono `DriverPostgres`, subpaths `.` y `/pg`) y el relay delgado `services/relay/`
(Node, cero lógica de negocio): traduce HTTP al adapter (pull "desde timestamp", push
idempotente por registro y CRUD de cuentas, tarjetas, ingresos recurrentes, categorías
y subcategorías), lee el `storage.config.json` raíz (exige la sección `online`) y
conecta con `usuarioId = null`. La web habla con el relay vía `fetch`
(`ServicioDatos` sustituye a `estado-memoria.ts`), y el harness de E2E
(`apps/web/e2e/global-setup.mjs`) levanta de forma idempotente el contenedor de
Postgres y el relay. El backend Rust (**HU-105 a HU-108**, Sprint 3 con máxima prioridad
por pedido del autor) queda como la sustitución del relay con su propio auth; los
adapters de driver `mongo`/`mssql` quedan
diferidos como opción futura de conexión directa self-hosted con sus caveats: un
navegador no puede usar un driver TCP.

**Actualización (dic 28 2026, HU-107 entregada):** el relay delgado **jubiló y se
eliminó outright** (`services/relay/` completo y el glob `services/*` de
`pnpm-workspace.yaml`, con él `RELAY_URL`). El camino online actual de las apps es el
**backend Rust** (`backend/`, HU-105 + auth de HU-106), que expone la misma superficie
HTTP ruta por ruta y mensaje por mensaje (cero cambios de protocolo, AC1 de HU-107); la
web habla con él vía `BACKEND_URL` del `.env`. La AC6 de esta HU (mobile no consume la
sección `online`) se cerró con **HU-108** (entregada dic 30 2026): mobile consume la sección
vía el adapter cliente del backend, opt-in por `EXPO_PUBLIC_BACKEND_URL` del `.env` (sin la
URL queda 100% offline sin crashear).

**Criterios de aceptación**
- [x] La web persiste vía el API HTTP del relay a través de `ServicioDatos`: el cliente habla HTTP y el relay envuelve el puerto `OnlineAdapter` (pull "desde timestamp" y push idempotente por registro sin transacciones multi-registro, condición 6 del contrato).
- [x] Dinero entero en minor units por moneda en el cableado: PostgreSQL `BIGINT`, `currency`, `book_id`, `user_id` nullable y `updated_at` por registro en las 6 tablas del adapter (condición 1 de la suite de conformidad y sección "Dinero" de AGENTS.md).
- [x] La suite de conformidad online (20 condiciones, `conformidadOnlineAdapter`) pasa contra Postgres real en `pnpm test:integration` (33/33: 9 de SQLite + 24 online), incluido el guard LWW por `actualizadoEn` y la allow-list de columnas de `tarjetas` (nunca números de tarjeta ni CVV).
- [x] Sin sesión de Supabase el cliente opera como `user_id = null`: la web se usa online sin login (contrato ya cubierto por la suite y por HU-08). El relay no tenía autenticación (self-hosted); la validación de JWT ya llegó con el backend Rust (HU-106, entregada dic 28 2026: JWT opcional vía `SUPABASE_JWT_SECRET`; sin header el backend opera como anónimo `user_id = null`).
- [x] Las cuentas de la web pasan de estado en memoria a persistencia: `estado-memoria.ts` eliminado y la nota transicional del `apps/web/README.md` y la de reworkabilidad de los specs de `apps/web/e2e/README.md` se resuelven en la misma edición.
- [x] La sección `online` (opcional) del `storage.config.json` del móvil apunta al mismo adapter cliente del API (push/pull de sync); sin la sección el móvil sigue 100% offline sin cambios. *Cerrada con **HU-108** (entregada dic 30 2026): la sección del config raíz es `online.adapter: "backend"` y mobile la consume opt-in por `EXPO_PUBLIC_BACKEND_URL` del `.env` — sin la URL, `apps/mobile/src/storage.ts` valida un config **sin** la sección `online` y la app queda 100% offline sin crashear (AC1 de HU-108); el ciclo de sync corre al entrar a primer plano.*

*Traza: AGENTS.md "Arquitectura de almacenamiento" y "OnlineAdapter: multi-DB + auth" y "Dinero" (enteros por moneda); decisión del autor (dic 2026, opción C: etapar): el adapter postgres + relay fue el camino online en su momento y el backend Rust (HU-105 a HU-107, ya entregados) lo sustituyó con su auth — el relay jubiló y se eliminó en HU-107 (dic 28 2026).*

### HU-102 · Verificación de saldo en la UI web al Build (S · E2E · Sprint 3)

**Como** autor del proyecto **quiero** que el E2E de web verifique el saldo de las
cuentas en la UI al Build **para** que el flujo dorado de É1 confirme el dinero
visible contra la persistencia real (vía el backend Rust y Postgres), no contra un estado
en memoria que se pierde al recargar la página.

HU que dependía de HU-101: **desbloqueada con la persistencia de HU-101 (dic 2026)** —
las cuentas de la web ahora persisten y el saldo sobrevive a la recarga de la página
(hoy vía el backend Rust: desde HU-107, entregada dic 28 2026, el camino online es el
backend y el relay ya jubiló). El E2E puede cerrar el circuito: registrar/guardar una cuenta, recargar
y verificar que el saldo y el total por moneda sobreviven. Mientras tanto (hasta
HU-101) las cuentas eran en memoria y el saldo mostrado no se podía verificar de
forma durable — el E2E de web de HU-88 (Fase 1 y Fase 2) verifica la creación vía la
UI y el gasto en el historial, pero el saldo mostrado no se verifica contra una
persistencia real.

**Criterios de aceptación**
- [ ] El smoke E2E de web (`apps/web/e2e/`) verifica el saldo de cuentas creada vía la UI contra la persistencia real (Postgres vía el backend Rust en desarrollo), incluyendo persistencia tras recargar la página.
- [ ] El dinero que se ve se verifica por moneda (₡ y $) sin mezclar, coherente con la suite de conformidad del contrato.
- [ ] El spec no introduce lógica de negocio: solo navega y lee lo que la UI muestra.

*Traza: HU-88 Fase 1 (el smoke queda acotado a la UI en memoria), HU-101 (la persistencia que habilita la verificación, entregada dic 2026; desde HU-107, entregada dic 28 2026, el camino es el backend Rust), `apps/web/e2e/README.md` (la nota que apunta a esta HU).*

### HU-103 · Editar/eliminar cuentas en la UI de mobile (S · fix UI · cierre de Sprint 2)

**Como** dueño de mis cuentas **quiero** editar y eliminar una cuenta desde la UI de
mobile **para** que el AC1 de HU-09 («crear/editar/eliminar») se cumpla de punta a
punta en las dos apps y no solo en web y storage.

Hallazgo de la revisión de cierre de É1 (dic 2026): el AC1 de HU-09 estaba marcado
`[x]` pero la UI de mobile solo exponía creación — `cuenta.tsx` ya soporta edición
(parámetro `id`) y borrado, pero ninguna pantalla pasaba un `id` y no existía ningún
botón de borrado accesible. El contrato de storage (`eliminarCuenta`) ya estaba
completo y cubierto por la suite de conformidad (11 condiciones), y la web ya tenía
editar y eliminar. El hueco era solo la entrada de navegación de mobile.

**Criterios de aceptación**
- [x] En mobile, tocar una tarjeta de cuenta del home abre la edición (`/cuenta?id=…`) con los campos precargados; «Nueva cuenta» sigue creando sin `id`.
- [x] El borrado de una cuenta pide confirmación con `Alert.alert` (Cancelar / Eliminar destructivo), mismo patrón que la eliminación de gastos; compatible con Expo Go, sin deps nuevas.
- [x] Borrar una cuenta con ingresos o gastos ligados no toca el historial (fidelidad histórica, misma filosofía que categorías): los movimientos conservan su `cuentaId` y su label pasa a «cuenta eliminada» en los tres helpers `nombreDeCuenta` (ingresos, gastos y por comercio).
- [x] Cero cambios de dominio, storage y web: el fix es UI de mobile; los counts del runner rápido no cambian (110 condiciones).

*Traza: HU-09 AC1 (línea 325); Features.md §1 línea 28 (literal: «crear / editar / eliminar»). Decisiones del autor (dic 2026): tap sobre la tarjeta como entrada de edición (sin botón extra de borrado en la lista), confirmación `Alert.alert` y borrado con historial intacto y label de apoyo «cuenta eliminada». Divergencia vigente: la web borra cuentas directo sin confirmación (persiste tras HU-101, dic 2026 — la persistencia vía el relay no cambió el comportamiento de borrado de la web); mobile usa `Alert.alert`.*

### HU-104 · E2E de web para los flujos de É1 sin cobertura (M · E2E · Sprint 2)

**Como** autor del proyecto **quiero** que la suite de E2E de web (`pnpm test:ui`)
cubra los flujos de ingresos, corrección de gastos, comercio, cuentas, categorías,
monedas y tasa que hoy no se verifican de punta a punta, y el flujo de auth contra
el stack local de Supabase, **para** que los caminos críticos de É1 queden
protegidos por pruebas y no solo por el smoke manual de cierre.

Hallazgo de la revisión de cierre de É1 (dic 2026): `apps/web/e2e/` tiene los dos
specs de HU-88 (smoke de Fase 1 y flujo dorado de Fase 2: cuenta + gasto con
comercio → historial). Los flujos de ingresos (puntual y recurrente, con
editar/eliminar), la edición/borrado de gastos, el drill-down por comercio, la
edición/borrado de cuentas, el renombrado de categorías, la estimación de tasa, la
multi-moneda ₡/$ y las validaciones negativas están implementados en la UI pero sin
E2E; el flujo de auth (registro, sesión y cierre, HU-07) también se verificó solo
con smoke manual contra el stack local.

Reglas de alcance: los specs solo navegan y leen lo que la UI muestra — cero lógica
de negocio (misma regla que HU-88). Las cuentas de web eran en memoria hasta HU-101
(transicional): desde la persistencia de HU-101 (dic 2026) los specs corren contra la
DB real del harness (desde HU-107, entregada dic 28 2026, el camino online es el
backend Rust y el relay ya jubiló; el `globalSetup` levanta Postgres, el backend y el
stack local de Supabase de forma idempotente y cada spec de datos resetea la DB en su
`beforeEach`)
y verifican el comportamiento de la UI; la verificación del saldo contra la
persistencia real es HU-102 (desbloqueada con la persistencia).
El E2E de auth entra en alcance (decisión del autor dic 2026): requiere el stack
local de Supabase (`supabase/`, con `enable_confirmations = false` en `config.toml`)
y el gate lo levanta de forma idempotente (`supabase start` si no está corriendo).
El smoke manual de HU-07 queda como verificación adicional del flujo real. Fuera de
alcance: el banner offline (Modo Pareja es futuro y la web es solo online sin store
local).

**Criterios de aceptación**
- [x] Ingresos: registro puntual y recurrente con frecuencia (semanal/quincenal/mensual), edición con el aviso ⚠️ de corrección de monto, borrado y totales por moneda.
- [x] Gastos: edición con el aviso ⚠️ de corrección de monto y borrado con el patrón de confirmación «¿Seguro?».
- [x] Comercio: drill-down desde la sección «Por comercio» («Ver compras de X») y vuelta («Ver todos mis gastos»).
- [x] ⚠️ Fidelidad histórica de categorías: renombrar una categoría no toca el historial — los gastos ya registrados conservan la etiqueta con la que se registraron.
- [x] Cuentas: edición desde la tarjeta (campos precargados) y borrado (la web borra sin confirmación: divergencia vigente documentada en HU-103).
- [x] ⚠️ La tasa es solo informativa: con tasa, se muestra la estimación con su disclaimer («nunca se suma a tu saldo ni se guarda como registro»); sin tasa, no se muestra estimación.
- [x] Multi-moneda ₡/$: cuentas y gastos en ambas monedas conviven sin mezclarse; los totales se muestran por moneda.
- [x] Validaciones negativas: monto vacío/inválido/negativo, colones no enteros, cuenta o categoría faltante, nombre vacío — mensaje de apoyo (`aviso`/`error`), nada se registra y no hay crash.
- [x] Auth (stack local de Supabase): registro con correo único → «Tu cuenta está activa en este navegador (correo)»; cierre de sesión → vuelta al formulario; validaciones locales (contraseña < 6 caracteres, campos vacíos) y error de credenciales incorrectas al iniciar sesión.
- [x] `data-testid` mínimo en `cuentas.html`, `ingresos.html` y `categorias.html` (mismo patrón que `gastos.html`).
- [x] El runner de tests rápidos queda intacto: `pnpm -r test` sigue en sus 110 condiciones reales (el E2E corre con `pnpm test:ui` y no entra al runner rápido). Las notas que decían 108 omitían los 2 tests de web, que existen desde el scaffold del monorepo.
- [x] `apps/web/e2e/README.md` actualizado: mapa de cobertura de los specs nuevos y la nota de reworkabilidad tras HU-101.

*Traza: Features.md §1 líneas 28–32 (cuentas crear/editar/eliminar, ⚠️ tasa solo informativa, ingresos puntuales/periódicos y editar/eliminar ingresos), §2 líneas 37–39 (gasto con comercio, editar/eliminar gastos y gestión de categorías); HU-88 (patrón de specs y regla de cero lógica de negocio), HU-101 (persistencia vía el relay, entregada dic 2026) y HU-102 (verificación de saldo contra la persistencia real), HU-103 (divergencia del borrado directo de la web). Decisión del autor (dic 2026): se expande `pnpm test:ui` con los flujos de mayor valor por esfuerzo y el E2E de auth entra en alcance (el gate levanta el stack local de Supabase de forma idempotente con `supabase start`); el banner offline queda fuera de alcance (Modo Pareja es futuro).*

**Evidencia de cierre del Sprint 2 de É1 (24 dic 2026):** las 9 historias del sprint
(HU-09 a HU-13, HU-88, HU-92, HU-100 y HU-104) entregadas con sus criterios de
aceptación implementados y cubiertos por las suites automatizadas (dominio,
integration y E2E de web) o por decisiones documentadas para los flujos solo de
mobile (HU-103). El Sprint 3 de É1 (tarjetas HU-14 a HU-20 y HU-89) queda abierto.

- Gates del monorepo en verde en el orden obligatorio de las convenciones del repo
  (24 dic 2026, re-verificados en la sesión de cierre): `pnpm -r build` ✅ →
  `pnpm -r test` = 110/110 (design-tokens 8, dominio 28, auth 34, storage/registry
  12, adapter SQLite 26 y web 2) ✅ → `pnpm check:secretos` ✅ → `npx expo lint`
  exit 0 ✅ → `npx tsc --noEmit` exit 0 ✅ → `pnpm test:integration` = 7/7 ✅ →
  `pnpm test:ui` = 23/23 en 7 specs (stack local de Supabase levantado de forma
  idempotente por el gate) ✅.
- HU-88 cerrado con verificación por mutación (evidencia roja/verde y mutaciones
  restauradas: quitar `comercio` del upsert del adapter deja roja la condición 6
  de integration; romper el `guardar()` de web deja rojo el flujo dorado). El
  runner rápido queda intacto: las suites de UI tienen sus comandos propios y
  viven en el gate.
- HU-104 entregó los cinco specs de E2E nuevos de É1 (`ingresos`,
  `gastos-correcciones`, `cuentas-categorias`, `validaciones` y `auth`) con su
  mapa de cobertura y la nota de reworkabilidad tras HU-101 en
  `apps/web/e2e/README.md`; el E2E de auth pasó contra el stack local de
  Supabase (`enable_confirmations = false` en `config.toml`). El smoke manual de
  HU-07 ya tenía su evidencia (dic 20 2026, nota de cierre de É0); el E2E lo
  automatiza.
- Corrección de conteo: las notas que decían «108 condiciones» omitían los 2
  tests de web (que existen desde el scaffold del monorepo); el conteo real del
  runner rápido es **110** y los cinco lugares de `Backlog.md` y `Todo.md` se
  corrigieron en este cierre.
- **Paso pendiente del autor (no se declara en verde):** el smoke manual del flujo
  dorado de É1 en teléfono real con Expo Go — cuenta con saldo inicial → ingreso
  puntual + recurrente → gasto con comercio → historial/totales por moneda, más el
  aviso ⚠️ de corrección de monto al editar (las dos apps). El procedimiento para
  dispositivos reales está en `apps/mobile/README.md`; la lista con el orden de
  los pasos se entrega con el reporte de cierre de esta sesión.
- Caveats diferidos con registro propio: las cuentas de web eran en memoria hasta
  **HU-101** (entregada dic 2026 vía el relay: la web persiste y la reworkabilidad de
  los specs se resolvió en la misma edición), la verificación del saldo en la UI web
  es **HU-102** (desbloqueada con la persistencia), el E2E de Android con Maestro y el
  hook `pre-commit` con lefthook es **HU-89** (Sprint 3) y el lint de la web queda
  fuera de alcance (si se quiere, sería su propia historia).

---

## É2 — Presupuestos y liquidez · Sprint 4

### HU-21 · Presupuesto mensual por categoría (M · 🟢 · Sprint 4)
**Como** usuario que quiere controlar cuánto gasto por tipo de gasto **quiero** definir un
presupuesto máximo mensual por categoría con alerta roja al superarlo **para** detectar
en el momento cuando me paso de mi propio límite.

**Criterios de aceptación**
- [ ] Definir un presupuesto máximo mensual por categoría.
- [ ] Alerta roja cuando los gastos del período superan el presupuesto de la categoría.
- [ ] La alerta alimenta el panel de alertas priorizado (HU-52).

*Traza: Features.md §5.6 (HU-16 histórica).*

### HU-22 · Destino del sobrante de presupuesto (M · 🟢+🆕 · Sprint 4)
**Como** usuario con sobrantes de presupuesto **quiero** configurar a dónde va el sobrante
al cerrar el período (plata libre, Ahorro General o un ahorro específico) **para** que mi
plata extra trabaje sola sin que yo tenga que moverla cada mes.

**Criterios de aceptación**
- [ ] Configurar el destino del sobrante al cerrar el período: plata libre, Ahorro General o un ahorro específico.
- [ ] Fallback automático al Ahorro General si la meta elegida se elimina.
- [ ] Los sobrantes pueden entrar como aportes normal a cualquier ahorro (Features.md §5.7).

*Traza: Features.md §5.6 (HU-14B histórica).*

### HU-23 · Gastos futuros esenciales y no esenciales (M · 🟢 · Sprint 4)
**Como** usuario con facturas que vienen **quiero** registrar gastos futuros marcándolos
como Esenciales o No esenciales **para** que ya afecten la proyección de mi liquidez desde
su creación y no solo cuando ocurren.

**Criterios de aceptación**
- [ ] Registrar gastos futuros con fecha y marca Esencial/No esencial.
- [ ] Los gastos futuros afectan la proyección de liquidez (Plata por Día, HU-46) desde su creación.
- [ ] La marca Esencial/No esencial es visible y editable (conecta con el desglose esencial, HU-49).

*Traza: Features.md §6 (HU-17 histórica). Candado de infraestructura para HU-50.*

### HU-24 · Transacciones recurrentes (M · 🟢 · Sprint 4)
**Como** usuario con pagos fijos mensuales (ej. internet) **quiero** crear transacciones
recurrentes que se generen automáticamente al vencer cada instancia **para** no volver a
capturar el mismo gasto cada mes.

**Criterios de aceptación**
- [ ] Crear transacciones recurrentes con frecuencia y monto.
- [ ] Se generan determinista e idempotentemente al abrir la app al vencer cada instancia (sin scheduler en background); el push pendiente no duplica los ya generados.

*Traza: Features.md §6 (HU-18 histórica); AGENTS.md (generación determinista e idempotente por período).*

---

## É3 — Ahorros: tipos, planes y depósitos · Sprints 4-6

### HU-25 · Tipos de ahorro y Ahorro General (M · 🆕 · Sprint 4)
**Como** ahorrador con metas concretas y listas de compras **quiero** crear ahorros de
tipo SIMPLE (meta fija de monto) o LISTA (lista de elementos con precio esperado y precio
final opcional) **para** ajustar la herramienta de ahorro a cómo ahorro de verdad.

**Criterios de aceptación**
- [ ] Crear ahorros SIMPLE: meta fija de monto y ya.
- [ ] Crear ahorros LISTA: lista de elementos, cada uno con precio esperado y precio final opcional hasta conocerlo; cada elemento se puede comprar por aparte.
- [ ] El **Ahorro General** existe como un ahorro SIMPLE creado automáticamente, renombrable pero **no eliminable**.
- [ ] ⚠️ El Ahorro General es el destino por defecto de aportes libres y de sobrantes de presupuesto configurados así (HU-22).
- [ ] La frecuencia de aportes de todos los ahorros es **semanal, quincenal o mensual** (la opción "diaria" queda fuera de alcance).

*Traza: Features.md §5.1 ⚠️ y 🆕.*

### HU-26 · Arranque del plan de ahorro y períodos fijos (M · 🆕 · Sprint 5)
**Como** usuario que ahorra para una meta **quiero** elegir cómo arranca mi plan —fijar la
cantidad de períodos o fijar cuánto ahorrar por período— **para** planear el ahorro desde
el ángulo que yo conozca mejor.

**Criterios de aceptación**
- [ ] Modo **A) Fija la cantidad de períodos** (N semanas/quincenas/meses) → la app deriva cuánto ahorrar por período.
- [ ] Modo **B) Fija cuánto ahorrar por período** → la app deriva cuántos períodos se necesitan.
- [ ] ⚠️ Una vez iniciado el ahorro, la cantidad de períodos (N) queda **fija en ambos modos**; lo que varía es el monto por período (X). El plan solo termina cuando se compran todos los elementos de la lista (LISTA) o se alcanza la meta (SIMPLE).

*Traza: Features.md §5.2 ⚠️ y 🆕.*

### HU-27 · Recálculo automático del monto por período (M · 🆕 · Sprint 5)
**Como** ahorrador con lista que cambia de precios **quiero** que la app recalcule el
monto por período (X) al agregarse/quitarse elementos, fijarse/cambiarse precios finales,
comprarse un elemento o depositarse **para** que mi plan se mantenga realista sin recalcular
yo la fórmula.

**Criterios de aceptación**
- [ ] Recálculo automático de X al: agregar/quitar un elemento, fijar o cambiar un precio final, comprar un elemento, o depositar.
- [ ] Fórmula conceptual: `precio_efecto = precio_final si existe, si no precio_esperado`; `total_restante = suma de precio_efecto de NO comprados`; `periodos_restantes = N − períodos completados`; `X = (total_restante − total_ahorrado) repartido entre los períodos restantes` (redondeo hacia arriba).
- [ ] ⚠️ El recálculo **nunca toca el monto ya ahorrado** (`total_ahorrado`): comprar un elemento más barato reduce X, pero los ahorros previos quedan intactos.
- [ ] ⚠️ Si el recálculo da un monto ≤ 0 (sobres de ahorro), los aportes automáticos se **pausan** y el extra queda disponible para retiro (HU-32).

*Traza: Features.md §5.2 ⚠️ y 🆕. Tests dedicados en el dominio (regla intocable).*

### HU-28 · Aportes automáticos como transacciones (M · 🆕 · Sprint 5)
**Como** ahorrador con plan activo **quiero** que mis ahorros tengan aportes automáticos
semanales/quincenales/mensuales registrados como transacciones **para** que mi ahorro se
mueva solo sin que yo tenga que transferir manualmente cada período.

**Criterios de aceptación**
- [ ] Todos los ahorros tienen aportes automáticos con frecuencia semanal / quincenal / mensual.
- [ ] Los aportes se registran como transacciones: egreso de la cuenta e ingreso a la bóveda de ahorros.
- [ ] Generación determinista e idempotente por período al abrir la app (sin scheduler en background).

*Traza: Features.md §5.1/§5.3 🆕; AGENTS.md.*

### HU-29 · Montos extraordinarios de ahorro con validación (M · 🆕 · Sprint 5)
**Como** usuario que decides ahorrar más de lo planificado **quiero** agregar un monto
extra a cualquier ahorro en cualquier período **para** aprovechar un mes bueno sin
romper mi plan, con la app validando que el dinero exista de verdad.

**Criterios de aceptación**
- [ ] En cualquier ahorro (SIMPLE o LISTA) el usuario puede agregar un monto extra cuando decide ahorrar más de lo planificado en ese período.
- [ ] El depósito extra **no cambia N ni el monto base del plan**: solo suma al `total_ahorrado`.
- [ ] ⚠️ Los montos extraordinarios están **sujetos a validación de presupuesto** (misma regla que la compra de elementos, HU-31): deben caber en la plata disponible del período.
- [ ] ⚠️ **No se permite un ahorro extra cuando el presupuesto no lo permite**: el ahorro solo crece cuando el dinero existe de verdad. Si no cabe, el depósito extra se bloquea y se informa al usuario.

*Traza: Features.md §5.3 ⚠️ y 🆕.*

### HU-30 · Modo de ahorro manual con sugerencias (M · 🆕 · Sprint 5)
**Como** usuario que necesita separar el dinero en sobres para no tentarme **quiero**
activar el modo de "ahorro manual" y recibir una sugerencia de reparto cuando llega un
ingreso recurrente **para** decidir yo cuánto aportar a cada ahorro, total o parcial, sin
que la app aplique nada sola.

**Criterios de aceptación**
- [ ] Opción de "ahorro manual" configurable por ahorro o global, con esta explicación al activarla: *es para usuarios que necesitan separar el dinero en sobres o cuentas para evitar tentaciones*.
- [ ] Cuando llega un ingreso recurrente, la app muestra una **sugerencia de reparto** (cuánto aportar a cada ahorro) — ⚠️ **nunca aplica nada sola**.
- [ ] El usuario escoge manualmente qué ahorros aplicar y cuánto: **total o parcial por ahorro**.
- [ ] Caso típico soportado: ahorros con período mensual e ingresos quincinales → aportar la mitad en cada quincena y acumular hasta completar el aporte del mes.
- [ ] Si el usuario no activa la opción → aportes automáticos normal, sin intervención.

*Traza: Features.md §5.3 🆕.*

### HU-31 · Compra de un elemento de la lista (L · 🆕 · Sprint 6)
**Como** ahorrador con una LISTA **quiero** comprar un elemento con la app mostrando
primero cuánto hay ahorrado y, si no alcanza, darme opciones válidas **para** concretar
mi compra de la forma que mi situación real permita, sin que la app invente dinero.

**Criterios de aceptación**
- [ ] El flujo muestra primero cuánto hay ahorrado y el precio del elemento.
- [ ] **Si el ahorro alcanza:** se marca el elemento comprado, se crea una transacción de retiro vinculada al ahorro (sin tocar presupuestos) y el monto ahorrado se reduce con el precio del elemento (típicamente queda en 0).
- [ ] **Si no alcanza**, el usuario elige entre 3 opciones:
  - **A. Cubrir la diferencia ahora:** la app valida cuánto presupuesto queda disponible usando la Plata por Día y el presupuesto del período; idealmente se cubre con la plata diaria; si no alcanza del todo, la app indica cómo se modificaría el presupuesto diario (ej. "tu Plata por Día bajaría de ₡X a ₡Y") antes de confirmar.
  - ⚠️ Si la diferencia **no cabe en el presupuesto del período actual**, la opción A queda **bloqueada** y se le informa al usuario que no le alcanza dentro del presupuesto del período actual.
  - Cuando sí cabe: depósito extra **puntual** del período actual; los períodos siguientes se recalculan con la fórmula de HU-27 y el depósito **no modifica** el monto base del plan de forma permanente.
  - **B. No hacer la compra:** el elemento queda pendiente en la lista.
  - **C. Comprar con tarjeta y devolver en el siguiente período:** el elemento se marca comprado y se registra la transacción con la tarjeta (respetando corte y límite); el aporte del período actual queda normal y se agenda un **aporte extra para el siguiente período** que cubre la diferencia. Solo disponible si la tarjeta elegida tiene **fecha de corte dentro del siguiente período** del ahorro.
  - ⚠️ El aporte extra del siguiente período está **sujeto a la misma validación de presupuesto** que la opción A; si no alcanza, la opción queda **bloqueada** y se le informa al usuario. No se permite un ahorro extra cuando el presupuesto no lo permite.
  - Cuando sí cabe: la diferencia queda registrada como pendiente, ligada al ahorro y al período destino.

*Traza: Features.md §5.4 ⚠️ y 🆕. Regla de asimetría con el Modo Súper (HU-37): los ahorros sí se bloquean.*

### HU-32 · Retiros de ahorro sin tocar presupuestos (S · 🟢 · Sprint 6)
**Como** ahorrador que ya concretó su meta (ej. lentes) **quiero** retirar dinero de un
ahorro para una compra **para** usar mi ahorro sin que afecte mi presupuesto operativo
mensual ni mi Plata por Día.

**Criterios de aceptación**
- [ ] Retirar dinero de un ahorro reduce solo el saldo del ahorro; no afecta el presupuesto operativo mensual.
- [ ] ⚠️ El retiro **no afecta** el cálculo de la Plata por Día (HU-46).
- [ ] Si el ahorro queda en 0, se desactiva hasta nuevo aporte.
- [ ] El retiro se habilita también para el sobrante de un plan con recálculo ≤ 0 (HU-27).

*Traza: Features.md §5.5 (HU-15 histórica) ⚠️.*

### HU-33 · Pausar y reactivar un plan de ahorro (S · 🆕 · Sprint 6)
**Como** usuario con un plan de ahorro congelado temporalmente **quiero** pausar y
reactivar el plan **para** detener los aportes automáticos sin perder el progreso ni
renovar el plan desde cero.

**Criterios de aceptación**
- [ ] Pausar un plan (SIMPLE o LISTA): los aportes automáticos se detienen y el plan queda congelado (montos, elementos y dinero ahorrado intactos).
- [ ] Reactivar el plan retoma los aportes desde el estado congelado.

*Traza: Features.md §5.5 🆕.*

### HU-34 · Eliminar un ahorro con advertencia explícita (S · 🆕 · Sprint 6)
**Como** usuario que cierra un ahorro **quiero** eliminar un ahorro SIMPLE libremente y,
en un LISTA con elementos ya comprados, recibir una advertencia explícita antes de borrar
**para** no perder de vista que el dinero ya retirado fue gasto real.

**Criterios de aceptación**
- [ ] Un SIMPLE se puede eliminar libremente.
- [ ] En un LISTA con elementos ya comprados, el dinero ya retirado **permanece retirado** (fue gasto real del usuario).
- [ ] ⚠️ Antes de borrar un LISTA con compras, se muestra una **advertencia explícita** y el plan se cierra solo con confirmación del usuario.

*Traza: Features.md §5.5 🆕.*

---

## É4 — Modo Súper (la funcionalidad estrella) · Sprints 6-7

### HU-35 · Carrito del Modo Súper con importancia (M · 🟢 · Sprint 6)
**Como** usuario que va de compras **quiero** abrir el Modo Súper y añadir productos con
precio e importancia (1 = esencial … 5 = prescindible) con suma dinámica del carrito
**para** armar mi compra sabiendo qué es imprescindible y qué puedo sacrificar.

**Criterios de aceptación**
- [ ] Activar el Modo Súper y añadir productos con precio e importancia (escala 1-5).
- [ ] Suma dinámica del carrito al añadir/quitar/modificar productos.
- [ ] La importancia 1-5 se usa luego para el 50/30/20 (HU-53) y las sugerencias de quitar (HU-36).

*Traza: Features.md §3 (HU-06 histórica).*

### HU-36 · Sugerencias de qué quitar del carrito (M · 🟢 · Sprint 6)
**Como** usuario cuyo carrito supera el presupuesto de la categoría **quiero** recibir
sugerencias de productos para quitar, ordenadas por menor importancia y mayor precio como
desempate **para** decidir rápido qué sacrificar sin calcular yo.

**Criterios de aceptación**
- [ ] Sugerencias de productos a quitar cuando el carrito supera el presupuesto de la categoría.
- [ ] Orden: menor importancia primero; mayor precio como desempate.
- [ ] Al quitar un producto el carrito se recalcula en vivo.

*Traza: Features.md §3 (HU-07 histórica).*

### HU-37 · Alerta obligatoria al exceder el presupuesto (M · 🟢+🆕 · Sprint 7)
**Como** usuario que va a exceder el presupuesto de la categoría **quiero** una alerta
obligatoria con opciones y con el impacto doble (presupuesto y Plata por Día) **para**
tomar una decisión explícita informada, sabiendo que la app nunca me bloquea la compra.

**Criterios de aceptación**
- [ ] Alerta **obligatoria** al exceder el presupuesto, con opciones: eliminar productos sugeridos (recalculando en vivo) o "Continuar de todos modos".
- [ ] 🆕 La alerta también muestra el impacto en la **Plata por Día** (HU-46): el usuario ve ambos efectos (presupuesto de la categoría y plata diaria), no solo uno.
- [ ] ⚠️ La app **nunca bloquea la compra** aunque se supere el presupuesto: solo obliga a mostrar la advertencia y exige una decisión explícita del usuario.
- [ ] ⚠️ Si tras quitar productos el carrito sigue excedido, la alerta **reaparece** (no se puede silenciar dentro de la misma sesión de compra).
- [ ] ⚠️ **Asimetría intencional con los ahorros:** el Modo Súper nunca bloquea (el gasto es libertad del usuario, con advertencia), pero los aportes y depósitos extra de ahorro sí se bloquean cuando el presupuesto no alcanza (HU-29/HU-31). Si un rediseño "arregla" esta inconsistencia, se rompen ambas reglas — el test de dominio debe proteger las dos caras.

*Traza: Features.md §3 ⚠️ y 🆕 (HU-07B histórica). Regla intocable.*

### HU-38 · Finalizar la compra con forma de pago (M · 🟢+🆕 · Sprint 7)
**Como** usuario que terminó su carrito **quiero** finalizar la compra como una sola
transacción con el detalle de los ítems y elegir la forma de pago **para** que el Modo
Súper quede registrado igual que cualquier gasto, con la misma decisión de pago.

**Criterios de aceptación**
- [ ] Finalizar la compra y convertirla en una sola transacción con el detalle de los ítems.
- [ ] 🆕 Al finalizar se selecciona la **forma de pago** (cuenta, tarjeta o tasa 0): es la misma decisión que el usuario toma en cualquier gasto.
- [ ] El gasto resultante conserva la marca de categoría para presupuestos e insights.

*Traza: Features.md §3 (HU-08 histórica) y 🆕.*

---

## É5 — Tasa 0: compras a plazos · Sprints 7-8

### HU-39 · Configurar un plan tasa 0 (M · 🟢 · Sprint 7)
**Como** usuario que compra a plazos con mi tarjeta **quiero** configurar una compra en
"Tasa 0" con meses, monto y fee si el comercio no es asociado **para** comprometer mi
crédito de forma consciente y tener la app que controle las cuotas.

**Criterios de aceptación**
- [ ] Configurar un plan con: meses, monto y fee si el comercio no es asociado.
- [ ] Múltiples planes activos por tarjeta.
- [ ] El plan se registra como deuda que la app ya conoce (conecta con la vista de deudas, HU-65).

*Traza: Features.md §4 (HU-09 histórica).*

### HU-40 · Simulador de decisión previo a una tasa 0 (L · 🆕 · Sprint 8)
**Como** usuario que evalúa una compra a plazos **quiero** que la app me muestre, en una
sola pantalla, cuotas por escenario, fee, límite disponible tras el plan, cuándo cae la
primera cuota, el impacto en presupuesto y alerta de riesgo y la comparación con mi Plata
por Día **para** decidir con la información más útil, porque tasa 0 + gasto alto es la
combinación que produce endeudamiento.

**Criterios de aceptación**
- [ ] Cuota mensual por escenario (3/6/9/12 meses) y el **fee** si el comercio no es asociado.
- [ ] Cómo queda el **límite de crédito disponible** tras comprometer el plan.
- [ ] Cuándo cae la **primera cuota** respecto a la fecha de corte de la tarjeta.
- [ ] **Impacto en el presupuesto y en la alerta de riesgo de endeudamiento (HU-51):** "con este plan tu gasto del período subiría a ₡X y la alerta pasaría a amarillo/rojo".
- [ ] Comparación con la **Plata por Día** (HU-46): ¿puedo pagar la cuota sin comprometer el mes?
- [ ] Datos de base del cálculo de impacto: datos reales de **al menos los últimos 3 meses** de gastos esenciales e ingresos (ver HU-41 para el caso insuficiente).

*Traza: Features.md §4 🆕.*

### HU-41 · Modo manual del simulador con aviso de no recomendable (M · 🆕 · Sprint 8)
**Como** usuario nuevo sin historial en la app **quiero** que el simulador me pregunte por
mis ingresos recurrentes y gastos esenciales por categoría cuando no tengo datos
suficientes **para** poder igualmente proyectar el impacto de un plan, con la app indicándome
claramente que ese modo manual no es recomendable.

**Criterios de aceptación**
- [ ] Si el usuario **no tiene datos suficientes** (al menos los últimos 3 meses de gastos esenciales e ingresos), el simulador no improvisa: le **pregunta** por sus ingresos recurrentes y sus gastos esenciales por categoría, y hace el cálculo con esos datos.
- [ ] ⚠️ En ese modo manual la app se lo indica claramente: **esta opción no es recomendable** — lo recomendable es usar datos reales proporcionados por el usuario al usar la app regularmente (cuanto más historial, mejor la proyección); el cálculo con datos manuales **sí se puede hacer**.
- [ ] ⚠️ Los datos manuales de este modo **solo se usan para el cálculo del simulador**: no se guardan como transacciones reales ni entran al historial de gastos/ingresos (contaminar el historial degradaría los insights de gasto y las comparativas).
- [ ] Los datos manuales son efímeros y per-usuario (nunca se comparten ni se persisten; aplica también al Modo Pareja, HU-79).

*Traza: Features.md §4 ⚠️. Regla intocable; mismo criterio en HU-18 y HU-70.*

### HU-42 · Crear el plan directo desde el simulador (S · 🆕 · Sprint 8)
**Como** usuario que ya vio el simulador y quiere el plan **quiero** crearlo sin
recapturar nada **para** que la pantalla de decisión y la pantalla de creación sean la
misma, usando exactamente la combinación que estaba viendo.

**Criterios de aceptación**
- [ ] Crear el plan con la combinación de parámetros que estaba viendo en pantalla (meses, monto, fee si aplica, tarjeta), sin recapturar nada.
- [ ] El simulador es la pantalla de decisión y creación al mismo tiempo, no una vista separada.

*Traza: Features.md §4 🆕.*

### HU-43 · Detalle de cuotas y adelanto de plan (S · 🟢 ⏳ · Sprint 8)
**Como** usuario con un plan tasa 0 activo **quiero** ver el detalle de cuotas pendientes
y adelantar el pago total del plan **para** liberar mi límite de crédito antes cuando pueda.

**Criterios de aceptación**
- [ ] Ver el detalle de cuotas pendientes del plan.
- [ ] Adelantar el pago total de un plan (Should Have).

*Traza: Features.md §4 (HU-12 histórica, ⏳).*

### HU-44 · Restauración automática del límite al pagar cuotas (S · 🟢 · Sprint 8)
**Como** usuario con planes tasa 0 **quiero** que el límite de crédito se restaure
automáticamente al pagarse cada cuota **para** que mi límite disponible siempre refleje la
realidad sin que yo lo ajuste.

**Criterios de aceptación**
- [ ] El límite de crédito se restaura automáticamente al pagarse cada cuota del plan.
- [ ] La restauración se refleja en el cálculo de utilización y en las advertencias (HU-17/HU-18).

*Traza: Features.md §4 (HU-13 histórica).*

---

## É6 — Dashboard y salud financiera · Sprints 7-10

### HU-45 · Gráfico de gastos por categoría (M · 🟢 · Sprint 8)
**Como** usuario que quiere ver a dónde va mi dinero **quiero** un gráfico de gastos por
categoría con drill-down a subcategorías y toggle anual/mensual, actualizado en tiempo
real **para** ver mi patrón de gasto sin esperar a que se actualice nada.

**Criterios de aceptación**
- [ ] Gráfico de gastos por categoría con drill-down a subcategorías.
- [ ] Toggle anual/mensual.
- [ ] Actualización en tiempo real con cada gasto registrado.

*Traza: Features.md §7 (HU-21 histórica). Base para los insights de É7.*

### HU-46 · Plata por Día (M · 🟢 · Sprint 7)
**Como** usuario que vive al día **quiero** ver mi **Plata por Día** (dinero disponible ÷
días restantes del mes, tras restar gastos futuros esenciales) **para** saber cuánto tengo
realmente para gastar hoy sin comprometer el mes.

**Criterios de aceptación**
- [ ] Cálculo: dinero disponible ÷ días restantes del mes, tras restar gastos futuros esenciales (HU-23).
- [ ] Visible en el dashboard y consumido por el Modo Súper (HU-37), la tasa 0 (HU-40) y la validación de depósitos extra (HU-29/HU-31).
- [ ] ⚠️ Los retiros de ahorro (HU-32) **no** afectan este cálculo.

*Traza: Features.md §7 (HU-22 histórica). Referencia transversal de varias reglas ⚠️.*

### HU-47 · Colchón de Emergencia con meta por defecto (M · 🟢+🆕 · Sprint 9)
**Como** usuario que quiere seguridad ante lo imprevisible **quiero** ver mi Colchón de
Emergencia en meses de respaldo y definir mi meta de meses **para** saber cuánto me
respalda mi ahorro frente a mi gasto esencial mínimo, con una meta inicial accesible.

**Criterios de aceptación**
- [ ] Ver el Colchón: meses de respaldo que cubren sus ahorros vs. su gasto esencial mínimo (suma el `total_ahorrado` de **todos** los ahorros, incluidos LISTA — Features.md §5.7).
- [ ] Definir la meta de meses de colchón (ej. 6 meses).
- [ ] 🆕 La app sugiere **3-6 meses** como meta por defecto (estándar de la industria: Fidelity, NerdWallet, CFPB, CONDUSEF) y muestra un hito **"primer mes"** como progreso inicial — empezar con una meta pequeña y accesible evita desmotivar.

*Traza: Features.md §7 (HU-23/HU-21B históricas).*

### HU-48 · Simulador del colchón con slider (S · 🟢 · Sprint 9)
**Como** usuario indeciso sobre mi meta de colchón **quiero** un simulador con slider
(1, 3, 6, 12 meses…) que me muestre la situación bajo cada meta y guarde el valor elegido
como nueva meta **para** fijar mi meta con evidencia y no por intuición.

**Criterios de aceptación**
- [ ] Slider con valores 1, 3, 6, 12 meses… que proyecta la situación bajo cada meta.
- [ ] Guardar el valor simulado como nueva meta de colchón.

*Traza: Features.md §7 (HU-21C histórica).*

### HU-49 · Desglose de gastos esenciales (M · 🟢 · Sprint 9)
**Como** usuario cuyo colchón se mide contra el gasto esencial **quiero** abrir el desglose
de gastos esenciales usado en el cálculo y cambiar la marca Esencial/No esencial de cada
transacción con recálculo inmediato **para** que el colchón y las proyecciones reflejen mi
realidad actual sin esperar un mes.

**Criterios de aceptación**
- [ ] Abrir el desglose de gastos esenciales usado en el cálculo del colchón y la Plata por Día.
- [ ] Cambiar la marca Esencial/No esencial de cada transacción con recálculo inmediato de los cálculos que la usan.
- [ ] El desglose se usa luego en la guía del colchón (HU-63) y el 50/30/20 (HU-53).

*Traza: Features.md §7 (HU-21D histórica).*

### HU-50 · Proyección de saldo a 30 días (M · ⏳ · Sprint 9)
**Como** usuario con gastos futuros ya registrados **quiero** ver la proyección de mi
saldo a 30 días con alertas si baja de ₡0 **para** anticipar el hueco antes de que ocurra.

**Criterios de aceptación**
- [ ] Proyección de saldo a 30 días en el dashboard.
- [ ] Alertas si la proyección baja de ₡0.
- [ ] ⚠️ Candado de alcance: solo se implementa si la infraestructura de gastos futuros y recurrentes (HU-23/HU-24) ya está sólida; antes de esa base, no se construye.

*Traza: Features.md §7 (HU-24 histórica, ⏳ con candado).*

### HU-51 · Alerta "Peligro Alto" en rojo (M · 🟢 · Sprint 9)
**Como** usuario cuyo gasto del período puede superarme **quiero** una alerta en rojo de
"Peligro Alto" con período configurable (mensual o quincenal) y persistente **para** que
la señal más crítica de mi salud financiera no se pierda entre alertas menores.

**Criterios de aceptación**
- [ ] Alerta en rojo de "Peligro Alto" cuando los gastos del período superan los ingresos.
- [ ] Período configurable: mensual o quincenal.
- [ ] Persistente en el dashboard hasta resolverse.
- [ ] La tasa 0 proyecta sobre esta alerta (HU-40: "la alerta pasaría a amarillo/rojo").

*Traza: Features.md §7 (HU-25 histórica).*

### HU-52 · Panel de alertas priorizado (M · 🆕 · Sprint 9)
**Como** usuario con varias alertas coexistentes **quiero** un panel que las muestre en
orden de prioridad (rojo > amarillo > info) con su patrón de persistencia **para** ver
primero lo más urgente y saber a qué apelar cada alerta.

**Criterios de aceptación**
- [ ] El panel agrupa las alertas coexistentes: presupuesto rojo (HU-21), utilización del límite configurada (HU-17/HU-18), deuda sobre el 30% del ingreso (HU-70), corte cercano (HU-20), peligro alto (HU-51), colchón bajo meta (HU-63).
- [ ] Orden de prioridad: rojo > amarillo > info.
- [ ] Patrón de persistencia de HU-51: la alerta se mantiene visible hasta resolverse.
- [ ] (Modo Pareja) cada alerta lleva su origen personal/pareja (HU-87).

*Traza: Features.md §7 🆕.*

### HU-53 · Análisis 50/30/20 del presupuesto (M · 🆕 · Sprint 10)
**Como** usuario que no sabe de memoria la regla de reparto **quiero** que la app analice
mi presupuesto con la regla 50/30/20 (o variantes) mostrando mi distribución real contra
la regla y la comparativa con el período anterior **para** responder "¿mi reparto es sano?"
sin estudiar finanzas.

**Criterios de aceptación**
- [ ] Opción "Analizar mi presupuesto con la regla 50/30/20" en el menú de salud financiera.
- [ ] Muestra la distribución real de los ingresos (esenciales / no esenciales / ahorro) y la compara contra la regla elegida — por defecto **50/30/20** (BBVA, Banco de España, CONDUSEF, State Farm), con variantes **70/20/10** y **50/20/30**.
- [ ] Comparativa con el período anterior.
- [ ] Usa los datos que ya existen: marca esencial/no esencial (HU-49), importancia 1-5 del Modo Súper (HU-35) y los ahorros.
- [ ] (Modo Pareja) se corre sobre el libro conjunto con el ingreso conjunto (HU-86).

*Traza: Features.md §7 🆕.*

---

## É7 — Insights de gasto · Sprint 10

### HU-54 · Comparativa temporal de gastos (M · 🆕 · Sprint 10)
**Como** usuario que quiere saber si un monto es alto o normal *para mí* **quiero** ver el
total del período y el de cada categoría contra el período anterior con variación en
porcentaje **para** entender mi patrón, no solo el dato (ej. "este mes gastaste 18% más
que el anterior en Comestibles").

**Criterios de aceptación**
- [ ] Comparativa del total del período y de cada categoría contra el período anterior.
- [ ] Variación en porcentaje por categoría y total.
- [ ] Sin comparación, el usuario no sabe si un monto es alto o normal para él: la comparativa es el núcleo del insight.

*Traza: Features.md §8 🆕.*

### HU-55 · Desglose por medio de pago (S · 🆕 · Sprint 10)
**Como** usuario consciente de mi riesgo de deuda **quiero** ver el desglose de mis gastos
por medio de pago (efectivo / débito / crédito) por período **para** saber cómo son mis
gastos y dónde está mi riesgo, porque el gasto con tarjeta es el que puede generar deuda.

**Criterios de aceptación**
- [ ] Desglose por medio de pago por período, usando la forma de pago del gasto (HU-16).
- [ ] Conecta con la alerta de riesgo (HU-51).

*Traza: Features.md §8 🆕.*

### HU-56 · Búsqueda y filtrado de gastos (M · 🆕 · Sprint 10)
**Como** usuario que busca un gasto concreto del historial **quiero** buscar y filtrar por
categoría, rango de monto, fecha, comercio y medio de pago **para** responder "¿qué fue ese
gasto de ₡25,000 hace 3 semanas?" sin scrollear todo el historial.

**Criterios de aceptación**
- [ ] Buscar/filtrar por: categoría, rango de monto, fecha, comercio (campo de HU-12) y medio de pago.
- [ ] Los resultados son sobre gastos ya registrados (sin crear datos nuevos).

*Traza: Features.md §8 🆕.*

### HU-57 · Destacados automáticos del período (S · 🆕 · Sprint 10)
**Como** usuario que no revisa cada gasto **quiero** destacados automáticos —mi mayor gasto
del mes, categorías que suben varios meses seguidos, gastos inusuales— **para** enterarme
de lo relevante de mi patrón sin buscarlo yo.

**Criterios de aceptación**
- [ ] "Tu mayor gasto del mes".
- [ ] "Esta categoría subió N meses seguidos" (usa la comparativa de HU-54).
- [ ] Gastos inusuales: monto atípico para la categoría histórica del usuario.

*Traza: Features.md §8 🆕.*

### HU-58 · Top comercios del período (S · 🆕 · Sprint 10)
**Como** usuario que quiere saber en qué tiendas se va su dinero **quiero** un ranking de
los comercios con mayor gasto del período **para** ver mi concentración de gasto sin
esfuerzo extra.

**Criterios de aceptación**
- [ ] Ranking de comercios con mayor gasto del período (usa el campo comercio de HU-12).
- [ ] Solo comercios registrados en gastos ya existentes.

*Traza: Features.md §8 🆕.*

### HU-59 · Buscar gastos hormiga (S · 🆕 · Sprint 10)
**Como** usuario preocupado por las fugas pequeñas **quiero** una opción "Buscar gastos
hormiga" que muestre gastos chicos con alta frecuencia y su total anualizado **para** ver
cuánto impacta lo que parece insignificante (ej. "tus gastos de ₡2,000 o menos sumaron ₡X
este año", estándar BBVA).

**Criterios de aceptación**
- [ ] Opción "Buscar gastos hormiga" en el menú de gastos.
- [ ] Muestra gastos chicos con alta frecuencia y su **total anualizado**.
- [ ] Usa monto, categoría y comercio de los gastos ya registrados (no crea datos).

*Traza: Features.md §8 🆕.*

---

## É8 — Ahorro asistido por la app · Sprints 10-11

### HU-60 · Sugerencia de aporte con el sobrante (M · 🆕 · Sprint 10)
**Como** usuario con holgadura este mes **quiero** que la app sugiera cuánto mandar a cada
ahorro sin comprometer el mes, con acción de un clic **para** aprovechar mi plata libre sin
calcular yo ni romper el plan, sabiendo que la sugerencia es opcional.

**Criterios de aceptación**
- [ ] Cuando la Plata por Día (HU-46) indica holgadura, la app sugiere cuánto mandar a cada ahorro **sin comprometer el mes**.
- [ ] Acción de un clic para aplicar la sugerencia (usa el mecanismo de monto extraordinario de HU-29, con su validación de presupuesto).
- [ ] ⚠️ **Nunca aplica nada sola:** la sugerencia es opcional; si el usuario no la toma, no pasa nada.

*Traza: Features.md §5.8 ⚠️ y 🆕.*

### HU-61 · Progreso con ETA por ahorro (S · 🆕 · Sprint 10)
**Como** ahorrador con varios planes activos **quiero** ver la barra de progreso de cada
ahorro con "completarías esta meta en N meses al ritmo actual" **para** saber qué tan
lejos estoy de cada meta sin hacer cuentas.

**Criterios de aceptación**
- [ ] Barra de progreso de cada ahorro.
- [ ] "Completarías esta meta en N meses al ritmo actual", derivado de la fórmula de períodos de HU-27.
- [ ] El ETA se recalcula con los datos vigentes del plan (N fija, X variable).

*Traza: Features.md §5.8 🆕.*

### HU-62 · Simulador "¿qué pasa si compro esto ahora?" (S · 🆕 · Sprint 11)
**Como** ahorrador tentado de comprar un elemento de mi lista **quiero** proyectar antes
de comprar cómo quedarían el monto por período (X) y los períodos restantes **para** ver
el efecto de la compra sin registrar nada y decidir con la proyección a la vista.

**Criterios de aceptación**
- [ ] Para un elemento de la lista, proyecta **antes de comprar** cómo quedarían X y los períodos restantes.
- [ ] Es una lectura de la fórmula de HU-27, **sin registrar nada** (ni transacciones ni cambios de estado del plan).

*Traza: Features.md §5.8 🆕.*

### HU-63 · Guía del colchón cuando está bajo meta (M · 🆕 · Sprint 11)
**Como** usuario cuyo colchón está por debajo de su meta **quiero** que la app sugiera de
qué categorías recortar, priorizando las de mayor gasto no esencial **para** subir mi
colchón con decisiones concretas y no con un "ahorra más" genérico.

**Criterios de aceptación**
- [ ] Si el colchón de emergencia está por debajo de la meta (HU-47), la app sugiere de qué categorías recortar.
- [ ] Prioriza las categorías de mayor gasto **no esencial**.
- [ ] Usa el desglose de gastos esenciales ya existente (HU-49).
- [ ] La sugerencia es opcional (la app no recorta nada sola).

*Traza: Features.md §5.8 🆕.*

---

## É9 — Deudas · Sprints 11-12

### HU-64 · Registro manual de deudas (M · 🆕 · Sprint 11)
**Como** usuario con un préstamo o saldo de tarjeta **quiero** registrar mi deuda
manualmente (monto total, cuota mensual, cantidad de cuotas y fecha de pago; tasa de
interés opcional e informativa) **para** que la app conozca mi deuda real sin prometer
precisión que no puede garantizar.

**Criterios de aceptación**
- [ ] Registrar deudas con: monto total, cuota mensual, cantidad de cuotas y fecha de pago; la tasa de interés es opcional y solo informativa.
- [ ] ⚠️ **Las deudas con intereses son full manuales:** la app no conoce la tasa real ni el método de cálculo del banco, así que **no calcula intereses ni genera calendarios de cuotas** — el usuario registra todo y lo mantiene al día (mismo criterio que con cashback: no se promete precisión que no se puede garantizar).
- [ ] La app no genera fechas de cuota derivadas de una tasa: todas las fechas las indica el usuario.

*Traza: Features.md §10 ⚠️ y 🆕. Regla intocable.*

### HU-65 · Planes tasa 0 entran a la vista de deudas (S · 🆕 · Sprint 11)
**Como** usuario con planes tasa 0 activos **quiero** que esos planes aparezcan en la
vista de deudas sin recapturar datos **para** ver mi deuda total en un solo lugar sin
duplicar información.

**Criterios de aceptación**
- [ ] Los planes tasa 0 (É5) son deudas que la app ya conoce: entran a la vista de deudas **sin recapturar** los datos.
- [ ] La deuda total para la regla del 30% (HU-70) incluye deudas registradas + saldo pendiente de tarjetas + cuotas tasa 0 activas.

*Traza: Features.md §10 🆕.*

### HU-66 · Pago extra de una deuda con efecto indicado (M · 🆕 · Sprint 11)
**Como** usuario que paga más de la cuota mensual de una deuda **quiero** que la app me
pregunte cómo quedó la deuda (¿la cuota bajó? ¿hay menos cuotas?) y actualice con ese dato
**para** que mi registro de deuda refleje lo que hizo el banco, no lo que la app asume.

**Criterios de aceptación**
- [ ] Cuando el usuario paga más de la cuota mensual, la app le **pregunta cómo quedó la deuda**: ¿la cuota bajó? ¿hay menos cuotas?
- [ ] El usuario indica el efecto y la deuda se actualiza con ese dato.
- [ ] ⚠️ La app **no asume** cómo se recalculan las cuotas con intereses: el usuario indica el efecto real (como lo hace el banco o el préstamo) y la app solo lo registra y lo muestra.

*Traza: Features.md §10 ⚠️ y 🆕. Regla intocable.*

### HU-67 · Recordatorios de pago de deudas (M · 🆕 · Sprint 12)
**Como** usuario con deudas con fecha de pago **quiero** un recordatorio en el panel de
alertas al llegar la fecha, que al tocarlo me lleve a la pantalla de esa deuda con las
opciones "ya pagado" / "no pagado" **para** atender mis pagos desde la app sin push
personalizados (que quedan fuera de alcance).

**Criterios de aceptación**
- [ ] Recordatorio interno en el panel de alertas al llegar la fecha de pago de la deuda.
- [ ] Al tocar el recordatorio se entra a la pantalla de esa deuda, con opciones:
  - **Ya pagado:** se registra el pago y la deuda se actualiza.
  - **No pagado:** se muestra la simulación de atraso (HU-68).
- [ ] Son recordatorios internos ligados a la fecha de pago; los push personalizados (HU-19 histórica) siguen fuera de alcance.

*Traza: Features.md §10 🆕.*

### HU-68 · Primer atraso: simulación de inmediato sin regaño (M · 🆕 · Sprint 12)
**Como** usuario que tropezó con el pago de una deuda **quiero** que la app me muestre de
inmediato cómo queda mi deuda si el monto mensual sube y/o cambian las cuotas **para** ver
mi salida posible en el momento del tropiezo, con un tono que acompaña y nunca regaña.

**Criterios de aceptación**
- [ ] Si el usuario indica "No pagado" (o vence la fecha sin atender el recordatorio), la app muestra la simulación de cómo se modifica la deuda si el **monto mensual sube** y/o si las **cuotas cambian** (renegociar / alargar el plazo): saldo restante, nuevo esquema de pagos, impacto en el análisis del 30% y en el panel de alertas.
- [ ] La deuda se marca como "en atraso" y se refleja en el panel de alertas.
- [ ] ⚠️ **No se exige confirmación en el primer atraso:** el usuario puede continuar; la información es apoyo, no un bloqueo.
- [ ] ⚠️ **El tono nunca juzga:** los textos del atraso son de acompañamiento ("vamos a ver cómo queda tu deuda y cómo salir de esto"), nunca de culpa o regaño. La investigación sobre estigmatización de la deuda muestra que el usuario que siente vergüenza **oculta la deuda y evita buscar ayuda** — un tono punitivo empuja a cerrar la app justo cuando más ayuda se necesita.

*Traza: Features.md §10 ⚠️ y 🆕. Regla intocable (dos ⚠️).*

### HU-69 · Atraso repetido: simulación + confirmación (M · 🆕 · Sprint 12)
**Como** usuario cuyo atraso se repite **quiero** que la app escale y me pida confirmar la
nueva situación de la deuda **para** que el patrón (no el tropiezo) requiera una decisión
explícita y la deuda se actualice solo con el estado que yo confirmo.

**Criterios de aceptación**
- [ ] Cuando el atraso se repite (segundo atraso consecutivo, o una fecha vencida que sigue sin resolverse), la app escala: muestra la misma simulación de HU-68.
- [ ] ⚠️ Se le **pide al usuario confirmar la nueva situación** de la deuda: la deuda se actualiza solo con el estado que el usuario confirma, **nunca con una suposición de la app**.
- [ ] La firmeza se reserva para el patrón, no para el tropiezo (el primer atraso sigue sin exigir confirmación, HU-68).
- [ ] El tono de la confirmación sigue siendo de apoyo, nunca juzga (mismo criterio que HU-68).

*Traza: Features.md §10 ⚠️ y 🆕. Regla intocable.*

### HU-70 · Analizar mis deudas con la regla del 30% (M · 🆕 · Sprint 12)
**Como** usuario con varias deudas **quiero** una opción "Analizar mis deudas con la regla
del 30%" en el menú de salud financiera que compare mi deuda total contra mi ingreso
mensual **para** saber si mi carga de deuda es sana (≤30% del ingreso, estándar BBVA) sin
memorizar la regla.

**Criterios de aceptación**
- [ ] Opción en el menú de salud financiera que compara la deuda total (deudas registradas + saldo pendiente de tarjetas + cuotas tasa 0 activas) contra el ingreso mensual.
- [ ] Saludable: **≤30%** del ingreso (BBVA); por encima, la deuda se refleja como alerta en el panel (HU-52).
- [ ] ⚠️ Mismas reglas de datos que el simulador de tasa 0 (HU-41): datos reales de **al menos los últimos 3 meses**; si no hay suficientes, se pregunta al usuario y se le indica claramente que **no es recomendable**; los datos manuales se usan **solo para el cálculo** (nunca se persisten ni contaminan el historial).
- [ ] (Modo Pareja) la deuda conjunta se evalúa contra el ingreso conjunto (sumas de contribuciones) y la personal contra el personal (HU-86).

*Traza: Features.md §10 ⚠️ y 🆕.*

---

## É10 — Modo Emergencia · Sprint 13

### HU-71 · Activar el Modo Emergencia con estado de ingresos (M · 🆕 · Sprint 13)
**Como** usuario que se queda sin ingreso **quiero** activar manualmente el Modo
Emergencia e indicar el estado de mis ingresos recurrentes (pausados o cuáles siguen
activos) **para** que la app cambie el foco a vivir solo de mi colchón y recalcule mi
situación con los datos reales de mi emergencia.

**Criterios de aceptación**
- [ ] El usuario lo activa **manualmente**; la app cambia el foco a gastar solo del Colchón de Emergencia (HU-47), sin tocar los demás ahorros ni los presupuestos operativos.
- [ ] Al activarlo se indica el estado de los ingresos recurrentes:
  - Si se **pausan** (ej. despido): la app deja de proyectar ingresos y recalcula la situación con solo el colchón.
  - Si **siguen activos:** se indica **cuáles** continúan (ej. otro trabajo, alquiler que se recibe) y se siguen usando en los cálculos.
- [ ] ⚠️ La activación es siempre manual: la app no lo activa sola ante ninguna señal.

*Traza: Features.md §9 🆕 y ⚠️ (activación manual; ver también HU-74 para desactivación).*

### HU-72 · Comportamiento ante gastos no esenciales en el modo (M · 🆕 · Sprint 13)
**Como** usuario en Modo Emergencia **quiero** elegir si los gastos no esenciales se
bloquean o solo se recuerdan **para** que la app se ajuste a qué tan estricto quiero
vivir de mi colchón.

**Criterios de aceptación**
- [ ] El usuario elige el comportamiento ante gastos **no esenciales** durante el modo:
  - **Bloquear:** la app no permite registrar gastos no esenciales mientras dure el modo.
  - **Solo recordar:** la app permite el gasto pero se lo recuerda al usuario en cada uno.
- [ ] La elección se puede cambiar dentro del modo.

*Traza: Features.md §9 🆕.*

### HU-73 · Alerta si suben los gastos esenciales en el modo (S · 🆕 · Sprint 13)
**Como** usuario en Modo Emergencia cuyo colchón se deprime con cada gasto esencial
**quiero** una alerta cuando los gastos esenciales aumentan durante el modo **para**
detectar las alzas que me están comiendo mi respaldo.

**Criterios de aceptación**
- [ ] ⚠️ **Alerta cuando los gastos esenciales aumentan** durante el Modo Emergencia: el gasto esencial es el que deprime el colchón, así que cualquier alza se señaliza.
- [ ] Usa el desglose esencial existente (HU-49).

*Traza: Features.md §9 ⚠️.*

### HU-74 · Desactivación manual del Modo Emergencia (S · 🆕 · Sprint 13)
**Como** usuario que resolvió su situación de emergencia **quiero** desactivar el Modo
Emergencia manualmente **para** que la app nunca me saque del modo por su cuenta y yo
decida cuándo termina.

**Criterios de aceptación**
- [ ] ⚠️ El Modo Emergencia se **desactiva manualmente** cuando la situación se resuelve; la app **nunca lo apaga sola** (ni por recuperación de ingresos ni por otros eventos).
- [ ] Al desactivar, se dispara la propuesta de reposición del colchón (HU-75).

*Traza: Features.md §9 ⚠️. Regla intocable.*

### HU-75 · Reponer el colchón tras el Modo Emergencia (M · 🆕 · Sprint 13)
**Como** usuario que usó su colchón en una emergencia **quiero** que al desactivar el modo
la app muestre cuánto bajó y sugiera cómo reponerlo **para** no quedar desprotegido ante
la próxima crisis, que es clave de la salud financiera (BBVA).

**Criterios de aceptación**
- [ ] Al desactivar el Modo Emergencia, la app muestra cuánto bajó el colchón durante el modo.
- [ ] Sugiere cómo reponerlo vía montos extraordinarios de ahorro (HU-29) o sobrantes de presupuesto (HU-22).
- [ ] La sugerencia es opcional (la app no repone sola).
- [ ] (Modo Pareja) el colchón conjunto se repone con sus propios datos del libro conjunto (HU-81).

*Traza: Features.md §9 🆕.*

---

## É11 — Modo Pareja ⏳ · futuro (se implementa con pedido explícito)

> Alcance limitado a parejas (2 miembros): sin grupos, sin N usuarios, sin jerarquía de
> roles. Las decisiones de producto ya están tomadas en `AGENTS.md` y `Features.md` §11;
> las reglas ⚠️ del dominio **no cambian** con el modo pareja: el dominio es puro y opera
> sobre datos, no con identidad ni usuarios. El auth (Supabase: HU-07/HU-08 en É0) y el
> membership viven en la capa de adapters, fuera del hexágono. El `book_id` del contrato de storage
> (HU-03) es la reserva desde el día 1 que hace el sharing aditivo, no una reescritura.

### HU-76 · Configuración de la pareja en el servidor (L · 🆕 · futuro)
**Como** pareja con dos usuarios ya existentes en la DB de su server **quiero** configurar
la pareja en el servidor (dos cuentas, un libro que las vincula) **para** poder compartir
datos sin que el dominio se entera de la configuración ni existan jerarquías de roles.

**Criterios de aceptación**
- [ ] Para compartir se requiere que **el otro usuario ya exista en la DB del server** (cada quien despliega su server propio con su DB y backend).
- [ ] La configuración de pareja se hace en el servidor (dos cuentas, un libro conjunto que las vincula); el **dominio no se entera** de la configuración (auth/membership es infraestructura de adapters, fuera del hexágono).
- [ ] ⚠️ **Quien ejecuta la acción, decide:** las confirmaciones explícitas del producto (atraso de deuda HU-69, Modo Súper HU-37, depósitos extra de ahorro HU-29/HU-31, Modo Emergencia HU-71/HU-74) las hace el miembro que está ejecutándolas en ese momento. No hay jerarquía de roles entre miembros.
- [ ] El alcance es solo parejas (2 miembros): sin grupos, sin N usuarios.

*Traza: Features.md §11.1 ⚠️ y 🆕; AGENTS.md "Modo Pareja".*

### HU-77 · Dashboard con zonas personales y en pareja (M · 🆕 · futuro)
**Como** miembro de una pareja **quiero** que mi dashboard muestre dos zonas claramente
etiquetadas —datos personales y datos en pareja— **para** distinguir qué número es mío y
qué es de los dos en todo momento.

**Criterios de aceptación**
- [ ] Al configurar la pareja, la interfaz cambia: el dashboard muestra dos zonas claramente etiquetadas (datos personales / datos en pareja).
- [ ] Cada dato del dashboard se muestra en su zona según su scope (`book_id`).
- [ ] Sin pareja configurada, la UI es la de hoy (monousuario), sin cambios.

*Traza: Features.md §11.1 🆕.*

### HU-78 · Contribuciones recurrentes con sugerencia (L · 🆕 · futuro)
**Como** miembro de una pareja con ingreso propio **quiero** definir cuánto de mi ingreso
va a la cuenta en conjunto —monto fijo por período o % del ingreso, por contribución— con
la app sugiriendo cambios cuando varía mi ingreso **para** mantener mi autonomía personal
y la visibilidad conjunta de lo compartido, sin que la app aplique sola.

**Criterios de aceptación**
- [ ] La contribución es una **transferencia recurrente** de cuenta personal a cuenta de pareja, con la frecuencia del ingreso (semanal / quincenal / mensual).
- [ ] Puede definirse como **monto fijo por período** (default) o como **% del ingreso de ese período**; el usuario elige por contribución.
- [ ] ⚠️ La app **sugiere y nunca aplica sola:** al detectar un cambio de ingreso recurrente, sugiere actualizar la contribución (monto nuevo o %); el usuario confirma (misma filosofía ⚠️ de sugerencia siempre opcional).
- [ ] ⚠️ El ingreso personal se registra en el libro personal de cada usuario y **no se comparte completo:** lo que se comparte es la contribución. El dashboard conjunto muestra lo contribuido, con aviso de "tu ingreso personal es X" para dar contexto sin exponer el libro personal.
- [ ] Las contribuciones se generan determinista e idempotentemente al abrir la app, también offline (HU-84).

*Traza: Features.md §11.2 ⚠️ y 🆕; AGENTS.md "Contribuciones".*

### HU-79 · Qué se comparte y qué queda personal (M · 🆕 · futuro)
**Como** miembro de una pareja **quiero** marcar como compartido lo que registro (gastos,
presupuestos, planes de ahorro, deudas, Modo Súper al guardarlo) y que lo personal quede
como hoy **para** controlar exactamente qué ve mi pareja sin duplicar registros.

**Criterios de aceptación**
- [ ] Compartido (libro de pareja): cuenta de pareja, gastos con marca "compartido" al registrarlos, presupuestos y categorías conjuntas, planes de ahorro y deudas conjuntos, colchón conjunto (HU-81), Modo Súper marcado como compartido al guardarlo.
- [ ] Personal (queda como hoy): cuentas personales, gastos personales, presupuestos/categorías personales, planes personales, deudas personales, colchón personal (HU-47, sin cambios).
- [ ] ⚠️ Los **datos manuales de los simuladores** (tasa 0 HU-41, advertencia de límite modo B HU-18, regla 30% HU-70) son per-usuario y efímeros por diseño: **nunca se comparten ni se persisten**.
- [ ] Cada registro lleva su scope explícito desde el día 1 (`book_id`, ya reservado en HU-03): retrofitarlo después sería migrar todo.

*Traza: Features.md §11.3 ⚠️ y 🆕; AGENTS.md "Qué se comparte".*

### HU-80 · Modo Súper en pareja (M · 🆕 · futuro)
**Como** miembro que inicia una compra en pareja **quiero** que las alertas me salgan a mí
(y solo a mí) y poder guardar la compra como del libro de pareja **para** que quien ejecuta
la acción decida, sin que cambien las reglas ⚠️ del Modo Súper.

**Criterios de aceptación**
- [ ] Lo abre el usuario que lo inicia y a él le salen las alertas (quien ejecuta la acción decide; sin jerarquía de roles).
- [ ] Al guardarlo puede marcarlo como **compartido** y entonces queda como transacción del libro de pareja.
- [ ] ⚠️ Las reglas del Modo Súper **no cambian**: nunca bloquea (HU-37), la alerta reaparece (HU-37), asimetría con ahorros (HU-29/HU-31).

*Traza: Features.md §11.3 ⚠️ y 🆕.*

### HU-81 · Colchón conjunto con la misma fórmula (M · 🆕 · futuro)
**Como** miembro de una pareja **quiero** crear un colchón conjunto sin perder mi colchón
personal, con la misma fórmula de meses de respaldo sobre los datos del libro conjunto
**para** tener protección conjunta cero regla nueva: la misma función del dominio con
distinto scope de datos.

**Criterios de aceptación**
- [ ] El usuario **no pierde su colchón personal**: sigue con el suyo (HU-47) y además puede crear un colchón conjunto.
- [ ] El colchón conjunto aplica la **misma fórmula** de HU-47 (ahorro vs. gasto esencial mínimo) con los datos del libro conjunto (ahorro de pareja ÷ gasto esencial conjunto).
- [ ] La meta de meses (HU-47), el simulador con slider (HU-48) y el desglose esencial (HU-49) aplican igual con scope conjunto.
- [ ] La reposición tras el Modo Emergencia (HU-75) usa los datos del colchón correspondiente al scope.

*Traza: Features.md §11.4 🆕; AGENTS.md "Colchón conjunto".*

### HU-82 · Estado de sync por scope con timestamps (M · ⏳ ⚠️ · futuro)
**Como** miembro de una pareja **quiero** que el estado de sync de mis datos de pareja se
maneje por scope con dos timestamps y una cola de cambios pendiente **para** saber desde
cuándo está viejo el snapshot y cuántos cambios tengo sin subir, porque con 2 miembros un
booleano no puede decir eso.

**Criterios de aceptación**
- [ ] ⚠️ El estado de sync **no es un bit**: se maneja por scope con dos timestamps — el store local guarda `last_synced_at` por libro y el server mantiene `last_change_at` por libro (el máximo de los `updated_at` de sus registros).
- [ ] "¿Me faltan datos de pareja?" = una sola comparación: `server.last_change_at > local.last_synced_at` → sí, sin escaneo por registro. El scope personal no necesita `last_synced_at` (sus escrituras son locales y siempre actuales).
- [ ] Cola de cambios pendiente (>0 = cambios propios sin subir).
- [ ] Estados de UI por zona (tri-estado): al día / snapshot con fecha visible / *n* cambios pendientes de push.
- [ ] El indicador de datos de pareja **no es un check verde:** es la fecha de la última actualización ("datos de pareja hasta dd/mm/yyyy hh:mm").

*Traza: Features.md §11.5 ⚠️; AGENTS.md "Sync y estado de sync en modo pareja".*

### HU-83 · Banner offline con fecha del snapshot (M · ⏳ ⚠️ · futuro)
**Como** miembro de una pareja con el teléfono offline **quiero** un banner visible y
tappable que explique qué pasa y por qué, mostrando la fecha de la información que veo
**para** saber que lo que se ve de mi pareja corresponde a la información obtenida hasta
esa fecha, con un tono de apoyo que nunca juzga.

**Criterios de aceptación**
- [ ] ⚠️ Los datos en pareja **requieren conexión** (viven en el server); los datos personales sí funcionan offline (local-first): registrar gastos personales sin señal es un problema resuelto.
- [ ] Banner **visible y tappable** en modo pareja con el teléfono offline.
- [ ] Al tap, explica qué pasa y por qué: *"estás en modo pareja; como hay otra persona, los datos de tu pareja necesitan conexión. Lo que ves de tu pareja corresponde a la información obtenida hasta dd/mm/yyyy hh:mm"*.
- [ ] Las escrituras de datos de pareja offline **no bloquean** el flujo personal; cada zona muestra su estado de forma independiente.
- [ ] El tono del banner es de apoyo, nunca juzga.

*Traza: Features.md §11.5 ⚠️; AGENTS.md "Banner offline en modo pareja".*

### HU-84 · Escrituras offline encoladas en modo pareja (M · ⏳ ⚠️ · futuro)
**Como** miembro que registra gastos o contribuciones sin señal **quiero** que mis
escrituras de datos de pareja se encolen y se suban al reconectar, y que las contribuciones
recurrentes se generen igual que en modo solo **para** no perder nada ni duplicar nada al
reconectar.

**Criterios de aceptación**
- [ ] Las escrituras a datos de pareja offline se **encolan** (cola de cambios existente) y se push al reconectar.
- [ ] Las contribuciones recurrentes se generan determinista e idempotentemente al abrir la app, igual que en modo solo.
- [ ] El push pendiente no duplica registros ya generados ni ya subidos (idempotencia por registro, contrato de HU-03).
- [ ] Los datos personales se escriben directo a SQLite local (siempre), sin depender de la señal.

*Traza: Features.md §11.5 ⚠️; AGENTS.md "Escrituras offline en modo pareja".*

### HU-85 · Aviso de conflicto al reconectar (M · ⏳ ⚠️ · futuro)
**Como** miembro de una pareja cuyo otro miembro modificó un registro conjunto mientras yo estaba offline
**quiero** que la app me avise en vez de sobreescribir calladamente **para** revisar el
cambio con mi pareja antes de perder un write de dinero, con la decisión quedando en mis
manos.

**Criterios de aceptación**
- [ ] ⚠️ Si al hacer push el server tiene un registro conjunto con `updated_at` más reciente que la base local, la app **avisa** ("tu pareja modificó X después de tu última sincronización — revisa") en vez de sobreescribir calladamente con last-write-wins.
- [ ] Es un **aviso, no un bloqueo:** el usuario decide.
- [ ] El tono es de apoyo, nunca juzga (mismo criterio que HU-68 y HU-69).
- [ ] Una pérdida silenciosa de un write de dinero es aceptable solo con este aviso explícito.

*Traza: Features.md §11.6 ⚠️; AGENTS.md "Conflicto al reconectar".*

### HU-86 · Análisis de salud financiera por libro (M · 🆕 · futuro)
**Como** pareja con libros personal y conjunto **quiero** que el 50/30/20, la regla del
30% de deudas y los insights de gasto se evalúen por libro con sus ingresos correspondientes
**para** que cada análisis use los datos correctos y no mezcle libros.

**Criterios de aceptación**
- [ ] Regla 30% de deudas (HU-70): la deuda conjunta se evalúa contra el ingreso conjunto (sumas de contribuciones); la deuda personal contra el ingreso personal.
- [ ] 50/30/20 (HU-53): se corre sobre el libro conjunto con el ingreso conjunto.
- [ ] Modo Emergencia (HU-71): se activa por usuario (quien lo activa decide); si un miembro pausa sus ingresos, sus contribuciones se pausan y las alertas conjuntas (peligro alto, presupuesto conjunto) reaccionan con los datos reales del período.
- [ ] Insights de gasto (É7): personales por usuario; el libro conjunto tiene los suyos (gasto compartido, top comercios conjunto, comparativas).

*Traza: Features.md §11.7.*

### HU-87 · Panel de alertas con origen personal/pareja (S · 🆕 · futuro)
**Como** miembro de una pareja con alertas de ambas zonas **quiero** que cada alerta del
panel lleve su origen (personal / pareja) **para** saber a qué apelar cada señal sin
ambigüedad.

**Criterios de aceptación**
- [ ] Cada alerta del panel de alertas (HU-52) lleva su origen: personal o pareja.
- [ ] Las zonas del dashboard (HU-77) se reflejan en el panel: el usuario sabe a qué zona apela cada alerta.

*Traza: Features.md §11.7.*

---

## Mejoras de auth ⏳ · futuro (se implementan con pedido explícito)

> Decisiones del autor (dic 2026): el auth inicial del proyecto es contraseña clásica
> (HU-07, É0). Estas mejoras se difieren y llevan su número al final del backlog para no
> renumerar el resto (mismo patrón que los enablers HU-88/HU-89 de É1). Ningún método de
> auth se entera el dominio: todo vive en la capa de adapters (mismo criterio de
> HU-07/HU-08).

### HU-90 · Sign-in social Google/Apple (S · ⏳ · futuro)
**Como** usuario que va a compartir su información (pareja o sync entre dispositivos)
**quiero** entrar con mi cuenta de Google o Apple, sin escribir email ni contraseña
**para** que el acceso a la parte de la app que requiere auth sea más simple.

**Criterios de aceptación**
- [ ] Sign-in con Google y Apple vía `signInWithOAuth` de Supabase, para todos los
  usuarios, en móvil y web.
- [ ] En móvil el flujo usa `WebBrowser.openAuthSessionAsync` con deep link de callback
  (`expo-auth-session`); en web, la redirección OAuth estándar del proveedor.
- [ ] Apple exige configuración manual en el dashboard de Supabase (Service ID, key y
  bundle ID); se documenta como prerequisite del flujo.
- [ ] El dominio nunca ve el método de auth ni el `user_id` (mismo criterio de HU-07/HU-08).

*Traza: decisión del autor (dic 2026): el sign-in social se difiere al final (fuera de É0);
AGENTS.md "OnlineAdapter: multi-DB + auth".*

### HU-91 · Passkey solo en web (S · ⏳ · futuro)
**Como** usuario de la app web **quiero** entrar con un passkey (huella, PIN o llave
física de mi dispositivo) **para** acceder sin escribir mi contraseña y con protección
contra phishing.

**Criterios de aceptación**
- [ ] Passkey **solo en web**: la ceremonia WebAuthn la ejecuta el navegador vía
  supabase-js; sin librería nativa ni dev builds.
- [ ] Opt-in experimental del cliente (`auth: { experimental: { passkey: true } }`) con pin
  de `@supabase/supabase-js` ≥ 2.105.0; la API de Supabase es experimental y puede cambiar
  sin aviso — el riesgo se documenta al implementar.
- [ ] RP ID = dominio estable de la app web, con los origins registrados en el dashboard de
  Supabase (cambiarlo invalidaría todos los passkeys existentes).
- [ ] El registro de un passkey exige sesión previa: se ofrece como método adicional a
  usuarios ya logueados (contraseña o social).
- [ ] Los usuarios que entraron por social (HU-90) no pueden registrar passkey: la
  interacción se documenta al implementar.
- [ ] El dominio nunca ve el método de auth ni el `user_id` (mismo criterio de HU-07/HU-08).

> El passkey en **móvil no se adopta** (decisión del autor dic 2026): en React Native
> exige dev build (no Expo Go) y una librería WebAuthn que supabase-js no ejecuta en nativo
> (`react-native-passkey` requiere desactivar el modo bridgeless en RN 0.88); iOS exige
> cuenta de Apple Developer, archivo AASA hospedado en un dominio HTTPS y entitlement
> `webcredentials` (build vía EAS en Linux); Android exige `assetlinks.json` con la huella
> SHA-256 del certificado de firma y device físico. El costo de integración y los caveats
> superan el beneficio para un proyecto de una persona.

*Traza: decisión del autor (dic 2026); docs de Supabase de passkeys (experimental, opt-in,
RP ID estable); AGENTS.md "OnlineAdapter: multi-DB + auth" (caveats documentados).*

---

## Enablers de validación y fix de auth ⏳ · futuro

> Dos historias que salen del cierre de É0: HU-93 (la verificación del camino online
> contra una DB real, que HU-08 cierra con caveat) y HU-94 (el edge case de sesión del
> adapter de auth Supabase que la verificación de HU-08 dejó ver listo para su propio fix).
> Ambas llevan su número al final del backlog para no renumerar el existente (mismo patrón
> que HU-88/HU-89 y las mejoras de auth HU-90/HU-91). No implementar sin pedido explícito.

### HU-93 · Validación del camino online en una DB real vía el backend (S · ⏳ · futuro)

**Como** autor con una DB self-hosted en su hardware **quiero** validar el camino online
(self-hosted, sin autenticarse) de la app contra esa DB real **para** confirmar que la
configuración y el cableado del API online del backend funcionan de punta a punta, sin
que el uso de una sola persona se quede solo en la verificación del contrato.

Reworkada con el rediseño del camino online (decisión del autor dic 2026, opción C): la
validación ya no es "la app con un driver contra la DB" sino "la app vía el API online
contra una DB real". El camino online actual es el **backend Rust** (`backend/`, con su
auth de HU-106 y el seam de HU-109, entregados dic 28 2026): el relay delgado de HU-101
jubiló y se eliminó en HU-107, así que la validación se ejerce contra el API del backend
sobre esa DB real.

**Criterios de aceptación**
- [ ] Con una DB self-hosted real y el camino online (hoy: el backend Rust sobre su
  adapter postgres) apuntando a esa DB, la app se usa online sin autenticarse (`user_id = NULL`)
  como persona única (el sistema asume que toda la DB es de esa persona); ningún cliente
  toca la DB (solo habla con el API vía TLS).
- [ ] El backend (postgres en desarrollo, y el motor elegido en la validación) pasa la
  suite de conformidad del contrato contra la DB real, y el adapter cliente de las apps
  pasa la suite del lado del cliente contra el API.
- [ ] Se verifica de punta a punta el camino que la suite de conformidad ya cubre solo como
  contrato: pull "desde timestamp", push idempotente por registro y el estado de sync
  visible en la UI (tri-estado por scope).
- [ ] Sin backend/DB real, la app sigue funcionando 100% offline en el defecto de una
  sola persona (no hay regresión del camino sin cuenta, HU-08).

*Traza: AGENTS.md "Arquitectura de almacenamiento", "OnlineAdapter: multi-DB + auth" y
"La app funciona sin autenticarse". Diferida de HU-08 (que cierra con este caveat): la
verificación del camino online contra una DB real es trabajo propio del futuro del
backlog, no del É0. HU-101 entregada (dic 2026, vía el relay — ya jubilado en HU-107) y
el backend Rust entregado (HU-105/HU-106, dic 28 2026): la validación se ejerce contra
el camino actual (el API del backend).*

### HU-94 · Fix del edge case de sesión en el inicio de sesión (S · ⏳ · futuro)

**Como** usuario que inicia sesión **quiero** que el login devuelva un error claro cuando el
proveedor responde sin sesión activa y sin error **para** no quedar con una sesión fantasma
que la UI interprete como "pendiente de confirmación".

**Criterios de aceptación**
- [ ] En el adapter de auth Supabase, si el inicio de sesión devuelve una respuesta sin
  sesión activa y sin error, el resultado es un error de mapeo (`desconocido` en el
  servicio), **no** un estado `requiereConfirmacion` — semántica exclusiva del registro
  con confirmación de correo.
- [ ] El registro sigue devolviendo `requiereConfirmacion` cuando el proveedor no entrega
  sesión tras el alta (el flujo de confirmación de correo se preserva).
- [ ] El mapeo de la respuesta del proveedor se extrae a una función pura con tests
  dedicados (el fix se verifica sin red, en el mismo patrón de los tests del auth que usan
  un cliente falso).
- [ ] La suite de auth pasa completa y el runner `pnpm -r test` queda intacto y rápido.

*Traza: HU-07 (auth Supabase). El edge case lo detectó la verificación de HU-08: el login
podía devolver un estado de "confirmación pendiente" que en el login es un fallo silencioso.
El fix ya está aplicado en `packages/auth/src/adaptador-supabase.ts` con su cobertura de
tests; la historia queda para el registro formal en el backlog.*

---

## Fix de mensaje de auth · inmediato (pedido del autor, dic 2026)

> Pedido explícito del autor (dic 2026): el detalle del error de credenciales sugiere
> "crea una cuenta nueva", que fomenta duplicar cuentas cuando el camino correcto es
> recuperarla. HU-97 se registra como fix inmediato (no se difiere a "futuro" junto a las
> mejoras de auth HU-90/HU-91); la recuperación de contraseña es HU-98 (⏳ futuro, se
> implementa con pedido explícito). Ambas llevan su número al final del backlog para no
> renumerar el existente (mismo patrón que HU-88/HU-89 y las mejoras de auth).

### HU-97 · Simplificar el mensaje de "Correo o contraseña incorrectos" (S · fix · inmediato)

**Como** usuario que escribe mal su correo o su contraseña **quiero** que el error muestre
solo "Correo o contraseña incorrectos" **para** que el mensaje no sugiera crear una cuenta
nueva: cuando no se recuerda la contraseña el camino correcto es recuperarla (HU-98), y
crear otra cuenta duplica el perfil y la historia financiera.

**Criterios de aceptación**
- [x] `credencialesIncorrectas` muestra solo el título: se elimina el detalle de apoyo
  ("Revisa si hay un error de escritura. Si no recuerdas la contraseña, crea una cuenta nueva.").
- [x] `detalle` en `MensajeApoyo` pasa a ser opcional y la UI (web y móvil) renderiza el
  detalle solo cuando existe. Los otros ocho mensajes de apoyo quedan intactos.
- [x] La suite de auth se actualiza (el test "todos los códigos tienen mensaje completo"
  hoy exige `detalle` no vacío en los nueve códigos) y `pnpm -r test` queda en verde.
- [x] La tabla de errores de `packages/auth/README.md` refleja el cambio (el ejemplo de la
  sección "Errores de apoyo" ya no menciona la sugerencia de crear cuenta nueva).

*Traza: pedido del autor (dic 2026). El detalle "crea una cuenta nueva" fomenta duplicar
cuentas; con "Olvidé contraseña" (HU-98) el camino de recuperación es por correo. Nota:
`correoYaRegistrado` ya dice "recupera tu contraseña desde la app" — promesa que se vuelve
cierta con HU-98.*

### HU-98 · "Olvidé contraseña": recuperación por correo (M · ⏳ · futuro)

**Como** usuario que no recuerda su contraseña **quiero** recuperarla desde la app
**para** iniciar sesión de nuevo sin duplicar mi cuenta.

**Criterios de aceptación**
- [ ] Enlace/botón "Olvidé contraseña" en el formulario de login de ambas apps, que llama
  `resetPasswordForEmail` del adapter de auth Supabase (infraestructura, fuera del dominio:
  el dominio nunca ve identidad ni el correo de sesión).
- [ ] El usuario recibe el correo de recuperación y restablece su contraseña; el mensaje de
  apoyo confirma la petición sin revelar si el correo tiene cuenta existente (la
  anti-enumeración del proveedor se preserva).
- [ ] Errores del proveedor mapeados a los códigos de apoyo existentes (sin conexión,
  demasiados intentos, desconocido), con su tabla en el README de auth actualizada.
- [ ] Tests del flujo con el cliente falso del auth (mismo patrón de la suite actual) y
  `pnpm -r test` queda en verde.
- [ ] Verificación end-to-end contra el stack local (Mailpit recibe el correo de
  recuperación; la config local limita a 2 correos por hora).
- [ ] Con HU-98 implementada, el detalle de `correoYaRegistrado` ("recupera tu contraseña
  desde la app") deja de ser una promesa falsa.

*Traza: pedido del autor (dic 2026); no existía HU para "olvidé contraseña" (HU-90 es
sign-in social y HU-91 passkey-web). Supabase lo soporta nativo
(`resetPasswordForEmail`); el stack local ya trae inbox de correos para probarlo.*

---

## Endurecimiento de seguridad de la web ⏳ · futuro (se implementa con pedido explícito)

> Pedido del autor (dic 2026): al revisar el endurecimiento de seguridad disponible sin
> backend, la CSP de la web se registra como HU propia (número al final del backlog para
> no renumerar el existente, mismo patrón que HU-90/HU-91). Las cookies HttpOnly para la
> sesión NO se difieren a una HU futura: el flag solo lo puede emitir un servidor vía
> `Set-Cookie` y la arquitectura no tiene intermediario servidor (la SPA habla directo con
> Supabase), así que la decisión de mantener `localStorage` se documenta en
> `packages/auth/README.md` y queda ahí.

### HU-99 · Content-Security-Policy en la web (S · ⏳ · futuro)

**Como** usuario de la app web **quiero** que el navegador aplique una
Content-Security-Policy **para** reducir la superficie de XSS (bloquear scripts inline y
la exfiltración a orígenes no autorizados) más allá del escaping de Angular.

**Criterios de aceptación**
- [ ] Política CSP en la web con baseline seguro: `default-src 'self'` y
  `script-src 'self'` (bloquea scripts inline y `eval`; Angular Ivy compila los templates
  sin eval, así que la política es compatible con el build).
- [ ] `connect-src` no rompe el self-hosting: la URL de Supabase es configurable vía
  `.env` (cada quien trae su propia DB), así que la política se genera desde el
  environment en el build (mismo patrón que el generador de environment de la web,
  `apps/web/scripts/generar-env.mjs`) o se define un allowlist que no rompa DBs
  self-hosted; nunca un dominio hardcodeado.
- [ ] La app sigue funcionando con la CSP activa: `ng build`/`ng serve` y la UI sin
  errores de consola (estilos del bundle, favicon y llamadas a Supabase cubiertos por la
  política).
- [ ] Se verifica manualmente contra el stack local y `pnpm -r test` queda en verde.

*Traza: pedido del autor (dic 2026). Es el endurecimiento de seguridad real disponible
sin backend; la sesión se queda en `localStorage`/expo-sqlite (decisión documentada en el
README de auth: HttpOnly requiere intermediario servidor, no existe en la arquitectura).*

---

## Backend online en Rust 🆕 · Sprint 3 (enabler del camino online de las dos apps · máxima prioridad)

> Decisión del autor (dic 2026): el camino online de las dos apps es un **backend tonto
> en Rust** (`backend/`) que expone la semántica del contrato `OnlineAdapter` por HTTP y
> consume la DB con su driver Rust; las apps hablan con el API y ningún cliente toca la
> DB (hoy HTTP en localhost; TLS queda fuera de alcance como responsabilidad del autor al
> desplegar). El backend lo corre el autor en su propio hardware (self-hosted); el repo
> no asume dónde ni en qué máquina corre. **Actualización (dic 2026, opción C del autor:
> etapar): el camino online actual es el relay delgado `services/relay/` sobre el adapter
> postgres (HU-101, entregada); el backend Rust lo sustituye con su propio auth.**
> **Actualización (dic 28 2026, HU-107 entregada): el corte ya ocurrió — el camino online
> de las apps es el backend Rust (`backend/`, con el auth de HU-106 y el seam de HU-109) y
> el relay se eliminó outright; de la cadena solo queda HU-108 (mobile online opcional,
> entregada dic 30 2026: cadena completa, AC6 de HU-101 cerrada).**
> **Pedido del autor (dic 2026): la HU-105 original se partió en 4 historias por INVEST y
> entran al Sprint 3 con máxima prioridad**, en el orden de dependencias: HU-105 (backend
> tonto sin auth) → HU-106 (auth Supabase) → HU-107 (corte de la web y jubilación del
> relay) / HU-108 (mobile online opcional, que cierra la AC6 de HU-101). Se numeran al
> final del backlog sin renumerar el existente (mismo patrón que HU-88/HU-89 y
> HU-90/HU-91/HU-93/HU-94).
>
> **Pedido del autor (dic 27 2026): se inserta HU-109 al frente de la cadena.** El orden
> pasa a ser HU-105 → **HU-109 (seam de adapter de DB en el backend Rust + selección por
> config propio del backend)** → HU-106 → HU-107 / HU-108: el autor quiere que cambiar de
> DB sea solo cambiar el config. **Regla (decisión del autor dic 27 2026): el backend
> consume la DB vía adapters de DB en Rust** (patrón espejo de `registry.ts` del lado TS):
> cada motor entra como adapter con su driver, SQL/dialecto y tipo de dinero por motor; el
> motor se selecciona por el **config propio del backend** (sin leer el
> `storage.config.json` raíz, mantiene la decisión D12 de HU-105) y el **código del
> backend queda idéntico** al cambiar de motor (dispatcher, superficie HTTP y errores no
> tocan el motor). La selección de motor es **ortogonal** a la cadena: HU-106 (auth),
> HU-107 (corte de la web) y HU-108 (mobile online) no tocan el adapter de DB ni cambian
> el código del backend.

### HU-105 · Backend Rust tonto: API `OnlineAdapter` sobre Postgres, sin auth (M · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** un backend tonto en Rust que exponga por HTTP la
semántica del contrato `OnlineAdapter` y consuma la DB con su driver propio, **sin auth**
(operando como `user_id = null`, el caso normal de una sola persona), **para** que el
camino online de las apps tenga un server real que persiste y rellaya sin que el servidor
calcule dinero nunca.

Primera de las 4 historias del split de la HU-105 original (máxima prioridad del Sprint
3 por pedido del autor, dic 2026); las demás son HU-106 (auth), HU-107 (corte de la web
y jubilación del relay) y HU-108 (mobile online opcional).

**Criterios de aceptación**
- [x] `backend/` con su Cargo propio, fuera de los workspaces pnpm y de los gates de
  `pnpm -r` (su verificación es `cargo build` y `cargo test` en la carpeta); README por
  carpeta y cero comentarios en el código (convenciones del repo).
- [x] El API HTTP implementa la semántica del contrato `OnlineAdapter`: pull "desde
  timestamp", push idempotente por registro sin transacciones multi-registro, LWW con
  `updated_at`, dinero entero en minor units por moneda, `currency` y `book_id` por
  registro y `user_id` nullable — verificado contra las **20 condiciones de la suite de
  conformidad online** (`conformidadOnlineAdapter`) corridas sobre el backend vía HTTP.
- [x] **Cero lógica de negocio en el servidor**: el backend persiste y rellaya, nunca
  calcula (los cálculos de dinero son client-side en las dos apps; si el servidor
  calculara se duplicarían las reglas ⚠️ y aparecería el bug "peor posible").
- [x] Driver de DB con credenciales en su `.env` (nunca commiteadas; hereda la regla de
  "Secretos y configuración sensible") y plantilla `.env.example` con solo nombres;
  Postgres en desarrollo. Los motores mongo/mssql son trabajo futuro con pedido explícito:
  **no son AC de esta HU**. Cuando lleguen entrarán como **adapters de DB en Rust
  seleccionados por el config propio del backend**, con código del backend idéntico al
  cambiar de motor y el adapter dueño de las rarezas del motor (el seam y la selección por
  config es **HU-109**, por pedido del autor dic 27 2026).
- [x] Sin JWT el backend opera como `user_id = null`: la app se usa online sin
  autenticarse (caso de una sola persona, HU-08). La validación de JWT es HU-106.
- [x] Tests de integración contra el API real con una DB de desarrollo en Docker (mismo
  patrón que la suite de conformidad del adapter SQLite, pero sobre HTTP) y `cargo test`
  en verde.

*Traza: decisión del autor (dic 2026, opción C: etapar): el camino online actual es el
relay delgado (HU-101, entregada) y este backend lo sustituye; la sustitución completa se
cierra con HU-106 (auth), HU-107 (corte de la web y jubilación del relay) y HU-108
(opción online de mobile). AGENTS.md "Arquitectura de almacenamiento" y "OnlineAdapter:
multi-DB + auth". TLS queda fuera de alcance (hoy HTTP localhost; responsabilidad del
autor al desplegar).*

> Estado (dic 27 2026): **entregada** — `backend/` con su Cargo propio (fuera de los
> workspaces pnpm y de los gates de `pnpm -r`): axum + tokio + sqlx (runtime-tokio,
> postgres; sin macros `query!` que requieran DB en compilación) + dotenvy + serde +
> rust_decimal, con reqwest como dev-dep de los tests. Los 7 módulos fuente (`main`,
> `esquema`, `modelos`, `almacenamiento`, `api`, `errores`, `lib`) espejan el adapter
> postgres ruta por ruta y mensaje por mensaje: el dispatcher único de `api.rs` cubre la
> superficie del relay (`/ultimo-cambio`, `/registros` GET/POST, CRUD de las 5 familias,
> OPTIONS 204, errores 400/404/405 con `{ mensaje }` verbatim del relay y del adapter)
> más dos adiciones: `PUT /registros/<id>` (guardar directo, la condición 7) y el header
> opcional `X-Usuario-Id` (la condición 20; ausente → `user_id = null`, sin validación —
> el JWT es HU-106). El esquema v1 se auto-crea de forma idempotente con
> `pg_advisory_xact_lock` (espejo del v1 de `postgres.ts`, sin migración: la misma DB
> sirve al relay y al backend durante la transición). El backend es responsable de la DB
> vía su propio `.env` (`POSTGRES_URL`, gitignoreado; `.env.example` solo con nombres) y
> no lee el `storage.config.json` raíz ni consume paquetes TS. Sin auth: opera como
> `user_id = null` (caso de una sola persona, HU-08). Tests: las **20 condiciones de la
> suite de conformidad online portadas a Rust** (`backend/tests/conformidad.rs`, reqwest
> sobre el servidor real en puerto efímero, ids únicos por condición — la DB de
> desarrollo es persistente y re-corrible sin reset) más 6 tests unitarios del lib
> (`EnteroSeguro`, enums y nulos de las familias): `cargo test` = **26/26 en verde**
> (0.24s la suite de conformidad, en paralelo gracias al bloqueo advisory). Sin
> `POSTGRES_URL` o DB caída, `cargo test` falla con mensaje claro de ayuda del `.env`
> (sin verde silencioso). Cero lógica de negocio en el servidor (solo SQL de persistencia
> espejado; las condiciones 5 y 6 verifican el round-trip sin transformación por
> mutación lógica). Puerto `BACKEND_PORT` defecto **3002** (coexiste con el relay en
> 3001 hasta HU-107). Cero cambios TS: los counts de las suites quedan intactos (155
> rápidos, 33 integration, 30 UI) y el relay queda operando como el camino online actual.
> Pendiente del autor: el `docker run` de la DB de desarrollo del README antes de
> `cargo test` en máquina nueva (el contenedor `sd-backend-dev` en el puerto 5434 ya
> está corriendo en esta máquina).
>
> Estado honesto del seam: el backend estaba **hardcodeado a Postgres sin seam de
> adapter** — `main.rs` usaba `sqlx::postgres::PgPoolOptions` directo y
> `almacenamiento.rs` tenía el SQL de Postgres embebido; su config era solo env y no
> leía ningún config de adapter (decisión D12 de HU-105). La corrección es
> **HU-109** (cerrada dic 28 2026, al frente de la cadena **antes de HU-106 a
> HU-108**): seam de adapter de DB en Rust + selección por config propio del
> backend (ver la nota de estado de HU-109 abajo).

---

### HU-106 · Auth Supabase en el backend (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el backend valide el JWT de Supabase en cada
request y acote los registros por usuario, **para** que compartir datos (Modo Pareja o
sync con identidad) tenga verificación de identidad sin romper el uso de una sola persona
sin login.

Depende de HU-105 y **HU-109** (el seam de adapter de DB se implementa antes del auth, por
pedido del autor dic 27 2026).

**Criterios de aceptación**
- [x] El backend valida el JWT en cada request y acota las consultas y escrituras por el
  `user_id` del token. *Evidencia: `backend/src/identidad.rs` (`resolver_usuario` sobre el
  header `Authorization` con `jsonwebtoken`) y el dispatcher de `api.rs` pasa el
  `usuario_id` a las 21 firmas de `Almacenamiento` (acotado por `user_id` en las
  consultas y escrituras de las 5 familias).*
- [x] Sin JWT (o con JWT inválido/expirado) el backend opera exactamente como en HU-105:
  `user_id = null` y sin acotado — la app se usa online sin autenticarse; el auth solo se
  requiere para compartir. *Evidencia: sin header `Authorization` el backend resuelve al
  anónimo (test `sin_header_opera_como_anonimo_de_hu_105`); la web no manda `Authorization`
  y opera como `user_id = null` (AC5 de HU-107).*
- [x] Tests negativos: JWT inválido, expirado y malformado → error claro y sin escrituras
  parciales. *Evidencia: 9 condiciones en `backend/tests/auth.rs` (firma inválida → 401,
  expirado → mensaje de expiración, malformado → 401, sin `sub` → mensaje de identidad,
  sin secreto configurado → mensaje del `.env`; todos con cero escrituras parciales).*
- [x] El backend no consume adapters de datos de TS: Supabase es solo la capa de auth del
  cliente (la sesión se maneja client-side con supabase-js, como hoy). *Evidencia: el
  backend es Rust standalone con su Cargo propio (fuera de los workspaces pnpm) y solo usa
  `jsonwebtoken` como lib de JWT; cero paquetes TS.*

*Traza: AGENTS.md "OnlineAdapter: multi-DB + auth" (el auth es infraestructura de los
adapters, nunca del dominio; `user_id` nullable desde el día 1). Cierra la nota de HU-101:
"la validación de JWT llega con el backend Rust" (ya entregada).*

> Estado (dic 28 2026): **entregada** — auth JWT opcional del backend en
> `backend/src/identidad.rs`: `resolver_usuario` decodifica el JWT del header
> `Authorization` (Bearer) con `jsonwebtoken` y el secreto de `SUPABASE_JWT_SECRET` del
> `.env` del backend (opcional); el dispatcher de `api.rs` resuelve el usuario por request
> y lo pasa a las 21 firmas de `Almacenamiento`, que acotan por `user_id`. Sin header
> opera como anónimo de HU-105 (`user_id = null`, sin acotado); firma inválida, expirada,
> malformada o sin `sub` → error con mensaje de apoyo y cero escrituras parciales; sin
> secreto configurado el rechazo habla del `.env` (sin verde silencioso). Tests: 9
> condiciones de auth en `backend/tests/auth.rs` (JWT válido estampa el `sub` de la
> escritura y una lectura con el JWT de otro usuario no ve lo escrito por el primero;
> anónimo, firma inválida, expirado, malformado, sin `sub`, sin secreto y OPTIONS 204
> resuelto antes de identidad): `cargo test` = **56/56 en verde** (27 lib + 9 auth + 20
> conformidad). El backend no consume adapters de datos de TS y la web no manda
> `Authorization` (modo anónimo, AC5 de HU-107); el auth solo se requiere para compartir.

---

### HU-107 · Corte de la web al backend y jubilación del relay (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que la web persista vía el backend Rust y el relay
se jubile, **para** que el camino online sea un solo server diseñado con su auth y no
convivan dos servers de forma indefinida.

Depende de HU-105 y HU-106.

**Criterios de aceptación**
- [x] La web (`ServicioDatos`) apunta al backend manteniendo el mismo camino HTTP: solo
  cambia la URL del `.env` (la que emite `generar-env.mjs`); cero cambios de contrato o de
  lógica del cliente. *Evidencia: `BACKEND_URL` del `.env` de la web emite el campo
  `backendUrl` de `environment.ts` (`generar-env.mjs`) y `ServicioDatos` solo cambia su
  `urlBase` (`environment.backendUrl.trim()`); cero cambios de protocolo — el backend
  espeja ruta por ruta y mensaje por mensaje al relay (`{ mensaje }` verbatim, OPTIONS
  204, errores 400/404/405), verificado por la suite de conformidad portada a Rust y por
  el E2E en verde.*
- [x] El harness de E2E (`apps/web/e2e/global-setup.mjs`) levanta el backend en vez del
  relay de forma idempotente y `pnpm test:ui` queda en verde contra el camino nuevo.
  *Evidencia: el `globalSetup` corre `cargo build` incremental en `backend/` y spawnea
  `backend/target/debug/backend` con el `POSTGRES_URL` del contenedor `sd-e2e-pg` (5433)
  y `BACKEND_PORT=3002`, sin `SUPABASE_JWT_SECRET` (modo anónimo `user_id = null`;
  `dotenvy::dotenv()` no sobrescribe variables ya presentes); readiness a
  `http://127.0.0.1:3002/ultimo-cambio?libroId=e2e`; `pnpm test:ui` = **30/30 en 8 specs**.*
- [x] El relay se jubila con evidencia: `services/relay/` se elimina (o se depreca
  explícitamente con su README señalando que ya no es el camino) y ningún código ni doc
  queda referenciándolo como el camino online actual. *Evidencia: `services/relay/` se
  elimina outright (completo, incluido el glob `services/*` de `pnpm-workspace.yaml`, con
  él `RELAY_URL`); el grep final de `relay|RELAY` deja solo menciones históricas fechadas
  y notas de "ya jubiló" (criterio de evidencia AC3).*
- [x] Docs actualizadas: AGENTS.md "Arquitectura de almacenamiento" y los READMEs que lo
  mencionen. *Evidencia: AGENTS.md (entrada HU-107, entradas HU-105/HU-109 al pasado,
  Stack, conexión/consumo de DB, "Regla de conexión vigente" y "Convenciones del repo"),
  README raíz, `apps/web/README.md`, `apps/web/e2e/README.md`, `apps/mobile/README.md`,
  `backend/README.md`, `packages/storage/README.md` y el README del adapter postgres.*
- [x] La web sigue funcionando online sin login (`user_id = null`): los specs sin auth
  quedan en verde. *Evidencia: la web no manda `Authorization` y el backend resuelve al
  anónimo sin tocar el cliente (test del backend
  `sin_header_opera_como_anonimo_de_hu_105`); los 7 specs de datos sin auth en verde
  contra el backend con aislamiento por TRUNCATE.*

*Traza: HU-101 (el relay fue la medida transicional, opción C "etapar" del autor); HU-105
y HU-106 (el backend con su auth). La re-validación de HU-93 ocurre contra esta API (ya
entregada).*

> Estado (dic 28 2026): **entregada** — corte de la web al backend Rust y jubilación del
> relay (outright). La web habla con el API del backend vía `BACKEND_URL` del `.env`
> (campo `backendUrl` de `environment.ts`, emitido por `generar-env.mjs`) con **cero
> cambios de protocolo** (AC1: el backend espeja ruta por ruta y mensaje por mensaje al
> relay, `{ mensaje }` verbatim, OPTIONS 204, errores 400/404/405); el relay se eliminó
> outright (`services/relay/` completo y el glob `services/*` de `pnpm-workspace.yaml`, y
> con él `RELAY_URL`). El harness de E2E levanta el backend con `cargo build` incremental
> y el binario debug con el `POSTGRES_URL` del contenedor `sd-e2e-pg` y `BACKEND_PORT=3002`,
> sin `SUPABASE_JWT_SECRET` (modo anónimo `user_id = null`; la web no manda
> `Authorization`, AC5 sin tocar el cliente). `cargo` queda como prerequisito nuevo de
> `pnpm test:ui` (documentado en los READMEs). Verificación por mutación con evidencia
> rojo/verde y restauración: `urlBase` de `ServicioDatos` a un puerto muerto deja rojo el
> flujo dorado de E2E. Gate completo en verde: `pnpm -r build`, `pnpm -r test` (**155**
> tests rápidos), `pnpm check:secretos`, `npx expo lint`, `npx tsc --noEmit` en mobile,
> `pnpm test:integration` (33/33), `pnpm test:ui` (30/30 en 8 specs) y `cargo test` en
> `backend/` (**56/56**: 27 del lib, 9 de auth de HU-106 y 20 de conformidad). Los counts
> de las suites TS no cambian (esta HU no toca dominio, storage ni adapters). Pendiente:
> la divergencia de HU-103 (web borra cuentas sin confirmación) se redacta como vigente. La
> opción online de mobile se cerró con **HU-108** (entregada dic 30 2026, que cierra la AC6
> de HU-101): la cadena de sustitución del relay quedó completa.

---

### HU-108 · Mobile online opcional: sync push/pull (M · enabler · Sprint 3 · máxima prioridad)

**Como** persona que usa mobile local-first **quiero** poder activar opcionalmente la
sincronización de mis datos con el backend, **para** sincronizar entre mis dispositivos y
más adelante compartir, sin que lo local-first dependa nunca de la conexión.

Dependía de HU-105 (y de HU-106 para datos con identidad). **Cerró la AC6 de HU-101**
(mobile ya consume la sección `online` desde esta HU, opt-in por URL del backend).

**Criterios de aceptación**
- [x] Mobile sigue local-first: sin la sección `online` en `storage.config.json` la app
  funciona 100% offline (comportamiento de hoy, intacto); con la sección, consume la API
  del backend.
- [x] Adapter cliente de sync: pull "desde timestamp" al abrir/entrar a primer plano
  (contra el `last_synced_at` del cliente) y push de la cola de cambios derivada con
  `obtenerCambiosDesde`, idempotente por registro.
- [x] El adapter cliente pasa la suite del contrato del lado del cliente (las mismas
  condiciones de conformidad sobre el camino HTTP del cliente).
- [x] Las escrituras offline no bloquean el flujo personal: se encolan y se push al
  reconectar; el manejo de sync (cola, `last_synced_at`, avisos) vive en el adapter
  cliente, no en el store (regla del contrato).
- [x] Scope acotado: es el sync de **una sola persona entre sus dispositivos**. El Modo
  Pareja (estados de sync por scope, banner y avisos de conflicto) es futuro (HU-76+) y
  **no es AC de esta HU** — la cola y el `last_synced_at` son la base que reutilizará.

**Split de implementación (aprobado por el autor dic 29 2026):** 4 cortes en orden, cada
uno verde y commiteable por separado (el autor commitea; la IA entrega el comando listo por
corte con la convención `ADD/UPDATE/DELETE/CREATE + objetivo`). El detalle completo está en
`planhu108parte3.md`, `planhu108parte4.md` y `historiahu108.md` (standalone, sin tocar este
archivo a mitad de fase; la actualización de estado de esta entrada ocurre solo en el
cierre):

1. **Corte 1 · Auth (`packages/auth`)** — accessor `obtenerToken(): Promise<string | null>`
   en el servicio de auth: el `access_token` de la sesión activa para el header
   `Authorization: Bearer <JWT>` del adapter cliente; sin sesión activa devuelve `null` y el
   backend opera como `user_id = null` (modo anónimo, el caso normal de una sola persona).
   Prerequisito del camino con identidad. *Estado: cerrado — aplicado y commiteado en
   `925dd93` (junto al corte 2); su verificación quedó desbloqueada con el corte 2 y verde
   en el gate completo del cierre.*
2. **Corte 2 · Adapter cliente (`packages/storage/adapters/backend/`)** — workspace
   `@saldo-disponible/storage-adapter-backend` con el adapter `OnlineAdapter` sobre HTTP con
   `fetch` nativo de Expo Go (**cero deps nuevas**) contra el API del backend Rust: mapeo 1:1
   de las rutas del contrato (`/ultimo-cambio`, `/registros` GET con/sin `desde` y POST,
   `PUT|DELETE /registros/<id>` y las 5 familias), fábrica `crearBackendAdapter` con firma de
   registry (`urlBase` + `proveedorMetadatos` + `obtenerToken` opcionales), transporte falso
   inyectable para los tests unitarios y errores HTTP mapeados a mensajes de apoyo (verbatim
   solo para `/entero/` y `/check constraint/i`). Sync de **todo el contrato** (registros +
   cuentas + tarjetas + ingresos recurrentes + categorías + subcategorías).
3. **Corte 3 · Integration sobre HTTP real (`packages/integration-tests`)** —
   `test/backend-http.test.ts` con harness Docker espejo de `pg.test.ts` (contenedor
   Postgres propio + spawn del backend Rust con `SUPABASE_JWT_SECRET` de test para mintear
   HS256 por usuario) que corre `conformidadOnlineAdapter` sobre el camino HTTP del cliente
   (**AC3**) más condiciones dedicadas: round-trip exacto de dinero ₡/$ por moneda, pull con
   `desde`, push idempotente por registro, CRUD de las 5 familias y el caso `usuarioId = null`
   sin header. El runner rápido `pnpm -r test` queda intacto (el paquete no tiene script
   `test`).
4. **Corte 4 · Cableado de mobile + cierre** — `apps/mobile` lee el `storage.config.json`
   raíz vía Metro `watchFolders` y registra la fábrica online **solo si existe la sección**
   (sin ella, `resolverAdapters` resuelve solo `local` y el comportamiento de hoy queda
   intacto — **AC1**); `src/sync.ts` orquesta el flujo autor-stated al entrar a primer plano
   (generador de ingresos vencidos → **push de la cola** derivada de `obtenerCambiosDesde`
   contra el `last_synced_at` del cliente → **pull desde `last_synced_at`** → actualizar la
   marca; el manejo de sync vive en el adapter cliente, **no en el store** — **AC4**, sin tocar
   el schema SQLite ni el contrato); `.env.example` con solo el nombre
   `EXPO_PUBLIC_BACKEND_URL`; rename de `online.adapter` en el config raíz de `postgres` a
   `backend`; y el gate completo en el orden obligatorio con la verificación por mutación
   (a)/(b) con evidencia rojo/verde y restauración. El cierre de la HU (entrada de estado
   aquí, AC6 de HU-101, counts de suites en `AGENTS.md` y reporte con el skill `cierre-hu`)
   va con este corte.

Fuera de alcance del split (no son cortes): Modo Pareja (HU-76+, decisiones ya tomadas en
`AGENTS.md` y `Features.md` §11), fetch de rates de cambio, la web (cero cambios: ya habla
con el backend desde HU-107) y **cero cambios de código en `backend/`** (la HU solo lo
ejecuta con `cargo test` y lo consume por primera vez desde TS).

> **Cierre (dic 30 2026): las 5 AC cumplidas y el gate completo en verde.** Los cortes 1 y
> 2 commiteados en `925dd93`; los cortes 3 y 4 aplicados y verdes, pendientes del commit del
> autor (un commit por corte). Gate en el orden obligatorio: `pnpm -r build` ✓,
> `pnpm -r test` **168/168** (dominio 36, design-tokens 8, storage/registry 12, SQLite 35,
> postgres 28, adapter backend 11, auth 36, web 2), `pnpm check:secretos` ✓, `npx expo lint`
> ✓, `npx tsc --noEmit` ✓ en mobile, integration **61/61** (9 SQLite + 24 PG + 28
> backend-http) y `pnpm test:ui` **30/30** en 8 specs. Caveats del gate en esta máquina: la
> integration corre los 3 archivos en paralelo y bajo carga falla por carreras de
> port-publish de Docker — **entornamental, no una regresión**; la evidencia válida es la
> ejecución secuencial de los 3 archivos (61/61, exit 0). El `globalSetup` del E2E levanta el
> stack Supabase local (solo el spec de auth lo requiere). `cargo test` en `backend/`
> **56/56** en verde.
>
> **Verificación por mutación con evidencia rojo/verde y restauración:** (a) corte 3 — la
> mutación sobre el fix del pull (`desde: desdeTimestamp` del adapter cliente) deja rojo el
> test unitario 5 del adapter backend (`packages/storage/adapters/backend/test/backend.test.ts`),
> capturada y restaurada. (b) Desviación documentada del plan: la mutación sobre el mismo fix
> **no** la detecta la integration porque sus pulls usan `desde: 0` en todas las condiciones;
> el detector real es el test unitario del adapter. La mutación se ejecutó sobre el detector
> real y se restauró (la integration re-verificada verde tras la restauración).
>
> **Qué se entregó por corte:** corte 1 — `obtenerToken()` del servicio de auth (el
> `access_token` de la sesión para el header `Authorization: Bearer`; sin sesión `null` y el
> backend opera como `user_id = null`). Corte 2 — `@saldo-disponible/storage-adapter-backend`:
> adapter `OnlineAdapter` sobre `fetch` nativo de Expo Go (cero deps de runtime nuevas en
> mobile), mapeo 1:1 de las rutas del contrato, fábrica `crearBackendAdapter` con firma de
> registry, transporte falso inyectable y errores HTTP mapeados a texto de apoyo (verbatim
> solo con `/entero/` y `/check constraint/i`). Corte 3 — `test/backend-http.test.ts`: las 20
> condiciones de conformidad del contrato del lado TS **corridas literalmente contra el
> backend real** en Docker + las 8 del camino HTTP (AC3). Corte 4 — cableado de mobile:
> `storage.config.json` raíz con `online.adapter: "backend"` (renombrado de `postgres`),
> Metro `watchFolders` con la raíz del monorepo, guard de AC1 (sin `EXPO_PUBLIC_BACKEND_URL`
> el config se valida **sin** la sección `online` y la app queda 100% offline sin crashear),
> `src/sync.ts` con el ciclo generador de ingresos vencidos → push de la cola → pull desde
> `last_synced_at` → marca solo tras ciclo exitoso (trigger en AppState `active`,
> fire-and-forget; fallos con `Alert.alert` de texto de apoyo por familia y reintento en el
> siguiente primer plano), `last_synced_at` por libro con la clave `sd:lastSyncedAt:<libroId>`
> respaldada por el polyfill `expo-sqlite/localStorage/install`, y cero cambios de esquema
> del store SQLite (sin migración v6): el manejo de sync vive en el adapter cliente y
> `sync.ts`, **no en el store** (AC4).
>
> **Reglas ⚠️ preservadas:** el dinero sigue entero en minor units por moneda ₡/$ en todo el
> camino (round-trip de montos mayores a 2³¹ verificado por la integration del corte 3); el
> aviso de conflicto de datos conjuntos de `Features.md` §11.6 (Modo Pareja) **no se
> implementa** — es futuro (HU-76+) con las decisiones ya tomadas en `AGENTS.md`; el LWW por
> registro del contrato se mantiene tal cual y la cola de cambios es la base que reutilizará
> el Modo Pareja. El fetch de rates de cambio y la web quedan fuera de alcance (cero cambios).
>
> **Pendiente del autor:** el smoke manual del camino online en dispositivo real con el
> backend (procedimiento completo en `apps/mobile/README.md`: DB `sd-backend-dev` en puerto
> 5434, `POSTGRES_URL` del `backend/.env`, `EXPO_PUBLIC_BACKEND_URL` a la IP de la LAN,
> reiniciar el dev server tras editar el `.env`, y el smoke negativo sin URL = no-op offline).

*Traza: cierra la AC6 de HU-101 (entregada); `AGENTS.md` "Arquitectura de almacenamiento"
(mobile híbrido offline-first, push/pull cuando hay conexión), "OnlineAdapter: multi-DB +
auth" y "Dinero" (enteros por moneda). Documentación al día en la misma edición:
`apps/mobile/README.md`, `README.md` raíz, `packages/storage/README.md`,
`packages/integration-tests/README.md`, `backend/README.md` y esta entrada.*

---

### HU-109 · Seam de adapter de DB en el backend Rust + selección por config propio (M · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el backend Rust consuma la DB vía un seam de
adapter de DB con el motor seleccionado por su propio config, **para** que cambiar de DB
sea solo cambiar el config y el código del backend quede idéntico entre motores (el
adapter es dueño de las rarezas de cada motor).

Depende de HU-105 y **precede a HU-106, HU-107 y HU-108** (pedido del autor dic 27 2026:
el seam entra al frente de la cadena de sustitución del relay).

**Criterios de aceptación**
- [x] Seam de adapter de DB en Rust (trait sobre el motor: persistencia por familia con su
  driver, SQL y esquema por motor): el servidor (arranque de `main.rs`, dispatcher
  `api.rs`, superficie HTTP y errores) **no cambia al cambiar de motor** — el código del
  servidor es idéntico entre motores y solo difiere el adapter.
- [x] Selección por **config propio del backend** (`backend/backend.config.json`, espejo
  del patrón de `storage.config.json` y de la regla HU-05: solo `adapter` + `opciones`,
  sin secretos): el backend **no lee** el config raíz (mantiene la decisión D12 de HU-105).
  Las credenciales del motor (`POSTGRES_URL`) siguen en el `.env` (regla de "Secretos y
  configuración sensible").
- [x] El adapter es dueño de las rarezas del motor: SQL/dialecto, tipo de dinero por motor
  (`BIGINT` en Postgres, `Long`/int64 en Mongo), driver y esquema por motor.
- [x] El adapter `postgres` actual se extrae al seam **sin cambiar la superficie HTTP ni
  los mensajes**: las 20 condiciones de conformidad portadas + tests unitarios del lib
  siguen en verde con `cargo test`, y el round-trip exacto de dinero se verifica por
  mutación.
- [x] `backend/README.md` actualizado en la misma edición y docs coherentes (AGENTS.md y
  la nota de esta sección del backlog).

*Traza: pedido del autor (dic 27 2026) tras la entrega de HU-105 — el backend estaba
hardcodeado a Postgres sin seam (`main.rs` con `PgPoolOptions` directo,
`almacenamiento.rs` con el SQL de Postgres embebido, config solo env). La regla espeja
el patrón del lado TS (`registry.ts` + `storage.config.json`, HU-05): el motor se
selecciona por config y el código del servidor es idéntico entre motores. AGENTS.md
"Arquitectura de almacenamiento" y "OnlineAdapter: multi-DB + auth". La selección de
motor es ortogonal a la cadena HU-106 a HU-108: ninguna toca el adapter de DB ni cambia
el código del backend.*

> Estado (dic 28 2026): **entregada** — todo el SQL de Postgres se extrajo de
> `main.rs`/`almacenamiento.rs` al adapter `backend/src/adapters/postgres.rs` (factory
> `crear_almacenamiento_postgres`: lee `POSTGRES_URL`, conecta, aplica el esquema v1 y
> registra la versión; los mensajes de ayuda del `.env` viven ahí). El servidor habla con
> el motor vía el trait `Almacenamiento` (`src/almacenamiento.rs`, las 21 firmas del
> contrato `OnlineAdapter` con `async-trait` + la validación de entero seguro del lado
> del servidor, que se mantiene como módulo del trait y no del adapter) y recibe
> `Arc<dyn Almacenamiento>`: `main.rs`, `api.rs`, `errores.rs` y `modelos.rs` no conocen
> ningún motor (verificado por grep: cero `sqlx::postgres`, cero `POSTGRES_URL` y cero
> SQL concreto en los fuentes del servidor). La selección es por **config propio del
> backend** (`backend/backend.config.json`, commiteable con `{"adapter": "postgres"}`,
> espejo plano de la validación del registry TS: solo `adapter` + `opciones`, sin
> secretos; el backend no lee el config raíz — mantiene la decisión D12 de HU-105). El
> `resolver` de `src/registro.rs` es el punto de extensión: agregar un motor nuevo es
> agregar su archivo en `src/adapters/`, su nombre a la lista registrada y su factory al
> match — nada más. Config ausente o inválido → mensaje de ayuda y `exit(1)` (sin verde
> silencioso). La ruta del config es relativa al CWD (espejo de `dotenvy::dotenv()`: se
> corre desde `backend/`, documentado en el README). Tests: `cargo test` = **37/37**
> (17 unitarios del lib: 3 del esquema del adapter, 2 del entero seguro, 3 de los
> modelos y 9 del config/resolver; más las 20 condiciones de conformidad, sin cambiar
> los mensajes). Verificación por mutación con evidencia rojo/verde y restauración:
> corromper el bind del monto en el push del adapter deja rojas las condiciones de
> round-trip de dinero de la conformidad; desactivar el rechazo de claves extra en la
> validación del config deja rojos sus tests. **Cero cambios TS:** los counts de las
> suites quedan intactos (155 rápidos, 33 integration, 30 UI) y el relay queda operando
> como el camino online actual hasta HU-107. Los adapters mongo/mssql son trabajo futuro
> con pedido explícito (entrarían como adapters en `src/adapters/` con el mismo patrón).
> La sustitución del relay se cierra con HU-106 (auth), HU-107 (corte de la web y
> jubilación del relay) y HU-108 (opción online de mobile); la selección de motor es
> ortogonal a esa cadena.

---

## Enablers de verificación y medición 🆕 · Sprint 3 (máxima prioridad)

> Pedido del autor (dic 30 2026) tras medir la cobertura de unit tests por paquete:
> cuatro enablers que se ejecutan **primero** en el Sprint 3 y no cambian comportamiento
> del producto (solo deps de dev, config de test y tests nuevos). Se numeran al final del
> backlog sin renumerar el existente (mismo patrón que HU-88/HU-89 y la cadena
> HU-105→HU-109). La HU-112 original se partió en dos por INVEST (una por paquete):
> **HU-112** (adapter de auth Supabase) y **HU-113** (adapter cliente HTTP del backend).
>
> Medición realizada (dic 30 2026): los runners TS ya exponen cobertura con el flag
> nativo de Node (`node --test --experimental-test-coverage`); los puntos débiles
> medidos son `packages/auth/src/adaptador-supabase.ts` (**55.97%**),
> `packages/storage/adapters/backend/src/backend.ts` (**82.18%**), la web sin medición
> configurada (`@vitest/coverage-v8` falta; el único spec unitario es `app.spec.ts` con
> 2 tests) y el backend Rust sin medición (`cargo-llvm-cov` no instalado; `cargo test`
> = 56/56 en verde pero sin cobertura reportada). Los umbrales iniciales de las cuatro
> se fijan con la cobertura medida y solo se suben cuando suban los tests (nunca al
> revés).

### HU-110 · Medición de cobertura de unit tests en la web (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que la web tenga cobertura de unit tests
configurable con umbral que falle el gate **para** que el hueco de sus unit tests (hoy
solo `app.spec.ts`, 2 tests y sin medición) sea visible y medido en cada commit en vez
de invisible.

El hueco está medido (dic 30 2026): `apps/web` tiene `vitest` 5.1.2 en devDeps pero no
el provider de coverage, así que `ng test --coverage` falla y la cobertura no se reporta.

**Criterios de aceptación**
- [x] `@vitest/coverage-v8` **5.1.2** (versión exacta, sin `^` ni rangos — misma serie que el `vitest` 5.1.2 ya instalado en `apps/web`; convención de versiones exactas del monorepo) agregada como devDep de `apps/web`.
- [x] Comando de coverage configurado para la web con **umbral mínimo por archivo** sobre los fuentes de `src/app/`; el umbral inicial se fija con la cobertura actual medida y solo se sube cuando suban los tests (nunca al revés). *Acotado por decisión del autor (D2 del plan) a los 3 archivos con tests en un `coverageInclude` explícito que crece cuando se escriban tests; el schema del builder no admite override por archivo (un solo objeto `coverageThresholds` con `perFile: true` y un valor por métrica), así que el valor es un piso uniforme para los 3.*
- [x] El comando de coverage **falla (exit ≠ 0)** si algún archivo de `src/app/` queda por debajo del umbral (verificado por mutación: romper un test deja rojo el gate). *La mutación usada es más fuerte que el ejemplo del plan (quitar el test del saludo): con el piso 12 ese ejemplo NO queda rojo porque los dos tests instancian `App` y `app.ts` se queda ≥ 12%; se reemplazó `app.spec.ts` por un placeholder trivial y los 3 archivos quedaron en 0% < 12 → exit 1 con errores por archivo; restaurado → exit 0.*
- [x] Cero lógica de negocio nueva y cero cambios de comportamiento del producto: solo deps de dev y config de test. El runner rápido `pnpm -r test` queda intacto (sus 168 tests no cambian; la coverage corre con su comando propio).
- [x] `apps/web/README.md` documenta el comando de coverage y el umbral vigente.

*Traza: medición de cobertura del 30 dic 2026 (pedido del autor); HU-88 y HU-104 (el patrón de pruebas de la web y su regla de cero lógica de negocio en los specs); convención de versiones exactas del monorepo.*

> Estado (dic 30 2026): **entregada** — dep `@vitest/coverage-v8@5.1.2` exacta en
> `apps/web` (devDep, mismo importador y lockfile con solo la dep y sus transitivas) y
> bloque `configurations.coverage` del target `test` de `angular.json` con el include
> explícito de los 3 archivos con tests (`app.ts`, `servicio-auth.ts`, `servicio-datos.ts`),
> `coverageReporters: ["text"]` y `coverageThresholds: { perFile: true, lines: 12 }`.
> Comando `pnpm test:coverage` (raíz, alias de `pnpm --filter web test:coverage`; en la
> carpeta `ng test --configuration=coverage`), patrón del alias `test:ui`. Medición
> autoritativa con la config definitiva (estable entre dos corridas): `app.ts` 50% líneas,
> `servicio-auth.ts` 100%, `servicio-datos.ts` 12.42% — el piso del ratchet es el mínimo
> redondeado hacia abajo (12; absorbe ruido del provider). El ~21% provisional era del
> include por glob y queda descartado (D6). Gate del umbral verificado por mutación con
> evidencia rojo/verde y restauración: spec placeholder (ningún fuente ejercitado) → los
> 3 archivos en 0% < 12 → exit 1 con `ERROR: Coverage for lines (0%) does not meet global
> threshold (12%)` por archivo; `ng test` normal queda sin coverage (AC4). Gates completos
> en verde: `pnpm -r build`, `pnpm -r test` (**168** sin cambios), `pnpm check:secretos`,
> `npx expo lint`, `npx tsc --noEmit` en mobile, integration **61/61** (evidencia
> secuencial válida; el contenedor residual `sd-backend-dev` ocupaba el puerto 5434 del
> test `backend-http` y se paró/restartó para la corrida) y E2E web **30/30** en 8 specs.
> No entra a ningún gate hasta HU-89. Los 6 archivos restantes de `src/app/` (en 0%)
> entran al include cuando se escriban sus tests y el piso se alza entonces (ratchet).

### HU-111 · Medición de cobertura de unit tests del backend Rust (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el backend Rust tenga cobertura de unit tests
configurable con umbral que falle el gate **para** que el hueco de sus unit tests (hoy
`cargo test` = 56/56 en verde pero sin cobertura reportada) sea visible y medido en cada
commit en vez de invisible.

El hueco está medido (dic 30 2026): la herramienta de coverage del toolchain Rust no está
instalada en la máquina del autor y el crate no la configura; los 56 tests existen pero
ningún comando reporta qué porcentaje cubren.

**Criterios de aceptación**
- [x] Herramienta de coverage del backend instalada y documentada (`cargo-llvm-cov` con su prerequisite `rustup component add llvm-tools`, o el equivalente que prefiera el autor al implementar): prerequisito de máquina, **no** dep del crate. *Instalada la 0.9.4 (≥ 0.8.6 por el flag nativo `--fail-under-file-lines`); cero cambios en `Cargo.toml` y cero deps del crate.*
- [x] Comando de coverage del backend configurado con **umbral mínimo por módulo** sobre los fuentes de `backend/src/`; el umbral inicial se fija con la cobertura actual medida y solo se sube cuando suban los tests (nunca al revés). *Mecanismo: flag nativo `--fail-under-file-lines 62` — un solo piso ratchet, sin script extra (decisión del plan); piso = mínimo medido entre los módulos del lib redondeado hacia abajo (`errores.rs` 62.50%, medido dic 30 2026 con los 56 tests y la DB encendida); `main.rs` excluido del gate por decisión del autor (`--ignore-filename-regex 'main\.rs'`; el flag no es inocuo: `main.rs` sí aparece en el reporte en 0% — el pegamento de arranque no lo ejercitan los tests).*
- [x] El comando de coverage **falla (exit ≠ 0)** si algún módulo de `backend/src/` queda por debajo del umbral (verificado por mutación: romper un test deja rojo el gate). *Mutación: `#[ignore]` sobre `condicion_14` (el único test que ejerce el camino 500 de sqlx, el módulo del piso) → `errores.rs` 43.75% < 62 → exit 1; restaurado → exit 0. `--fail-under-file-lines` no emite mensaje explícito (a diferencia de vitest): la señal es el exit code y la tabla del reporte; documentado en el README.*
- [x] Cero cambios de código del servidor y cero cambios de comportamiento del producto: solo toolchain de medición y config del crate. El gate del backend (`cargo build`/`cargo test` en la carpeta, fuera de los gates de `pnpm -r`) se extiende con el comando de coverage documentado; los 56 tests de `cargo test` siguen en verde sin cambiar los mensajes. *Cero cambios en `backend/src/` y `Cargo.toml`; `cargo build` exit 0 y `cargo test` 56/56 (27 lib + 20 conformidad + 9 auth) con los mensajes intactos; cero cambios TS (los gates del monorepo quedan intactos por construcción).*
- [x] `backend/README.md` documenta el comando de coverage, su prerequisite y el umbral vigente. *Sección "Comandos" (comando, prerequisite de máquina, piso 62 con su medición, regla del ratchet, evidencia de mutación y cobertura por módulo) y orden del gate extendido en la intro: build → test → coverage.*

*Traza: medición de cobertura del 30 dic 2026 (pedido del autor); cadena HU-105→HU-109 (el backend y su seam, ya entregados dic 28 2026); convención de README por carpeta y cero comentarios en el código.*

> Estado (dic 30 2026): **entregada** — toolchain instalado como prerequisito de
> máquina (`rustup component add llvm-tools` + `cargo install cargo-llvm-cov`,
> versión 0.9.4 ≥ 0.8.6 que trae el flag nativo `--fail-under-file-lines`); cero
> dep del crate y cero cambios en `Cargo.toml`/`src/`. Gate de coverage:
> `cargo llvm-cov --fail-under-file-lines 62 --ignore-filename-regex 'main\.rs'`
> en `backend/`, con los 56 tests y la DB de desarrollo encendida (sin DB falla
> con el mensaje de ayuda del `.env`, sin verde silencioso). Medición
> autoritativa (dic 2026): `errores.rs` 62.50% (marca el piso), `almacenamiento.rs`
> 100%, `lib.rs` 100%, `identidad.rs` 97.30%, `adapters/postgres.rs` 94.64%,
> `modelos.rs` 94.69%, `registro.rs` 89.83%, `api.rs` 75.90% y TOTAL 88.80% con
> `main.rs` excluido del reporte (0% en la medición sin el flag: el flag de
> exclusión no es inocuo sino necesario; decisión del autor — el pegamento de
> arranque no lo ejercitan los tests). El piso del ratchet es **62** (mínimo
> redondeado hacia abajo) y solo se sube cuando suban los tests, nunca al revés.
> Gate del umbral verificado por mutación con evidencia rojo/verde y restauración:
> `#[ignore]` sobre `condicion_14` (el único test que ejerce el camino 500 de
> sqlx) → `errores.rs` 43.75% < 62 → exit 1; restaurado → exit 0 (el flag no
> emite mensaje explícito: la señal es el exit code y la tabla del reporte). AC4:
> `cargo build` exit 0 y `cargo test` **56/56** (27 lib + 20 conformidad + 9 auth)
> sin cambios de mensajes; cero cambios TS y cero cambios de comportamiento del
> producto. Documentado en `backend/README.md` (comando, prerequisite, umbral,
> ratchet y orden del gate extendido: build → test → coverage). No entra a ningún
> gate automático hasta HU-89: es un comando que el autor corre en la carpeta como
> parte del gate propio del backend (fuera de los gates de `pnpm -r`), espejo de
> cómo HU-110 dejó la coverage de la web sin entrar a ningún gate.

### HU-112 · Cobertura de unit tests del adapter de auth Supabase (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el adapter de auth Supabase (`packages/auth`)
suba su cobertura de unit tests hasta un umbral mínimo y verificable **para** que el
hueco de sus unit tests (actualmente **55.97%** en `adaptador-supabase.ts`) se cierre y
el auth quede cubierto de punta a punta en cada commit en vez de parcialmente.

El hueco está medido (dic 30 2026): los 36 tests del paquete auth están en verde pero
dejan sin cobertura los métodos del adapter que envuelven al cliente de Supabase. Esta
HU es la mitad auth del split de la HU-112 original por INVEST (la otra mitad es HU-113,
el adapter cliente del backend).

**Criterios de aceptación**
- [x] Tests nuevos para los huecos de `packages/auth/src/adaptador-supabase.ts`: los métodos sin cobertura actual (registrar, iniciarSesion, cerrarSesion, obtenerSesionActual, obtenerToken, observarCambios, el refresco de tokens y el error de credenciales faltantes del `.env`). Cada test usa el **cliente falso inyectable** ya existente (cero deps de test nuevas; runner nativo de Node sobre `.ts`). *23 condiciones nuevas en `test/adaptador-supabase.test.ts`. Sustitución documentada del «cliente falso inyectable»: el seam `crearCliente` de `OpcionesAuth` se consume en `servicio.ts` **antes** de llegar al adapter, así que inyectar un cliente falso prueba el servicio y omite por completo `crearClienteSupabase`; como la HU prohíbe tocar el adapter para darle un seam, el fake vive a nivel del módulo con `mock.module('@supabase/supabase-js')` (node:test; cero deps de test nuevas; runner nativo sobre `.ts`) y el adapter construye contra él.*
- [x] Los tests cubren los ramos de error mapeados del adapter (errores de Supabase → `MensajeApoyo` sin exponer detalles internos, incluido el estado de proyecto en pausa del free tier) y los ramos de éxito. *Ramos del adapter en esa cadena: error del proveedor → `descripcionDe` (mensaje + estado, sin detalles internos) en `registrar`/`iniciarSesion`, lanzamiento no-`Error` → `String(error)` (la línea 19 era el hueco), el mapeo HU-94 del login sin sesión (error, no confirmación), fallos de `obtenerSesionActual`/`obtenerToken` → `null`, el catch silencioso de `cerrarSesion` y el rechazo del refresco tragado; más los ramos de éxito de los seis métodos y las dos variantes de opciones de `createClient`. La traducción a `MensajeApoyo` (incluido 503 → proyecto en pausa del free tier) vive en `servicio.ts`/`errores.ts` y ya estaba cubierta por `test/servicio.test.ts` y `test/errores.test.ts` (sin cambios).*
- [x] Umbral de cobertura mínimo del paquete auth fijado con la cobertura actual (55.97%) y solo subible cuando suban los tests (nunca al revés); el runner de tests del paquete lo reporta con el flag nativo de Node sobre `.ts`. *El piso se fija con la cobertura medida **tras** los tests nuevos, redondeada hacia abajo (regla del plan): 100 — el archivo nuevo cierra el hueco completo y `adaptador-supabase.ts` queda al 100.00% en líneas (ramas y funciones también; el prototipo del plan había medido 93.98% con menos casos). El 55.97% era la medición previa y queda como referencia del hueco, no como piso. Mecanismo: flags nativos de Node dentro del script `test` del paquete (`--experimental-test-module-mocks --experimental-test-coverage --test-coverage-include='src/adaptador-supabase.ts' --test-coverage-lines=100`): el umbral se enforcea en cada corrida de los tests del paquete, así que corre dentro de `pnpm -r test` (paso 2 del orden obligatorio) y si la cobertura del adapter baja del piso ese paso falla y el gate no pasa — distinto de HU-110/HU-111, cuyos comandos de coverage viven fuera del runner rápido y esperan a HU-89. El reporte se acota al hueco y la métrica es solo líneas (mismo alcance que la medición del backlog y el precedente HU-111); ramas y funciones se agregan al umbral después si se quiere subir el ratchet. Caveat documentado en el README: `--experimental-test-module-mocks` es experimental en Node 24.18.0 (verificado funcional); si una versión futura lo retira el runner falla ruidoso, nunca verde silencioso.*
- [x] Cero cambios de código del adapter y cero cambios de comportamiento del producto: solo tests. Los 36 tests del paquete auth siguen en verde. *Cero cambios en `src/` y cero deps nuevas (verificado por diff: el único archivo de código nuevo es el test; el resto es el script `test`, el README y el backlog). Los 36 tests previos quedan intactos y en verde — el paquete ahora corre **59** (36 + 23) sin rojo, y el total de `pnpm -r test` sube de 168 a 191.*
- [x] `packages/auth/README.md` documenta el umbral vigente. *Sección «Cobertura de unit tests (HU-112)»: comando, alcance por archivo y métrica, piso 100 con su medición y regla del ratchet, sustitución del seam por `mock.module` y su caveat experimental, y evidencia de mutación. La sección Verificación queda actualizada a las 59 condiciones vigentes (decía 34 y ya estaba desactualizada frente al baseline de 36 tests del paquete).*

*Traza: medición de cobertura del 30 dic 2026 (pedido del autor); HU-07 y HU-08 (la cadena de auth, ya entregada) y HU-94 (el fix del mapeo de respuesta del login, ya aplicado y cubierto); HU-06 (el runner nativo de Node sobre `.ts`).*

> Estado (dic 31 2026): **entregada** — `packages/auth/test/adaptador-supabase.test.ts`
> con **23 condiciones nuevas** (paquete auth de 36 → **59**; total de `pnpm -r test`
> de 168 → **191** en verde). Cubre los huecos medidos del adapter: los seis métodos
> (registrar, iniciarSesion, cerrarSesion, obtenerSesionActual, obtenerToken y
> observarCambios con su refresco automático), las dos variantes de opciones de
> `createClient`, el throw de credenciales faltantes y el lanzamiento no-`Error` de la
> línea 19 (`String(error)`, el único hueco que ni el servicio ni el mapeo puro ejercitan).
> Sustitución documentada del «cliente falso inyectable» del AC1: el seam `crearCliente`
> se consume en `servicio.ts` antes de llegar al adapter, así que inyectar un falso
> prueba el servicio y omite `crearClienteSupabase` por completo; como la HU prohíbe
> tocar el adapter para darle un seam, el fake vive a nivel de módulo con
> `mock.module('@supabase/supabase-js')` de node:test y cero deps de test nuevas.
> Umbral de coverage: flags nativos de Node en el script `test` del paquete
> (`--experimental-test-coverage --test-coverage-include='src/adaptador-supabase.ts'
> --test-coverage-lines=100`), scope al archivo del hueco y métrica solo líneas (mismo
> alcance que la medición del backlog y el precedente HU-111). El piso es **100** porque
> la cobertura medida tras los tests nuevos es 100.00% en líneas (ramas y funciones
> también) y el ratchet se fija con la medición redondeada hacia abajo; el 55.97% era
> la medición previa y queda como referencia del hueco, no como piso. El umbral se
> enforcea en cada corrida de los tests del paquete y por eso corre dentro del paso 2
> de `pnpm -r test`. Gate del umbral verificado por mutación con evidencia rojo/verde
> y restauración: (a) el archivo nuevo fuera → `Error: 55.97% line coverage does not
> meet threshold of 100%.` → exit 1 (la mutación «piso artificialmente alto sobre la
> cobertura real» del plan es infeasible con medición al 100 — no existe piso válido de
> Node mayor que 100 — y se adapta con el precedente HU-110: quitar los tests deja la
> cobertura real por debajo del piso); (b) quitar el test del lanzamiento no-`Error` →
> `Error: 97.76% line coverage does not meet threshold of 100%.` (líneas 19 y 75-76, el
> catch de `iniciarSesion`, sin cobertura) → exit 1; ambos restaurados → exit 0 y 59/59.
> Caveat documentado en el README: `--experimental-test-module-mocks` es experimental en
> Node 24.18.0 (verificado funcional); si una versión futura lo retira el runner falla
> ruidoso, nunca verde silencioso. AC4: cero cambios en `src/` y cero deps nuevas — el
> único archivo de código nuevo es el test; los 36 tests previos quedan intactos y en
> verde. Documentado en `packages/auth/README.md` (sección «Cobertura de unit tests
> (HU-112)» y la sección Verificación actualizada a las 59 condiciones vigentes).

### HU-113 · Cobertura de unit tests del adapter cliente HTTP del backend (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el adapter cliente del backend
(`packages/storage/adapters/backend`) suba su cobertura de unit tests hasta un umbral
mínimo y verificable **para** que el hueco de sus unit tests (actualmente **82.18%** en
`backend.ts`) se cierre y el camino online de mobile quede cubierto de punta a punta en
cada commit en vez de parcialmente.

El hueco está medido (dic 30 2026): los 11 tests del paquete adapter están en verde pero
dejan sin cobertura los ramos de error del transporte real de requests y los métodos sin
cobertura del adapter. Esta HU es la mitad backend del split de la HU-112 original por
INVEST (la otra mitad es HU-112, el adapter de auth Supabase).

**Criterios de aceptación**
- [x] Tests nuevos para los huecos de `packages/storage/adapters/backend/src/backend.ts`: los ramos de error del transporte de requests HTTP que hoy no se ejercitan con el **seam de transporte inyectable** ya existente (cero deps de test nuevas; runner nativo de Node sobre `.ts`) y los ramos de éxito de los métodos sin cobertura actual. *15 condiciones nuevas en dos archivos nuevos: `test/backend-lecturas.test.ts` (4, sobre el seam falso `crearTransporteFalso`: rutas y queries de recurrente/categorías/subcategorías, mapeo de campos y ramos de error) y `test/backend-transporte.test.ts` (11, sobre el transporte real interceptado con `mock.method(globalThis, 'fetch', …)` — API estable de node:test, sin flags experimentales — y un adapter construido sin `transport`): URL y query codificado, query vacío sin `?`, Content-Type, `body: undefined` en GET/DELETE, header Authorization presente/ausente, parseo de JSON, 204 sin cuerpo, cuerpo no-objeto/vacío, verbatim sobre el transporte real, fetch que rechaza, push/pull con `desde`, push de lote vacío y `ultimoCambioEn`. Sustitución documentada de la literalidad del AC1: el seam inyectable por definición no puede ejercitar `transporteDeFetch`/`cadenaDeQuery` (el seam lo sustituye), así que esas líneas — el hueco medido las incluye (236-241 y 243-273) — se cubren con el mock de `fetch`; documentado en el README del adapter.*
- [x] Los tests cubren el mapeo de errores HTTP del adapter a texto de apoyo (verbatim solo con `/entero/` y `/check constraint/i`) y los ramos de éxito del push/pull del ciclo de sync de HU-108. *Verbatim solo para los dos patrones del adapter (test 21 sobre el transporte real: mensaje de entero seguro y violation de check constraint → verbatim; el resto de los 400 → texto de apoyo); los demás errores HTTP → textos de apoyo de familia (`textoGuardar`/`textoEliminar`, etc.) y cualquier fallo del transporte (incluido un fetch que rechaza) → `TEXTO_SIN_CONEXION`, no el texto de familia (tests de error del seam y test 22). Ramos de éxito del ciclo de sync de HU-108: push del lote mapeado con traducción del resultado del servidor y pull enviando `desde` (tests 23-24), push de lote vacío → `[]` sin enviar ninguna solicitud (test 25) y `ultimoCambioEn` numérico/null sobre el transporte real (test 26).*
- [x] Umbral de cobertura mínimo del paquete fijado con la cobertura actual (82.18%) y solo subible cuando suban los tests (nunca al revés); el runner de tests del paquete lo reporta con el flag nativo de Node sobre `.ts`. *El piso se fija con la cobertura medida **tras** los tests nuevos, redondeada hacia abajo (regla del plan): **100** — `src/backend.ts` queda al 100.00% en líneas tras los 15 tests (ramas 92.17%, funciones 100%) y el ratchet se fija con esa medición. El 82.18% era la medición previa y queda como referencia del hueco, no como piso (sustituye la lectura literal del AC3, que dejaría ~18 puntos de headroom sobre el ~100% real y no lockearía el cierre del hueco — decisión 4 del plan). Mecanismo: flags nativos de Node dentro del script `test` del paquete (`--experimental-test-coverage --test-coverage-include='src/backend.ts' --test-coverage-lines=100`): el umbral se enforcea en cada corrida de los tests del paquete, así que corre dentro de `pnpm -r test` (paso 2 del orden obligatorio) y si la cobertura baja del piso ese paso falla y el gate no pasa. Distinto de HU-112 el script **no** lleva `--experimental-test-module-mocks`: `mock.method` es API estable y no requiere flag. El reporte se acota al archivo del hueco y la métrica es solo líneas (mismo alcance que la medición del backlog y el precedente HU-112); ramas y funciones se agregan al umbral después si se quiere subir el ratchet. Como el piso es 100, toda línea nueva de `backend.ts` exige su test para que el runner quede verde.*
- [x] Cero cambios de código del adapter y cero cambios de comportamiento del producto: solo tests. Los 11 tests del paquete adapter siguen en verde. *Cero cambios en `src/` (`backend.ts`, `seam.ts`, `fake-transport.ts` e `index.ts` intactos — verificado por diff) y cero deps nuevas (runtime y test): los únicos archivos nuevos son los dos tests; el resto es el script `test`, el README y el backlog. Los 11 tests previos de `backend.test.ts` quedan intactos y en verde — el paquete ahora corre **26** (11 + 15) sin rojo, y el total de `pnpm -r test` sube de 191 a **206** (el 191 ya incluye los 23 de HU-112 del autor).*
- [x] El README del adapter documenta el umbral vigente. *Sección «Cobertura de unit tests (HU-113)»: comando del runner con los flags, alcance por archivo y métrica, piso 100 con su medición y regla del ratchet, por qué `mock.method` y no solo el seam (la tensión con la literalidad del AC1) y evidencia de mutación. La sección «Comandos» queda actualizada a las 26 condiciones vigentes (decía 11).*

*Traza: medición de cobertura del 30 dic 2026 (pedido del autor); HU-108 (el adapter cliente y el ciclo de sync de mobile online opcional, entregada dic 30 2026) y la cadena HU-105→HU-109 (el backend al que habla el adapter); HU-06 (el runner nativo de Node sobre `.ts`).*

> Estado (dic 31 2026): **entregada** — `test/backend-lecturas.test.ts` (4 condiciones
> sobre el seam falso) y `test/backend-transporte.test.ts` (11 sobre el transporte real
> interceptado con `mock.method` de `globalThis.fetch`); el paquete pasa de 11 a **26** y el
> total de `pnpm -r test` de 191 a **206** en verde (el 191 ya incluye los 23 de HU-112 del
> autor). Cubre los huecos medidos: los ramos de error del transporte real de requests, el
> mapeo a texto de apoyo (verbatim solo con `/entero/` y `/check constraint/i`; el resto →
> textos de familia y el fallo de transporte → `TEXTO_SIN_CONEXION`) y los ramos de éxito del
> push/pull del ciclo de sync de HU-108 (lote vacío sin solicitud y `ultimoCambioEn`
> numérico/null incluidos). Sustitución documentada de la literalidad del AC1: el seam
> inyectable por definición no puede ejercitar `transporteDeFetch`/`cadenaDeQuery` — el seam
> lo sustituye — y el hueco medido incluye esas líneas, así que se cubren con el mock de
> `fetch` sobre un adapter construido sin `transport` (documentado en el README del adapter).
> Umbral de coverage: flags nativos de Node en el script `test` del paquete
> (`--experimental-test-coverage --test-coverage-include='src/backend.ts'
> --test-coverage-lines=100`), scope al archivo del hueco y métrica solo líneas (mismo
> alcance que la medición del backlog y el precedente HU-112); distinto de HU-112 el script
> no lleva `--experimental-test-module-mocks` (`mock.method` es API estable). El piso es
> **100** porque la cobertura medida tras los tests nuevos es 100.00% en líneas (ramas
> 92.17%, funciones 100%) y el ratchet se fija con la medición redondeada hacia abajo; el
> 82.18% era la medición previa y queda como referencia del hueco, no como piso. El umbral se
> enforcea en cada corrida de los tests del paquete y por eso corre dentro del paso 2 de
> `pnpm -r test`. Gate del umbral verificado por mutación con evidencia rojo/verde y
> restauración: la mutación «piso artificialmente alto sobre la cobertura real» del plan es
> infeasible con medición al 100 — Node v24.18.0 rechaza pisos mayores que 100 en el parseo
> (`--test-coverage-lines=101` → `RangeError ... must be >= 0 && <= 100`, exit 1) y entre el
> piso 100 y el 100.00% medido no hay headroom — y se adapta con el precedente HU-110/HU-112
> (mismo caveat que el backlog ya registró para HU-112): (a) el archivo nuevo
> `backend-transporte.test.ts` fuera → `Error: 91.31% line coverage does not meet threshold
> of 100%.` → exit 1; (b) quitar solo el test 20 (cuerpo no-objeto/vacío de `mensajeDelCuerpo`,
> líneas 26-28) → `Error: 99.11% line coverage does not meet threshold of 100%.` → exit 1;
> ambos restaurados → exit 0 con 26/26 y el reporte al 100%. AC4: cero cambios en `src/` y
> cero deps nuevas — el único archivo de código nuevo son los tests; los 11 tests previos
> quedan intactos y en verde. Documentado en
> `packages/storage/adapters/backend/README.md` (sección «Cobertura de unit tests (HU-113)»
> y la sección «Comandos» actualizada a las 26 condiciones vigentes).

### HU-114 · Estándares de unit tests de mobile (lógica pura) (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que los estándares de unit tests de mobile queden
definidos **ahora** (qué se testea, con qué runner y con qué umbral) **para** que la
cobertura de su lógica pura crezca sin acumular deuda técnica: cero deps de test nuevas,
cero unit tests de UI y umbrales que fallen el gate desde el día 1.

El hueco está medido (dic 31 2026, tras HU-89): la cobertura de unit tests de
`apps/mobile` es **0%** — el paquete no tiene script `test` y por eso `pnpm -r test` lo
salta. HU-89 agregó cobertura por E2E (un solo flow de Maestro sobre cuenta/gasto/gastos/
home) pero nada de auth, categorías, drill-down de comercio, ingresos, tarjetas ni sync.
Decisiones ya tomadas por el autor (dic 31 2026): la UI **no** se unit-testea (el camino
correcto es E2E — Maestro en mobile y Playwright en web); se extrae y testea solo la
lógica pura (`dinero.ts`, `fechas.ts`, `generador.ts` y el ciclo de `sync.ts` vía un seam
de HU-117); React Native Testing Library queda **rechazado** (rompe la convención del
monorepo de cero deps de test y runner nativo de Node sobre `.ts`, precedente HU-06).

**Criterios de aceptación**
- [ ] Estándares documentados en la sección «Convenciones del repo» de `AGENTS.md`: los
  unit tests de mobile cubren **solo lógica pura** (módulos sin imports de React Native y
  sin efectos de módulo); la UI se cubre por E2E (Maestro/Playwright) y nunca por unit
  tests; cero deps de test nuevas (runner nativo de Node sobre `.ts`, precedente HU-06 y
  las suites existentes del monorepo); umbrales por ratchet con el mecanismo de HU-112/
  HU-113 (flags nativos de Node dentro del script `test` del paquete, métrica solo líneas,
  piso fijado con la cobertura medida tras los tests nuevos y enforceado en el paso 2 de
  `pnpm -r test`); y el criterio de qué entra al umbral (los archivos del hueco, no el
  paquete entero).
- [ ] `apps/mobile/package.json` gana un script `test` que `pnpm -r test` detecta (hoy el
  paquete se salta por no tener script): el runner corre los archivos `test/*.test.ts`
  con el runner nativo de Node sobre `.ts` y los flags de coverage del ratchet.
- [ ] Cero cambios de comportamiento del producto y cero deps nuevas (runtime y test):
  esta HU solo documenta estándares y crea el script de test. El único cambio de código
  permitido en `src/` es el seam de `sync.ts` que autoriza HU-117 (nada en esta HU).
- [ ] `apps/mobile/README.md` documenta el comando de tests y el estándar vigente (qué se
  unit-testea, qué se cubre por E2E y el umbral del ratchet cuando llegue la primera HU
  de tests de mobile).
- [ ] Orden de ejecución: HU-114 va **primera**; HU-115, HU-116 y HU-117 pueden ejecutarse
  después en cualquier orden (ninguna depende de otra salvo el seam de HU-117, que es su
  propio alcance).

*Traza: medición de cobertura del 30 dic 2026 y análisis post-HU-89 del 31 dic 2026 (pedido del autor); HU-112 y HU-113 (mecanismo del ratchet: flags nativos en el script `test`, métrica solo líneas y piso medido tras los tests); HU-06 (runner nativo de Node sobre `.ts`, cero deps de test); HU-89 (E2E de mobile con Maestro cubre la UI y el flujo dorado).*

### HU-115 · Unit tests de dinero y fechas en mobile (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que `dinero.ts` y `fechas.ts` de mobile tengan
unit tests con umbral verificable **para** que el formateo y el parseo de montos multi-
moneda (₡ enteros y $ en centavos) y de fechas queden cubiertos en cada commit en vez de
solo por el flujo dorado de E2E.

Los huecos están medidos (dic 31 2026): ambos archivos son lógica pura sin imports de RN
y hoy tienen cobertura 0%. Son los candidatos más pequeños y sin ambigüedad para empezar
el estándar de HU-114 (después de que HU-114 agregue el script `test` del paquete).

**Criterios de aceptación**
- [ ] Tests de `formatearDinero` (`src/dinero.ts`): formato ₡ como entero con símbolo
  (`₡12345`), formato $ como dólares y centavos con cero a la izquierda
  (`$12.34`, `$0.05`, `$100.00`), montos negativos y cero en ambas monedas, y la moneda
  como parte del tipo (ningún caso mezcla monedas — misma regla ⚠️ que el dominio ya
  verifica en sus propios tests).
- [ ] Tests de `parsearMonto` (`src/dinero.ts`): texto vacío y solo espacios → `null`;
  separador de miles con comas (`1,234` → 1234); no numérico y no finito → `null`;
  negativo → `null`; CRC rechaza decimales (`12.5` → `null`, entero sí) y $ convierte a
  centavos enteros con redondeo (`12.345` → 1234 centavos) y rechaza lo que no es entero
  seguro tras la multiplicación.
- [ ] Tests de `formatearFecha` (`src/fechas.ts`): `dd/mm/yyyy` con cero a la izquierda
  en día y mes, año de 4 dígitos y que la lectura es UTC (mismo instante, distinto
  timezone del host → mismo string).
- [ ] Umbral de cobertura por ratchet sobre los dos archivos del hueco con el mecanismo de
  HU-112/HU-113: flags nativos de Node en el script `test` del paquete, métrica solo
  líneas y piso fijado con la cobertura medida tras estos tests (solo se sube, nunca baja).
- [ ] Cero cambios de código en `src/` y cero deps nuevas: solo tests y el script/flags ya
  creados por HU-114. Los tests del paquete corren en verde y el total de `pnpm -r test`
  sube desde 206 con las condiciones nuevas.

*Traza: medición de cobertura del 30 dic 2026 y análisis post-HU-89 del 31 dic 2026 (pedido del autor); HU-114 (estándares y script `test` de mobile); HU-02 (el tipo `Money` del dominio y sus reglas ⚠️ de no mezclar monedas); HU-112/HU-113 (mecanismo del ratchet).*

### HU-116 · Unit tests del generador de ingresos vencidos en mobile (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el generador de ingresos recurrentes vencidos
de mobile (`generador.ts`) tenga unit tests con umbral verificable **para** que la
idempotencia por período (la regla ⚠️ de generación determinista al abrir la app) quede
cubierta en cada commit en vez de solo por el flujo dorado de E2E.

El hueco está medido (dic 31 2026): `generador.ts` es lógica pura sobre el contrato
`LocalStore` (sin imports de RN) y hoy tiene cobertura 0%. Es testable con un store falso
en memoria sin tocar el producto (mismo patrón que las integration tests del monorepo).

**Criterios de aceptación**
- [ ] Tests de `serieADominio` (`src/generador.ts`): mapeo campo por campo del registro
  `IngresoRecurrente` del storage al tipo del dominio (id, cuentaId, monto como `Money`
  con su moneda, frecuencia, fechaInicio y actualizadoEn) y que el resultado queda
  congelado (`Object.freeze`).
- [ ] Tests de `generarIngresosVencidos` con un `LocalStore` falso en memoria: una serie
  recurrente semanal/quincenal/mensual genera las instancias vencidas hasta la fecha dada
  con los campos correctos (`tipoDeMovimiento: 'ingreso'`, moneda, monto entero, cuentaId
  y fechas del dominio); **idempotencia**: las instancias ya persistidas (mismo id) no se
  vuelven a guardar (segunda corrida → cero escrituras nuevas); serie sin vencimientos
  hasta la fecha → cero escrituras; múltiples series en el mismo libro se generan todas;
  y la fecha de hoy es inyectable (el parámetro `fechaHoy` existe para testear sin reloj).
- [ ] Umbral de cobertura por ratchet sobre `generador.ts` con el mecanismo de HU-112/
  HU-113: flags nativos de Node en el script `test` del paquete, métrica solo líneas y
  piso fijado con la cobertura medida tras estos tests (solo se sube, nunca baja).
- [ ] Cero cambios de código en `src/` y cero deps nuevas: solo tests. El store falso vive
  en el archivo de test (no se exporta del producto). Los tests del paquete corren en
  verde y el total de `pnpm -r test` sube desde 206 con las condiciones nuevas.

*Traza: medición de cobertura del 30 dic 2026 y análisis post-HU-89 del 31 dic 2026 (pedido del autor); HU-114 (estándares y script `test` de mobile); HU-108 (el generador corre al abrir la app y antes del push del ciclo de sync); la regla ⚠️ de Features.md de generación determinista e idempotente por período al abrir la app (sin scheduler en background).*

### HU-117 · Seam del ciclo de sync en mobile y sus unit tests (M · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el ciclo de sync de mobile
(`sync.ts`, HU-108) quede extraído a un módulo puro con seam inyectable y testeado **para**
que el orden del ciclo (generador → push → pull → marca solo tras éxito) y su manejo de
fallos queden cubiertos en cada commit sin necesidad de un backend real.

El hueco está medido (dic 31 2026): el cuerpo del ciclo de `cicloSincronizacion` está
atado a los módulos reales de la app (`storage.ts` con efectos de módulo y `Alert` de
React Native), así que hoy no es testeable sin un seam. La extracción es mínima y el
comportamiento del producto **no cambia**: `cicloSincronizacion` queda como wrapper delgado
que delega con las deps reales. Este es el único cambio de código de `src/` permitido en
la cadena de cobertura de mobile (lo autoriza el estándar de HU-114).

**Criterios de aceptación**
- [ ] Extracción del cuerpo del ciclo a un módulo puro `src/ciclo.ts` con firma
  `ejecutarCiclo({ store, online, proveedor, alertar })` (store y online como deps
  inyectables del contrato, proveedor de metadatos y función de alerta inyectables);
  `cicloSincronizacion` en `sync.ts` delega con las deps reales (`store`/`online` de
  `storage.ts`, `proveedorMetadatosLocal` y `Alert.alert`) y conserva el guard de solapamiento
  (`cicloEnCurso`) y el no-op puro sin adapter online. Comportamiento idéntico (mismo orden
  de pasos y mismos textos de apoyo); cero cambios de contrato de storage y cero migraciones.
- [ ] Tests de `ejecutarCiclo` con deps falsas en memoria (store falso, online falso,
  proveedor falso y `alertar` capturando): sin `online` → no-op puro sin tocar nada; el
  generador de ingresos vencidos corre **antes** del push; la cola se deriva con
  `obtenerCambiosDesde` desde la marca leída del proveedor; el pull se hace con la marca;
  los registros traídos se guardan en el store; y la marca se actualiza **solo tras ciclo
  exitoso** con el valor autoritativo del servidor (`ultimoCambioEn`; si es `null` se
  conserva la marca anterior).
- [ ] Tests de los ramos de fallo: cualquier error del ciclo → `alertar` con el mensaje del
  error (y el texto de apoyo fijo si no es `Error`), la marca **no** se actualiza y el
  guard de solapamiento se libera (el siguiente ciclo puede correr; el reintento llega en
  el siguiente primer plano).
- [ ] Umbral de cobertura por ratchet sobre `src/ciclo.ts` con el mecanismo de HU-112/
  HU-113: flags nativos de Node en el script `test` del paquete, métrica solo líneas y
  piso fijado con la cobertura medida tras estos tests (solo se sube, nunca baja).
- [ ] Cero deps nuevas y cero cambios de comportamiento del producto: el seam es la única
  mudança en `src/` y `sync.ts` queda con el mismo comportamiento visible. Los tests del
  paquete corren en verde y el total de `pnpm -r test` sube desde 206 con las condiciones
  nuevas. El smoke manual del camino online en dispositivo real queda pendiente del autor
  (procedimiento en `apps/mobile/README.md`).

*Traza: medición de cobertura del 30 dic 2026 y análisis post-HU-89 del 31 dic 2026 (pedido del autor); HU-114 (estándares y el único seam permitido en la cadena); HU-108 (el ciclo de sync y el adapter cliente, entregada dic 30 2026); HU-116 (el generador que el ciclo invoca antes del push); la regla ⚠️ §11.5 de Features.md (el valor autoritativo de la marca es el último cambio del servidor).*

### HU-118 · Helpers de mapeo puro de `servicio-datos.ts` en web (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que los helpers de mapeo puro de `servicio-datos.ts`
de la web (fila → señal, etiquetas y marcas temporales) tengan unit tests con umbral
verificable **para** que el mapeo entre el JSON del backend y las señales de la web quede
cubierto en cada commit en vez de solo verse por el E2E del flujo dorado.

El hueco está medido (dic 31 2026, `pnpm test:coverage`):
`apps/web/src/app/servicio-datos.ts` tiene **12.42%** de cobertura (ranges sin cubrir:
84–198, 217–218, 223–224, 228–440, 446–451, 466–512). El bloque descubierto que
corresponde a los helpers puros es 83–199 (`textoDeFilaCuenta`,
`textoDeFilaTarjeta`, `textoDeFilaIngresoRecurrente`, `textoDeCuentaNueva`,
`textoDeCategoria`, `textoDeMarcaTemporal`, `esMarcaTemporal`, `textoDeSubcategoria`,
`textoDeFilaRegistro`, `etiquetaDeInstancia`, `textoDeFecha`): son privados de módulo (no
exportados), así que esta HU los exporta como seam de testeo (solo la palabra `export`;
cero cambio de comportamiento). El resto de la web: `servicio-auth.ts` ya está en 100%;
`app.ts` en 50% y su rama de UI queda fuera del estándar de HU-114 (la UI se cubre por
Playwright, incluido el spec de auth de HU-104).

**Criterios de aceptación**
- [ ] Los helpers puros de `servicio-datos.ts` (líneas 83–199) se exportan como seam de
   testeo (solo `export`; cero cambio de comportamiento) y se testean con `ng test`: el
   mapeo verbatim de filas de cuenta, tarjeta, ingreso recurrente, cuenta nueva, categoría,
   subcategoría y registro de gasto; `etiquetaDeInstancia`; `textoDeFecha`; y las marcas
   temporales (`textoDeMarcaTemporal`/`esMarcaTemporal`).
- [ ] El dinero ⚠️ se preserva: los mapeos nunca mezclan monedas ni sobrescriben el
   registro original; los tests assertions de montos enteros y de la `currency` de cada
   fila como datos que ya viene del backend.
- [ ] Ratchet de cobertura de la web (mecanismo de HU-110): el umbral uniforme `perFile`
   de la config `coverage` de `angular.json` (hoy `lines: 12`) se fija con el mínimo de
   las coberturas medidas tras estos tests (solo se sube, nunca baja; el tope lo pone
   `app.ts` en 50%, cuya rama de UI queda fuera del estándar).
- [ ] Cero deps nuevas y cero cambios de comportamiento: la única mudança en `src/` es el
   export de los helpers. `servicio-auth.ts` queda en 100% y `app.ts` en 50% (no se tocan).
- [ ] `apps/web/README.md` documenta las condiciones nuevas y el umbral del ratchet.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-110 (cobertura de la
web y umbral por archivo); HU-101/HU-107 (`servicio-datos` es el camino online de la web
contra el backend Rust); HU-114 (estándar: UI por E2E, lógica pura por unit test);
HU-112/HU-113 (precedente del ratchet).*

### HU-119 · Tests de `ServicioDatos` (señales, CRUD y fetch) en web (M · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que `ServicioDatos` de la web (señales y CRUD
contra el backend) tenga unit tests con un seam de `fetch` inyectable y umbral verificable
**para** que el camino de datos de la web quede cubierto en cada commit sin backend real,
en vez de solo verse por el E2E.

El hueco está medido (dic 31 2026): la clase `ServicioDatos` de `servicio-datos.ts`
(líneas 202–514; sin cubrir 217–227, 228–440, 446–451, 466–512) llama `fetch`
directamente con `urlBase = environment.backendUrl.trim()`; el único spec existente es
`app.spec.ts` (2 tests). La rama de error de red (`TEXTO_SIN_CONEXION`, líneas 80–81) no
tiene cobertura.

**Criterios de aceptación**
- [ ] Seam de `fetch` inyectable en `ServicioDatos` (parámetro de constructor con default
   el `fetch` global; cero cambio de comportamiento, cero deps nuevas): los tests usan un
   `fetch` falso que responde con el JSON del backend (protocolo `{ mensaje }` verbatim) y
   uno que rechaza (error de red).
- [ ] Tests de las 6 familias (cuentas, tarjetas, ingresos recurrentes, categorías,
   subcategorías y registros): lectura (GET + mapeo a señales), escritura (POST/PUT y
   upsert idempotente) y borrado; LWW por `updated_at` de cada registro; multi-moneda ₡/$
   sin mezclar (⚠️ dinero entero); scope `book_id`.
- [ ] La rama de error de red: `TEXTO_SIN_CONEXION` verbatim y sin fallback silencioso (la
   web es solo online: sin conexión la app lo comunica, no hay fallback).
- [ ] Config inválida y respuesta inválida: `backendUrl` vacío/solo espacios y respuestas
   no JSON se mapean a mensajes de apoyo (verbatim solo cuando el backend ya tiene el
   mensaje verbatim).
- [ ] Ratchet de cobertura de la web (mecanismo de HU-110): el umbral uniforme `perFile`
   se sube al mínimo de las coberturas medidas tras estos tests (solo se sube; el tope lo
   pone `app.ts` en 50%).
- [ ] Cero deps nuevas y cero cambios de comportamiento: el seam es la única mudança en
   `src/` de esta HU. La suite de web y `pnpm -r test` quedan en verde.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-118 (los helpers
puros del mismo archivo, first en la cadena web); HU-101/HU-107 (el camino de la web
contra el backend Rust, cero cambios de protocolo); HU-110 (cobertura/umbral); HU-104 (el
E2E cubre la UI; esta HU cubre el servicio de datos).*

### HU-120 · Ramas de error de la API del backend Rust (M · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que las ramas de error del backend (400/404/405 y
el `{ mensaje }` verbatim) tengan tests **para** que el contrato AC1 de HU-107 (el backend
espeja al relay ruta por ruta y mensaje por mensaje) quede enforceado en cada commit en
vez de solo estar cubierto por el camino feliz.

El hueco está medido (dic 31 2026, `cargo llvm-cov` con `sd-backend-dev` levantada):
`backend/src/api.rs` está en **75.90%**. Las ramas sin cubrir, con sus mensajes verbatim:
70 (`"/ultimo-cambio" solo admite GET.`, 405), 98–101 (`"/registros" con POST necesita
una lista de registros.`, 400), 106–107 (`"/registros" solo admite GET y POST.`, 405),
121–125 (`"/registros/<id>" solo admite PUT y DELETE.`, 405), 131–141 (`La ruta "{ruta}"
no existe en el relay.`, 404), 155–159 y 166–170 (`"{ruta}" solo admite GET y POST.` /
`"{ruta}" no admite el método {method}.`, 405), 175 (`El cuerpo de la petición no es JSON
válido.`, 400), 186–189 (`El cuerpo de "{ruta}" debe ser un objeto JSON.`, 400),
208–215 (`La petición necesita el parámetro "libroId".`, 400), 228–237 (`El parámetro
"desde" necesita un número.` / `…un número válido.`, 400) y 246–252 (`La petición necesita
el id en la ruta "{prefijo}<id>".` / `El id de la ruta no está correctamente codificado.`,
400).

**Criterios de aceptación**
- [ ] Tests de cada rama enumerada vía reqwest contra el servidor real en puerto efímero
   (mismo patrón que la suite de conformidad de 20 condiciones): status y `{ mensaje }`
   verbatim, con cero drift de los mensajes del relay (AC1 de HU-107).
- [ ] Los OPTIONS 204 de las familias y la ausencia de `Authorization` en modo anónimo
   (`user_id = null`, HU-108) siguen cubiertos; la suite queda en verde y `cargo test`
   sube desde 37.
- [ ] Caveats documentados, no perseguidos: los `unreachable!()` de api.rs (268, 303, 319)
   son inalcanzables por construcción (el dispatcher solo enruta las familias registradas).
   Cero cambios de código del servidor.
- [ ] El umbral de HU-111 (`--fail-under-file-lines 62`) no se baja; api.rs sube desde
   75.90% y el alzamiento se hace en HU-122 (piso único para todo el backend).

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-105/HU-109 (el
backend Rust y su seam); HU-107 (AC1: cero cambios de protocolo, mensajes verbatim);
HU-111 (umbral de cobertura del backend); HU-106/HU-108 (modo anónimo).*

### HU-121 · Borrar código muerto del backend Rust (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que el código muerto del backend (cero call sites)
se borre y se verifique **para** que la cobertura de los archivos afectados deje de estar
capada por código inalcanzable, en vez de testear código muerto en su sitio.

El hueco está medido (dic 31 2026): `backend/src/errores.rs` está en **62.50%** (sin
cubrir 19–21: `impl From<serde_json::Error> for ErrorPeticion` y 38–40: `cuerpo_error`) y
`backend/src/modelos.rs` en **94.69%** (sin cubrir 78–83: el `impl Deserialize` manual de
`EnteroSeguro`, líneas 77–84). Confirmado por grep y por cobertura: cero call sites de los
tres (todo error de serde_json en api.rs usa `.map_err` explícito con `ErrorPeticion::nueva`
y los macros `entero_con_campo!`/`entero_opcional!` llaman `es_entero_seguro` directo).
Decisión del autor (dic 31 2026): borrar y verificar con `cargo test`; si algo se rompe,
recuperar el código y testearlo — no se testea código muerto en su sitio.

**Criterios de aceptación**
- [ ] Borrar `cuerpo_error` (errores.rs 38–40) y el `impl Deserialize` manual de
   `EnteroSeguro` (modelos.rs 77–84).
- [ ] Borrar también `impl From<serde_json::Error> for ErrorPeticion` (errores.rs 18–22)
   — **hallazgo nuevo, pendiente de aprobación del autor**: va más allá de los dos ítems
   ya decididos, pero es la misma decisión (código muerto, cero call sites) y
   `errores.rs` en 62.50% es el piso que fija el gate de HU-111, así que queda capado
   mientras viva este impl muerto. Si el autor lo rechaza, el ítem sale de alcance y la HU
   queda en los dos ítems de arriba.
- [ ] `cargo test` en `backend/` queda en verde (37/37) y `cargo llvm-cov` sube:
   errores.rs y modelos.rs pierden sus líneas muertas (errores.rs sube desde 62.50%,
   modelos.rs desde 94.69%); el piso de HU-111 (62) no se baja.
- [ ] Cero cambios de protocolo: el `{ mensaje }` verbatim no se toca (cero call sites =
   cero cambio de comportamiento observable). Evidencia por grep de cero call sites antes
   y después del borrado.
- [ ] Si `cargo test` o `cargo llvm-cov` se rompe: recuperar el código borrado y
   testearlo (decisión del autor); la evidencia rojo/verde queda documentada.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor) y la decisión del autor
sobre código muerto (dic 31 2026); HU-111 (gate de cobertura del backend, piso 62);
HU-105/HU-109 (el backend y su seam); HU-107 (AC1: protocolo verbatim).*

### HU-122 · Huecos de la cola del backend y alza del umbral de HU-111 (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que la cola testeable de la cobertura del backend
(firma, factory del adapter postgres y resolver) quede cubierta y que el umbral de HU-111
se alce **para** que el gate deje de ser un piso lejos de la realidad y crezca en cada
commit.

El hueco está medido (dic 31 2026): `identidad.rs` **97.30%** (20 testeable: header no
UTF-8 → 401 con `MENSAJE_FIRMA` verbatim; 29 y 37 inalcanzables),
`adapters/postgres.rs` **94.64%** (731–747: los mensajes de ayuda del `.env` de la
factory — `POSTGRES_URL` ausente, fallo de conexión, esquema y versión) y `registro.rs`
**89.83%** (74: la ruta de fallo de la factory de `resolver`; 18–22: la rama
multi-adapter de `lista_de_nombres`, inalcanzable mientras solo esté registrado
`postgres`). TOTAL 88.80%; el piso de HU-111 es 62.

**Criterios de aceptación**
- [ ] Test de la línea 20 de `identidad.rs`: `HeaderValue::from_bytes(&[0xFF])` (byte
   válido de header, UTF-8 inválido) → 401 con `MENSAJE_FIRMA` verbatim.
- [ ] Test de la factory de `adapters/postgres.rs` (727–749): `POSTGRES_URL` ausente
   (731–733) y fallo de conexión (737–739) mapean los mensajes de ayuda del `.env`
   verbatim. El mecanismo de manipulación de env es process-wide (en edition 2024
   `set_var` es `unsafe`), así que se decide en la implementación (seam de función pura
   que recibe la URL, proceso aislado o `unsafe` documentado con serialización) y se
   documenta.
- [ ] Test de la ruta de fallo de la factory de `registro.rs` (74) con el mismo mecanismo
   (la factory de postgres falla → `resolver` devuelve Err con el mensaje de ayuda).
- [ ] Caveats documentados, no perseguidos: registro.rs 18–22 (inalcanzable mientras solo
   esté registrado `postgres`), identidad.rs 29/37 (defensivos, inalcanzables),
   postgres.rs 742/745–747 (fallo de esquema/versión, si no se pueden provocar sin
   corromper la DB de desarrollo — se decide en la implementación) y los `unreachable!()`
   de api.rs (268, 303, 319).
- [ ] Alzar el umbral de HU-111: el paso 10 de `lefthook.yml` sube
   `--fail-under-file-lines` desde 62 al piso de la cobertura medida tras estos tests y
   HU-121 (solo se sube, nunca baja); el alzamiento se verifica por mutación con evidencia
   rojo/verde y restauración.
- [ ] `cargo test` queda en verde y sube desde 37; cero cambios de comportamiento del
   producto.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-111 (gate de
cobertura del backend, piso 62); HU-121 (el borrado de código muerto sube errores.rs y
modelos.rs); HU-109 (seam de adapter de DB y resolver); HU-105 (el backend y su `.env`).*

### HU-123 · Ramas de validación de dinero y fecha en el dominio (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que las ramas de validación de `gastos.ts` e
`ingresos.ts` del dominio (throws con mensajes de apoyo verbatim y la rama `Date`) tengan
unit tests con umbral verificable **para** que las reglas ⚠️ del dinero queden enforceadas
en cada commit en vez de solo por el camino feliz.

El hueco está medido (dic 31 2026, cobertura nativa de Node): `packages/domain/src/gastos.ts`
está en **94.44%** (sin cubrir 44–47: la rama de objeto `Date` de `aMedianocheUtc` y
58–59: el throw de `actualizadoEn debe ser un entero seguro`) y `ingresos.ts` en
**96.65%** (sin cubrir 51: el retorno de objeto `Date`, 66–67: el throw de `diasEnMes` —
**inalcanzable desde la API pública**, pues `descomponer` siempre genera un mes válido —
y 120–121 y 124–125: los throws de id/cuentaId vacíos de `crearIngresoRecurrente`). El
resto del dominio (money, cuentas, tarjetas) ya está en 100%.

**Criterios de aceptación**
- [ ] Tests de la rama `Date` de `gastos.ts` (44–47) e `ingresos.ts` (51): input de objeto
   `Date` se convierte a enteros de milisegundos UTC de medianoche (mismo instante,
   comportamiento verbatim).
- [ ] Tests de los throws verbatim: `actualizadoEn debe ser un entero seguro` (gastos.ts
   58–59) y `El ingreso recurrente debe tener un id no vacío` / `El ingreso recurrente
   debe estar asignado a una cuenta con id no vacío` (ingresos.ts 120–121, 124–125).
- [ ] Las reglas ⚠️ del dinero se preservan: los tests agregan condiciones a la suite
   existente, no la sustituyen (la suite verificada por mutación queda intacta); cero
   cambios de código del dominio.
- [ ] Caveat documentado, no perseguido: ingresos.ts 66–67 (`diasEnMes` es inalcanzable
   desde la API pública).
- [ ] Ratchet de cobertura del dominio (mecanismo de HU-112/HU-113): flags en el script
   `test` de `packages/domain` (`--experimental-test-coverage
   --test-coverage-include='src/gastos.ts' --test-coverage-include='src/ingresos.ts'
   --test-coverage-lines=<piso>`), métrica solo líneas y piso fijado con la cobertura
   medida tras estos tests (solo se sube, nunca baja).
- [ ] `pnpm -r test` queda en verde y sube desde 206 con las condiciones nuevas.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-02 (las reglas ⚠️
del dinero y la suite verificada por mutación); HU-06 (runner nativo de Node sobre `.ts`,
cero deps de test); HU-112/HU-113 (mecanismo del ratchet).*

### HU-124 · Huecos del registry y del adapter SQLite (S · enabler · Sprint 3 · máxima prioridad)

**Como** autor del proyecto **quiero** que los últimos huecos de storage (el throw de
sección no-objeto de `registry.ts` y el `cierra()` de `node-driver.ts`) tengan unit tests
con umbral verificable **para** que el contrato de storage quede enforceado en cada commit
en vez de solo por el camino feliz.

El hueco está medido (dic 31 2026, cobertura nativa de Node): `packages/storage/src/registry.ts`
está en **96.40%** (sin cubrir 37–40: el throw de la rama no-objeto de `validarSeccion`:
`La sección "${nombreSeccion}" de storage.config.json debe ser un objeto con la clave
"adapter".`) y `packages/storage/adapters/sqlite/src/node-driver.ts` en **95.65%** (línea
16: `cierra()` → `baseDatos.close()`). `sqlite.ts` ya está en 100%. El 58.08% de
`dist/conformance-tests.js` es un artefacto de medición (archivo buildido consumido de
`dist/`) y queda fuera de alcance.

**Criterios de aceptación**
- [ ] Test de `validarSeccion` de registry.ts (37–40): config con una sección no-objeto
   (`local` o `online` como string/número) → throw verbatim.
- [ ] Test de `cierra()` de node-driver.ts (15–16): abrir una DB en memoria con el driver
   `node:sqlite`, `cierra()` y asertar el cierre (las operaciones posteriores fallan).
- [ ] Ratchet por paquete (mecanismo de HU-112/HU-113, dos alcances): flags en el script
   `test` de `packages/storage` (include `src/registry.ts`) y en
   `packages/storage/adapters/sqlite` (include `src/node-driver.ts`), métrica solo líneas
   y cada piso fijado con la cobertura medida tras estos tests (solo se sube, nunca baja).
- [ ] Cero cambios de los contratos de dominio/storage/conformidad y cero migraciones:
   solo tests y flags. La suite de conformidad (11 condiciones de LocalStore y la online)
   queda intacta.
- [ ] `pnpm -r test` queda en verde y sube desde 206 con las condiciones nuevas.

*Traza: medición de cobertura del 31 dic 2026 (pedido del autor); HU-05 (registry y
config sin secretos); HU-04 (adapter SQLite y suite de conformidad); HU-06 (runner nativo
de Node sobre `.ts`); HU-112/HU-113 (mecanismo del ratchet).*

---

## Verificación de cobertura (paso 6 de la skill)

### Funcionalidad de Features.md → historias

| Sección de Features.md | Historias que la cubren |
|---|---|
| §1 Cuentas y dinero | HU-09, HU-10, HU-11, HU-100 (tasa informativa y estimación, junto con HU-09), HU-103 (editar/eliminar en la UI de mobile, fix del AC1 de HU-09) |
| §2 Gastos y tarjetas | HU-12, HU-13, HU-14, HU-15, HU-16, HU-17, HU-18, HU-19, HU-20 |
| §3 Modo Súper | HU-35, HU-36, HU-37, HU-38 |
| §4 Tasa 0 | HU-39, HU-40, HU-41, HU-42, HU-43, HU-44 |
| §5.1 Tipos de ahorro | HU-25 (y HU-28 para frecuencias) |
| §5.2 Plan y períodos | HU-26, HU-27 |
| §5.3 Aportes y ahorro manual | HU-28, HU-29, HU-30 |
| §5.4 Compra de elemento | HU-31 |
| §5.5 Retiros y pausa/eliminación | HU-32, HU-33, HU-34 |
| §5.6 Presupuestos | HU-21, HU-22 |
| §5.7 Interacciones (colchón suma todos los ahorros, sobrantes) | HU-47, HU-22 (ACs) |
| §5.8 Ahorro asistido | HU-60, HU-61, HU-62, HU-63 |
| §6 Planificación futura | HU-23, HU-24 |
| §7 Dashboard y salud | HU-45 a HU-53 |
| §8 Insights de gasto | HU-54 a HU-59 |
| §9 Modo Emergencia | HU-71 a HU-75 |
| §10 Deudas | HU-64 a HU-70 |
| §11 Modo Pareja | HU-76 a HU-87 |
| Decisión del autor (dic 2026): auth inicial del proyecto con contraseña clásica (registro, sesión abierta, cierre, sin auth) | HU-07 y HU-08 (É0 · Sprint 1). El re-login biométrico se elimina por no afectar el alcance; el social y el passkey-web se difieren a HU-90 y HU-91 (⏳ futuro) |
| Decisiones de AGENTS.md sin historia propia (stack, storage, dinero) | É0 completa (HU-01 a HU-08), que incluye HU-02 (dinero multi-moneda), HU-03 (`book_id`/`currency`/`user_id` nullable) y HU-08 (app sin auth) |
| AGENTS.md "Secretos y configuración sensible" | HU-05 (credenciales de DB del adapter; config sin secretos) y HU-07 (credenciales de Supabase); los adapters futuros y el server de la pareja heredan la regla |
| Decisión del autor (dic 2026): pruebas de UI y de integration con gate en cada commit | HU-88 (Playwright web + integration tests, Sprint 2) y HU-89 (Maestro Android + hook pre-commit con lefthook, Sprint 3), enablers de É1 |
| apps/mobile/AGENTS.md: lint antes de dar tarea por terminada, pero el scaffold no tiene config de ESLint (`npx expo lint` falla; el gate vigente es el typecheck) | HU-92 (✅ cerrada, 24 dic 2026). El gap existió y se resolvió con HU-10 (config landed con `19a6f25`) + HU-92 (cierre solo documentación: lint como paso 4 del orden obligatorio, en verde). La web sin lint queda fuera de alcance (si se quiere, sería su propia historia) |
| AGENTS.md "OnlineAdapter: multi-DB + auth": validación del camino online contra DB real (caveat difirió de HU-08) | HU-93 (⏳ futuro, reworkada al rediseño del camino online): la validación es vía el camino online actual (el backend Rust sobre su adapter postgres — HU-105, HU-109 y HU-106 entregadas; el relay de HU-101 jubiló en HU-107, entregada dic 28 2026) contra una DB real. HU-08 cierra con el caveat documentado y la verificación del contrato ya cubierta por la suite de conformidad |
| HU-07 (auth Supabase): edge case de sesión sin sesión activa en el login | HU-94 (⏳ futuro). El fix del adapter y su cobertura de tests ya están aplicados en el repo; la historia queda para el registro formal |
| Pedido del autor (dic 2026): el error de credenciales sugiere crear una cuenta nueva (fomenta duplicar cuentas) | HU-97 (fix, inmediato): el mensaje muestra solo el título. El camino de recuperación es HU-98 (⏳ futuro) |
| No existía HU para "Olvidé contraseña" (Supabase `resetPasswordForEmail` sin cablear) | HU-98 (⏳ futuro). `correoYaRegistrado` hoy promete "recupera tu contraseña desde la app"; la promesa se vuelve cierta con HU-98 |
| Decisión del autor (dic 2026): la web de cuentas era en memoria (transicional) y el camino online se rediseñó — backend tonto en Rust con API HTTP como defecto (las apps hablan con el API y no tocan la DB; los adapters de driver `mongo`/`mssql` quedan diferidos como conexión directa self-hosted futura con sus caveats) | HU-101 (persistencia de la web, entregada dic 2026 con la decisión C del autor: el adapter `postgres` + el relay delgado `services/relay/` fueron el camino online en su momento) + el split del backend Rust en HU-105 y HU-109 a HU-108 (Sprint 3 con máxima prioridad por pedido del autor): HU-105 (backend tonto sin auth, entregada), HU-109 (seam de adapter de DB en Rust + selección por config propio del backend, al frente de la cadena por pedido del autor dic 27 2026, entregada), HU-106 (auth Supabase, entregada), HU-107 (corte de la web y jubilación del relay, entregada dic 28 2026) y HU-108 (mobile online opcional, cierra la AC6 de HU-101, entregada dic 30 2026). La UI de cuentas de la web ya persiste vía el backend Rust y su README lo documenta |
| Pedido del autor (dic 2026): expandir el E2E de web con los flujos de É1 sin cobertura (ingresos, corrección de gastos, comercio, cuentas, categorías, monedas y tasa) y el flujo de auth contra el stack local | HU-104 (Sprint 2). Al entregarse verificaba el comportamiento de la UI en memoria; desde la persistencia de HU-101 (dic 2026; desde HU-107, entregada dic 28 2026, el camino es el backend Rust) los specs corren contra la DB real del harness (el `globalSetup` levanta Postgres, el backend y el stack local de Supabase de forma idempotente), y la verificación del saldo contra la persistencia real es HU-102 (desbloqueada con la persistencia). El banner offline queda fuera de alcance (Modo Pareja es futuro) |
| Pedido del autor (dic 30 2026): tras medir la cobertura de unit tests por paquete, cerrar los puntos débiles con enablers medibles y con umbral que falle el gate | HU-110 (cobertura de la web con `@vitest/coverage-v8` 5.1.2 + umbral por archivo), HU-111 (cobertura del backend Rust con `cargo-llvm-cov` + umbral por módulo), HU-112 (cobertura del adapter de auth Supabase, 55.97% → umbral; traza a HU-07/HU-08 y HU-94) y HU-113 (cobertura del adapter cliente HTTP del backend, 82.18% → umbral; traza a HU-108; ✅ entregada dic 31 2026 con piso 100 medido tras los 15 tests nuevos y gate verificado por mutación) — enablers del Sprint 3 con máxima prioridad que se ejecutan primero; cero cambios de comportamiento del producto y los umbrales se fijan con la cobertura medida (solo se suben) |
| Pedido del autor (dic 31 2026): cerrar el hueco de unit tests de mobile (0% medido tras HU-89) con estándares definidos ahora y sin deuda técnica | HU-114 (estándares de unit tests de mobile: solo lógica pura, cero deps de test, UI por E2E y ratchet HU-112/HU-113), HU-115 (tests de `dinero.ts` y `fechas.ts`), HU-116 (tests del generador de ingresos vencidos) y HU-117 (seam del ciclo de sync `src/ciclo.ts` + sus tests) — enablers del Sprint 3 con máxima prioridad; HU-114 va primera y el resto en cualquier orden; cero cambios de comportamiento del producto salvo el seam de HU-117 |
| Pedido del autor (dic 31 2026): tras medir la cobertura por paquete, cerrar los huecos que queden fuera de mobile con enablers medibles y umbrales que fallen el gate | HU-118 (helpers de mapeo puro de `servicio-datos` en web), HU-119 (`ServicioDatos` con seam de fetch), HU-120 (ramas de error de la API del backend Rust), HU-121 (código muerto del backend), HU-122 (cola del backend y alza del piso de HU-111), HU-123 (ramas de validación de dinero/fecha en el dominio) y HU-124 (registry y adapter SQLite) — enablers del Sprint 3 con máxima prioridad; HU-118 va primera en la cadena web y HU-121 antes que HU-122; cero cambios de comportamiento del producto salvo seams y umbrales |

### Reglas ⚠️ → criterios de aceptación

| Regla ⚠️ (Features.md) | Codificada en |
|---|---|
| §1: la tasa de interés de cuentas es solo informativa y nunca entra al saldo/presupuesto | HU-100 (pantallas en HU-09) |
| §1/§2: edición de montos con aviso de datos reales | HU-11, HU-13 |
| §2: nunca se guardan números de tarjeta ni CVV | HU-14 |
| §2: modo B — datos manuales no recomendables y solo para cálculo | HU-18 |
| §2: evaluación por tarjeta y en total (pool) | HU-17 |
| §2: no se rastrea compra por compra del estado | HU-19 |
| §3: Modo Súper nunca bloquea | HU-37 |
| §3: la alerta reaparece en la misma sesión de compra | HU-37 |
| §3: asimetría intencional con los ahorros | HU-37 (y HU-29/HU-31 como la cara "sí se bloquea") |
| §4: sin datos suficientes se pregunta y se indica no recomendable | HU-41 |
| §4: datos manuales solo para el cálculo, nunca persistidos | HU-41 (y HU-18, HU-70, HU-79) |
| §5.2: el recálculo nunca toca `total_ahorrado` | HU-27 |
| §5.2: monto ≤ 0 pausa aportes y el extra queda retirable | HU-27 (y HU-32) |
| §5.3: montos extraordinarios sujetos a validación de presupuesto | HU-29 |
| §5.4: opciones A y C bloqueadas si la diferencia no cabe en el presupuesto | HU-31 |
| §5.5: el retiro no afecta la Plata por Día | HU-32 (y HU-46) |
| §5.8: el ahorro asistido nunca aplica sola | HU-60 (y HU-30, HU-63, HU-75, HU-78) |
| §9: alerta si suben los gastos esenciales en el modo | HU-73 |
| §9: activación y desactivación manuales, la app nunca apaga sola | HU-71, HU-74 |
| §10: deudas con intereses full manuales (no calcula intereses ni calendarios) | HU-64 |
| §10: el adelanto lo registra el usuario, la app no asume el recálculo | HU-66 |
| §10: primer atraso = simulación inmediata sin regaño ni confirmación | HU-68 |
| §10: el tono de atraso nunca juzga | HU-68, HU-69 (y HU-85) |
| §10: atraso repetido exige confirmación de la nueva situación | HU-69 |
| §10: regla 30% con mismas reglas de datos que tasa 0 | HU-70 |
| §11: quien ejecuta la acción decide (sin jerarquía) | HU-76, HU-80 (y HU-69, HU-71 en su scope) |
| §11: el ingreso personal no se comparte completo | HU-78 |
| §11: datos manuales de simuladores nunca se comparten ni persisten | HU-79 |
| §11: datos de pareja requieren conexión; personales offline OK | HU-83 |
| §11: el estado de sync no es un bit (timestamps por scope) | HU-82 |
| §11: banner offline visible y tappable con fecha | HU-83 |
| §11: escrituras offline se encolan; contribuciones idempotentes | HU-84 |
| §11: aviso de conflicto al reconectar, no bloqueo | HU-85 |
| AGENTS.md "Dinero" (multi-moneda dic 2026): fidelidad histórica — el recálculo nunca re-convierte datos viejos con el rate de hoy | HU-02 (tipo y tests de dominio; las agregaciones futuras la respetan) |
| AGENTS.md "Dinero": las conversiones son solo para agregación/visualización — el registro original nunca se sobrescribe | HU-02 (tipo y tests); HU-45/HU-54 en adelante al agregar montos de distintas monedas |
| AGENTS.md "Dinero": el rate viejo se muestra con su fecha (estado de datos con fecha visible, no check verde) | HU-03 (el adapter cachea el rate con su timestamp); la UI lo muestra al implementar la primera conversión |

### Validación INVEST

- **I (Independente):** las dependencias entre épicas están explícitas en el índice y
  las historias base (É0-É3) no dependen de features futuras. Dentro de una épica las
  historias se pueden entregar en cualquier orden salvo las notas de "conecta con".
- **N (Negociable):** el *cómo* queda fuera del narrativa; los AC describen el *qué*.
- **V (Valioso):** cada "para…" articula valor para el beneficiario real (no "el usuario"
  a secas: se usa el rol específico que se beneficia).
- **E (Estimable):** tamaños S/M/L con guía de agrupación en sprints (sin story points).
- **S (Small):** ninguna historia supera ~3 días; las L (HU-31, HU-40, HU-76, HU-78) son
  el límite alto y se pueden partir en conversación con el equipo si el sprint aprieta.
- **T (Testable):** cada AC es verificable como sí/no; las reglas ⚠️ tienen AC dedicados y
  los tests del dominio (HU-06) protegen las intocables en CI.

## Puntos abiertos (decisiones pendientes)

1. **Sprint length y capacidad:** ✅ resuelto (dic 2026) — sprints de **3 semanas** con
   capacidad ~7-9 días de trabajo (supuesto: ~3 días efectivos/semana en tiempos
   libres). La agrupación se ajusta al ritmo real; el orden de dependencias no cambia.
2. **Partición de las L:** abierto — HU-31 (compra de elemento), HU-40 (simulador tasa 0),
   HU-76 (configuración de pareja) y HU-78 (contribuciones) son candidatas a split en la
   conversación de planning, no ahora.
3. **Supabase como auth:** ✅ resuelto (dic 2026) — el auth es **inicial del proyecto** con
   contraseña clásica: HU-07 (registro con email + contraseña, sesión abierta y cierre de
   sesión; el re-login biométrico se elimina por no afectar el alcance de la aplicación) y
   HU-08 (uso sin autenticación para una sola persona), en É0 · Sprint 1. Mejoras difieren:
   sign-in social → HU-90 (⏳) y passkey solo en web → HU-91 (⏳); el passkey en móvil no se
   adopta (caveats en AGENTS.md). El dominio nunca ve el auth (infraestructura de adapters).
4. **Los HU-xx históricos de Features.md:** ✅ resuelto (dic 2026) — Features.md enlaza
   este backlog como referencia de la numeración actual; las etiquetas históricas quedan
   como referencia del proyecto anterior.
5. **UI por plataforma:** ✅ resuelto (dic 2026) — regla de **paridad móvil/web** en la
   cabecera: todo lo que se puede hacer en móvil se puede hacer en web. El dominio se
   escribe una sola vez (HU-01) y la UI de cada plataforma cubre las mismas
   funcionalidades; no hay historias duplicadas por app.
6. **Rates de cambio multi-moneda:** ✅ resuelto (dic 2026) — el modelo es multi-moneda
   por registro (₡ defecto, $ opcional), el campo `currency` se reserva en HU-03 y los
   rates son infra de adapters con fetch automático + cache offline (nunca del dominio).
   Fuente decidida: Frankfurter con `providers=bccr` (gratis, sin API key, datos
   oficiales del BCCR; el servicio web antiguo del BCCR se deshabilitó el 30/06/2026 y
   la API oficial SDDE exige token — alternativa documentada, no adoptada). Cadencia:
   máximo un fetch por día, lazy al abrir/entrar a primer plano si el cache es de un día
   hábil anterior; sin scheduler en background. Rate viejo: se muestra con su fecha y
   aviso de apoyo ("el rate es del dd/mm/yyyy y todavía no se ha sincronizado con el
   actual"). Las reglas ⚠️ de conversión están en `AGENTS.md` "Dinero"; el fetch se
   implementa con la primera conversión de montos de distintas monedas, no en el Sprint 1.
7. **Secretos y `.env`:** ✅ resuelto (dic 2026) — ningún secreto se commitea: credenciales
   de Supabase, de las DB self-hosted y de cualquier adapter futuro (postgres/mongo/mssql)
   viven en `.env`, ignorado por `.gitignore` en cualquier nivel del monorepo. Cada entorno
   con secretos lleva `.env.example` commiteable (nombres de variables, sin valores).
   `storage.config.json` solo selecciona el adapter; las credenciales las lee el adapter del
   `.env`. Los ACs quedaron en HU-05 y HU-07. El server propio del Modo Pareja (HU-76, futuro)
   hereda la regla: sus secretos (Supabase + DB) también viven en su `.env` con plantilla.
