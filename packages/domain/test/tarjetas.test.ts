import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearTarjeta } from '../src/tarjetas.ts';
import type { TipoDeTarjeta } from '../src/tarjetas.ts';

test('la tarjeta de crédito valida y conserva pool, gracia y corte', () => {
  const tarjeta = crearTarjeta('t1', 'Banco Nacional', 'credito', 'CRC', 15, 'pool-1', 10);
  assert.equal(tarjeta.id, 't1');
  assert.equal(tarjeta.nombre, 'Banco Nacional');
  assert.equal(tarjeta.tipo, 'credito');
  assert.equal(tarjeta.moneda, 'CRC');
  assert.equal(tarjeta.diaDeCorte, 15);
  assert.equal(tarjeta.poolId, 'pool-1');
  assert.equal(tarjeta.diasDeGracia, 10);
  assert.equal(tarjeta.cuentaId, undefined);
  assert.ok(Object.isFrozen(tarjeta));
});

test('la tarjeta de crédito rechaza campos ausentes y valores inválidos', () => {
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC'), /pool/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, '   ', 10), /pool/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1'), /gracia/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 1.5), /gracia/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', -1), /gracia/);
});

test('la tarjeta de débito se liga a una cuenta', () => {
  const tarjeta = crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1');
  assert.equal(tarjeta.tipo, 'debito');
  assert.equal(tarjeta.cuentaId, 'cuenta-1');
  assert.equal(tarjeta.poolId, undefined);
  assert.equal(tarjeta.diasDeGracia, undefined);
  assert.ok(Object.isFrozen(tarjeta));

  assert.throws(() => crearTarjeta('t2', 'Nómina', 'debito', 'CRC'), /cuenta/);
  assert.throws(() => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, undefined, undefined, '   '), /cuenta/);
});

test('la tarjeta de débito rechaza pool y gracia: separación estricta de campos por tipo', () => {
  assert.throws(
    () => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, 'pool-1', undefined, 'cuenta-1'),
    /pool/,
  );
  assert.throws(
    () => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, undefined, 5, 'cuenta-1'),
    /gracia/,
  );
});

test('el día de corte es un entero entre 1 y 28 con defecto 15 para ambos tipos', () => {
  assert.equal(crearTarjeta('t3', 'Débito', 'debito', 'CRC', undefined, undefined, undefined, 'cuenta-1').diaDeCorte, 15);
  assert.equal(crearTarjeta('t4', 'Crédito', 'credito', 'CRC', undefined, 'pool-1', 0).diaDeCorte, 15);
  assert.equal(crearTarjeta('t5', 'Inicio', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1').diaDeCorte, 1);
  assert.equal(crearTarjeta('t6', 'Fin', 'credito', 'CRC', 28, 'pool-1', 0).diaDeCorte, 28);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 0, undefined, undefined, 'cuenta-1'), /corte/);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 29, undefined, undefined, 'cuenta-1'), /corte/);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 1.5, undefined, undefined, 'cuenta-1'), /corte/);
});

test('validaciones comunes: id, nombre, tipo y actualizadoEn', () => {
  assert.throws(() => crearTarjeta('', 'Banco', 'credito', 'CRC', 15, 'pool-1', 0), /id/);
  assert.throws(() => crearTarjeta('t1', '   ', 'credito', 'CRC', 15, 'pool-1', 0), /nombre/);
  const tipoInvalido = 'prepagada' as unknown as TipoDeTarjeta;
  assert.throws(() => crearTarjeta('t1', 'Banco', tipoInvalido, 'CRC', 15, 'pool-1', 0), /tipo/);
  assert.throws(
    () => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 0, undefined, 1.5),
    /actualizadoEn/,
  );
});

test('regla crítica: el modelo de la tarjeta no tiene campos de número de tarjeta ni CVV', () => {
  const credito = crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, 'pool-1', 10);
  assert.deepEqual(Object.keys(credito).sort(), [
    'actualizadoEn',
    'diaDeCorte',
    'diasDeGracia',
    'id',
    'moneda',
    'nombre',
    'poolId',
    'tipo',
  ]);
  const debito = crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1');
  assert.deepEqual(Object.keys(debito).sort(), [
    'actualizadoEn',
    'cuentaId',
    'diaDeCorte',
    'id',
    'moneda',
    'nombre',
    'tipo',
  ]);
});

test('monedas ₡ y $ por tarjeta sin mezclar: el pool vive en la moneda de la tarjeta', () => {
  const colones = crearTarjeta('t7', 'Banco', 'credito', 'CRC', 15, 'pool-crc', 10);
  const dolares = crearTarjeta('t8', 'Chase', 'credito', 'USD', 1, 'pool-usd', 5);
  assert.equal(colones.moneda, 'CRC');
  assert.equal(colones.poolId, 'pool-crc');
  assert.equal(dolares.moneda, 'USD');
  assert.equal(dolares.poolId, 'pool-usd');
});