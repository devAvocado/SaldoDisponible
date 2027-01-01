import type {
  Categoria,
  Cuenta,
  IngresoRecurrente,
  OnlineAdapter,
  Pool,
  Registro,
  ResultadoPush,
  Subcategoria,
  Tarjeta,
  UsuarioId,
} from '@saldo-disponible/storage';
import type { RespuestaHttp, TransportBackend } from './seam.ts';

export interface OpcionesBackendAdapter {
  readonly urlBase: string;
  readonly transport?: TransportBackend;
  readonly obtenerToken?: () => Promise<string | null>;
}

const TEXTO_SIN_CONEXION =
  'No pudimos conectar con el backend de datos. Revisa tu conexión o inténtalo de nuevo.';

const PATRONES_VERBATIM: readonly RegExp[] = [/entero/, /check constraint/i];

function mensajeDelCuerpo(cuerpo: unknown): string | null {
  if (typeof cuerpo !== 'object' || cuerpo === null) {
    return null;
  }
  const candidato = (cuerpo as { readonly mensaje?: unknown }).mensaje;
  return typeof candidato === 'string' ? candidato : null;
}

function esVerbatim(mensaje: string): boolean {
  return PATRONES_VERBATIM.some((patron) => patron.test(mensaje));
}

function textoGuardar(familia: string): string {
  return `No pudimos guardar ${familia} en el backend. Revisa tu conexión o inténtalo de nuevo.`;
}

function textoEliminar(familia: string): string {
  return `No pudimos eliminar ${familia} del backend. Revisa tu conexión o inténtalo de nuevo.`;
}

const TEXTO_PUSH =
  'No pudimos subir tus cambios al backend. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_PULL =
  'No pudimos traer tus registros del backend. Revisa tu conexión o inténtalo de nuevo.';
const TEXTO_ULTIMO_CAMBIO =
  'No pudimos consultar la fecha del último cambio del backend. Revisa tu conexión o inténtalo de nuevo.';

function mensajeDeEnteroSeguro(campo: string): string {
  return `El campo ${campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch.`;
}

function validarEnteroSeguro(valor: number, campo: string): void {
  if (!Number.isSafeInteger(valor)) {
    throw new Error(mensajeDeEnteroSeguro(campo));
  }
}

function aRegistro(registro: Registro): Registro {
  validarEnteroSeguro(registro.monto, 'monto');
  validarEnteroSeguro(registro.fecha, 'fecha');
  validarEnteroSeguro(registro.actualizadoEn, 'actualizadoEn');
  return {
    id: registro.id,
    libroId: registro.libroId,
    moneda: registro.moneda,
    monto: registro.monto,
    tipoDeMovimiento: registro.tipoDeMovimiento,
    fecha: registro.fecha,
    cuentaId: registro.cuentaId,
    actualizadoEn: registro.actualizadoEn,
    ...(registro.categoria !== undefined && { categoria: registro.categoria }),
    ...(registro.subcategoria !== undefined && { subcategoria: registro.subcategoria }),
    ...(registro.detalle !== undefined && { detalle: registro.detalle }),
    ...(registro.comercio !== undefined && { comercio: registro.comercio }),
  };
}

function deRegistro(fila: Registro): Registro {
  return {
    id: fila.id,
    libroId: fila.libroId,
    moneda: fila.moneda,
    monto: fila.monto,
    tipoDeMovimiento: fila.tipoDeMovimiento,
    fecha: fila.fecha,
    cuentaId: fila.cuentaId,
    actualizadoEn: fila.actualizadoEn,
    ...(fila.categoria !== undefined && { categoria: fila.categoria }),
    ...(fila.subcategoria !== undefined && { subcategoria: fila.subcategoria }),
    ...(fila.detalle !== undefined && { detalle: fila.detalle }),
    ...(fila.comercio !== undefined && { comercio: fila.comercio }),
  };
}

function aCuenta(cuenta: Cuenta): Cuenta {
  validarEnteroSeguro(cuenta.saldoInicial, 'saldoInicial');
  if (cuenta.montoMinimo !== undefined) {
    validarEnteroSeguro(cuenta.montoMinimo, 'montoMinimo');
  }
  validarEnteroSeguro(cuenta.actualizadoEn, 'actualizadoEn');
  return {
    id: cuenta.id,
    libroId: cuenta.libroId,
    nombre: cuenta.nombre,
    moneda: cuenta.moneda,
    saldoInicial: cuenta.saldoInicial,
    ...(cuenta.tasaAnualPorCiento !== undefined && { tasaAnualPorCiento: cuenta.tasaAnualPorCiento }),
    ...(cuenta.montoMinimo !== undefined && { montoMinimo: cuenta.montoMinimo }),
    actualizadoEn: cuenta.actualizadoEn,
  };
}

function deCuenta(fila: Cuenta): Cuenta {
  return {
    id: fila.id,
    libroId: fila.libroId,
    nombre: fila.nombre,
    moneda: fila.moneda,
    saldoInicial: fila.saldoInicial,
    ...(fila.tasaAnualPorCiento !== undefined && { tasaAnualPorCiento: fila.tasaAnualPorCiento }),
    ...(fila.montoMinimo !== undefined && { montoMinimo: fila.montoMinimo }),
    actualizadoEn: fila.actualizadoEn,
  };
}

function aTarjeta(tarjeta: Tarjeta): Tarjeta {
  if (tarjeta.diasDeGracia !== null) {
    validarEnteroSeguro(tarjeta.diasDeGracia, 'diasDeGracia');
  }
  validarEnteroSeguro(tarjeta.actualizadoEn, 'actualizadoEn');
  return {
    id: tarjeta.id,
    libroId: tarjeta.libroId,
    nombre: tarjeta.nombre,
    tipo: tarjeta.tipo,
    moneda: tarjeta.moneda,
    diaDeCorte: tarjeta.diaDeCorte,
    poolId: tarjeta.poolId,
    diasDeGracia: tarjeta.diasDeGracia,
    cuentaId: tarjeta.cuentaId,
    actualizadoEn: tarjeta.actualizadoEn,
  };
}

function deTarjeta(fila: Tarjeta): Tarjeta {
  return {
    id: fila.id,
    libroId: fila.libroId,
    nombre: fila.nombre,
    tipo: fila.tipo,
    moneda: fila.moneda,
    diaDeCorte: fila.diaDeCorte,
    poolId: fila.poolId,
    diasDeGracia: fila.diasDeGracia,
    cuentaId: fila.cuentaId,
    actualizadoEn: fila.actualizadoEn,
  };
}

function aPool(pool: Pool): Pool {
  validarEnteroSeguro(pool.limite, 'limite');
  validarEnteroSeguro(pool.actualizadoEn, 'actualizadoEn');
  return {
    id: pool.id,
    libroId: pool.libroId,
    nombre: pool.nombre,
    moneda: pool.moneda,
    limite: pool.limite,
    actualizadoEn: pool.actualizadoEn,
  };
}

function dePool(fila: Pool): Pool {
  return {
    id: fila.id,
    libroId: fila.libroId,
    nombre: fila.nombre,
    moneda: fila.moneda,
    limite: fila.limite,
    actualizadoEn: fila.actualizadoEn,
  };
}

function aIngresoRecurrente(serie: IngresoRecurrente): IngresoRecurrente {
  validarEnteroSeguro(serie.monto, 'monto');
  validarEnteroSeguro(serie.fechaInicio, 'fechaInicio');
  validarEnteroSeguro(serie.actualizadoEn, 'actualizadoEn');
  return {
    id: serie.id,
    libroId: serie.libroId,
    cuentaId: serie.cuentaId,
    monto: serie.monto,
    moneda: serie.moneda,
    frecuencia: serie.frecuencia,
    fechaInicio: serie.fechaInicio,
    actualizadoEn: serie.actualizadoEn,
  };
}

function deIngresoRecurrente(fila: IngresoRecurrente): IngresoRecurrente {
  return {
    id: fila.id,
    libroId: fila.libroId,
    cuentaId: fila.cuentaId,
    monto: fila.monto,
    moneda: fila.moneda,
    frecuencia: fila.frecuencia,
    fechaInicio: fila.fechaInicio,
    actualizadoEn: fila.actualizadoEn,
  };
}

function aCategoria(categoria: Categoria): Categoria {
  validarEnteroSeguro(categoria.actualizadoEn, 'actualizadoEn');
  return {
    id: categoria.id,
    libroId: categoria.libroId,
    nombre: categoria.nombre,
    actualizadoEn: categoria.actualizadoEn,
  };
}

function deCategoria(fila: Categoria): Categoria {
  return {
    id: fila.id,
    libroId: fila.libroId,
    nombre: fila.nombre,
    actualizadoEn: fila.actualizadoEn,
  };
}

function aSubcategoria(subcategoria: Subcategoria): Subcategoria {
  validarEnteroSeguro(subcategoria.actualizadoEn, 'actualizadoEn');
  return {
    id: subcategoria.id,
    libroId: subcategoria.libroId,
    categoriaId: subcategoria.categoriaId,
    nombre: subcategoria.nombre,
    actualizadoEn: subcategoria.actualizadoEn,
  };
}

function deSubcategoria(fila: Subcategoria): Subcategoria {
  return {
    id: fila.id,
    libroId: fila.libroId,
    categoriaId: fila.categoriaId,
    nombre: fila.nombre,
    actualizadoEn: fila.actualizadoEn,
  };
}

function cadenaDeQuery(query: Readonly<Record<string, string | number>>): string {
  const partes = Object.entries(query).map(
    ([clave, valor]) => `${encodeURIComponent(clave)}=${encodeURIComponent(String(valor))}`,
  );
  return partes.length === 0 ? '' : `?${partes.join('&')}`;
}

function transporteDeFetch(urlBase: string): TransportBackend {
  return {
    async solicitud(
      metodo: string,
      ruta: string,
      query: Readonly<Record<string, string | number>>,
      cuerpo: unknown,
      token: string | null,
    ): Promise<RespuestaHttp> {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token !== null) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const respuesta = await fetch(`${urlBase}${ruta}${cadenaDeQuery(query)}`, {
        method: metodo,
        headers,
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
      const texto = await respuesta.text();
      let cuerpoRespuesta: unknown;
      if (texto !== '') {
        try {
          cuerpoRespuesta = JSON.parse(texto);
        } catch {
          cuerpoRespuesta = texto;
        }
      }
      return { status: respuesta.status, cuerpo: cuerpoRespuesta };
    },
  };
}

class BackendOnlineAdapter implements OnlineAdapter {
  private readonly urlBase: string;
  private readonly transporte: TransportBackend;
  private readonly obtenerToken: (() => Promise<string | null>) | null;

  constructor(
    urlBase: string,
    transporte: TransportBackend,
    obtenerToken: (() => Promise<string | null>) | null,
  ) {
    this.urlBase = urlBase;
    this.transporte = transporte;
    this.obtenerToken = obtenerToken;
  }

  private async pedir(
    metodo: string,
    ruta: string,
    query: Readonly<Record<string, string | number>>,
    cuerpo: unknown,
    textoDeApoyo: string,
  ): Promise<RespuestaHttp> {
    const token = this.obtenerToken === null ? null : await this.obtenerToken();
    let respuesta: RespuestaHttp;
    try {
      respuesta = await this.transporte.solicitud(metodo, ruta, query, cuerpo, token);
    } catch {
      throw new Error(TEXTO_SIN_CONEXION);
    }
    if (respuesta.status < 200 || respuesta.status >= 300) {
      const mensaje = mensajeDelCuerpo(respuesta.cuerpo);
      if (mensaje !== null && esVerbatim(mensaje)) {
        throw new Error(mensaje);
      }
      throw new Error(textoDeApoyo);
    }
    return respuesta;
  }

  async conectar(usuarioId: UsuarioId): Promise<void> {
    void usuarioId;
  }

  async desconectar(): Promise<void> {}

  async ultimoCambioEn(libroId: string): Promise<number | null> {
    const respuesta = await this.pedir('GET', '/ultimo-cambio', { libroId }, undefined, TEXTO_ULTIMO_CAMBIO);
    const cuerpo = respuesta.cuerpo as { readonly ultimoCambioEn?: number | null };
    return cuerpo.ultimoCambioEn ?? null;
  }

  async pull(libroId: string, desdeTimestamp: number): Promise<Registro[]> {
    const respuesta = await this.pedir('GET', '/registros', { libroId, desde: desdeTimestamp }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Registro[];
    return filas.map(deRegistro);
  }

  async push(registros: readonly Registro[]): Promise<ResultadoPush[]> {
    const primero = registros[0];
    if (primero === undefined) {
      return [];
    }
    const respuesta = await this.pedir(
      'POST',
      '/registros',
      { libroId: primero.libroId },
      registros.map(aRegistro),
      TEXTO_PUSH,
    );
    const filas = respuesta.cuerpo as readonly { readonly registroId: string; readonly aplicado: boolean }[];
    return filas.map((fila) => ({ registroId: fila.registroId, aplicado: fila.aplicado }));
  }

  async guardar(registro: Registro): Promise<void> {
    const familia = registro.tipoDeMovimiento === 'ingreso' ? 'el ingreso' : 'el gasto';
    await this.pedir('PUT', `/registros/${registro.id}`, {}, aRegistro(registro), textoGuardar(familia));
  }

  async eliminar(registroId: string): Promise<void> {
    await this.pedir('DELETE', `/registros/${registroId}`, {}, undefined, textoEliminar('el registro'));
  }

  async obtenerPorLibro(libroId: string): Promise<Registro[]> {
    const respuesta = await this.pedir('GET', '/registros', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Registro[];
    return filas.map(deRegistro);
  }

  async guardarCuenta(cuenta: Cuenta): Promise<void> {
    await this.pedir('POST', '/cuentas', { libroId: cuenta.libroId }, aCuenta(cuenta), textoGuardar('la cuenta'));
  }

  async obtenerCuentasPorLibro(libroId: string): Promise<Cuenta[]> {
    const respuesta = await this.pedir('GET', '/cuentas', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Cuenta[];
    return filas.map(deCuenta);
  }

  async eliminarCuenta(cuentaId: string): Promise<void> {
    await this.pedir('DELETE', `/cuentas/${cuentaId}`, {}, undefined, textoEliminar('la cuenta'));
  }

  async guardarTarjeta(tarjeta: Tarjeta): Promise<void> {
    await this.pedir('POST', '/tarjetas', { libroId: tarjeta.libroId }, aTarjeta(tarjeta), textoGuardar('la tarjeta'));
  }

  async obtenerTarjetasPorLibro(libroId: string): Promise<Tarjeta[]> {
    const respuesta = await this.pedir('GET', '/tarjetas', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Tarjeta[];
    return filas.map(deTarjeta);
  }

  async eliminarTarjeta(tarjetaId: string): Promise<void> {
    await this.pedir('DELETE', `/tarjetas/${tarjetaId}`, {}, undefined, textoEliminar('la tarjeta'));
  }

  async guardarPool(pool: Pool): Promise<void> {
    await this.pedir('POST', '/pools', { libroId: pool.libroId }, aPool(pool), textoGuardar('el pool de crédito'));
  }

  async obtenerPoolsPorLibro(libroId: string): Promise<Pool[]> {
    const respuesta = await this.pedir('GET', '/pools', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Pool[];
    return filas.map(dePool);
  }

  async eliminarPool(poolId: string): Promise<void> {
    await this.pedir('DELETE', `/pools/${poolId}`, {}, undefined, textoEliminar('el pool de crédito'));
  }

  async guardarIngresoRecurrente(serie: IngresoRecurrente): Promise<void> {
    await this.pedir(
      'POST',
      '/ingresos-recurrentes',
      { libroId: serie.libroId },
      aIngresoRecurrente(serie),
      textoGuardar('el ingreso recurrente'),
    );
  }

  async obtenerIngresosRecurrentesPorLibro(libroId: string): Promise<IngresoRecurrente[]> {
    const respuesta = await this.pedir('GET', '/ingresos-recurrentes', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly IngresoRecurrente[];
    return filas.map(deIngresoRecurrente);
  }

  async eliminarIngresoRecurrente(serieId: string): Promise<void> {
    await this.pedir('DELETE', `/ingresos-recurrentes/${serieId}`, {}, undefined, textoEliminar('el ingreso recurrente'));
  }

  async guardarCategoria(categoria: Categoria): Promise<void> {
    await this.pedir('POST', '/categorias', { libroId: categoria.libroId }, aCategoria(categoria), textoGuardar('la categoría'));
  }

  async obtenerCategoriasPorLibro(libroId: string): Promise<Categoria[]> {
    const respuesta = await this.pedir('GET', '/categorias', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Categoria[];
    return filas.map(deCategoria);
  }

  async eliminarCategoria(categoriaId: string): Promise<void> {
    await this.pedir('DELETE', `/categorias/${categoriaId}`, {}, undefined, textoEliminar('la categoría'));
  }

  async guardarSubcategoria(subcategoria: Subcategoria): Promise<void> {
    await this.pedir(
      'POST',
      '/subcategorias',
      { libroId: subcategoria.libroId },
      aSubcategoria(subcategoria),
      textoGuardar('la subcategoría'),
    );
  }

  async obtenerSubcategoriasPorLibro(libroId: string): Promise<Subcategoria[]> {
    const respuesta = await this.pedir('GET', '/subcategorias', { libroId }, undefined, TEXTO_PULL);
    const filas = respuesta.cuerpo as readonly Subcategoria[];
    return filas.map(deSubcategoria);
  }

  async eliminarSubcategoria(subcategoriaId: string): Promise<void> {
    await this.pedir('DELETE', `/subcategorias/${subcategoriaId}`, {}, undefined, textoEliminar('la subcategoría'));
  }
}

export function crearBackendAdapter(opciones: OpcionesBackendAdapter): OnlineAdapter {
  const transporte = opciones.transport ?? transporteDeFetch(opciones.urlBase);
  return new BackendOnlineAdapter(opciones.urlBase, transporte, opciones.obtenerToken ?? null);
}
