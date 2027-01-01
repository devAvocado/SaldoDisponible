import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency, Frecuencia, TipoDeMovimiento, TipoDeTarjeta } from '@saldo-disponible/domain';
import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  Pool,
  Registro,
  Subcategoria,
  Tarjeta,
} from '@saldo-disponible/storage';
import { crearBackendAdapter } from '../src/index.ts';
import {
  crearTransporteFalso,
  falloDeRed,
  respuestaConError,
  respuestaExitosa,
  respuestaSinContenido,
} from '../src/fake-transport.ts';

const URL_BASE = 'http://127.0.0.1:3002';

const TEXTO_SIN_CONEXION =
  'No pudimos conectar con el backend de datos. Revisa tu conexión o inténtalo de nuevo.';

const MENSAJE_ENTERO_SEGURO_DE_MONTO =
  'El campo monto debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch.';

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

function pool(id: string, libroId: string, nombre: string, moneda: Currency, limite: number, actualizadoEn = 1_000): Pool {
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

test('1. conectar y desconectar son no-ops puros que no lanzan ni envían solicitudes', async () => {
  const transporte = crearTransporteFalso();
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });
  await adapter.conectar(null);
  await adapter.conectar('usuario-1');
  await adapter.desconectar();
  assert.equal(transporte.solicitudes.length, 0);
});

test('2. round-trip exacto de Registro con y sin los 4 opcionales', async () => {
  const transporte = crearTransporteFalso();
  const guardados: Registro[] = [];
  transporte.responder = (solicitud) => {
    if (solicitud.metodo === 'PUT' && solicitud.ruta.startsWith('/registros/')) {
      guardados.push(solicitud.cuerpo as Registro);
      return respuestaSinContenido();
    }
    if (solicitud.metodo === 'GET' && solicitud.ruta === '/registros') {
      return respuestaExitosa(guardados);
    }
    return respuestaSinContenido();
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const sinOpcionales = registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000);
  const conOpcionales: Registro = Object.freeze({
    ...registro('reg-2', 'libro-1', 'USD', 2_550, 3_000, 'ingreso', 1_500, 'cuenta-2'),
    categoria: 'comida',
    subcategoria: 'restaurantes',
    detalle: 'almuerzo del día',
    comercio: 'supermercado',
  });

  await adapter.guardar(sinOpcionales);
  await adapter.guardar(conOpcionales);

  const cuerpoSinOpcionales = transporte.solicitudes[0].cuerpo as Registro;
  assert.equal('categoria' in cuerpoSinOpcionales, false);
  assert.equal('subcategoria' in cuerpoSinOpcionales, false);
  assert.equal('detalle' in cuerpoSinOpcionales, false);
  assert.equal('comercio' in cuerpoSinOpcionales, false);

  const cuerpoConOpcionales = transporte.solicitudes[1].cuerpo as Registro;
  assert.equal(cuerpoConOpcionales.categoria, 'comida');
  assert.equal(cuerpoConOpcionales.subcategoria, 'restaurantes');
  assert.equal(cuerpoConOpcionales.detalle, 'almuerzo del día');
  assert.equal(cuerpoConOpcionales.comercio, 'supermercado');

  const traidos = await adapter.pull('libro-1', 0);
  assert.deepEqual(traidos, [sinOpcionales, conOpcionales]);
});

test('3. round-trip exacto de Cuenta con montoMinimo y tasaAnualPorCiento en ambas direcciones', async () => {
  const transporte = crearTransporteFalso();
  const guardadas: Cuenta[] = [];
  transporte.responder = (solicitud) => {
    if (solicitud.metodo === 'POST' && solicitud.ruta === '/cuentas') {
      guardadas.push(solicitud.cuerpo as Cuenta);
      return respuestaSinContenido();
    }
    if (solicitud.metodo === 'GET' && solicitud.ruta === '/cuentas') {
      return respuestaExitosa(guardadas);
    }
    return respuestaSinContenido();
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const conOpcionales = cuenta('cuenta-1', 'libro-1', 'Nacional', 'CRC', 500_000, 3.5, 10_000);
  const sinOpcionales = cuenta('cuenta-2', 'libro-1', 'Dollar', 'USD', 100_000);

  await adapter.guardarCuenta(conOpcionales);
  await adapter.guardarCuenta(sinOpcionales);

  const cuerpoCon = transporte.solicitudes[0].cuerpo as Cuenta;
  assert.equal(cuerpoCon.tasaAnualPorCiento, 3.5);
  assert.equal(cuerpoCon.montoMinimo, 10_000);

  const cuerpoSin = transporte.solicitudes[1].cuerpo as Cuenta;
  assert.equal('tasaAnualPorCiento' in cuerpoSin, false);
  assert.equal('montoMinimo' in cuerpoSin, false);
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');
  assert.equal(transporte.solicitudes[1].query.libroId, 'libro-1');

  const traidas = await adapter.obtenerCuentasPorLibro('libro-1');
  assert.deepEqual(traidas, [conOpcionales, sinOpcionales]);
});

test('4. round-trip exacto de Tarjeta con poolId y las claves nullable siempre presentes', async () => {
  const transporte = crearTransporteFalso();
  const guardadas: Tarjeta[] = [];
  transporte.responder = (solicitud) => {
    if (solicitud.metodo === 'POST' && solicitud.ruta === '/tarjetas') {
      guardadas.push(solicitud.cuerpo as Tarjeta);
      return respuestaSinContenido();
    }
    if (solicitud.metodo === 'GET' && solicitud.ruta === '/tarjetas') {
      return respuestaExitosa(guardadas);
    }
    return respuestaSinContenido();
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const credito = tarjeta('tarjeta-1', 'libro-1', 'Crédito', 'credito', 'CRC', 15, 'pool-1', 5, 'cuenta-1');
  const debito = tarjeta('tarjeta-2', 'libro-1', 'Débito', 'debito', 'USD', 1, null, null, 'cuenta-2');

  await adapter.guardarTarjeta(credito);
  await adapter.guardarTarjeta(debito);

  const cuerpoCredito = transporte.solicitudes[0].cuerpo as Tarjeta;
  assert.equal(cuerpoCredito.poolId, 'pool-1');
  assert.equal('limite' in cuerpoCredito, false);
  assert.equal(cuerpoCredito.diasDeGracia, 5);
  assert.equal(cuerpoCredito.cuentaId, 'cuenta-1');

  const cuerpoDebito = transporte.solicitudes[1].cuerpo as Tarjeta;
  assert.ok('poolId' in cuerpoDebito);
  assert.equal(cuerpoDebito.poolId, null);
  assert.equal(cuerpoDebito.diasDeGracia, null);
  assert.equal(cuerpoDebito.cuentaId, 'cuenta-2');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');
  assert.equal(transporte.solicitudes[1].query.libroId, 'libro-1');

  const traidas = await adapter.obtenerTarjetasPorLibro('libro-1');
  assert.deepEqual(traidas, [credito, debito]);

  const fueraDeRango = tarjeta('tarjeta-3', 'libro-1', 'Sin rango', 'credito', 'CRC', 30, 'pool-1', null, null);
  await adapter.guardarTarjeta(fueraDeRango);
  const cuerpoFueraDeRango = transporte.solicitudes[3].cuerpo as Tarjeta;
  assert.equal(cuerpoFueraDeRango.diaDeCorte, 30);
});

test('5. pull siempre envía desde, incluso desde=0', async () => {
  const transporte = crearTransporteFalso();
  const fila = registro('reg-1', 'pareja', 'CRC', 1_000, 2_000);
  transporte.responder = () => respuestaExitosa([fila]);
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const traidos = await adapter.pull('pareja', 0);
  assert.equal(transporte.solicitudes.length, 1);
  assert.equal(transporte.solicitudes[0].metodo, 'GET');
  assert.equal(transporte.solicitudes[0].ruta, '/registros');
  assert.equal(transporte.solicitudes[0].query.libroId, 'pareja');
  assert.equal(transporte.solicitudes[0].query.desde, 0);
  assert.deepEqual(traidos, [fila]);

  await adapter.obtenerPorLibro('pareja');
  assert.equal(transporte.solicitudes.length, 2);
  assert.equal('desde' in transporte.solicitudes[1].query, false);
});

test('6. push envía la lista con las claves camelCase correctas y mapea el resultado', async () => {
  const transporte = crearTransporteFalso();
  transporte.responder = (solicitud) => {
    const cuerpo = solicitud.cuerpo as Registro[];
    return respuestaExitosa(cuerpo.map((fila) => ({ registroId: fila.id, aplicado: true })));
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const paraPush = [
    registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000),
    Object.freeze({ ...registro('reg-2', 'libro-1', 'USD', 2_550, 3_000, 'ingreso', 1_500, 'cuenta-2'), comercio: 'super' }),
  ];

  const resultados = await adapter.push(paraPush);
  assert.deepEqual(resultados, [
    { registroId: 'reg-1', aplicado: true },
    { registroId: 'reg-2', aplicado: true },
  ]);

  const cuerpoEnviado = transporte.solicitudes[0].cuerpo as Registro[];
  assert.deepEqual(cuerpoEnviado, [
    {
      id: 'reg-1',
      libroId: 'libro-1',
      moneda: 'CRC',
      monto: 150_000,
      tipoDeMovimiento: 'gasto',
      fecha: 1_000,
      cuentaId: 'cuenta-1',
      actualizadoEn: 2_000,
    },
    {
      id: 'reg-2',
      libroId: 'libro-1',
      moneda: 'USD',
      monto: 2_550,
      tipoDeMovimiento: 'ingreso',
      fecha: 1_500,
      cuentaId: 'cuenta-2',
      actualizadoEn: 3_000,
      comercio: 'super',
    },
  ]);
  assert.equal(transporte.solicitudes[0].metodo, 'POST');
  assert.equal(transporte.solicitudes[0].ruta, '/registros');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');

  const vacio = await adapter.push([]);
  assert.equal(vacio.length, 0);
  assert.equal(transporte.solicitudes.length, 1);
  vacio.push({ registroId: 'reg-3', aplicado: false });
  assert.equal(vacio.length, 1);
});

test('7. mapeo de errores: verbatim solo para entero y check constraint, resto es texto de apoyo', async () => {
  const transporte = crearTransporteFalso();
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });
  const gasto = registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000);
  const ingreso = registro('reg-2', 'libro-1', 'CRC', 100_000, 3_000, 'ingreso');

  transporte.responder = () => respuestaConError(400, MENSAJE_ENTERO_SEGURO_DE_MONTO);
  await assert.rejects(adapter.guardar(gasto), (error: Error) => {
    assert.equal(error.message, MENSAJE_ENTERO_SEGURO_DE_MONTO);
    return true;
  });

  const mensajeCheck = 'violación de check constraint: diaDeCorte debe estar entre 1 y 28';
  transporte.responder = () => respuestaConError(400, mensajeCheck);
  await assert.rejects(
    adapter.guardarTarjeta(tarjeta('tarjeta-1', 'libro-1', 'T', 'credito', 'CRC', 29, 'pool-1', null, null)),
    (error: Error) => {
      assert.equal(error.message, mensajeCheck);
      return true;
    },
  );

  transporte.responder = () => respuestaConError(404, 'La ruta "/registros/x" no existe en el relay.');
  await assert.rejects(
    adapter.guardar(ingreso),
    (error: Error) => {
      assert.equal(error.message, 'No pudimos guardar el ingreso en el backend. Revisa tu conexión o inténtalo de nuevo.');
      return true;
    },
  );

  transporte.responder = () => respuestaConError(400, 'La petición necesita el parámetro "libroId".');
  await assert.rejects(
    adapter.pull('libro-1', 0),
    (error: Error) => {
      assert.equal(error.message, 'No pudimos traer tus registros del backend. Revisa tu conexión o inténtalo de nuevo.');
      return true;
    },
  );

  transporte.responder = () => respuestaConError(401, 'token JWT inválido');
  await assert.rejects(
    adapter.obtenerCuentasPorLibro('libro-1'),
    (error: Error) => {
      assert.equal(error.message, 'No pudimos traer tus registros del backend. Revisa tu conexión o inténtalo de nuevo.');
      return true;
    },
  );

  transporte.responder = () => falloDeRed();
  await assert.rejects(
    adapter.guardar(gasto),
    (error: Error) => {
      assert.equal(error.message, TEXTO_SIN_CONEXION);
      return true;
    },
  );

  transporte.responder = () => respuestaSinContenido();
  const antes = transporte.solicitudes.length;
  await assert.rejects(
    adapter.guardar(Object.freeze({ ...gasto, monto: 1.5 })),
    (error: Error) => {
      assert.equal(error.message, MENSAJE_ENTERO_SEGURO_DE_MONTO);
      return true;
    },
  );
  assert.equal(transporte.solicitudes.length, antes);
});

test('8. las 14 escrituras propagan el error del servidor en vez de descartar la respuesta', async () => {
  const transporte = crearTransporteFalso();
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });
  const mensajeDeError = 'La petición necesita el parámetro "libroId".';

  const escrituras = [
    {
      nombre: 'guardar',
      texto: 'No pudimos guardar el gasto en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardar(registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000)),
    },
    {
      nombre: 'eliminar',
      texto: 'No pudimos eliminar el registro del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminar('reg-1'),
    },
    {
      nombre: 'guardarCuenta',
      texto: 'No pudimos guardar la cuenta en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarCuenta(cuenta('cuenta-1', 'libro-1', 'C', 'CRC', 100)),
    },
    {
      nombre: 'eliminarCuenta',
      texto: 'No pudimos eliminar la cuenta del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarCuenta('cuenta-1'),
    },
    {
      nombre: 'guardarTarjeta',
      texto: 'No pudimos guardar la tarjeta en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarTarjeta(tarjeta('tarjeta-1', 'libro-1', 'T', 'credito', 'CRC', 15, 'pool-1', null, null)),
    },
    {
      nombre: 'eliminarTarjeta',
      texto: 'No pudimos eliminar la tarjeta del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarTarjeta('tarjeta-1'),
    },
    {
      nombre: 'guardarIngresoRecurrente',
      texto: 'No pudimos guardar el ingreso recurrente en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarIngresoRecurrente(serie('serie-1', 'libro-1', 'cuenta-1', 100_000, 'CRC', 'mensual', 1_000)),
    },
    {
      nombre: 'eliminarIngresoRecurrente',
      texto: 'No pudimos eliminar el ingreso recurrente del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarIngresoRecurrente('serie-1'),
    },
    {
      nombre: 'guardarCategoria',
      texto: 'No pudimos guardar la categoría en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarCategoria(categoria('cat-1', 'libro-1', 'Comida')),
    },
    {
      nombre: 'eliminarCategoria',
      texto: 'No pudimos eliminar la categoría del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarCategoria('cat-1'),
    },
    {
      nombre: 'guardarSubcategoria',
      texto: 'No pudimos guardar la subcategoría en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarSubcategoria(subcategoria('sub-1', 'libro-1', 'cat-1', 'Restaurantes')),
    },
    {
      nombre: 'eliminarSubcategoria',
      texto: 'No pudimos eliminar la subcategoría del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarSubcategoria('sub-1'),
    },
    {
      nombre: 'guardarPool',
      texto: 'No pudimos guardar el pool de crédito en el backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.guardarPool(pool('pool-1', 'libro-1', 'Línea', 'CRC', 1_000_000)),
    },
    {
      nombre: 'eliminarPool',
      texto: 'No pudimos eliminar el pool de crédito del backend. Revisa tu conexión o inténtalo de nuevo.',
      llamar: () => adapter.eliminarPool('pool-1'),
    },
  ];

  assert.equal(escrituras.length, 14);
  transporte.responder = () => respuestaConError(400, mensajeDeError);
  for (const escritura of escrituras) {
    await assert.rejects(
      escritura.llamar(),
      (error: Error) => {
        assert.equal(error.message, escritura.texto);
        return true;
      },
    );
  }
  const postDeFamilia = transporte.solicitudes.filter((solicitud) => solicitud.metodo === 'POST');
  assert.equal(postDeFamilia.length, 6);
  assert.ok(postDeFamilia.every((solicitud) => solicitud.query.libroId === 'libro-1'));
});

test('9. el token se resuelve con el getter asíncrono antes de cada solicitud', async () => {
  const transporteSin = crearTransporteFalso();
  const adapterSin = crearBackendAdapter({ urlBase: URL_BASE, transport: transporteSin });
  await adapterSin.pull('libro-1', 0);
  await adapterSin.guardarCuenta(cuenta('cuenta-1', 'libro-1', 'C', 'CRC', 100));
  assert.equal(transporteSin.solicitudes.length, 2);
  assert.ok(transporteSin.solicitudes.every((solicitud) => solicitud.token === null));

  const transporteCon = crearTransporteFalso();
  let llamadas = 0;
  const obtenerToken = async (): Promise<string | null> => {
    llamadas += 1;
    return 'jwt-123';
  };
  const adapterCon = crearBackendAdapter({ urlBase: URL_BASE, transport: transporteCon, obtenerToken });
  await adapterCon.pull('libro-1', 0);
  await adapterCon.obtenerPorLibro('libro-1');
  assert.equal(llamadas, 2);
  assert.ok(transporteCon.solicitudes.every((solicitud) => solicitud.token === 'jwt-123'));

  const transporteNulo = crearTransporteFalso();
  const adapterNulo = crearBackendAdapter({
    urlBase: URL_BASE,
    transport: transporteNulo,
    obtenerToken: async () => null,
  });
  await adapterNulo.pull('libro-1', 0);
  assert.equal(transporteNulo.solicitudes.length, 1);
  assert.equal(transporteNulo.solicitudes[0].token, null);
});

test('10. los retornos son arrays mutables que el consumidor puede mutar sin error', async () => {
  const transporte = crearTransporteFalso();
  transporte.responder = (solicitud) => {
    if (solicitud.ruta === '/registros') {
      return respuestaExitosa([registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000)]);
    }
    return respuestaExitosa([cuenta('cuenta-1', 'libro-1', 'C', 'CRC', 100)]);
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const cuentas = await adapter.obtenerCuentasPorLibro('libro-1');
  assert.equal(cuentas.length, 1);
  cuentas.push(cuenta('cuenta-2', 'libro-1', 'D', 'USD', 50));
  assert.equal(cuentas.length, 2);

  const cuentasOtraVez = await adapter.obtenerCuentasPorLibro('libro-1');
  assert.equal(cuentasOtraVez.length, 1);

  const registros = await adapter.pull('libro-1', 0);
  assert.equal(registros.length, 1);
  registros.push(registro('reg-2', 'libro-1', 'CRC', 1, 2));
  assert.equal(registros.length, 2);
});

test('11. ultimoCambioEn devuelve el timestamp del servidor o null', async () => {
  const transporte = crearTransporteFalso();
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  transporte.responder = () => respuestaExitosa({ ultimoCambioEn: 1_700_000_000_000 });
  assert.equal(await adapter.ultimoCambioEn('libro-1'), 1_700_000_000_000);
  assert.equal(transporte.solicitudes[0].metodo, 'GET');
  assert.equal(transporte.solicitudes[0].ruta, '/ultimo-cambio');
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');

  transporte.responder = () => respuestaExitosa({ ultimoCambioEn: null });
  assert.equal(await adapter.ultimoCambioEn('libro-1'), null);
});

test('12. round-trip exacto de Pool y sus 3 métodos sobre el transporte', async () => {
  const transporte = crearTransporteFalso();
  const guardados: Pool[] = [];
  const eliminados: string[] = [];
  transporte.responder = (solicitud) => {
    if (solicitud.metodo === 'POST' && solicitud.ruta === '/pools') {
      guardados.push(solicitud.cuerpo as Pool);
      return respuestaSinContenido();
    }
    if (solicitud.metodo === 'GET' && solicitud.ruta === '/pools') {
      return respuestaExitosa(guardados);
    }
    if (solicitud.metodo === 'DELETE' && solicitud.ruta.startsWith('/pools/')) {
      eliminados.push(solicitud.ruta.slice('/pools/'.length));
      return respuestaSinContenido();
    }
    return respuestaSinContenido();
  };
  const adapter = crearBackendAdapter({ urlBase: URL_BASE, transport: transporte });

  const poolUno = pool('pool-1', 'libro-1', 'Línea principal', 'CRC', 2_000_000);
  const poolDos = pool('pool-2', 'libro-1', 'Línea secundaria', 'USD', 50_000);

  await adapter.guardarPool(poolUno);
  await adapter.guardarPool(poolDos);

  const cuerpoUno = transporte.solicitudes[0].cuerpo as Pool;
  assert.deepEqual(cuerpoUno, poolUno);
  assert.equal(transporte.solicitudes[0].query.libroId, 'libro-1');

  const traidos = await adapter.obtenerPoolsPorLibro('libro-1');
  assert.deepEqual(traidos, [poolUno, poolDos]);

  await adapter.eliminarPool('pool-2');
  assert.deepEqual(eliminados, ['pool-2']);

  const poolEnteroNoSeguro = pool('pool-3', 'libro-1', 'Roto', 'CRC', 1.5);
  await assert.rejects(adapter.guardarPool(poolEnteroNoSeguro), (error: Error) => {
    assert.equal(error.message, 'El campo limite debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch.');
    return true;
  });
  const antes = transporte.solicitudes.length;
  await assert.rejects(adapter.guardarPool(poolEnteroNoSeguro));
  assert.equal(transporte.solicitudes.length, antes);
});