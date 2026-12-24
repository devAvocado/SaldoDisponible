import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGasto, CATEGORIAS_DEFAULT, totalDeGastosPorMoneda } from '../src/gastos.ts';
import { crearMoneda } from '../src/money.ts';

const ms = (anio: number, mes: number, dia: number): number => Date.UTC(anio, mes, dia);

test('crearGasto valida monto, cuenta, categoría, fecha e id', () => {
  const gasto = crearGasto('g1', crearMoneda('CRC', 1500), 'c1', ms(2026, 0, 15), 'Comestible');
  assert.equal(gasto.id, 'g1');
  assert.equal(gasto.cuentaId, 'c1');
  assert.equal(gasto.monto.amount, 1500);
  assert.equal(gasto.categoria, 'Comestible');
  assert.equal(gasto.fecha, ms(2026, 0, 15));
  assert.ok(Object.isFrozen(gasto));

  assert.throws(() => crearGasto('', crearMoneda('CRC', 1), 'c1', ms(2026, 0, 1), 'Otros'), /id/);
  assert.throws(() => crearGasto('g1', crearMoneda('CRC', 1), '', ms(2026, 0, 1), 'Otros'), /cuenta/);
  assert.throws(() => crearGasto('g1', crearMoneda('CRC', 0), 'c1', ms(2026, 0, 1), 'Otros'), /monto/);
  assert.throws(() => crearGasto('g1', crearMoneda('CRC', 1), 'c1', ms(2026, 0, 1), ''), /categoría/);
  assert.throws(() => crearGasto('g1', crearMoneda('CRC', 1), 'c1', ms(2026, 0, 1), '   '), /categoría/);
  assert.throws(() => crearGasto('g1', crearMoneda('CRC', 1), 'c1', -1, 'Otros'), /fecha/);
});

test('los campos opcionales solo aparecen cuando se proveen', () => {
  const minimo = crearGasto('g1', crearMoneda('CRC', 100), 'c1', ms(2026, 0, 1), 'Otros');
  assert.equal('subcategoria' in minimo, false);
  assert.equal('detalle' in minimo, false);
  assert.equal('comercio' in minimo, false);

  const completo = crearGasto(
    'g2',
    crearMoneda('CRC', 200),
    'c1',
    ms(2026, 0, 2),
    'Transporte',
    'Bus',
    'Ruta 1 a oficina',
    'Transporte público',
  );
  assert.equal(completo.subcategoria, 'Bus');
  assert.equal(completo.detalle, 'Ruta 1 a oficina');
  assert.equal(completo.comercio, 'Transporte público');
  assert.ok(Object.isFrozen(completo));
});

test('CATEGORIAS_DEFAULT es la lista fija de 11 categorías', () => {
  assert.equal(CATEGORIAS_DEFAULT.length, 11);
  assert.deepEqual(CATEGORIAS_DEFAULT, [
    'Comestible',
    'Transporte',
    'Entretenimiento',
    'Streaming',
    'Servicios',
    'Vivienda',
    'Educación',
    'Salud',
    'Otros',
    'Comida chatarra',
    'Mascotas',
  ]);
  assert.ok(Object.isFrozen(CATEGORIAS_DEFAULT));
});

test('totalDeGastosPorMoneda agrega por moneda sin mezclar y sin decimales', () => {
  const gastos = [crearMoneda('CRC', 1000), crearMoneda('USD', 250), crearMoneda('CRC', 500)];
  const totales = totalDeGastosPorMoneda(gastos);
  const crc = totales.find((monto) => monto.currency === 'CRC');
  const usd = totales.find((monto) => monto.currency === 'USD');
  assert.equal(crc?.amount, 1500);
  assert.equal(usd?.amount, 250);
  assert.equal(totales.length, 2);
  assert.ok(Number.isInteger(crc?.amount ?? 0));
  assert.ok(Number.isInteger(usd?.amount ?? 0));

  assert.deepEqual(totalDeGastosPorMoneda([]), []);
});