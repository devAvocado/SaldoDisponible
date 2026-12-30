import { createClient, type AuthSession } from '@supabase/supabase-js';
import type {
  AlmacenamientoSesion,
  ClienteAutenticacion,
  DescripcionError,
  OpcionesCrearCliente,
  RespuestaAutenticacion,
} from './tipos.ts';

interface ErrorConEstado extends Error {
  readonly status?: number;
}

function descripcionDe(error: unknown): DescripcionError {
  if (error instanceof Error) {
    const conEstado = error as ErrorConEstado;
    return { mensaje: conEstado.message, estado: conEstado.status };
  }
  return { mensaje: String(error) };
}

function correoDeSesion(sesion: AuthSession | null): string | null {
  return sesion ? (sesion.user.email ?? null) : null;
}

export function mapearRespuestaAuth(
  sesion: { user: { email?: string } } | null,
  correoRespaldo: string,
  error: unknown,
  esperaConfirmacion: boolean,
): RespuestaAutenticacion {
  if (error) {
    return { error: descripcionDe(error) };
  }
  if (sesion) {
    return { sesion: { correo: sesion.user.email ?? correoRespaldo } };
  }
  if (esperaConfirmacion) {
    return { requiereConfirmacion: true };
  }
  return { error: { mensaje: 'Respuesta del proveedor sin sesión activa tras el inicio de sesión.' } };
}

export function crearClienteSupabase(opciones: OpcionesCrearCliente): ClienteAutenticacion {
  if (!opciones.url || !opciones.anonKey) {
    throw new Error(
      'Faltan las credenciales de Supabase: configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY en el .env de la app (en web, las equivalentes que genera el script de entorno)',
    );
  }

  const cliente = createClient(opciones.url, opciones.anonKey, {
    auth: opciones.almacenamientoSesion
      ? {
          persistSession: true,
          detectSessionInUrl: false,
          storage: opciones.almacenamientoSesion,
        }
      : { persistSession: true, detectSessionInUrl: false },
  });

  async function registrar(correo: string, contrasena: string): Promise<RespuestaAutenticacion> {
    try {
      const respuesta = await cliente.auth.signUp({ email: correo, password: contrasena });
      return mapearRespuestaAuth(respuesta.data.session, correo, respuesta.error ?? null, true);
    } catch (exception) {
      return { error: descripcionDe(exception) };
    }
  }

  async function iniciarSesion(correo: string, contrasena: string): Promise<RespuestaAutenticacion> {
    try {
      const respuesta = await cliente.auth.signInWithPassword({ email: correo, password: contrasena });
      return mapearRespuestaAuth(respuesta.data.session, correo, respuesta.error ?? null, false);
    } catch (exception) {
      return { error: descripcionDe(exception) };
    }
  }

  async function cerrarSesion(): Promise<void> {
    try {
      await cliente.auth.signOut({ scope: 'local' });
    } catch {
    }
  }

  async function obtenerSesionActual() {
    try {
      const respuesta = await cliente.auth.getSession();
      const correo = correoDeSesion(respuesta.data.session);
      return correo ? { correo } : null;
    } catch {
      return null;
    }
  }

  async function obtenerToken(): Promise<string | null> {
    try {
      const respuesta = await cliente.auth.getSession();
      const sesion = respuesta.data.session;
      return sesion ? sesion.access_token : null;
    } catch {
      return null;
    }
  }

  function observarCambios(observador: (sesion: { correo: string } | null) => void): () => void {
    const { data } = cliente.auth.onAuthStateChange((_evento, sesion) => {
      const correo = correoDeSesion(sesion);
      observador(correo ? { correo } : null);
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }

  function iniciarRefrescoAutomatico(): void {
    cliente.auth.startAutoRefresh().catch(() => {});
  }

  function detenerRefrescoAutomatico(): void {
    cliente.auth.stopAutoRefresh().catch(() => {});
  }

  return {
    registrar,
    iniciarSesion,
    cerrarSesion,
    obtenerSesionActual,
    obtenerToken,
    observarCambios,
    iniciarRefrescoAutomatico,
    detenerRefrescoAutomatico,
  };
}