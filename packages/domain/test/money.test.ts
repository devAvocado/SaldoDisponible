import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crearMoneda,
  sumar,
  restar,
  repartirEnPeriodos,
  convertir,
} from '../src/money.ts';

test('crearMoneda solo acepta enteros en minor units de cada moneda', () => {
  const colones = crearMoneda('CRC', 1500);
  assert.equal(colones.currency, 'CRC');
  assert.equal(colones.amount, 1500);

  const centavos = crearMoneda('USD', 199);
  assert.equal(centavos.currency, 'USD');
  assert.equal(centavos.amount, 199);

  assert.throws(() => crearMoneda('CRC', 1.5), /entero/);
  assert.throws(() => crearMoneda('USD', 199.99), /entero/);
  assert.throws(() => crearMoneda('CRC', Number.NaN), /entero/);
  assert.throws(() => crearMoneda('USD', Number.POSITIVE_INFINITY), /entero/);
  assert.throws(() => crearMoneda('CRC', Number.MAX_SAFE_INTEGER + 2), /entero/);
});

test('Money es inmutable: congelado y con campos readonly', () => {
  const monto = crearMoneda('CRC', 1000);
  assert.ok(Object.isFrozen(monto));
});

test('suma y resta nunca producen decimales en ₡ ni en $', () => {
  const sumaColones = sumar(crearMoneda('CRC', 1250), crearMoneda('CRC', 750));
  assert.equal(sumaColones.currency, 'CRC');
  assert.equal(sumaColones.amount, 2000);
  assert.ok(Number.isSafeInteger(sumaColones.amount));

  const sumaCentavos = sumar(crearMoneda('USD', 33), crearMoneda('USD', 67));
  assert.equal(sumaCentavos.amount, 100);
  assert.ok(Number.isSafeInteger(sumaCentavos.amount));

  const restaCentavos = restar(crearMoneda('USD', 4999), crearMoneda('USD', 1000));
  assert.equal(restaCentavos.amount, 3999);
  assert.ok(Number.isSafeInteger(restaCentavos.amount));

  const restaNegativa = restar(crearMoneda('CRC', 100), crearMoneda('CRC', 250));
  assert.equal(restaNegativa.amount, -150);
  assert.ok(Number.isSafeInteger(restaNegativa.amount));
});

test('sumar y resta entre monedas distintas lanzan error: la conversión debe ser explícita', () => {
  assert.throws(
    () => sumar(crearMoneda('CRC', 1000), crearMoneda('USD', 10)),
    /conversión explícita/,
  );
  assert.throws(
    () => restar(crearMoneda('USD', 1000), crearMoneda('CRC', 10)),
    /conversión explícita/,
  );
});

test('reparto de períodos redondea hacia arriba sin decimales, por moneda', () => {
  const partesColones = repartirEnPeriodos(crearMoneda('CRC', 100), 3);
  assert.equal(partesColones.length, 3);
  assert.deepEqual(partesColones.map((parte) => parte.amount), [34, 34, 34]);
  assert.ok(partesColones.every((parte) => Number.isSafeInteger(parte.amount)));
  assert.ok(partesColones.every((parte) => parte.currency === 'CRC'));

  const partesCentavos = repartirEnPeriodos(crearMoneda('USD', 100), 3);
  assert.deepEqual(partesCentavos.map((parte) => parte.amount), [34, 34, 34]);
  assert.ok(partesCentavos.every((parte) => Number.isSafeInteger(parte.amount)));

  const exacto = repartirEnPeriodos(crearMoneda('CRC', 90), 3);
  assert.deepEqual(exacto.map((parte) => parte.amount), [30, 30, 30]);

  const unico = repartirEnPeriodos(crearMoneda('USD', 777), 1);
  assert.equal(unico[0]?.amount, 777);

  assert.throws(() => repartirEnPeriodos(crearMoneda('CRC', 100), 0), /períodos/);
  assert.throws(() => repartirEnPeriodos(crearMoneda('CRC', 100), 2.5), /períodos/);
  assert.throws(() => repartirEnPeriodos(crearMoneda('CRC', 100), -1), /períodos/);
});

test('convertir exige el rate como input explícito y no sobrescribe el original', () => {
  const dolares = crearMoneda('USD', 20000);
  const colones = convertir(dolares, 500, 'CRC');
  assert.equal(colones.currency, 'CRC');
  assert.equal(colones.amount, 100000);
  assert.ok(Number.isSafeInteger(colones.amount));

  assert.equal(dolares.amount, 20000);
  assert.equal(dolares.currency, 'USD');

  const vuelta = convertir(colones, 1 / 500, 'USD');
  assert.equal(vuelta.amount, 20000);

  const redondeado = convertir(crearMoneda('CRC', 999), 0.002, 'USD');
  assert.equal(redondeado.amount, 200);
  assert.ok(Number.isSafeInteger(redondeado.amount));

  const mismaMoneda = convertir(dolares, 500, 'USD');
  assert.equal(mismaMoneda.currency, 'USD');
  assert.equal(mismaMoneda.amount, 20000);

  assert.throws(() => convertir(dolares, 0, 'CRC'), /rate/);
  assert.throws(() => convertir(dolares, -1, 'CRC'), /rate/);
  assert.throws(() => convertir(dolares, Number.NaN, 'CRC'), /rate/);
});