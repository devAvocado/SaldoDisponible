import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  crearCuenta,
  crearGasto,
  crearMoneda,
  crearPool,
  crearTarjeta,
  limiteDisponibleDelPool,
  saldosPorMoneda,
  totalDeGastosPorMoneda,
  totalDeIngresosPorMoneda,
} from '@saldo-disponible/domain';
import type { GastoDeTarjeta, Tarjeta as TarjetaDelDominio } from '@saldo-disponible/domain';
import { validarConfiguracion, resolverAdapters } from '@saldo-disponible/storage';
import type { Cuenta, FabricasDeAdapters, LocalStore, Pool, Registro, Tarjeta } from '@saldo-disponible/storage';
import { SqliteLocalStore } from '@saldo-disponible/storage-adapter-sqlite';
import { abrirSqliteMemoria } from '@saldo-disponible/storage-adapter-sqlite/node-driver';

const LIBRO_ID = 'personal';
const T0 = 1_766_000_000_000;

const cuentaAhorro: Cuenta = Object.freeze({
  id: 'cuenta-ahorro',
  libroId: LIBRO_ID,
  nombre: 'Ahorro',
  moneda: 'CRC',
  saldoInicial: 100_000,
  actualizadoEn: T0,
});

const cuentaNomina: Cuenta = Object.freeze({
  id: 'cuenta-nomina',
  libroId: LIBRO_ID,
  nombre: 'Nómina',
  moneda: 'USD',
  saldoInicial: 50_000,
  actualizadoEn: T0,
});

const cuentaDolar: Cuenta = Object.freeze({
  id: 'cuenta-dolar',
  libroId: LIBRO_ID,
  nombre: 'Dólares',
  moneda: 'USD',
  saldoInicial: 25_000,
  actualizadoEn: T0,
});

const gasto: Registro = Object.freeze({
  id: 'gasto-1',
  libroId: LIBRO_ID,
  moneda: 'CRC',
  monto: 25_000,
  tipoDeMovimiento: 'gasto',
  fecha: T0,
  cuentaId: 'cuenta-ahorro',
  actualizadoEn: T0 + 1,
});

const ingresoColones: Registro = Object.freeze({
  id: 'ingreso-1',
  libroId: LIBRO_ID,
  moneda: 'CRC',
  monto: 30_000,
  tipoDeMovimiento: 'ingreso',
  fecha: T0,
  cuentaId: 'cuenta-ahorro',
  actualizadoEn: T0 + 2,
});

const ingresoDolar: Registro = Object.freeze({
  id: 'ingreso-2',
  libroId: LIBRO_ID,
  moneda: 'USD',
  monto: 1_500,
  tipoDeMovimiento: 'ingreso',
  fecha: T0,
  cuentaId: 'cuenta-nomina',
  actualizadoEn: T0 + 3,
});

// Gasto del flujo dorado con los campos v4 (categoria, subcategoria, detalle, comercio),
// construido con la función del dominio y mapeado a Registro igual que las apps lo hacen.
const gastoConCamposV4 = Object.freeze(
  crearGasto(
    'gasto-v4',
    crearMoneda('CRC', 45_000),
    'cuenta-ahorro',
    Date.UTC(2026, 0, 15),
    'Comestible',
    'Cereal',
    'Compra semanal',
    'Supermercado',
    T0 + 10,
  ),
);

const registroEsperado: Registro = Object.freeze({
  id: gastoConCamposV4.id,
  libroId: LIBRO_ID,
  moneda: gastoConCamposV4.monto.currency,
  monto: gastoConCamposV4.monto.amount,
  tipoDeMovimiento: 'gasto',
  fecha: gastoConCamposV4.fecha,
  cuentaId: gastoConCamposV4.cuentaId,
  categoria: gastoConCamposV4.categoria,
  ...(gastoConCamposV4.subcategoria !== undefined ? { subcategoria: gastoConCamposV4.subcategoria } : {}),
  ...(gastoConCamposV4.detalle !== undefined ? { detalle: gastoConCamposV4.detalle } : {}),
  ...(gastoConCamposV4.comercio !== undefined ? { comercio: gastoConCamposV4.comercio } : {}),
  actualizadoEn: gastoConCamposV4.actualizadoEn,
});

const gastoDolar: Registro = Object.freeze({
  id: 'gasto-2',
  libroId: LIBRO_ID,
  moneda: 'USD',
  monto: 1_200,
  tipoDeMovimiento: 'gasto',
  fecha: T0,
  cuentaId: 'cuenta-nomina',
  actualizadoEn: T0 + 11,
});

function cuentasDelAlmacenamiento(store: LocalStore): Promise<Cuenta[]> {
  return store.obtenerCuentasPorLibro(LIBRO_ID);
}

function saldosDeCuentas(cuentas: readonly Cuenta[]) {
  return saldosPorMoneda(
    cuentas.map((cuenta) => crearCuenta(cuenta.id, cuenta.nombre, crearMoneda(cuenta.moneda, cuenta.saldoInicial))),
  );
}

function montosDeIngresos(registros: readonly Registro[]) {
  return registros
    .filter((registro) => registro.tipoDeMovimiento === 'ingreso')
    .map((registro) => crearMoneda(registro.moneda, registro.monto));
}

function montosDeGastos(registros: readonly Registro[]) {
  return registros
    .filter((registro) => registro.tipoDeMovimiento === 'gasto')
    .map((registro) => crearMoneda(registro.moneda, registro.monto));
}

function storeCableado(): LocalStore {
  const configuracion = validarConfiguracion({ local: { adapter: 'sqlite' } });
  const fabricas: FabricasDeAdapters = {
    local: { sqlite: () => new SqliteLocalStore(abrirSqliteMemoria()) },
  };
  return resolverAdapters(configuracion, fabricas).local;
}

test('el config de la app resuelve el store SQLite headless por el registry', async () => {
  const configuracion = validarConfiguracion({ local: { adapter: 'sqlite' } });
  const fabricas: FabricasDeAdapters = {
    local: { sqlite: () => new SqliteLocalStore(abrirSqliteMemoria()) },
  };
  const adapters = resolverAdapters(configuracion, fabricas);
  assert.equal(adapters.online, undefined);
  await adapters.local.guardar(gasto);
  assert.deepStrictEqual(await adapters.local.obtenerPorLibro(LIBRO_ID), [gasto]);
});

test('un gasto se escribe, se lee exacto y se pulla desde el timestamp del cliente', async () => {
  const store = storeCableado();
  await store.guardar(gasto);
  assert.deepStrictEqual(await store.obtenerPorLibro(LIBRO_ID), [gasto]);
  assert.deepStrictEqual(await store.obtenerCambiosDesde(LIBRO_ID, T0), [gasto]);
  assert.deepStrictEqual(await store.obtenerCambiosDesde(LIBRO_ID, gasto.actualizadoEn), []);
});

test('LWW e idempotencia del gasto: un push más viejo no sobrescribe y el mismo push no duplica', async () => {
  const store = storeCableado();
  await store.guardar(gasto);
  const pushMasViejo: Registro = Object.freeze({ ...gasto, monto: 99_000, actualizadoEn: gasto.actualizadoEn - 1_000 });
  await store.guardar(pushMasViejo);
  assert.deepStrictEqual(await store.obtenerPorLibro(LIBRO_ID), [gasto]);
  await store.guardar(gasto);
  assert.deepStrictEqual(await store.obtenerPorLibro(LIBRO_ID), [gasto]);
});

test('cuentas e ingresos del store se calculan con las funciones del dominio', async () => {
  const store = storeCableado();
  await store.guardarCuenta(cuentaAhorro);
  await store.guardarCuenta(cuentaNomina);
  const cuentas = await cuentasDelAlmacenamiento(store);
  assert.deepStrictEqual(cuentas, [cuentaAhorro, cuentaNomina]);
  assert.deepStrictEqual(saldosDeCuentas(cuentas), [crearMoneda('CRC', 100_000), crearMoneda('USD', 50_000)]);
  await store.guardar(ingresoColones);
  assert.deepStrictEqual(
    totalDeIngresosPorMoneda(montosDeIngresos(await store.obtenerPorLibro(LIBRO_ID))),
    [crearMoneda('CRC', 30_000)],
  );
});

test('cuentas y registros en ₡ y $ conviven y los totales del dominio no mezclan monedas', async () => {
  const store = storeCableado();
  await store.guardarCuenta(cuentaAhorro);
  await store.guardarCuenta(cuentaNomina);
  await store.guardarCuenta(cuentaDolar);
  await store.guardar(ingresoColones);
  await store.guardar(ingresoDolar);
  assert.deepStrictEqual(saldosDeCuentas(await cuentasDelAlmacenamiento(store)), [
    crearMoneda('CRC', 100_000),
    crearMoneda('USD', 75_000),
  ]);
  const totales = totalDeIngresosPorMoneda(montosDeIngresos(await store.obtenerPorLibro(LIBRO_ID)));
  assert.deepStrictEqual(totales, [crearMoneda('CRC', 30_000), crearMoneda('USD', 1_500)]);
  assert.equal(totales.length, 2);
  for (const total of totales) {
    assert.ok(Number.isSafeInteger(total.amount));
  }
});

test('un gasto con los campos v4 se escribe, se lee exacto y se pulla sin perder comercio ni detalle', async () => {
  const store = storeCableado();
  await store.guardar(registroEsperado);
  assert.deepStrictEqual(await store.obtenerPorLibro(LIBRO_ID), [registroEsperado]);
  assert.deepStrictEqual(await store.obtenerCambiosDesde(LIBRO_ID, T0), [registroEsperado]);
});

test('los totales de gastos del store se calculan por moneda y no mezclan ₡ con $', async () => {
  const store = storeCableado();
  await store.guardarCuenta(cuentaAhorro);
  await store.guardarCuenta(cuentaNomina);
  await store.guardar(registroEsperado);
  await store.guardar(gastoDolar);
  const totales = totalDeGastosPorMoneda(montosDeGastos(await store.obtenerPorLibro(LIBRO_ID)));
  assert.deepStrictEqual(totales, [crearMoneda('CRC', 45_000), crearMoneda('USD', 1_200)]);
  assert.equal(totales.length, 2);
  for (const total of totales) {
    assert.ok(Number.isSafeInteger(total.amount));
  }
});

// Mapeo del Tarjeta del dominio a la fila plana del storage, igual que lo hacen las apps.
function filaDeTarjeta(tarjeta: TarjetaDelDominio): Tarjeta {
  return Object.freeze({
    id: tarjeta.id,
    libroId: LIBRO_ID,
    nombre: tarjeta.nombre,
    tipo: tarjeta.tipo,
    moneda: tarjeta.moneda,
    diaDeCorte: tarjeta.diaDeCorte,
    poolId: tarjeta.poolId ?? null,
    diasDeGracia: tarjeta.diasDeGracia ?? null,
    cuentaId: tarjeta.cuentaId ?? null,
    actualizadoEn: tarjeta.actualizadoEn,
  });
}

function filaDePool(pool: ReturnType<typeof crearPool>): Pool {
  return Object.freeze({
    id: pool.id,
    libroId: LIBRO_ID,
    nombre: pool.nombre,
    moneda: pool.moneda,
    limite: pool.limiteCredito.amount,
    actualizadoEn: pool.actualizadoEn,
  });
}

const poolCredito = Object.freeze(
  crearPool('pool-credito', 'Línea principal', 'CRC', crearMoneda('CRC', 500_000), T0 + 19),
);

const tarjetaCredito = Object.freeze(
  crearTarjeta(
    'tarjeta-credito',
    'Crédito Banco',
    'credito',
    'CRC',
    15,
    poolCredito.id,
    10,
    undefined,
    T0 + 20,
  ),
);

const tarjetaDebito = Object.freeze(
  crearTarjeta('tarjeta-debito', 'Débito Nómina', 'debito', 'CRC', 1, undefined, undefined, cuentaAhorro.id, T0 + 21),
);

test('tarjeta de crédito y débito se cablean con las funciones del dominio y quedan con separación estricta de campos', async () => {
  const store = storeCableado();
  await store.guardarCuenta(cuentaAhorro);
  const filaCredito = filaDeTarjeta(tarjetaCredito);
  const filaDebito = filaDeTarjeta(tarjetaDebito);
  await store.guardarTarjeta(filaCredito);
  await store.guardarTarjeta(filaDebito);
  await store.guardarPool(filaDePool(poolCredito));
  const porLibro = await store.obtenerTarjetasPorLibro(LIBRO_ID);
  const porId = new Map(porLibro.map((fila) => [fila.id, fila]));
  assert.deepStrictEqual(porId.get('tarjeta-credito'), filaCredito);
  assert.deepStrictEqual(porId.get('tarjeta-debito'), filaDebito);
  // La fila del crédito liga el pool y nunca liga cuenta; la del débito nunca lleva pool ni gracia.
  assert.equal(porId.get('tarjeta-credito')?.cuentaId, null);
  assert.equal(porId.get('tarjeta-credito')?.poolId, poolCredito.id);
  assert.equal(porId.get('tarjeta-credito')?.diasDeGracia, 10);
  assert.equal(porId.get('tarjeta-debito')?.poolId, null);
  assert.equal(porId.get('tarjeta-debito')?.diasDeGracia, null);
  assert.equal(porId.get('tarjeta-debito')?.cuentaId, cuentaAhorro.id);
  // El débito se liga a una cuenta que existe de verdad en el store (la app auto-crea con saldo inicial 0).
  const cuentas = await cuentasDelAlmacenamiento(store);
  assert.ok(cuentas.some((cuenta) => cuenta.id === cuentaAhorro.id));
});

test('LWW e idempotencia de la tarjeta: un push más viejo no sobrescribe y el mismo push no duplica', async () => {
  const store = storeCableado();
  await store.guardarPool(filaDePool(poolCredito));
  const filaCredito = filaDeTarjeta(tarjetaCredito);
  await store.guardarTarjeta(filaCredito);
  const pushMasViejo: Tarjeta = Object.freeze({ ...filaCredito, nombre: 'Más vieja', actualizadoEn: filaCredito.actualizadoEn - 1_000 });
  await store.guardarTarjeta(pushMasViejo);
  assert.deepStrictEqual(await store.obtenerTarjetasPorLibro(LIBRO_ID), [filaCredito]);
  await store.guardarTarjeta(filaCredito);
  assert.deepStrictEqual(await store.obtenerTarjetasPorLibro(LIBRO_ID), [filaCredito]);
});

test('un pool de crédito con dos tarjetas se escribe y se lee exacto, y el límite disponible se calcula con el dominio', async () => {
  const store = storeCableado();
  const filaPool = filaDePool(poolCredito);
  await store.guardarPool(filaPool);
  const tarjetaHermana = Object.freeze(
    crearTarjeta('tarjeta-hermana', 'Crédito Hermana', 'credito', 'CRC', 15, poolCredito.id, 5, undefined, T0 + 22),
  );
  await store.guardarTarjeta(filaDeTarjeta(tarjetaCredito));
  await store.guardarTarjeta(filaDeTarjeta(tarjetaHermana));
  const pools = await store.obtenerPoolsPorLibro(LIBRO_ID);
  assert.deepStrictEqual(pools, [filaPool]);
  const tarjetas = await store.obtenerTarjetasPorLibro(LIBRO_ID);
  assert.deepStrictEqual(tarjetas, [filaDeTarjeta(tarjetaCredito), filaDeTarjeta(tarjetaHermana)]);
  assert.ok(tarjetas.every((fila) => fila.poolId === poolCredito.id));
  assert.ok(tarjetas.every((fila) => fila.tipo === 'credito'));
  // Las filas leídas del store se reconstruyen como entidades del dominio y el disponible se calcula con ellas.
  const poolDominio = crearPool(filaPool.id, filaPool.nombre, filaPool.moneda, crearMoneda(filaPool.moneda, filaPool.limite), filaPool.actualizadoEn);
  const tarjetasDominio = tarjetas.map((fila) =>
    crearTarjeta(fila.id, fila.nombre, fila.tipo, fila.moneda, fila.diaDeCorte, fila.poolId ?? undefined, fila.diasDeGracia ?? undefined, fila.cuentaId ?? undefined, fila.actualizadoEn),
  );
  const gastoDeHermana: GastoDeTarjeta = Object.freeze({ tarjetaId: 'tarjeta-hermana', monto: crearMoneda('CRC', 120_000) });
  assert.deepStrictEqual(limiteDisponibleDelPool(poolDominio, tarjetasDominio, [gastoDeHermana]), crearMoneda('CRC', 380_000));
  assert.deepStrictEqual(limiteDisponibleDelPool(poolDominio, tarjetasDominio, []), crearMoneda('CRC', 500_000));
});