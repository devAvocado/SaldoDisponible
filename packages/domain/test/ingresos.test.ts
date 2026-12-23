import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crearIngresoPuntual,
  crearIngresoRecurrente,
  instanciasVencidas,
  esInstanciaDeSerie,
  totalDeIngresosPorMoneda,
} from '../src/ingresos.ts';
import { crearMoneda } from '../src/money.ts';

const ms = (anio: number, mes: number, dia: number): number => Date.UTC(anio, mes, dia);

test('crearIngresoPuntual valida monto, cuenta, fecha e id', () => {
  const ingreso = crearIngresoPuntual('i1', crearMoneda('CRC', 1500), 'c1', ms(2026, 0, 15), 100);
  assert.equal(ingreso.id, 'i1');
  assert.equal(ingreso.cuentaId, 'c1');
  assert.equal(ingreso.monto.amount, 1500);
  assert.equal(ingreso.fecha, ms(2026, 0, 15));
  assert.ok(Object.isFrozen(ingreso));

  assert.throws(() => crearIngresoPuntual('', crearMoneda('CRC', 1), 'c1', ms(2026, 0, 1)), /id/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 1), '', ms(2026, 0, 1)), /cuenta/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 0), 'c1', ms(2026, 0, 1)), /monto/);
  const negativo = Object.freeze({ currency: 'CRC' as const, amount: -100 });
  assert.throws(() => crearIngresoPuntual('i1', negativo, 'c1', ms(2026, 0, 1)), /monto/);
  const decimal = Object.freeze({ currency: 'CRC' as const, amount: 1.5 });
  assert.throws(() => crearIngresoPuntual('i1', decimal, 'c1', ms(2026, 0, 1)), /entero/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 1), 'c1', Number.NaN), /fecha/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 1), 'c1', -5), /fecha/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 1), 'c1', new Date('no-existe')), /fecha/);
  assert.throws(() => crearIngresoPuntual('i1', crearMoneda('CRC', 1), 'c1', ms(2026, 0, 1), 1.5), /actualizadoEn/);
});

test('crearIngresoRecurrente valida frecuencia y congelado', () => {
  const serie = crearIngresoRecurrente(
    's1',
    crearMoneda('CRC', 5000),
    'c1',
    'quincenal',
    ms(2026, 0, 10),
    200,
  );
  assert.equal(serie.frecuencia, 'quincenal');
  assert.equal(serie.fechaInicio, ms(2026, 0, 10));
  assert.ok(Object.isFrozen(serie));

  assert.throws(
    () => crearIngresoRecurrente('s1', crearMoneda('CRC', 1), 'c1', 'diario', ms(2026, 0, 1)),
    /frecuencia/,
  );
  assert.throws(() => crearIngresoRecurrente('s1', crearMoneda('CRC', 0), 'c1', 'mensual', ms(2026, 0, 1)), /monto/);
});

test('semanal: fechaInicio + 7 días dentro del horizonte', () => {
  const serie = crearIngresoRecurrente('s1', crearMoneda('CRC', 1000), 'c1', 'semanal', ms(2026, 0, 5));
  const instancias = instanciasVencidas(serie, ms(2026, 0, 20));
  assert.equal(instancias.length, 4);
  assert.deepEqual(
    instancias.map((instance) => instance.fecha),
    [ms(2026, 0, 5), ms(2026, 0, 12), ms(2026, 0, 19), ms(2026, 0, 26)],
  );
  assert.ok(instancias.every((instance) => Object.isFrozen(instance)));
});

test('quincenal: días 1 y 15 anclados al calendario', () => {
  const serie = crearIngresoRecurrente('s1', crearMoneda('CRC', 1000), 'c1', 'quincenal', ms(2026, 0, 10));
  const instancias = instanciasVencidas(serie, ms(2026, 1, 10));
  assert.deepEqual(
    instancias.map((instance) => instance.fecha),
    [ms(2026, 0, 15), ms(2026, 1, 1), ms(2026, 1, 15)],
  );

  const desdeEl1 = crearIngresoRecurrente('s2', crearMoneda('CRC', 1000), 'c1', 'quincenal', ms(2026, 0, 1));
  assert.deepEqual(
    instanciasVencidas(desdeEl1, ms(2026, 0, 16)).map((instance) => instance.fecha),
    [ms(2026, 0, 1), ms(2026, 0, 15)],
  );

  const desdeEl15 = crearIngresoRecurrente('s3', crearMoneda('CRC', 1000), 'c1', 'quincenal', ms(2026, 0, 15));
  assert.deepEqual(
    instanciasVencidas(desdeEl15, ms(2026, 0, 20)).map((instance) => instance.fecha),
    [ms(2026, 0, 15)],
  );

  const desdeEl16 = crearIngresoRecurrente('s4', crearMoneda('CRC', 1000), 'c1', 'quincenal', ms(2026, 0, 16));
  assert.deepEqual(instanciasVencidas(desdeEl16, ms(2026, 0, 20)), []);
});

test('mensual: mismo día con clamp al último día del mes', () => {
  const serie = crearIngresoRecurrente('s1', crearMoneda('CRC', 1000), 'c1', 'mensual', ms(2026, 0, 31));
  const instancias = instanciasVencidas(serie, ms(2026, 2, 15));
  assert.deepEqual(
    instancias.map((instance) => instance.fecha),
    [ms(2026, 0, 31), ms(2026, 1, 28), ms(2026, 2, 31)],
  );

  const bisiesto = crearIngresoRecurrente('s2', crearMoneda('CRC', 1000), 'c1', 'mensual', ms(2028, 0, 31));
  assert.deepEqual(
    instanciasVencidas(bisiesto, ms(2028, 2, 1)).map((instance) => instance.fecha),
    [ms(2028, 0, 31), ms(2028, 1, 29), ms(2028, 2, 31)],
  );

  const cruzandoAnio = crearIngresoRecurrente('s3', crearMoneda('CRC', 1000), 'c1', 'mensual', ms(2025, 11, 31));
  assert.deepEqual(
    instanciasVencidas(cruzandoAnio, ms(2026, 1, 10)).map((instance) => instance.fecha),
    [ms(2025, 11, 31), ms(2026, 0, 31), ms(2026, 1, 28)],
  );
});

test('horizonte: hasta hoy + fin del mes actual', () => {
  const serie = crearIngresoRecurrente('s1', crearMoneda('CRC', 1000), 'c1', 'mensual', ms(2026, 0, 31));
  const instancias = instanciasVencidas(serie, ms(2026, 1, 10));
  assert.deepEqual(instancias.map((instance) => instance.fecha), [ms(2026, 0, 31), ms(2026, 1, 28)]);

  const futura = crearIngresoRecurrente('s2', crearMoneda('CRC', 1000), 'c1', 'semanal', ms(2026, 1, 1));
  assert.deepEqual(instanciasVencidas(futura, ms(2026, 0, 10)), []);
});

test('determinismo: mismas entradas → mismos ids y fechas, ids estables', () => {
  const serie = crearIngresoRecurrente('serie-x', crearMoneda('USD', 250), 'c1', 'quincenal', ms(2026, 0, 10));
  const primera = instanciasVencidas(serie, ms(2026, 2, 20));
  const segunda = instanciasVencidas(serie, ms(2026, 2, 20));
  assert.deepEqual(primera, segunda);
  assert.deepEqual(
    primera.map((instance) => instance.id),
    ['serie-x#0', 'serie-x#1', 'serie-x#2', 'serie-x#3', 'serie-x#4'],
  );
  assert.deepEqual(
    primera.map((instance) => instance.fecha),
    [
      ms(2026, 0, 15),
      ms(2026, 1, 1),
      ms(2026, 1, 15),
      ms(2026, 2, 1),
      ms(2026, 2, 15),
    ],
  );
  assert.ok(
    primera.every((instance) => instance.cuentaId === 'c1' && instance.monto.currency === 'USD' && instance.monto.amount === 250),
  );
});

test('esInstanciaDeSerie reconoce la convención de id del generador', () => {
  assert.equal(esInstanciaDeSerie('serie-x#0', 'serie-x'), true);
  assert.equal(esInstanciaDeSerie('serie-x#12', 'serie-x'), true);
  assert.equal(esInstanciaDeSerie('puntual-abc123', 'serie-x'), false);
  assert.equal(esInstanciaDeSerie('serie-y#0', 'serie-x'), false);
  assert.equal(esInstanciaDeSerie('serie-x', 'serie-x'), false);
  assert.equal(esInstanciaDeSerie('pre-serie-x#0', 'serie-x'), false);
});

test('totalDeIngresosPorMoneda agrega por moneda sin mezclar', () => {
  const ingresos = [crearMoneda('CRC', 1000), crearMoneda('USD', 250), crearMoneda('CRC', 500)];
  const totales = totalDeIngresosPorMoneda(ingresos);
  const crc = totales.find((monto) => monto.currency === 'CRC');
  const usd = totales.find((monto) => monto.currency === 'USD');
  assert.equal(crc?.amount, 1500);
  assert.equal(usd?.amount, 250);
  assert.equal(totales.length, 2);

  assert.deepEqual(totalDeIngresosPorMoneda([]), []);
});