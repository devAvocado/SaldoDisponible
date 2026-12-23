import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearCuenta, saldosPorMoneda, estimacionAnual } from '../src/cuentas.ts';
import { crearMoneda } from '../src/money.ts';

test('crearCuenta valida nombre, saldo inicial, tasa y monto mínimo', () => {
  const cuenta = crearCuenta(
    'c1',
    'Banco',
    crearMoneda('CRC', 1500),
    5,
    crearMoneda('CRC', 10000),
    100,
  );
  assert.equal(cuenta.id, 'c1');
  assert.equal(cuenta.nombre, 'Banco');
  assert.equal(cuenta.saldoInicial.amount, 1500);
  assert.equal(cuenta.tasaAnualPorCiento, 5);
  assert.equal(cuenta.montoMinimo?.amount, 10000);

  assert.throws(() => crearCuenta('', 'Banco', crearMoneda('CRC', 0)), /id/);
  assert.throws(() => crearCuenta('c1', '   ', crearMoneda('CRC', 0)), /nombre/);

  const negativa = Object.freeze({ currency: 'CRC' as const, amount: -1 });
  assert.throws(() => crearCuenta('c1', 'Banco', negativa), /saldo inicial/);
  assert.throws(() => crearCuenta('c1', 'Banco', crearMoneda('CRC', 0), -1), /tasa/);
  assert.throws(() => crearCuenta('c1', 'Banco', crearMoneda('CRC', 0), Number.POSITIVE_INFINITY), /tasa/);
  assert.throws(() => crearCuenta('c1', 'Banco', crearMoneda('CRC', 0), Number.NaN), /tasa/);
  assert.throws(() => crearCuenta('c1', 'Banco', crearMoneda('CRC', 0), undefined, negativa), /monto mínimo/);

  assert.throws(() => crearCuenta('c1', 'Banco', crearMoneda('CRC', 0), undefined, undefined, 1.5), /actualizadoEn/);
});

test('la tasa de interés es informativa: opcional y nunca un monto', () => {
  const cuentaEfectivo = crearCuenta('c1', 'Efectivo', crearMoneda('CRC', 5000));
  assert.equal(cuentaEfectivo.tasaAnualPorCiento, undefined);
  assert.ok(Object.isFrozen(cuentaEfectivo));
});

test('saldosPorMoneda agrega por moneda sin mezclar', () => {
  const cuentas = [
    crearCuenta('c1', 'Banco', crearMoneda('CRC', 1000)),
    crearCuenta('c2', 'Ahorros', crearMoneda('CRC', 250)),
    crearCuenta('c3', 'USD', crearMoneda('USD', 199)),
  ];
  const saldos = saldosPorMoneda(cuentas);
  const crc = saldos.find((monto) => monto.currency === 'CRC');
  const usd = saldos.find((monto) => monto.currency === 'USD');
  assert.equal(crc?.amount, 1250);
  assert.equal(usd?.amount, 199);
  assert.equal(saldos.length, 2);

  assert.deepEqual(saldosPorMoneda([]), []);
});

test('estimacionAnual es pura: redondea a entero de la misma moneda y no toca el saldo', () => {
  const saldo = crearMoneda('CRC', 1500);
  const estimacion = estimacionAnual(saldo, 5);
  assert.equal(estimacion.currency, 'CRC');
  assert.equal(estimacion.amount, 75);
  assert.ok(Number.isSafeInteger(estimacion.amount));
  assert.equal(saldo.amount, 1500);

  const conDecimal = estimacionAnual(crearMoneda('CRC', 33), 3);
  assert.ok(Number.isSafeInteger(conDecimal.amount));
  assert.equal(conDecimal.amount, 1);

  assert.throws(() => estimacionAnual(saldo, -1), /tasa/);
  assert.throws(() => estimacionAnual(saldo, Number.NaN), /tasa/);
  assert.equal(estimacionAnual(saldo, 0).amount, 0);
});

test('regla crítica: la tasa nunca entra en operaciones de dinero ni se persiste como registro', () => {
  const cuenta = crearCuenta('c1', 'Banco', crearMoneda('CRC', 1000), 5);
  const saldo = cuenta.saldoInicial;
  assert.ok(Number.isSafeInteger(saldo.amount));

  const estimacion = estimacionAnual(saldo, cuenta.tasaAnualPorCiento ?? 0);
  assert.equal(saldo.amount, 1000);
  assert.notEqual(estimacion.amount, saldo.amount + (cuenta.tasaAnualPorCiento ?? 0));
});