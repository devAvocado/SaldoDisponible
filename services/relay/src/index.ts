import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { validarConfiguracion, resolverAdapters } from '@saldo-disponible/storage';
import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  LocalStore,
  OnlineAdapter,
  Registro,
  Subcategoria,
  Tarjeta,
} from '@saldo-disponible/storage';
import { crearPostgresOnlineAdapter } from '@saldo-disponible/storage-adapter-postgres/pg';

const PUERTO = Number(process.env['RELAY_PORT'] ?? '3001');

const CABECERAS_CORS: Readonly<Record<string, string>> = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
});

class ErrorPeticion extends Error {
  readonly codigo: number;

  constructor(codigo: number, mensaje: string) {
    super(mensaje);
    this.codigo = codigo;
  }
}

function storeLocalNoUsado(): LocalStore {
  const noDisponible = (): never => {
    throw new Error('El relay es un servicio solo-online y no usa el store local.');
  };
  const objetivo: Record<string, () => never> = {};
  return new Proxy(objetivo, {
    get() {
      return noDisponible;
    },
  }) as unknown as LocalStore;
}

function responder(respuesta: ServerResponse, codigo: number, cuerpo?: unknown): void {
  for (const [clave, valor] of Object.entries(CABECERAS_CORS)) {
    respuesta.setHeader(clave, valor);
  }
  if (cuerpo === undefined) {
    respuesta.writeHead(codigo);
    respuesta.end();
    return;
  }
  respuesta.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
  respuesta.end(JSON.stringify(cuerpo));
}

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function leerCuerpo(peticion: IncomingMessage): Promise<string> {
  const texto = await new Promise<string>((resolve, reject) => {
    let acumulado = '';
    peticion.setEncoding('utf8');
    peticion.on('data', (fragmento: string) => {
      acumulado += fragmento;
    });
    peticion.on('end', () => resolve(acumulado));
    peticion.on('error', (error: Error) => reject(error));
  });
  return texto;
}

function cuerpoJson(peticion: IncomingMessage): Promise<unknown> {
  return leerCuerpo(peticion).then((texto) => {
    try {
      return JSON.parse(texto);
    } catch {
      throw new ErrorPeticion(400, 'El cuerpo de la petición no es JSON válido.');
    }
  });
}

function pedirLibroId(url: URL): string {
  const libroId = url.searchParams.get('libroId');
  if (libroId === null || libroId.trim() === '') {
    throw new ErrorPeticion(400, 'La petición necesita el parámetro "libroId".');
  }
  return libroId;
}

function pedirNumero(valor: string | null, nombre: string): number {
  if (valor === null || valor.trim() === '') {
    throw new ErrorPeticion(400, `El parámetro "${nombre}" necesita un número.`);
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero)) {
    throw new ErrorPeticion(400, `El parámetro "${nombre}" necesita un número válido.`);
  }
  return numero;
}

function exigirObjeto(cuerpo: unknown, ruta: string): Record<string, unknown> {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorPeticion(400, `El cuerpo de "${ruta}" debe ser un objeto JSON.`);
  }
  return cuerpo as Record<string, unknown>;
}

function pedirSegmento(ruta: string, prefijo: string): string {
  const segmento = ruta.slice(prefijo.length);
  if (segmento === '') {
    throw new ErrorPeticion(400, `La petición necesita el id en la ruta "${prefijo}<id>".`);
  }
  try {
    return decodeURIComponent(segmento);
  } catch {
    throw new ErrorPeticion(400, 'El id de la ruta no está correctamente codificado.');
  }
}

interface FamiliaCRUD {
  readonly obtener: (adapter: OnlineAdapter, libroId: string) => Promise<readonly unknown[]>;
  readonly guardar: (adapter: OnlineAdapter, entidad: Record<string, unknown>) => Promise<void>;
  readonly eliminar: (adapter: OnlineAdapter, id: string) => Promise<void>;
}

const FAMILIAS: Readonly<Record<string, FamiliaCRUD>> = Object.freeze({
  cuentas: {
    obtener: (adapter, libroId) => adapter.obtenerCuentasPorLibro(libroId),
    guardar: (adapter, entidad) => adapter.guardarCuenta(entidad as unknown as Cuenta),
    eliminar: (adapter, id) => adapter.eliminarCuenta(id),
  },
  tarjetas: {
    obtener: (adapter, libroId) => adapter.obtenerTarjetasPorLibro(libroId),
    guardar: (adapter, entidad) => adapter.guardarTarjeta(entidad as unknown as Tarjeta),
    eliminar: (adapter, id) => adapter.eliminarTarjeta(id),
  },
  'ingresos-recurrentes': {
    obtener: (adapter, libroId) => adapter.obtenerIngresosRecurrentesPorLibro(libroId),
    guardar: (adapter, entidad) => adapter.guardarIngresoRecurrente(entidad as unknown as IngresoRecurrente),
    eliminar: (adapter, id) => adapter.eliminarIngresoRecurrente(id),
  },
  categorias: {
    obtener: (adapter, libroId) => adapter.obtenerCategoriasPorLibro(libroId),
    guardar: (adapter, entidad) => adapter.guardarCategoria(entidad as unknown as Categoria),
    eliminar: (adapter, id) => adapter.eliminarCategoria(id),
  },
  subcategorias: {
    obtener: (adapter, libroId) => adapter.obtenerSubcategoriasPorLibro(libroId),
    guardar: (adapter, entidad) => adapter.guardarSubcategoria(entidad as unknown as Subcategoria),
    eliminar: (adapter, id) => adapter.eliminarSubcategoria(id),
  },
});

async function atender(peticion: IncomingMessage, respuesta: ServerResponse, adapter: OnlineAdapter): Promise<void> {
  const url = new URL(peticion.url ?? '/', 'http://localhost');
  const metodo = peticion.method ?? 'GET';
  const ruta = url.pathname;

  if (metodo === 'OPTIONS') {
    responder(respuesta, 204);
    return;
  }

  try {
    if (ruta === '/ultimo-cambio') {
      if (metodo !== 'GET') {
        throw new ErrorPeticion(405, '"/ultimo-cambio" solo admite GET.');
      }
      const ultimoCambioEn = await adapter.ultimoCambioEn(pedirLibroId(url));
      responder(respuesta, 200, { ultimoCambioEn });
      return;
    }

    if (ruta === '/registros') {
      const libroId = pedirLibroId(url);
      if (metodo === 'GET') {
        const desde = url.searchParams.get('desde');
        const registros =
          desde === null
            ? await adapter.obtenerPorLibro(libroId)
            : await adapter.pull(libroId, pedirNumero(desde, 'desde'));
        responder(respuesta, 200, registros);
        return;
      }
      if (metodo === 'POST') {
        const cuerpo = await cuerpoJson(peticion);
        if (!Array.isArray(cuerpo)) {
          throw new ErrorPeticion(400, '"/registros" con POST necesita una lista de registros.');
        }
        const resultados = await adapter.push(cuerpo as readonly Registro[]);
        responder(respuesta, 200, resultados);
        return;
      }
      throw new ErrorPeticion(405, '"/registros" solo admite GET y POST.');
    }

    if (ruta.startsWith('/registros/')) {
      if (metodo !== 'DELETE') {
        throw new ErrorPeticion(405, '"/registros/<id>" solo admite DELETE.');
      }
      await adapter.eliminar(pedirSegmento(ruta, '/registros/'));
      responder(respuesta, 204);
      return;
    }

    const secciones = ruta.split('/').filter((seccion) => seccion !== '');
    const familia = FAMILIAS[secciones[0] ?? ''];
    if (familia === undefined) {
      throw new ErrorPeticion(404, `La ruta "${ruta}" no existe en el relay.`);
    }
    if (secciones.length === 1) {
      const libroId = pedirLibroId(url);
      if (metodo === 'GET') {
        responder(respuesta, 200, await familia.obtener(adapter, libroId));
        return;
      }
      if (metodo === 'POST') {
        await familia.guardar(adapter, exigirObjeto(await cuerpoJson(peticion), ruta));
        responder(respuesta, 204);
        return;
      }
      throw new ErrorPeticion(405, `"${ruta}" solo admite GET y POST.`);
    }
    if (secciones.length === 2 && metodo === 'DELETE') {
      const prefijo = `/${secciones[0] ?? ''}/`;
      await familia.eliminar(adapter, pedirSegmento(ruta, prefijo));
      responder(respuesta, 204);
      return;
    }
    throw new ErrorPeticion(405, `"${ruta}" no admite el método ${metodo}.`);
  } catch (error) {
    if (error instanceof ErrorPeticion) {
      responder(respuesta, error.codigo, { mensaje: error.message });
      return;
    }
    responder(respuesta, 500, { mensaje: mensajeDe(error) });
  }
}

async function main(): Promise<void> {
  const rutaConfiguracion = new URL('../../../storage.config.json', import.meta.url);
  const configuracion = validarConfiguracion(JSON.parse(readFileSync(rutaConfiguracion, 'utf8')));
  const fabricas = {
    local: { sqlite: storeLocalNoUsado },
    online: { postgres: crearPostgresOnlineAdapter },
  };
  const adapters = resolverAdapters(configuracion, fabricas);
  if (adapters.online === undefined) {
    throw new Error(
      'El relay necesita la sección "online" en storage.config.json: es el adapter que traduce HTTP a la base de datos.',
    );
  }
  const adapter = adapters.online;
  await adapter.conectar(null);

  const servidor = createServer((peticion, respuesta) => {
    void atender(peticion, respuesta, adapter).catch((error: unknown) => {
      if (!respuesta.headersSent) {
        responder(respuesta, 500, { mensaje: mensajeDe(error) });
      }
    });
  });
  servidor.listen(PUERTO);
  console.log(`Relay escuchando en http://localhost:${PUERTO} (adapter online del storage.config.json raíz).`);

  const cerrar = async (motivo: string): Promise<void> => {
    servidor.close();
    servidor.closeAllConnections();
    await adapter.desconectar();
    console.log(`Relay detenido (${motivo}).`);
    process.exit(0);
  };
  process.on('SIGINT', () => {
    void cerrar('SIGINT');
  });
  process.on('SIGTERM', () => {
    void cerrar('SIGTERM');
  });
}

main().catch((error: unknown) => {
  console.error(mensajeDe(error));
  process.exit(1);
});