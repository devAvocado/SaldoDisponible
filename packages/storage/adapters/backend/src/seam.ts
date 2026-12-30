export interface RespuestaHttp {
  readonly status: number;
  readonly cuerpo: unknown;
}

export interface TransportBackend {
  readonly solicitud: (
    metodo: string,
    ruta: string,
    query: Readonly<Record<string, string | number>>,
    cuerpo: unknown,
    token: string | null,
  ) => Promise<RespuestaHttp>;
}
