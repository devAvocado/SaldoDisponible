import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Frecuencia } from '@saldo-disponible/domain';
import type { Categoria, IngresoRecurrente, Subcategoria } from '@saldo-disponible/storage';
import { crearBackendAdapter } from '../src/index.ts';
import {
  crearTransporteFalso,
  falloDeRed,
  respuestaConError,
  respuestaExitosa,
} from '../src/fake-transport.ts';

const URL_BASE = 'http://127.0.0.1:3002';

const TEXTO_SIN_CONEXION =
  'No pudimos conectar con el backend de datos. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_PULL =
  'No pudimos traer tus registros del backend. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_ULTIMO_CAMBIO =
  'No pudimos consultar la fecha del último cambio del backend. Revisa tu conexión o inténtalo de nuevo.';

function serie(
  id: string,
  libroId: string,
  cuentaId: string,
  monto: number,
  frecuencia: Frecuencia,
  fechaInicio: number,
  actualizadoEn = 1_000,
): IngresoRecurrente {
  return Object.freeze({ id, libroId, cuentaId, monto, moneda: 'CRC', frecuencia, fechaInicio, actualizadoEn });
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

test('12. obtenerIngresosRecurrentesPorLibro lee con su ruta propia y mapea campo a campo', async () => {
  const transporte = crearTransporteFalso();
  const fila = serie('serie-1', 'libro-1', 'cuenta-1', 100_000, 'mensual', 1_000, 2_000);
  transporte.responder = () => respuestaExitosa([fila]);
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const traidas = await adapter.obtenerIngresosRecurrentesPorLibro('libro-1');

  assert.equal(transporte.solicitudes.length, 1);
  assert.equal(transporte.solicitudes[0].metodo, 'GET');
  assert.equal(transporte.solicitudes[0].ruta, '/ingresos-recurrentes');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');
  assert.equal(transporte.solicitudes[0].cuerpo, undefined);
  assert.deepEqual(traidas, [fila]);
});

test('13. obtenerCategoriasPorLibro lee con su ruta propia y mapea con deCategoria', async () => {
  const transporte = crearTransporteFalso();
  const fila = categoria('cat-1', 'libro-1', 'Comida', 2_000);
  transporte.responder = () => respuestaExitosa([fila]);
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const traidas = await adapter.obtenerCategoriasPorLibro('libro-1');

  assert.equal(transporte.solicitudes.length, 1);
  assert.equal(transporte.solicitudes[0].metodo, 'GET');
  assert.equal(transporte.solicitudes[0].ruta, '/categorias');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');
  assert.equal(transporte.solicitudes[0].cuerpo, undefined);
  assert.deepEqual(traidas, [fila]);
});

test('14. obtenerSubcategoriasPorLibro lee con su ruta propia y mapea con deSubcategoria', async () => {
  const transporte = crearTransporteFalso();
  const fila = subcategoria('sub-1', 'libro-1', 'cat-1', 'Restaurantes', 3_000);
  transporte.responder = () => respuestaExitosa([fila]);
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const traidas = await adapter.obtenerSubcategoriasPorLibro('libro-1');

  assert.equal(transporte.solicitudes.length, 1);
  assert.equal(transporte.solicitudes[0].metodo, 'GET');
  assert.equal(transporte.solicitudes[0].ruta, '/subcategorias');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');
  assert.equal(transporte.solicitudes[0].cuerpo, undefined);
  assert.deepEqual(traidas, [fila]);
});

test('15. los fallos de las lecturas se mapean a su texto de apoyo sin contaminarse entre familias', async () => {
  const transporte = crearTransporteFalso();
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  transporte.responder = () => falloDeRed();
  await assert.rejects(adapter.obtenerIngresosRecurrentesPorLibro('libro-1'), { message: TEXTO_SIN_CONEXION });
  await assert.rejects(adapter.obtenerCategoriasPorLibro('libro-1'), { message: TEXTO_SIN_CONEXION });
  await assert.rejects(adapter.obtenerSubcategoriasPorLibro('libro-1'), { message: TEXTO_SIN_CONEXION });

  transporte.responder = () => respuestaConError(404, 'La ruta "/categorias" no existe en el relay.');
  await assert.rejects(adapter.obtenerCategoriasPorLibro('libro-1'), { message: TEXTO_PULL });

  transporte.responder = () => respuestaConError(500, 'error interno del backend');
  await assert.rejects(adapter.ultimoCambioEn('libro-1'), { message: TEXTO_ULTIMO_CAMBIO });
});