import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { Currency, TipoDeMovimiento } from '@saldo-disponible/domain';
import type { Registro } from '@saldo-disponible/storage';
import { crearBackendAdapter } from '../src/index.ts';

const URL_BASE = 'http://127.0.0.1:3002';

const TEXTO_SIN_CONEXION =
  'No pudimos conectar con el backend de datos. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_PUSH =
  'No pudimos subir tus cambios al backend. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_PULL =
  'No pudimos traer tus registros del backend. Revisa tu conexión o inténtalo de nuevo.';

const MENSAJE_ENTERO_SEGURO =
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

function respuestaJson(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('16. el transporte real arma la URL con el query codificado y el query vacío sin "?", con Content-Type y sin cuerpo en GET/DELETE', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => respuestaJson([]));
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });

    await adapter.obtenerPorLibro('libro 1');
    await adapter.eliminar('reg-1');
    await adapter.guardar(registro('reg-2', 'libro-1', 'CRC', 100, 1_000));

    assert.equal(fetchMock.mock.callCount(), 3);

    const [urlLectura, opcionesLectura] = fetchMock.mock.calls[0].arguments as [string, RequestInit];
    assert.equal(urlLectura, `${URL_BASE}/registros?libroId=libro%201`);
    assert.equal(opcionesLectura.method, 'GET');
    assert.equal((opcionesLectura.headers as Record<string, string>)['Content-Type'], 'application/json');
    assert.equal(opcionesLectura.body, undefined);

    const [urlEliminar, opcionesEliminar] = fetchMock.mock.calls[1].arguments as [string, RequestInit];
    assert.equal(urlEliminar, `${URL_BASE}/registros/reg-1`);
    assert.equal(opcionesEliminar.method, 'DELETE');
    assert.equal(opcionesEliminar.body, undefined);

    const [urlGuardar, opcionesGuardar] = fetchMock.mock.calls[2].arguments as [string, RequestInit];
    assert.equal(urlGuardar, `${URL_BASE}/registros/reg-2`);
    assert.equal(opcionesGuardar.method, 'PUT');
    assert.deepEqual(JSON.parse(opcionesGuardar.body as string), {
      id: 'reg-2',
      libroId: 'libro-1',
      moneda: 'CRC',
      monto: 100,
      tipoDeMovimiento: 'gasto',
      fecha: 1_000,
      cuentaId: 'cuenta-1',
      actualizadoEn: 1_000,
    });
  } finally {
    fetchMock.mock.restore();
  }
});

test('17. el header Authorization: Bearer aparece solo cuando el getter de token devuelve un token', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => respuestaJson([]));
  try {
    const adapterAnonimo = crearBackendAdapter({ urlBase: URL_BASE });
    await adapterAnonimo.obtenerPorLibro('libro-1');
    const opcionesAnonimo = fetchMock.mock.calls[0].arguments[1] as RequestInit;
    assert.equal((opcionesAnonimo.headers as Record<string, string>)['Authorization'], undefined);

    const obtenerToken = async (): Promise<string | null> => 'jwt-123';
    const adapterConToken = crearBackendAdapter({ urlBase: URL_BASE, obtenerToken });
    await adapterConToken.obtenerPorLibro('libro-1');
    const opcionesConToken = fetchMock.mock.calls[1].arguments[1] as RequestInit;
    assert.equal((opcionesConToken.headers as Record<string, string>)['Authorization'], 'Bearer jwt-123');
  } finally {
    fetchMock.mock.restore();
  }
});

test('18. el transporte real parsea el JSON de la respuesta exitosa y traduce filas a Registro', async () => {
  const fila = {
    id: 'reg-1',
    libroId: 'libro-1',
    moneda: 'CRC',
    monto: 150_000,
    tipoDeMovimiento: 'gasto',
    fecha: 1_000,
    cuentaId: 'cuenta-1',
    actualizadoEn: 2_000,
  };
  const fetchMock = mock.method(globalThis, 'fetch', async () => respuestaJson([fila]));
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    const traidos = await adapter.obtenerPorLibro('libro-1');
    assert.deepEqual(traidos, [fila]);
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test('19. un 204 sin cuerpo deja el cuerpo undefined y las escrituras lo toleran', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    await adapter.eliminar('reg-1');
    await adapter.guardar(registro('reg-2', 'libro-1', 'CRC', 100, 1_000));
    assert.equal(fetchMock.mock.callCount(), 2);
  } finally {
    fetchMock.mock.restore();
  }
});

test('20. los errores con cuerpo texto plano o vacío se mapean a texto de apoyo (mensajeDelCuerpo devuelve null)', async () => {
  let llamada = 0;
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    llamada += 1;
    if (llamada === 1) return new Response('boom sin JSON', { status: 400 });
    return new Response('', { status: 400 });
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    await assert.rejects(adapter.guardar(registro('reg-1', 'libro-1', 'CRC', 100, 1_000)), {
      message: 'No pudimos guardar el gasto en el backend. Revisa tu conexión o inténtalo de nuevo.',
    });
    await assert.rejects(adapter.eliminar('reg-1'), {
      message: 'No pudimos eliminar el registro del backend. Revisa tu conexión o inténtalo de nuevo.',
    });
    assert.equal(llamada, 2);
  } finally {
    fetchMock.mock.restore();
  }
});

test('21. sobre el transporte real el verbatim es solo para entero y check constraint; el resto es texto de apoyo', async () => {
  const mensajes = [
    MENSAJE_ENTERO_SEGURO,
    'violación de check constraint: diaDeCorte debe estar entre 1 y 28',
    'La petición necesita el parámetro "libroId".',
  ];
  let llamada = 0;
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    const mensaje = mensajes[llamada] ?? 'error inesperado';
    llamada += 1;
    return respuestaJson({ mensaje }, 400);
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });

    await assert.rejects(adapter.guardar(registro('reg-1', 'libro-1', 'CRC', 100, 1_000)), {
      message: MENSAJE_ENTERO_SEGURO,
    });
    await assert.rejects(adapter.guardar(registro('reg-2', 'libro-1', 'CRC', 100, 1_000)), {
      message: 'violación de check constraint: diaDeCorte debe estar entre 1 y 28',
    });
    await assert.rejects(adapter.pull('libro-1', 0), { message: TEXTO_PULL });
    await assert.rejects(adapter.guardar(registro('reg-3', 'libro-1', 'CRC', 100, 1_000)), {
      message: 'No pudimos guardar el gasto en el backend. Revisa tu conexión o inténtalo de nuevo.',
    });
    assert.equal(llamada, 4);
  } finally {
    fetchMock.mock.restore();
  }
});

test('22. un fetch que rechaza se captura y lanza el texto de sin conexión', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => {
    throw new Error('network down simulado');
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    await assert.rejects(adapter.obtenerPorLibro('libro-1'), { message: TEXTO_SIN_CONEXION });
    await assert.rejects(adapter.guardar(registro('reg-1', 'libro-1', 'CRC', 100, 1_000)), {
      message: TEXTO_SIN_CONEXION,
    });
    assert.equal(fetchMock.mock.callCount(), 2);
  } finally {
    fetchMock.mock.restore();
  }
});

test('23. el push del ciclo de sync sube el lote mapeado y traduce el resultado del servidor', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async (url: string, opciones?: RequestInit) => {
    assert.equal(url, `${URL_BASE}/registros?libroId=libro-1`);
    assert.equal(opciones?.method, 'POST');
    const enviado = JSON.parse(opciones?.body as string) as Registro[];
    assert.equal(enviado.length, 2);
    assert.equal(enviado[0].id, 'reg-1');
    assert.equal(enviado[1].comercio, 'super');
    return respuestaJson([
      { registroId: 'reg-1', aplicado: true },
      { registroId: 'reg-2', aplicado: false },
    ]);
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    const paraPush = [
      registro('reg-1', 'libro-1', 'CRC', 150_000, 2_000),
      Object.freeze({ ...registro('reg-2', 'libro-1', 'USD', 2_550, 3_000, 'ingreso', 1_500, 'cuenta-2'), comercio: 'super' }),
    ];
    const resultados = await adapter.push(paraPush);
    assert.deepEqual(resultados, [
      { registroId: 'reg-1', aplicado: true },
      { registroId: 'reg-2', aplicado: false },
    ]);
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test('24. el pull del ciclo de sync envía desde y trae los registros actualizados después de ese timestamp', async () => {
  const fila = registro('reg-1', 'pareja', 'CRC', 1_000, 2_000);
  const fetchMock = mock.method(globalThis, 'fetch', async (url: string) => {
    assert.ok(url.startsWith(`${URL_BASE}/registros?libroId=pareja&desde=`));
    return respuestaJson([fila]);
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    const traidos = await adapter.pull('pareja', 0);
    assert.deepEqual(traidos, [fila]);
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test('25. el push de un lote vacío devuelve [] sin enviar ninguna solicitud', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => respuestaJson([]));
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    const resultados = await adapter.push([]);
    assert.deepEqual(resultados, []);
    assert.equal(fetchMock.mock.callCount(), 0);
  } finally {
    fetchMock.mock.restore();
  }
});

test('26. ultimoCambioEn sobre el transporte real devuelve el timestamp del servidor o null', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, `${URL_BASE}/ultimo-cambio?libroId=libro-1`);
    return respuestaJson({ ultimoCambioEn: 1_700_000_000_000 });
  });
  try {
    const adapter = crearBackendAdapter({ urlBase: URL_BASE });
    assert.equal(await adapter.ultimoCambioEn('libro-1'), 1_700_000_000_000);

    const fetchMockNulo = mock.method(globalThis, 'fetch', async () => respuestaJson({}));
    try {
      const adapterNulo = crearBackendAdapter({ urlBase: URL_BASE });
      assert.equal(await adapterNulo.ultimoCambioEn('libro-1'), null);
    } finally {
      fetchMockNulo.mock.restore();
    }
    assert.equal(fetchMock.mock.callCount(), 1);
  } finally {
    fetchMock.mock.restore();
  }
});