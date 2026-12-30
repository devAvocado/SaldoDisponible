export type EstadoSesion = 'sinSesion' | 'logueado';

export type CodigoError =
  | 'datosInvalidos'
  | 'contrasenaCorta'
  | 'credencialesIncorrectas'
  | 'correoYaRegistrado'
  | 'correoNoConfirmado'
  | 'sinConexion'
  | 'proyectoPausado'
  | 'demasiadosIntentos'
  | 'desconocido';

export interface MensajeApoyo {
  readonly codigo: CodigoError;
  readonly titulo: string;
  readonly detalle?: string;
}

export type ResultadoAutenticacion =
  | { readonly tipo: 'logueado'; readonly correo: string }
  | { readonly tipo: 'pendienteConfirmacion'; readonly correo: string }
  | { readonly tipo: 'error'; readonly mensaje: MensajeApoyo };

export interface SesionActual {
  readonly correo: string;
}

export interface DescripcionError {
  readonly mensaje: string;
  readonly estado?: number;
}

export interface AlmacenamientoSesion {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

export interface RespuestaAutenticacion {
  readonly sesion?: SesionActual;
  readonly requiereConfirmacion?: boolean;
  readonly error?: DescripcionError;
}

export interface ClienteAutenticacion {
  registrar(correo: string, contrasena: string): Promise<RespuestaAutenticacion>;
  iniciarSesion(correo: string, contrasena: string): Promise<RespuestaAutenticacion>;
  cerrarSesion(): Promise<void>;
  obtenerSesionActual(): Promise<SesionActual | null>;
  obtenerToken(): Promise<string | null>;
  observarCambios(observador: (sesion: SesionActual | null) => void): () => void;
  iniciarRefrescoAutomatico(): void;
  detenerRefrescoAutomatico(): void;
}

export interface OpcionesCrearCliente {
  readonly url: string;
  readonly anonKey: string;
  readonly almacenamientoSesion?: AlmacenamientoSesion;
}

export interface ServicioAutenticacion {
  registrar(correo: string, contrasena: string): Promise<ResultadoAutenticacion>;
  iniciarSesion(correo: string, contrasena: string): Promise<ResultadoAutenticacion>;
  cerrarSesion(): Promise<void>;
  obtenerEstado(): Promise<EstadoSesion>;
  obtenerToken(): Promise<string | null>;
  observarSesion(observador: (estado: EstadoSesion) => void): () => void;
  iniciarRefrescoAutomatico(): void;
  detenerRefrescoAutomatico(): void;
}

export interface OpcionesAuth extends OpcionesCrearCliente {
  readonly crearCliente?: (opciones: OpcionesCrearCliente) => ClienteAutenticacion;
}
