import { crearClienteSupabase } from './adaptador-supabase.ts';
import { mensajeLocal, mapearError } from './errores.ts';
import type {
  OpcionesAuth,
  RespuestaAutenticacion,
  ResultadoAutenticacion,
  ServicioAutenticacion,
} from './tipos.ts';

const LONGITUD_MINIMA_CONTRASENA = 6;

function esCorreoValido(correo: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());
}

export function crearServicioAuth(opciones: OpcionesAuth): ServicioAutenticacion {
  const cliente = opciones.crearCliente?.(opciones) ?? crearClienteSupabase(opciones);

  async function autenticar(
    metodo: 'registrar' | 'iniciarSesion',
    correo: string,
    contrasena: string,
  ): Promise<ResultadoAutenticacion> {
    const limpio = correo.trim();
    if (!esCorreoValido(limpio)) {
      return { tipo: 'error', mensaje: mensajeLocal('datosInvalidos') };
    }
    if (contrasena.length < LONGITUD_MINIMA_CONTRASENA) {
      return { tipo: 'error', mensaje: mensajeLocal('contrasenaCorta') };
    }
    const respuesta: RespuestaAutenticacion =
      metodo === 'registrar'
        ? await cliente.registrar(limpio, contrasena)
        : await cliente.iniciarSesion(limpio, contrasena);
    if (respuesta.error) {
      return { tipo: 'error', mensaje: mapearError(respuesta.error) };
    }
    if (respuesta.sesion) {
      return { tipo: 'logueado', correo: respuesta.sesion.correo };
    }
    if (respuesta.requiereConfirmacion) {
      return { tipo: 'pendienteConfirmacion', correo: limpio };
    }
    return { tipo: 'error', mensaje: mensajeLocal('desconocido') };
  }

  async function obtenerEstado() {
    const sesion = await cliente.obtenerSesionActual();
    return sesion ? 'logueado' : 'sinSesion';
  }

  return {
    registrar: (correo, contrasena) => autenticar('registrar', correo, contrasena),
    iniciarSesion: (correo, contrasena) => autenticar('iniciarSesion', correo, contrasena),
    cerrarSesion: () => cliente.cerrarSesion(),
    obtenerEstado,
    obtenerToken: () => cliente.obtenerToken(),
    observarSesion: (observador) =>
      cliente.observarCambios((sesion) => observador(sesion ? 'logueado' : 'sinSesion')),
    iniciarRefrescoAutomatico: () => cliente.iniciarRefrescoAutomatico(),
    detenerRefrescoAutomatico: () => cliente.detenerRefrescoAutomatico(),
  };
}
