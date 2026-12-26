import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearTarjeta } from '../src/tarjetas.ts';
import type { TipoDeTarjeta } from '../src/tarjetas.ts';
import { crearMoneda } from '../src/money.ts';

test('la tarjeta de crédito valida y conserva límite, gracia y corte', () => {
  const tarjeta = crearTarjeta('t1', 'Banco Nacional', 'credito', 'CRC', 15, crearMoneda('CRC', 500_000), 10);
  assert.equal(tarjeta.id, 't1');
  assert.equal(tarjeta.nombre, 'Banco Nacional');
  assert.equal(tarjeta.tipo, 'credito');
  assert.equal(tarjeta.moneda, 'CRC');
  assert.equal(tarjeta.diaDeCorte, 15);
  assert.equal(tarjeta.limiteCredito?.amount, 500_000);
  assert.equal(tarjeta.limiteCredito?.currency, 'CRC');
  assert.equal(tarjeta.diasDeGracia, 10);
  assert.equal(tarjeta.cuentaId, undefined);
  assert.ok(Object.isFrozen(tarjeta));
});

test('la tarjeta de crédito rechaza campos ausentes, moneda cruzada y valores inválidos', () => {
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC'), /límite/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 0)), /gracia/);
  assert.throws(
    () => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('USD', 5_000), 10),
    /moneda/,
  );
  const negativo = Object.freeze({ currency: 'CRC' as const, amount: -1 });
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, negativo, 10), /límite/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 0), 1.5), /gracia/);
  assert.throws(() => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 0), -1), /gracia/);
});

test('la tarjeta de débito se liga a una cuenta', () => {
  const tarjeta = crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1');
  assert.equal(tarjeta.tipo, 'debito');
  assert.equal(tarjeta.cuentaId, 'cuenta-1');
  assert.equal(tarjeta.limiteCredito, undefined);
  assert.equal(tarjeta.diasDeGracia, undefined);
  assert.ok(Object.isFrozen(tarjeta));

  assert.throws(() => crearTarjeta('t2', 'Nómina', 'debito', 'CRC'), /cuenta/);
  assert.throws(() => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, undefined, undefined, '   '), /cuenta/);
});

test('la tarjeta de débito rechaza límite y gracia: separación estricta de campos por tipo', () => {
  assert.throws(
    () => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, crearMoneda('CRC', 1_000), undefined, 'cuenta-1'),
    /límite/,
  );
  assert.throws(
    () => crearTarjeta('t2', 'Nómina', 'debito', 'CRC', 15, undefined, 5, 'cuenta-1'),
    /gracia/,
  );
});

test('el día de corte es un entero entre 1 y 28 con defecto 15 para ambos tipos', () => {
  assert.equal(crearTarjeta('t3', 'Débito', 'debito', 'CRC', undefined, undefined, undefined, 'cuenta-1').diaDeCorte, 15);
  assert.equal(crearTarjeta('t4', 'Crédito', 'credito', 'CRC', undefined, crearMoneda('CRC', 0), 0).diaDeCorte, 15);
  assert.equal(crearTarjeta('t5', 'Inicio', 'debito', 'CRC', 1, undefined, undefined, 'cuenta-1').diaDeCorte, 1);
  assert.equal(crearTarjeta('t6', 'Fin', 'credito', 'CRC', 28, crearMoneda('CRC', 0), 0).diaDeCorte, 28);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 0, undefined, undefined, 'cuenta-1'), /corte/);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 29, undefined, undefined, 'cuenta-1'), /corte/);
  assert.throws(() => crearTarjeta('t3', 'Débito', 'debito', 'CRC', 1.5, undefined, undefined, 'cuenta-1'), /corte/);
});

test('validaciones comunes: id, nombre, tipo y actualizadoEn', () => {
  assert.throws(() => crearTarjeta('', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 0), 0), /id/);
  assert.throws(() => crearTarjeta('t1', '   ', 'credito', 'CRC', 15, crearMoneda('CRC', 0), 0), /nombre/);
  const tipoInvalido = 'prepagada' as unknown as TipoDeTarjeta;
  assert.throws(() => crearTarjeta('t1', 'Banco', tipoInvalido, 'CRC', 15, crearMoneda('CRC', 0), 0), /tipo/);
  assert.throws(
    () => crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 0), 0, undefined, 1.5),
    /actualizadoEn/,
  );
});

test('regla crítica: el modelo de la tarjeta no tiene campos de número de tarjeta ni CVV', () => {
  const credito = crearTarjeta('t1', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 500_000), 10);
  assert.deepEqual(Object.keys(credito).sort(), [
    'actualizadoEn',
    'diaDeCorte',
    'diasDeGracia',
    'id',
    'limiteCredito',
    'moneda',
    'nombre',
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

test('monedas ₡ y $ por tarjeta sin mezclar: el límite va en la moneda de la tarjeta', () => {
  const colones = crearTarjeta('t7', 'Banco', 'credito', 'CRC', 15, crearMoneda('CRC', 500_000), 10);
  const dolares = crearTarjeta('t8', 'Chase', 'credito', 'USD', 1, crearMoneda('USD', 10_000), 5);
  assert.equal(colones.moneda, 'CRC');
  assert.equal(colones.limiteCredito?.currency, 'CRC');
  assert.equal(dolares.moneda, 'USD');
  assert.equal(dolares.limiteCredito?.currency, 'USD');
  assert.throws(
    () => crearTarjeta('t9', 'Mixta', 'credito', 'USD', 15, crearMoneda('CRC', 500_000), 10),
    /moneda/,
  );
});
