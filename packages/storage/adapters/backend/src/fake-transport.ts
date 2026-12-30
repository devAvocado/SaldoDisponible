import type { RespuestaHttp, TransportBackend } from './seam.ts';

export interface RegistroDeSolicitud {
  readonly metodo: string;
  readonly ruta: string;
  readonly query: Readonly<Record<string, string | number>>;
  readonly cuerpo: unknown;
  readonly token: string | null;
}

export type ResolvedorFalso = (
  solicitud: RegistroDeSolicitud,
  indice: number,
) => RespuestaHttp | Error;

export interface TransporteFalso extends TransportBackend {
  readonly solicitudes: readonly RegistroDeSolicitud[];
  responder: ResolvedorFalso;
}

export function respuestaExitosa(cuerpo: unknown): RespuestaHttp {
  return { status: 200, cuerpo };
}

export function respuestaSinContenido(): RespuestaHttp {
  return { status: 204, cuerpo: undefined };
}

export function respuestaConError(status: number, mensaje: string): RespuestaHttp {
  return { status, cuerpo: { mensaje } };
}

export function falloDeRed(): Error {
  return new Error('fallo de red simulado por el transporte falso');
}

function responderPorDefecto(solicitud: RegistroDeSolicitud): RespuestaHttp | Error {
  if (solicitud.metodo === 'GET') {
    if (solicitud.ruta === '/ultimo-cambio') {
      return respuestaExitosa({ ultimoCambioEn: null });
    }
    return respuestaExitosa([]);
  }
  return respuestaSinContenido();
}

export function crearTransporteFalso(): TransporteFalso {
  const solicitudes: RegistroDeSolicitud[] = [];
  const transporte: TransporteFalso = {
    solicitudes,
    responder: responderPorDefecto,
    async solicitud(
      metodo: string,
      ruta: string,
      query: Readonly<Record<string, string | number>>,
      cuerpo: unknown,
      token: string | null,
    ): Promise<RespuestaHttp> {
      const indice = solicitudes.length;
      const registrada: RegistroDeSolicitud = { metodo, ruta, query, cuerpo, token };
      solicitudes.push(registrada);
      const resolucion = transporte.responder(registrada, indice);
      if (resolucion instanceof Error) {
        throw resolucion;
      }
      return resolucion;
    },
  };
  return transporte;
}
