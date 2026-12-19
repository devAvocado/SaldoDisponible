import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crearMoneda,
  sumar,
  restar,
  repartirEnPeriodos,
  convertir,
} from '../src/money.ts';

test('regla crítica: ninguna operación del dinero produce decimales en ₡ ni en $', () => {
  const suma = sumar(crearMoneda('CRC', 33), crearMoneda('CRC', 67));
  assert.ok(Number.isSafeInteger(suma.amount));
  assert.equal(suma.amount, 100);

  const resta = restar(crearMoneda('USD', 100), crearMoneda('USD', 33));
  assert.ok(Number.isSafeInteger(resta.amount));
  assert.equal(resta.amount, 67);

  const partes = repartirEnPeriodos(crearMoneda('CRC', 100), 7);
  assert.ok(partes.every((parte) => Number.isSafeInteger(parte.amount)));

  const convertido = convertir(crearMoneda('CRC', 999), 0.0021, 'USD');
  assert.ok(Number.isSafeInteger(convertido.amount));

  assert.throws(() => crearMoneda('CRC', 1.5), /entero/);
  assert.throws(() => crearMoneda('USD', 199.99), /entero/);
});

test('regla crítica: la moneda es parte del tipo y no se mezclan sin conversión explícita', () => {
  assert.throws(
    () => sumar(crearMoneda('CRC', 1000), crearMoneda('USD', 10)),
    /conversión explícita/,
  );
  assert.throws(
    () => restar(crearMoneda('USD', 1000), crearMoneda('CRC', 10)),
    /conversión explícita/,
  );

  const rutaExplicita = convertir(crearMoneda('CRC', 1000), 0.002, 'USD');
  assert.equal(rutaExplicita.currency, 'USD');
  assert.ok(Number.isSafeInteger(rutaExplicita.amount));
});

test('regla crítica: convertir nunca sobrescribe el original (solo agregación y visualización)', () => {
  const origen = crearMoneda('CRC', 100000);
  const convertido = convertir(origen, 0.002, 'USD');

  assert.notEqual(convertido, origen);
  assert.equal(convertido.currency, 'USD');
  assert.equal(convertido.amount, 20000);

  assert.equal(origen.currency, 'CRC');
  assert.equal(origen.amount, 100000);
  assert.ok(Object.isFrozen(origen));

  const otraVez = convertir(origen, 0.003, 'USD');
  assert.equal(origen.amount, 100000);
  assert.equal(origen.currency, 'CRC');
});

test('regla crítica: la conversión depende solo del rate explícito (fidelidad histórica)', () => {
  const registro = crearMoneda('CRC', 1000);

  const conRateDeRegistrarse = convertir(registro, 0.002, 'USD');
  const conRateDeHoy = convertir(registro, 0.003, 'USD');

  assert.notEqual(conRateDeRegistrarse.amount, conRateDeHoy.amount);

  assert.equal(registro.currency, 'CRC');
  assert.equal(registro.amount, 1000);
  assert.ok(Object.isFrozen(registro));
});
