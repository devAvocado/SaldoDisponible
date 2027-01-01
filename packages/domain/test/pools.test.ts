import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPool, validarLigaduraTarjetaPool, limiteDisponibleDelPool } from '../src/pools.ts';
import type { GastoDeTarjeta } from '../src/pools.ts';
import { crearTarjeta } from '../src/tarjetas.ts';
import { crearMoneda } from '../src/money.ts';

test('el pool valida y conserva nombre, moneda y límite de la línea de crédito', () => {
  const pool = crearPool('pool-1', 'Línea conjunta', 'CRC', crearMoneda('CRC', 1_000_000), 1_000);
  assert.equal(pool.id, 'pool-1');
  assert.equal(pool.nombre, 'Línea conjunta');
  assert.equal(pool.moneda, 'CRC');
  assert.equal(pool.limiteCredito.amount, 1_000_000);
  assert.equal(pool.limiteCredito.currency, 'CRC');
  assert.equal(pool.actualizadoEn, 1_000);
  assert.ok(Object.isFrozen(pool));
});

test('el pool rechaza campos ausentes, moneda cruzada y valores inválidos', () => {
  assert.throws(() => crearPool('', 'Línea', 'CRC', crearMoneda('CRC', 100)), /id/);
  assert.throws(() => crearPool('pool-1', '   ', 'CRC', crearMoneda('CRC', 100)), /nombre/);
  assert.throws(
    () => crearPool('pool-1', 'Línea', 'CRC', crearMoneda('USD', 100)),
    /moneda/,
  );
  const negativo = Object.freeze({ currency: 'CRC' as const, amount: -1 });
  assert.throws(() => crearPool('pool-1', 'Línea', 'CRC', negativo), /límite/);
  assert.throws(() => crearPool('pool-1', 'Línea', 'CRC', crearMoneda('CRC', 100), 1.5), /actualizadoEn/);
});

test('la ligadura solo permite tarjetas de crédito de la misma moneda', () => {
  const pool = crearPool('pool-1', 'Línea', 'CRC', crearMoneda('CRC', 1_000_000));
  const credito = crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 10);
  validarLigaduraTarjetaPool(credito, pool);
  const debito = crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1');
  assert.throws(() => validarLigaduraTarjetaPool(debito, pool), /crédito/);
  const dolares = crearTarjeta('t3', 'Chase', 'credito', 'USD', 15, 'pool-1', 10);
  assert.throws(() => validarLigaduraTarjetaPool(dolares, pool), /moneda/);
});

test('regla crítica AC2: el límite disponible del pool se descuenta con gasto en cualquiera de sus tarjetas', () => {
  const pool = crearPool('pool-1', 'Línea conjunta', 'CRC', crearMoneda('CRC', 1_000_000));
  const tarjetaA = crearTarjeta('t1', 'Banco Nacional', 'credito', 'CRC', 15, 'pool-1', 10);
  const tarjetaB = crearTarjeta('t2', 'Chase', 'credito', 'CRC', 1, 'pool-1', 5);
  const tarjetas = [tarjetaA, tarjetaB];
  assert.equal(limiteDisponibleDelPool(pool, tarjetas, []).amount, 1_000_000);

  const gastoDeHermana: GastoDeTarjeta = { tarjetaId: 't2', monto: crearMoneda('CRC', 250_000) };
  assert.equal(limiteDisponibleDelPool(pool, tarjetas, [gastoDeHermana]).amount, 750_000);

  const ambos = [
    { tarjetaId: 't1', monto: crearMoneda('CRC', 100_000) },
    { tarjetaId: 't2', monto: crearMoneda('CRC', 50_000) },
  ];
  assert.equal(limiteDisponibleDelPool(pool, tarjetas, ambos).amount, 850_000);
});

test('regla crítica AC2: el resultado es entero de la misma moneda y nunca sobrescribe el pool', () => {
  const pool = crearPool('pool-1', 'Línea', 'USD', crearMoneda('USD', 100_000));
  const tarjeta = crearTarjeta('t1', 'Chase', 'credito', 'USD', 15, 'pool-1', 10);
  const gastos: GastoDeTarjeta[] = [{ tarjetaId: 't1', monto: crearMoneda('USD', 333) }];
  const disponible = limiteDisponibleDelPool(pool, [tarjeta], gastos);
  assert.equal(disponible.currency, 'USD');
  assert.ok(Number.isSafeInteger(disponible.amount));
  assert.equal(disponible.amount, 99_667);
  assert.equal(pool.limiteCredito.amount, 100_000);
  assert.ok(Object.isFrozen(pool));
  assert.ok(Object.isFrozen(disponible));
});

test('regla crítica AC2: un gasto de tarjeta fuera del pool se rechaza (integridad de dinero)', () => {
  const pool = crearPool('pool-1', 'Línea', 'CRC', crearMoneda('CRC', 1_000_000));
  const tarjeta = crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 10);
  assert.throws(
    () => limiteDisponibleDelPool(pool, [tarjeta], [{ tarjetaId: 't-ajena', monto: crearMoneda('CRC', 100) }]),
    /pool/,
  );
});

test('regla crítica AC2: el gasto nunca mezcla monedas con el pool', () => {
  const pool = crearPool('pool-1', 'Línea', 'CRC', crearMoneda('CRC', 1_000_000));
  const tarjeta = crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 10);
  assert.throws(
    () => limiteDisponibleDelPool(pool, [tarjeta], [{ tarjetaId: 't1', monto: crearMoneda('USD', 100) }]),
    /mezclar/,
  );
});