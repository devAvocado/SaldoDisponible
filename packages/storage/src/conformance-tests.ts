import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type { Categoria, Subcategoria } from './catalogo.ts';
import type { Cuenta } from './cuentas.ts';
import type { LocalStore, OnlineAdapter } from './contratos.ts';
import type { IngresoRecurrente } from './ingresos-recurrentes.ts';
import type { Pool } from './pools.ts';
import type { Registro, UsuarioId } from './registro.ts';
import type { Tarjeta } from './tarjetas.ts';

function registro(
  id: string,
  libroId: string,
  moneda: Currency,
  monto: number,
  actualizadoEn: number,
  tipoDeMovimiento: TipoDeMovimiento = 'gasto',
  fecha = 1_000,
  cuentaId = 'cuenta-1',
): Registro {
  return Object.freeze({ id, libroId, moneda, monto, tipoDeMovimiento, fecha, cuentaId, actualizadoEn });
}

function serie(
  id: string,
  libroId: string,
  cuentaId: string,
  monto: number,
  moneda: Currency,
  frecuencia: Frecuencia,
  fechaInicio: number,
  actualizadoEn = 1_000,
): IngresoRecurrente {
  return Object.freeze({ id, libroId, cuentaId, monto, moneda, frecuencia, fechaInicio, actualizadoEn });
}

function cuenta(
  id: string,
  libroId: string,
  nombre: string,
  moneda: Currency,
  saldoInicial: number,
  tasaAnualPorCiento?: number,
  montoMinimo?: number,
  actualizadoEn = 1_000,
): Cuenta {
  return Object.freeze({
    id,
    libroId,
    nombre,
    moneda,
    saldoInicial,
    ...(tasaAnualPorCiento !== undefined ? { tasaAnualPorCiento } : {}),
    ...(montoMinimo !== undefined ? { montoMinimo } : {}),
    actualizadoEn,
  });
}

function pool(
  id: string,
  libroId: string,
  nombre: string,
  moneda: Currency,
  limite: number,
  actualizadoEn = 1_000,
): Pool {
  return Object.freeze({ id, libroId, nombre, moneda, limite, actualizadoEn });
}

function tarjeta(
  id: string,
  libroId: string,
  nombre: string,
  tipo: TipoDeTarjeta,
  moneda: Currency,
  diaDeCorte: number,
  poolId: string | null,
  diasDeGracia: number | null,
  cuentaId: string | null,
  actualizadoEn = 1_000,
): Tarjeta {
  return Object.freeze({ id, libroId, nombre, tipo, moneda, diaDeCorte, poolId, diasDeGracia, cuentaId, actualizadoEn });
}

function categoria(id: string, libroId: string, nombre: string, actualizadoEn = 1_000): Categoria {
  return Object.freeze({ id, libroId, nombre, actualizadoEn });
}

function subcategoria(
  id: string,
  libroId: string,
  categoriaId: string,
  nombre: string,
  actualizadoEn = 1_000,
): Subcategoria {
  return Object.freeze({ id, libroId, categoriaId, nombre, actualizadoEn });
}

export function conformidadLocalStore(obtenerStore: () => LocalStore): void {
  test('dinero entero en minor units por moneda (₡ colones, $ centavos)', async () => {
    const store = obtenerStore();
    await store.guardar(registro('colones', 'personal', 'CRC', 1500, 100));
    await store.guardar(registro('centavos', 'personal', 'USD', 199, 100));
    await store.guardar(registro('grande', 'personal', 'CRC', 4_500_000_000_000, 100));
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.equal(porId.get('colones')?.monto, 1500);
    assert.equal(porId.get('centavos')?.monto, 199);
    assert.equal(porId.get('grande')?.monto, 4_500_000_000_000);
  });

  test('currency en cada registro', async () => {
    const store = obtenerStore();
    await store.guardar(registro('a', 'personal', 'CRC', 100, 1));
    await store.guardar(registro('b', 'conjunto', 'USD', 250, 1));
    const porLibro = await store.obtenerPorLibro('conjunto');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.moneda, 'USD');
    assert.equal(porLibro[0]?.libroId, 'conjunto');
  });

  test('book_id (scope) en cada registro', async () => {
    const store = obtenerStore();
    await store.guardar(registro('p1', 'personal', 'CRC', 500, 1));
    await store.guardar(registro('c1', 'conjunto', 'CRC', 700, 1));
    const personal = await store.obtenerPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.id, 'p1');
  });

  test('updated_at por registro para last-write-wins', async () => {
    const store = obtenerStore();
    await store.guardar(registro('r1', 'personal', 'CRC', 100, 1_000));
    await store.guardar(registro('r1', 'personal', 'CRC', 200, 2_000));
    const todos = await store.obtenerPorLibro('personal');
    assert.equal(todos.length, 1);
    assert.equal(todos[0]?.actualizadoEn, 2_000);
    assert.equal(todos[0]?.monto, 200);
  });

  test('pull desde timestamp trae solo registros con updated_at mayor', async () => {
    const store = obtenerStore();
    await store.guardar(registro('r0', 'personal', 'CRC', 10, 1_000));
    await store.guardar(registro('r1', 'personal', 'CRC', 20, 1_000));
    await store.guardar(registro('r2', 'personal', 'CRC', 30, 2_000));
    await store.guardar(registro('r3', 'conjunto', 'USD', 40, 3_000));
    const cambios = await store.obtenerCambiosDesde('personal', 1_000);
    assert.deepEqual(cambios.map((r) => r.id), ['r2']);
  });

  test('guardar es idempotente por registro y sin transacciones multi-registro', async () => {
    const store = obtenerStore();
    const r1 = registro('r1', 'personal', 'CRC', 100, 1_000);
    await store.guardar(r1);
    await store.guardar(r1);
    const personal = await store.obtenerPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.deepEqual(personal[0], r1);
    await store.guardar(registro('r2', 'conjunto', 'USD', 250, 1_000));
    await assert.rejects(
      store.guardar(registro('r3', 'conjunto', 'CRC', 1.5, 1_000)),
      /entero/,
    );
    const conjunto = await store.obtenerPorLibro('conjunto');
    assert.equal(conjunto.length, 1);
    assert.equal(conjunto[0]?.id, 'r2');
  });

  test('persistencia pura: lecturas no mutan y los datos se devuelven sin transformaciones', async () => {
    const store = obtenerStore();
    const r = registro('r1', 'personal', 'USD', 99, 5_000);
    await store.guardar(r);
    const primera = await store.obtenerPorLibro('personal');
    const segunda = await store.obtenerPorLibro('personal');
    assert.deepEqual(primera, segunda);
    assert.deepEqual(primera[0], r);
    await store.eliminar('r1');
    assert.equal((await store.obtenerPorLibro('personal')).length, 0);
  });

  test('CRUD de cuenta: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const c = cuenta('cuenta-1', 'personal', 'Banco', 'CRC', 1500, 5, 10_000);
    await store.guardarCuenta(c);
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], c);
    await store.eliminarCuenta('cuenta-1');
    assert.equal((await store.obtenerCuentasPorLibro('personal')).length, 0);
  });

  test('cuenta con enteros en saldo inicial y monto mínimo (CHECK por columna)', async () => {
    const store = obtenerStore();
    await store.guardarCuenta(cuenta('cuenta-2', 'personal', 'Efectivo', 'USD', 199));
    await assert.rejects(
      store.guardarCuenta(cuenta('cuenta-3', 'personal', 'Rotas', 'CRC', 1.5)),
      /entero/,
    );
    await assert.rejects(
      store.guardarCuenta(cuenta('cuenta-4', 'personal', 'Rotas', 'CRC', 100, undefined, 2.5)),
      /entero/,
    );
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'cuenta-2');
  });

  test('moneda y scope de libro por cuenta', async () => {
    const store = obtenerStore();
    await store.guardarCuenta(cuenta('cuenta-5', 'personal', 'Banco', 'CRC', 500));
    await store.guardarCuenta(cuenta('cuenta-6', 'conjunto', 'Juntos', 'USD', 250));
    const personal = await store.obtenerCuentasPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.moneda, 'CRC');
    assert.equal(personal[0]?.libroId, 'personal');
    const conjunto = await store.obtenerCuentasPorLibro('conjunto');
    assert.equal(conjunto[0]?.moneda, 'USD');
  });

  test('cuenta con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    const vieja = cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 100, 3, undefined, 1_000);
    await store.guardarCuenta(vieja);
    await store.guardarCuenta(cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 200, 5, undefined, 2_000));
    const porLibro = await store.obtenerCuentasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.saldoInicial, 200);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarCuenta(cuenta('cuenta-7', 'personal', 'Banco', 'CRC', 50, undefined, undefined, 1_500));
    const tras = await store.obtenerCuentasPorLibro('personal');
    assert.equal(tras[0]?.saldoInicial, 200);
  });

  test('CRUD de pool: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const p = pool('pool-1', 'personal', 'Línea principal', 'CRC', 2_000_000);
    await store.guardarPool(p);
    const porLibro = await store.obtenerPoolsPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], p);
    await store.eliminarPool('pool-1');
    assert.equal((await store.obtenerPoolsPorLibro('personal')).length, 0);
  });

  test('pool rechaza límite no entero (validación del adapter) y negativo (CHECK por columna)', async () => {
    const store = obtenerStore();
    await store.guardarPool(pool('pool-2', 'personal', 'Línea sana', 'USD', 50_000));
    await assert.rejects(
      store.guardarPool(pool('pool-3', 'personal', 'Rotas', 'CRC', 1.5)),
      /entero/,
    );
    await assert.rejects(
      store.guardarPool(pool('pool-4', 'personal', 'Rotas', 'CRC', -1)),
      /CHECK/,
    );
    const porLibro = await store.obtenerPoolsPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'pool-2');
  });

  test('pool con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    await store.guardarPool(pool('pool-5', 'personal', 'Línea vieja', 'CRC', 500_000, 1_000));
    await store.guardarPool(pool('pool-5', 'personal', 'Línea nueva', 'USD', 100_000, 2_000));
    const porLibro = await store.obtenerPoolsPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.limite, 100_000);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarPool(pool('pool-5', 'personal', 'Línea vieja', 'CRC', 50_000, 1_500));
    const tras = await store.obtenerPoolsPorLibro('personal');
    assert.equal(tras[0]?.limite, 100_000);
  });

  test('guardar el mismo pool dos veces es idempotente', async () => {
    const store = obtenerStore();
    const p = pool('pool-6', 'personal', 'Línea', 'CRC', 1_000_000);
    await store.guardarPool(p);
    await store.guardarPool(p);
    const porLibro = await store.obtenerPoolsPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], p);
  });

  test('varias tarjetas de crédito comparten el mismo pool', async () => {
    const store = obtenerStore();
    await store.guardarPool(pool('pool-7', 'personal', 'Línea común', 'CRC', 3_000_000));
    await store.guardarTarjeta(tarjeta('tarjeta-1', 'personal', 'Crédito A', 'credito', 'CRC', 15, 'pool-7', 10, null));
    await store.guardarTarjeta(tarjeta('tarjeta-2', 'personal', 'Crédito B', 'credito', 'CRC', 20, 'pool-7', 5, null));
    const tarjetas = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(tarjetas.length, 2);
    assert.equal(new Set(tarjetas.map((t) => t.poolId)).size, 1, 'las dos tarjetas ligan el mismo pool');
    assert.equal((await store.obtenerPoolsPorLibro('personal')).length, 1, 'el pool es una sola línea de crédito');
  });

  test('CRUD de tarjeta: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const t = tarjeta('tarjeta-3', 'personal', 'Banco Nacional', 'credito', 'CRC', 15, 'pool-1', 10, null);
    await store.guardarTarjeta(t);
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], t);
    await store.eliminarTarjeta('tarjeta-3');
    assert.equal((await store.obtenerTarjetasPorLibro('personal')).length, 0);
  });

  test('tarjeta rechaza no-enteros en gracia (validación del adapter) y negativos (CHECK por columna)', async () => {
    const store = obtenerStore();
    await store.guardarTarjeta(tarjeta('tarjeta-4', 'personal', 'Débito Nómina', 'debito', 'CRC', 1, null, null, 'cuenta-1'));
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-5', 'personal', 'Rotas', 'credito', 'CRC', 15, 'pool-1', 2.5, null)),
      /entero/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-6', 'personal', 'Rotas', 'credito', 'CRC', 15, 'pool-1', -5, null)),
      /CHECK/,
    );
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'tarjeta-4');
  });

  test('el día de corte queda entre 1 y 28 (CHECK en la columna)', async () => {
    const store = obtenerStore();
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-5', 'personal', 'Rotas', 'credito', 'CRC', 0, 'pool-1', 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-6', 'personal', 'Rotas', 'credito', 'CRC', 29, 'pool-1', 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-7', 'personal', 'Rotas', 'credito', 'CRC', 1.5, 'pool-1', 10, null)),
      /CHECK/,
    );
    assert.equal((await store.obtenerTarjetasPorLibro('personal')).length, 0);
  });

  test('tarjeta con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    await store.guardarTarjeta(tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 10, 'pool-1', 5, null, 1_000));
    await store.guardarTarjeta(tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 20, 'pool-1', 10, null, 2_000));
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.diaDeCorte, 20);
    assert.equal(porLibro[0]?.poolId, 'pool-1');
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarTarjeta(tarjeta('tarjeta-8', 'personal', 'Banco', 'credito', 'CRC', 5, 'pool-1', 0, null, 1_500));
    const tras = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(tras[0]?.diaDeCorte, 20);
  });

  test('guardar la misma tarjeta dos veces es idempotente', async () => {
    const store = obtenerStore();
    const t = tarjeta('tarjeta-9', 'personal', 'Débito', 'debito', 'USD', 1, null, null, 'cuenta-1');
    await store.guardarTarjeta(t);
    await store.guardarTarjeta(t);
    const porLibro = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], t);
  });

  test('moneda y scope de libro por tarjeta: ₡ y $ conviven sin mezclar', async () => {
    const store = obtenerStore();
    await store.guardarTarjeta(tarjeta('tarjeta-10', 'personal', 'Banco', 'credito', 'CRC', 15, 'pool-1', 10, null));
    await store.guardarTarjeta(tarjeta('tarjeta-11', 'conjunto', 'Chase', 'credito', 'USD', 1, 'pool-2', 5, null));
    const personal = await store.obtenerTarjetasPorLibro('personal');
    assert.equal(personal.length, 1);
    assert.equal(personal[0]?.moneda, 'CRC');
    assert.equal(personal[0]?.libroId, 'personal');
    const conjunto = await store.obtenerTarjetasPorLibro('conjunto');
    assert.equal(conjunto[0]?.moneda, 'USD');
  });

  test('los campos por tipo viajan con separación estricta: crédito liga pool y débito liga cuenta', async () => {
    const store = obtenerStore();
    const credito = tarjeta('tarjeta-12', 'personal', 'Crédito', 'credito', 'CRC', 15, 'pool-1', 10, null);
    const debito = tarjeta('tarjeta-13', 'personal', 'Débito', 'debito', 'CRC', 1, null, null, 'cuenta-1');
    await store.guardarTarjeta(credito);
    await store.guardarTarjeta(debito);
    const porId = new Map((await store.obtenerTarjetasPorLibro('personal')).map((t) => [t.id, t]));
    assert.deepEqual(porId.get('tarjeta-12'), credito);
    assert.equal(porId.get('tarjeta-12')?.cuentaId, null);
    assert.deepEqual(porId.get('tarjeta-13'), debito);
    assert.equal(porId.get('tarjeta-13')?.poolId, null);
    assert.equal(porId.get('tarjeta-13')?.diasDeGracia, null);
  });

  test('el CHECK tipo↔pool rechaza crédito sin pool y débito con pool', async () => {
    const store = obtenerStore();
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-14', 'personal', 'Crédito sin línea', 'credito', 'CRC', 15, null, 10, null)),
      /CHECK/,
    );
    await assert.rejects(
      store.guardarTarjeta(tarjeta('tarjeta-15', 'personal', 'Débito con línea', 'debito', 'CRC', 1, 'pool-1', null, null)),
      /CHECK/,
    );
    assert.equal((await store.obtenerTarjetasPorLibro('personal')).length, 0);
  });

  test('tipoDeMovimiento, fecha y cuentaId viajan en cada registro', async () => {
    const store = obtenerStore();
    const ingreso = registro('ing1', 'personal', 'CRC', 1500, 1_000, 'ingreso', 5_000, 'cuenta-1');
    await store.guardar(ingreso);
    await store.guardar(registro('gas1', 'personal', 'CRC', 300, 2_000));
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing1'), ingreso);
    assert.equal(porId.get('ing1')?.tipoDeMovimiento, 'ingreso');
    assert.equal(porId.get('ing1')?.fecha, 5_000);
    assert.equal(porId.get('ing1')?.cuentaId, 'cuenta-1');
    assert.equal(porId.get('gas1')?.tipoDeMovimiento, 'gasto');
    const cambios = await store.obtenerCambiosDesde('personal', 0);
    assert.equal(cambios.length, 2);
    const tipos = cambios.map((r) => r.tipoDeMovimiento).sort();
    assert.deepEqual(tipos, ['gasto', 'ingreso']);
  });

  test('los campos de gasto (categoría, subcategoría, detalle, comercio) viajan sin transformación', async () => {
    const store = obtenerStore();
    const gasto: Registro = Object.freeze({
      ...registro('gas-campos', 'personal', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
      detalle: 'Dos cafés y un sándwich',
      comercio: 'Soda La Chanchita',
    });
    await store.guardar(gasto);
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('gas-campos'), gasto);
    const cambios = await store.obtenerCambiosDesde('personal', 0);
    assert.deepEqual(cambios.find((r) => r.id === 'gas-campos'), gasto);
  });

  test('un registro sin los campos nuevos (ingreso) sigue funcionando', async () => {
    const store = obtenerStore();
    const ingreso: Registro = Object.freeze({
      ...registro('ing-sin-campos', 'personal', 'USD', 250, 2_000, 'ingreso'),
    });
    await store.guardar(ingreso);
    const todos = await store.obtenerPorLibro('personal');
    const porId = new Map(todos.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing-sin-campos'), ingreso);
    assert.equal('categoria' in (porId.get('ing-sin-campos') as Registro), false);
    assert.equal('comercio' in (porId.get('ing-sin-campos') as Registro), false);
  });

  test('CRUD de ingreso recurrente: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const s = serie('serie-1', 'personal', 'cuenta-1', 5000, 'CRC', 'quincenal', 20_000);
    await store.guardarIngresoRecurrente(s);
    const porLibro = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], s);
    await store.guardarIngresoRecurrente(serie('serie-2', 'conjunto', 'cuenta-2', 250, 'USD', 'mensual', 30_000));
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 1);
    await store.eliminarIngresoRecurrente('serie-1');
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('conjunto')).length, 1);
  });

  test('serie con enteros en monto y fechaInicio (CHECK por columna) y LWW en una sola sentencia', async () => {
    const store = obtenerStore();
    await assert.rejects(
      store.guardarIngresoRecurrente(serie('serie-3', 'personal', 'cuenta-1', 1.5, 'CRC', 'mensual', 20_000)),
      /entero/,
    );
    await assert.rejects(
      store.guardarIngresoRecurrente(serie('serie-3', 'personal', 'cuenta-1', 5000, 'CRC', 'mensual', 20_000.5)),
      /entero/,
    );
    assert.equal((await store.obtenerIngresosRecurrentesPorLibro('personal')).length, 0);
    const vieja = serie('serie-4', 'personal', 'cuenta-1', 100, 'CRC', 'semanal', 10_000, 1_000);
    await store.guardarIngresoRecurrente(vieja);
    await store.guardarIngresoRecurrente(serie('serie-4', 'personal', 'cuenta-1', 200, 'CRC', 'semanal', 10_000, 2_000));
    const porLibro = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.monto, 200);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarIngresoRecurrente(serie('serie-4', 'personal', 'cuenta-1', 50, 'CRC', 'semanal', 10_000, 1_500));
    const tras = await store.obtenerIngresosRecurrentesPorLibro('personal');
    assert.equal(tras[0]?.monto, 200);
  });

  test('CRUD de categoría: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    const cat = categoria('cat-1', 'personal', 'Comestible');
    await store.guardarCategoria(cat);
    const porLibro = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], cat);
    await store.guardarCategoria(categoria('cat-2', 'conjunto', 'Transporte'));
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 1);
    await store.eliminarCategoria('cat-1');
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerCategoriasPorLibro('conjunto')).length, 1);
  });

  test('categoría con last-write-wins por actualizadoEn y una sola sentencia por guardar', async () => {
    const store = obtenerStore();
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Comestible', 1_000));
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Alimentos', 2_000));
    const porLibro = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Alimentos');
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await store.guardarCategoria(categoria('cat-3', 'personal', 'Comestible', 1_500));
    const tras = await store.obtenerCategoriasPorLibro('personal');
    assert.equal(tras[0]?.nombre, 'Alimentos');
  });

  test('CRUD de subcategoría: crear, leer por libro y eliminar', async () => {
    const store = obtenerStore();
    await store.guardarCategoria(categoria('cat-1', 'personal', 'Comestible'));
    const sub = subcategoria('sub-1', 'personal', 'cat-1', 'Café');
    await store.guardarSubcategoria(sub);
    const porLibro = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], sub);
    await store.guardarSubcategoria(subcategoria('sub-2', 'conjunto', 'cat-9', 'Bus'));
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 1);
    await store.eliminarSubcategoria('sub-1');
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerSubcategoriasPorLibro('conjunto')).length, 1);
  });

  test('subcategoría con last-write-wins por actualizadoEn', async () => {
    const store = obtenerStore();
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Café', 1_000));
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Desayuno', 2_000));
    const porLibro = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Desayuno');
    await store.guardarSubcategoria(subcategoria('sub-3', 'personal', 'cat-1', 'Café', 1_500));
    const tras = await store.obtenerSubcategoriasPorLibro('personal');
    assert.equal(tras[0]?.nombre, 'Desayuno');
  });

  test('eliminar una categoría no toca el historial: el gasto conserva su etiqueta de texto', async () => {
    const store = obtenerStore();
    const gasto: Registro = Object.freeze({
      ...registro('gas-cat', 'personal', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
    });
    await store.guardar(gasto);
    await store.guardarCategoria(categoria('cat-1', 'personal', 'Comestible'));
    await store.guardarSubcategoria(subcategoria('sub-1', 'personal', 'cat-1', 'Café'));
    await store.eliminarCategoria('cat-1');
    await store.eliminarSubcategoria('sub-1');
    const todos = await store.obtenerPorLibro('personal');
    assert.deepEqual(todos[0], gasto);
    assert.equal((await store.obtenerCategoriasPorLibro('personal')).length, 0);
    assert.equal((await store.obtenerSubcategoriasPorLibro('personal')).length, 0);
  });
}

export function conformidadOnlineAdapter(obtenerAdapter: (usuarioId: UsuarioId) => OnlineAdapter): void {
  test('conectar sin autenticarse (usuarioId null) es el caso normal', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.desconectar();
  });

  test('pull desde timestamp trae solo registros con updated_at mayor', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.push([registro('r1', 'pareja', 'CRC', 100, 1_000), registro('r2', 'pareja', 'CRC', 200, 2_000)]);
    const desde = await adapter.pull('pareja', 1_000);
    assert.deepEqual(desde.map((r) => r.id), ['r2']);
    const todo = await adapter.pull('pareja', 0);
    assert.equal(todo.length, 2);
    await adapter.desconectar();
  });

  test('push idempotente por registro', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const lote = [registro('r1', 'pareja', 'USD', 250, 1_000), registro('r2', 'pareja', 'CRC', 300, 1_000)];
    const primero = await adapter.push(lote);
    const segundo = await adapter.push(lote);
    assert.deepEqual(segundo, primero);
    const pulled = await adapter.pull('pareja', 0);
    assert.equal(pulled.length, 2);
    await adapter.desconectar();
  });

  test('ultimoCambioEn refleja el máximo de los updated_at del libro', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.push([registro('r1', 'pareja', 'CRC', 100, 1_500), registro('r2', 'pareja', 'CRC', 200, 3_000)]);
    assert.equal(await adapter.ultimoCambioEn('pareja'), 3_000);
    await adapter.desconectar();
  });

  test('tipoDeMovimiento, fecha y cuentaId viajan en push y pull', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const lote = [
      registro('ing1', 'pareja', 'CRC', 1500, 1_000, 'ingreso', 5_000, 'cuenta-1'),
      registro('gas1', 'pareja', 'CRC', 300, 2_000),
    ];
    await adapter.push(lote);
    const pullados = await adapter.pull('pareja', 0);
    const porId = new Map(pullados.map((r) => [r.id, r]));
    assert.deepEqual(porId.get('ing1'), lote[0]);
    assert.equal(porId.get('ing1')?.tipoDeMovimiento, 'ingreso');
    assert.equal(porId.get('ing1')?.fecha, 5_000);
    assert.equal(porId.get('ing1')?.cuentaId, 'cuenta-1');
    assert.equal(porId.get('gas1')?.tipoDeMovimiento, 'gasto');
    await adapter.desconectar();
  });

  test('los campos de gasto viajan en push y pull sin transformación', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const gasto: Registro = Object.freeze({
      ...registro('gas-campos', 'pareja', 'CRC', 1500, 1_000),
      categoria: 'Comestible',
      subcategoria: 'Café',
      detalle: 'Dos cafés y un sándwich',
      comercio: 'Soda La Chanchita',
    });
    await adapter.push([gasto]);
    const pullados = await adapter.pull('pareja', 0);
    assert.deepEqual(pullados.find((r) => r.id === 'gas-campos'), gasto);
    await adapter.desconectar();
  });

  test('guardar directo es idempotente por registro y rechaza no-enteros', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const r = registro('on-directo', 'libro-directo', 'CRC', 1500, 1_000);
    await adapter.guardar(r);
    await adapter.guardar(r);
    const porLibro = await adapter.obtenerPorLibro('libro-directo');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], r);
    await assert.rejects(adapter.guardar(registro('on-directo', 'libro-directo', 'CRC', 1.5, 1_000)), /entero/);
    await adapter.desconectar();
  });

  test('eliminar borra el registro y ya no se ve en obtenerPorLibro ni en pull', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardar(registro('on-borrado', 'libro-borrado', 'CRC', 700, 1_000));
    await adapter.eliminar('on-borrado');
    assert.equal((await adapter.obtenerPorLibro('libro-borrado')).length, 0);
    assert.equal((await adapter.pull('libro-borrado', 0)).length, 0);
    await adapter.desconectar();
  });

  test('push de un registro más viejo no sobrescribe al más nuevo', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.push([registro('on-lww', 'libro-lww', 'CRC', 200, 2_000)]);
    const resultado = await adapter.push([
      Object.freeze({ ...registro('on-lww', 'libro-lww', 'CRC', 99_000, 1_000) }),
    ]);
    assert.equal(resultado[0]?.aplicado, false);
    const pullados = await adapter.pull('libro-lww', 0);
    assert.equal(pullados.length, 1);
    assert.equal(pullados[0]?.monto, 200);
    assert.equal(pullados[0]?.actualizadoEn, 2_000);
    await adapter.desconectar();
  });

  test('CRUD de cuenta: crear, leer por libro y eliminar', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const c = cuenta('on-cuenta-1', 'libro-cuenta', 'Banco', 'CRC', 1500, 5, 10_000);
    await adapter.guardarCuenta(c);
    const porLibro = await adapter.obtenerCuentasPorLibro('libro-cuenta');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], c);
    await adapter.eliminarCuenta('on-cuenta-1');
    assert.equal((await adapter.obtenerCuentasPorLibro('libro-cuenta')).length, 0);
    await adapter.desconectar();
  });

  test('cuenta rechaza no-enteros en saldo inicial y monto mínimo', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarCuenta(cuenta('on-cuenta-2', 'libro-cuenta', 'Efectivo', 'USD', 199));
    await assert.rejects(
      adapter.guardarCuenta(cuenta('on-cuenta-3', 'libro-cuenta', 'Rotas', 'CRC', 1.5)),
      /entero/,
    );
    await assert.rejects(
      adapter.guardarCuenta(cuenta('on-cuenta-4', 'libro-cuenta', 'Rotas', 'CRC', 100, undefined, 2.5)),
      /entero/,
    );
    const porLibro = await adapter.obtenerCuentasPorLibro('libro-cuenta');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'on-cuenta-2');
    await adapter.eliminarCuenta('on-cuenta-2');
    await adapter.desconectar();
  });

  test('cuenta con last-write-wins por actualizadoEn', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarCuenta(cuenta('on-cuenta-5', 'libro-cuenta', 'Banco', 'CRC', 100, 3, undefined, 1_000));
    await adapter.guardarCuenta(cuenta('on-cuenta-5', 'libro-cuenta', 'Banco', 'CRC', 200, 5, undefined, 2_000));
    const porLibro = await adapter.obtenerCuentasPorLibro('libro-cuenta');
    assert.equal(porLibro[0]?.saldoInicial, 200);
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await adapter.guardarCuenta(cuenta('on-cuenta-5', 'libro-cuenta', 'Banco', 'CRC', 50, undefined, undefined, 1_500));
    const tras = await adapter.obtenerCuentasPorLibro('libro-cuenta');
    assert.equal(tras[0]?.saldoInicial, 200);
    await adapter.desconectar();
  });

  test('CRUD de pool: crear, leer por libro y eliminar', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const p = pool('on-pool-1', 'libro-pool', 'Línea principal', 'CRC', 2_000_000);
    await adapter.guardarPool(p);
    const porLibro = await adapter.obtenerPoolsPorLibro('libro-pool');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], p);
    await adapter.eliminarPool('on-pool-1');
    assert.equal((await adapter.obtenerPoolsPorLibro('libro-pool')).length, 0);
    await adapter.desconectar();
  });

  test('pool rechaza límite no entero y negativo', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarPool(pool('on-pool-2', 'libro-pool', 'Línea sana', 'USD', 50_000));
    await assert.rejects(
      adapter.guardarPool(pool('on-pool-3', 'libro-pool', 'Rotas', 'CRC', 1.5)),
      /entero/,
    );
    await assert.rejects(
      adapter.guardarPool(pool('on-pool-4', 'libro-pool', 'Rotas', 'CRC', -1)),
      /check constraint/i,
    );
    const porLibro = await adapter.obtenerPoolsPorLibro('libro-pool');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'on-pool-2');
    await adapter.eliminarPool('on-pool-2');
    await adapter.desconectar();
  });

  test('pool con last-write-wins por actualizadoEn y guardado idempotente', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const nueva = pool('on-pool-5', 'libro-pool', 'Línea nueva', 'USD', 100_000, 2_000);
    await adapter.guardarPool(nueva);
    await adapter.guardarPool(nueva);
    const porLibro = await adapter.obtenerPoolsPorLibro('libro-pool');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], nueva);
    await adapter.guardarPool(pool('on-pool-5', 'libro-pool', 'Línea vieja', 'CRC', 50_000, 1_500));
    const tras = await adapter.obtenerPoolsPorLibro('libro-pool');
    assert.equal(tras[0]?.limite, 100_000);
    assert.equal(tras[0]?.actualizadoEn, 2_000);
    await adapter.desconectar();
  });

  test('varias tarjetas de crédito comparten el mismo pool', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarPool(pool('on-pool-6', 'libro-pool-comun', 'Línea común', 'CRC', 3_000_000));
    await adapter.guardarTarjeta(tarjeta('on-tarjeta-c1', 'libro-pool-comun', 'Crédito A', 'credito', 'CRC', 15, 'on-pool-6', 10, null));
    await adapter.guardarTarjeta(tarjeta('on-tarjeta-c2', 'libro-pool-comun', 'Crédito B', 'credito', 'CRC', 20, 'on-pool-6', 5, null));
    const tarjetas = await adapter.obtenerTarjetasPorLibro('libro-pool-comun');
    assert.equal(tarjetas.length, 2);
    assert.equal(new Set(tarjetas.map((t) => t.poolId)).size, 1, 'las dos tarjetas ligan el mismo pool');
    assert.equal((await adapter.obtenerPoolsPorLibro('libro-pool-comun')).length, 1, 'el pool es una sola línea de crédito');
    await adapter.desconectar();
  });

  test('CRUD de tarjeta: crear, leer por libro y eliminar', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const t = tarjeta('on-tarjeta-1', 'libro-tarjeta', 'Banco Nacional', 'credito', 'CRC', 15, 'on-pool-1', 10, null);
    await adapter.guardarTarjeta(t);
    const porLibro = await adapter.obtenerTarjetasPorLibro('libro-tarjeta');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], t);
    await adapter.eliminarTarjeta('on-tarjeta-1');
    assert.equal((await adapter.obtenerTarjetasPorLibro('libro-tarjeta')).length, 0);
    await adapter.desconectar();
  });

  test('tarjeta rechaza no-enteros en gracia y el día de corte queda entre 1 y 28', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarTarjeta(tarjeta('on-tarjeta-2', 'libro-tarjeta', 'Débito Nómina', 'debito', 'CRC', 1, null, null, 'cuenta-1'));
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-3', 'libro-tarjeta', 'Rotas', 'credito', 'CRC', 15, 'on-pool-1', 2.5, null)),
      /entero/,
    );
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-4', 'libro-tarjeta', 'Rotas', 'credito', 'CRC', 15, 'on-pool-1', -5, null)),
      /check constraint/i,
    );
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-5', 'libro-tarjeta', 'Rotas', 'credito', 'CRC', 0, 'on-pool-1', 10, null)),
      /check constraint/i,
    );
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-6', 'libro-tarjeta', 'Rotas', 'credito', 'CRC', 29, 'on-pool-1', 10, null)),
      /check constraint/i,
    );
    const porLibro = await adapter.obtenerTarjetasPorLibro('libro-tarjeta');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.id, 'on-tarjeta-2');
    await adapter.eliminarTarjeta('on-tarjeta-2');
    await adapter.desconectar();
  });

  test('tarjeta con last-write-wins por actualizadoEn y guardado idempotente', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const nueva = tarjeta('on-tarjeta-8', 'libro-tarjeta', 'Banco', 'credito', 'CRC', 20, 'on-pool-1', 10, null, 2_000);
    await adapter.guardarTarjeta(nueva);
    await adapter.guardarTarjeta(nueva);
    const porLibro = await adapter.obtenerTarjetasPorLibro('libro-tarjeta');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], nueva);
    await adapter.guardarTarjeta(tarjeta('on-tarjeta-8', 'libro-tarjeta', 'Banco', 'credito', 'CRC', 5, 'on-pool-1', 0, null, 1_500));
    const tras = await adapter.obtenerTarjetasPorLibro('libro-tarjeta');
    assert.equal(tras[0]?.diaDeCorte, 20);
    assert.equal(tras[0]?.poolId, 'on-pool-1');
    await adapter.desconectar();
  });

  test('los campos por tipo viajan con separación estricta: crédito liga pool y débito liga cuenta', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const credito = tarjeta('on-tarjeta-9', 'libro-tarjeta', 'Crédito', 'credito', 'CRC', 15, 'on-pool-1', 10, null);
    const debito = tarjeta('on-tarjeta-10', 'libro-tarjeta', 'Débito', 'debito', 'CRC', 1, null, null, 'cuenta-1');
    await adapter.guardarTarjeta(credito);
    await adapter.guardarTarjeta(debito);
    const porId = new Map((await adapter.obtenerTarjetasPorLibro('libro-tarjeta')).map((t) => [t.id, t]));
    assert.deepEqual(porId.get('on-tarjeta-9'), credito);
    assert.equal(porId.get('on-tarjeta-9')?.cuentaId, null);
    assert.deepEqual(porId.get('on-tarjeta-10'), debito);
    assert.equal(porId.get('on-tarjeta-10')?.poolId, null);
    assert.equal(porId.get('on-tarjeta-10')?.diasDeGracia, null);
    await adapter.desconectar();
  });

  test('el CHECK tipo↔pool rechaza crédito sin pool y débito con pool', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-11', 'libro-tarjeta', 'Crédito sin línea', 'credito', 'CRC', 15, null, 10, null)),
      /check constraint/i,
    );
    await assert.rejects(
      adapter.guardarTarjeta(tarjeta('on-tarjeta-12', 'libro-tarjeta', 'Débito con línea', 'debito', 'CRC', 1, 'on-pool-1', null, null)),
      /check constraint/i,
    );
    assert.equal((await adapter.obtenerTarjetasPorLibro('libro-tarjeta')).length, 3);
    await adapter.desconectar();
  });

  test('CRUD de ingreso recurrente con enteros y last-write-wins', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    const s = serie('on-serie-1', 'libro-serie', 'cuenta-1', 5000, 'CRC', 'quincenal', 20_000);
    await adapter.guardarIngresoRecurrente(s);
    const porLibro = await adapter.obtenerIngresosRecurrentesPorLibro('libro-serie');
    assert.equal(porLibro.length, 1);
    assert.deepEqual(porLibro[0], s);
    await assert.rejects(
      adapter.guardarIngresoRecurrente(serie('on-serie-2', 'libro-serie', 'cuenta-1', 1.5, 'CRC', 'mensual', 20_000)),
      /entero/,
    );
    await adapter.guardarIngresoRecurrente(serie('on-serie-1', 'libro-serie', 'cuenta-1', 6000, 'CRC', 'quincenal', 20_000, 2_000));
    const tras = await adapter.obtenerIngresosRecurrentesPorLibro('libro-serie');
    assert.equal(tras.length, 1);
    assert.equal(tras[0]?.monto, 6000);
    await adapter.eliminarIngresoRecurrente('on-serie-1');
    assert.equal((await adapter.obtenerIngresosRecurrentesPorLibro('libro-serie')).length, 0);
    await adapter.desconectar();
  });

  test('CRUD de categoría con last-write-wins', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarCategoria(categoria('on-cat-1', 'libro-categoria', 'Comestible', 1_000));
    await adapter.guardarCategoria(categoria('on-cat-1', 'libro-categoria', 'Alimentos', 2_000));
    const porLibro = await adapter.obtenerCategoriasPorLibro('libro-categoria');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Alimentos');
    assert.equal(porLibro[0]?.actualizadoEn, 2_000);
    await adapter.guardarCategoria(categoria('on-cat-1', 'libro-categoria', 'Comestible', 1_500));
    const tras = await adapter.obtenerCategoriasPorLibro('libro-categoria');
    assert.equal(tras[0]?.nombre, 'Alimentos');
    await adapter.eliminarCategoria('on-cat-1');
    assert.equal((await adapter.obtenerCategoriasPorLibro('libro-categoria')).length, 0);
    await adapter.desconectar();
  });

  test('CRUD de subcategoría con last-write-wins', async () => {
    const adapter = obtenerAdapter(null);
    await adapter.conectar(null);
    await adapter.guardarCategoria(categoria('on-cat-2', 'libro-subcategoria', 'Comestible'));
    await adapter.guardarSubcategoria(subcategoria('on-sub-1', 'libro-subcategoria', 'on-cat-2', 'Café', 1_000));
    await adapter.guardarSubcategoria(subcategoria('on-sub-1', 'libro-subcategoria', 'on-cat-2', 'Desayuno', 2_000));
    const porLibro = await adapter.obtenerSubcategoriasPorLibro('libro-subcategoria');
    assert.equal(porLibro.length, 1);
    assert.equal(porLibro[0]?.nombre, 'Desayuno');
    await adapter.guardarSubcategoria(subcategoria('on-sub-1', 'libro-subcategoria', 'on-cat-2', 'Café', 1_500));
    const tras = await adapter.obtenerSubcategoriasPorLibro('libro-subcategoria');
    assert.equal(tras[0]?.nombre, 'Desayuno');
    await adapter.eliminarSubcategoria('on-sub-1');
    assert.equal((await adapter.obtenerSubcategoriasPorLibro('libro-subcategoria')).length, 0);
    await adapter.desconectar();
  });

  test('user_id acota los datos: dos usuarios no se ven entre sí y null ve todo', async () => {
    const adapterA = obtenerAdapter('usuario-a');
    await adapterA.conectar('usuario-a');
    await adapterA.guardar(registro('on-acotado-a', 'libro-acotado', 'CRC', 100, 1_000));
    await adapterA.desconectar();

    const adapterB = obtenerAdapter('usuario-b');
    await adapterB.conectar('usuario-b');
    await adapterB.guardar(registro('on-acotado-b', 'libro-acotado', 'CRC', 200, 1_000));
    const porLibroB = await adapterB.obtenerPorLibro('libro-acotado');
    assert.equal(porLibroB.length, 1);
    assert.equal(porLibroB[0]?.id, 'on-acotado-b');
    await adapterB.desconectar();

    const adapterSinUsuario = obtenerAdapter(null);
    await adapterSinUsuario.conectar(null);
    const porLibroTodo = await adapterSinUsuario.obtenerPorLibro('libro-acotado');
    assert.equal(porLibroTodo.length, 2);
    await adapterSinUsuario.desconectar();
  });
}