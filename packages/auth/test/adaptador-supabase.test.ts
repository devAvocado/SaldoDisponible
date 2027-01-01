import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { AlmacenamientoSesion } from '../src/tipos.ts';

interface SesionFalsa {
  access_token: string;
  user: { email?: string };
}

interface RespuestaFalsa {
  data: { session: SesionFalsa | null };
  error?: unknown;
}

type Comportamiento = RespuestaFalsa | { throw: unknown };

interface FalsoSupabase {
  auth: {
    signUp(parametros: { email: string; password: string }): Promise<RespuestaFalsa>;
    signInWithPassword(parametros: { email: string; password: string }): Promise<RespuestaFalsa>;
    signOut(parametros: { scope: string }): Promise<void>;
    getSession(): Promise<RespuestaFalsa>;
    onAuthStateChange(
      observador: (evento: string, sesion: SesionFalsa | null) => void,
    ): { data: { subscription: { unsubscribe(): void } } };
    startAutoRefresh(): Promise<void>;
    stopAutoRefresh(): Promise<void>;
  };
  llamadas: string[];
  desuscripciones: number;
  emitir(evento: string, sesion: SesionFalsa | null): void;
}

let clienteActual: FalsoSupabase | undefined;
const configuracionesRecibidas: Array<{ url: string; anonKey: string; opciones: unknown }> = [];

mock.module('@supabase/supabase-js', {
  exports: {
    createClient(url: string, anonKey: string, opciones: unknown) {
      configuracionesRecibidas.push({ url, anonKey, opciones });
      return clienteActual;
    },
  },
});

const { crearClienteSupabase } = await import('../src/adaptador-supabase.ts');

function sesionFalsa(correo: string, token = 'jwt'): SesionFalsa {
  return { access_token: token, user: { email: correo } };
}

function respuestaFalsa(session: SesionFalsa | null, error: unknown = null): RespuestaFalsa {
  return { data: { session }, error };
}

function crearFalso(overridas: {
  registro?: Comportamiento;
  inicio?: Comportamiento;
  obtenerSesion?: Comportamiento;
  cerrar?: { throw: unknown };
  refresco?: { throw: unknown };
} = {}): FalsoSupabase {
  const llamadas: string[] = [];
  const suscriptores: Array<{
    observador: (evento: string, sesion: SesionFalsa | null) => void;
    activo: boolean;
  }> = [];

  const falso: FalsoSupabase = {
    auth: {
      async signUp(parametros) {
        llamadas.push(`signUp:${parametros.email}:${parametros.password}`);
        const comportamiento = overridas.registro ?? respuestaFalsa(sesionFalsa('proveador@ejemplo.com'));
        if ('throw' in comportamiento) throw comportamiento.throw;
        return comportamiento;
      },
      async signInWithPassword(parametros) {
        llamadas.push(`signInWithPassword:${parametros.email}:${parametros.password}`);
        const comportamiento = overridas.inicio ?? respuestaFalsa(sesionFalsa('yo@ejemplo.com'));
        if ('throw' in comportamiento) throw comportamiento.throw;
        return comportamiento;
      },
      async signOut(parametros) {
        llamadas.push(`signOut:${parametros.scope}`);
        if (overridas.cerrar) throw overridas.cerrar.throw;
      },
      async getSession() {
        llamadas.push('getSession');
        const comportamiento = overridas.obtenerSesion ?? respuestaFalsa(sesionFalsa('yo@ejemplo.com'));
        if ('throw' in comportamiento) throw comportamiento.throw;
        return comportamiento;
      },
      onAuthStateChange(observador) {
        llamadas.push('onAuthStateChange');
        const suscriptor = { observador, activo: true };
        suscriptores.push(suscriptor);
        return {
          data: {
            subscription: {
              unsubscribe() {
                falso.desuscripciones += 1;
                suscriptor.activo = false;
              },
            },
          },
        };
      },
      async startAutoRefresh() {
        llamadas.push('startAutoRefresh');
        if (overridas.refresco) throw overridas.refresco.throw;
      },
      async stopAutoRefresh() {
        llamadas.push('stopAutoRefresh');
        if (overridas.refresco) throw overridas.refresco.throw;
      },
    },
    llamadas,
    desuscripciones: 0,
    emitir(evento, sesion) {
      for (const suscriptor of suscriptores) {
        if (suscriptor.activo) suscriptor.observador(evento, sesion);
      }
    },
  };
  return falso;
}

describe('credenciales', () => {
  it('sin credenciales el adapter no se construye', () => {
    assert.throws(
      () => crearClienteSupabase({ url: '', anonKey: '' }),
      /credenciales de Supabase/,
    );
    assert.throws(
      () => crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: '' }),
      /credenciales de Supabase/,
    );
  });
});

describe('opciones del cliente', () => {
  it('con almacenamiento de sesión se pasa el storage al proveedor', () => {
    const almacenamiento: AlmacenamientoSesion = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
    clienteActual = crearFalso();
    crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave', almacenamientoSesion: almacenamiento });
    const ultima = configuracionesRecibidas.at(-1);
    assert.ok(ultima, 'createClient debe haber sido llamado');
    assert.deepEqual(ultima, {
      url: 'https://ejemplo.com',
      anonKey: 'clave',
      opciones: {
        auth: { persistSession: true, detectSessionInUrl: false, storage: almacenamiento },
      },
    });
  });

  it('sin almacenamiento de sesión se pasa solo la persistencia', () => {
    clienteActual = crearFalso();
    crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const ultima = configuracionesRecibidas.at(-1);
    assert.ok(ultima, 'createClient debe haber sido llamado');
    assert.deepEqual(ultima.opciones, {
      auth: { persistSession: true, detectSessionInUrl: false },
    });
  });
});

describe('registrar', () => {
  it('con sesión activa se devuelve el correo del proveedor', async () => {
    const falso = crearFalso({
      registro: respuestaFalsa(sesionFalsa('proveador@ejemplo.com')),
    });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.registrar('nuevo@ejemplo.com', 'secreta123');
    assert.equal(resultado.sesion?.correo, 'proveador@ejemplo.com');
    assert.equal(resultado.error, undefined);
    assert.equal(resultado.requiereConfirmacion, undefined);
    assert.deepEqual(falso.llamadas, ['signUp:nuevo@ejemplo.com:secreta123']);
  });

  it('error del proveedor se describe con su estado', async () => {
    const falso = crearFalso({
      registro: respuestaFalsa(null, Object.assign(new Error('User already registered'), { status: 400 })),
    });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.registrar('ya@ejemplo.com', 'secreta123');
    assert.equal(resultado.error?.mensaje, 'User already registered');
    assert.equal(resultado.error?.estado, 400);
    assert.equal(resultado.sesion, undefined);
    assert.equal(resultado.requiereConfirmacion, undefined);
  });

  it('sin sesión y sin error queda pendiente de confirmación', async () => {
    const falso = crearFalso({ registro: respuestaFalsa(null) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.registrar('nuevo@ejemplo.com', 'secreta123');
    assert.equal(resultado.requiereConfirmacion, true);
    assert.equal(resultado.error, undefined);
    assert.equal(resultado.sesion, undefined);
  });

  it('el fallo del proveedor se describe con su mensaje', async () => {
    const falso = crearFalso({ registro: { throw: new Error('caída de red') } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.registrar('nuevo@ejemplo.com', 'secreta123');
    assert.equal(resultado.error?.mensaje, 'caída de red');
    assert.equal(resultado.error?.estado, undefined);
  });
});

describe('iniciarSesion', () => {
  it('con sesión activa se devuelve el correo del proveedor', async () => {
    const falso = crearFalso();
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.sesion?.correo, 'yo@ejemplo.com');
    assert.equal(resultado.error, undefined);
    assert.deepEqual(falso.llamadas, ['signInWithPassword:yo@ejemplo.com:secreta123']);
  });

  it('respuesta sin sesión activa y sin error se comunica como error, no confirmación', async () => {
    const falso = crearFalso({ inicio: respuestaFalsa(null) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.iniciarSesion('yo@ejemplo.com', 'mal12345');
    assert.ok(resultado.error, 'el login sin sesión debe devolver un error');
    assert.match(resultado.error?.mensaje ?? '', /sin sesión activa/);
    assert.equal(resultado.requiereConfirmacion, undefined);
    assert.equal(resultado.sesion, undefined);
  });

  it('error del proveedor se describe con su estado', async () => {
    const falso = crearFalso({
      inicio: respuestaFalsa(null, Object.assign(new Error('Invalid login credentials'), { status: 400 })),
    });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.iniciarSesion('yo@ejemplo.com', 'mal12345');
    assert.equal(resultado.error?.mensaje, 'Invalid login credentials');
    assert.equal(resultado.error?.estado, 400);
    assert.equal(resultado.requiereConfirmacion, undefined);
  });

  it('un lanzamiento que no es Error se describe con su texto', async () => {
    const falso = crearFalso({ inicio: { throw: 'caída sin clase Error' } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const resultado = await cliente.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.error?.mensaje, 'caída sin clase Error');
  });
});

describe('cerrarSesion', () => {
  it('cierra la sesión local del proveedor', async () => {
    const falso = crearFalso();
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    await cliente.cerrarSesion();
    assert.deepEqual(falso.llamadas, ['signOut:local']);
  });

  it('el fallo del cierre se traga sin propagar', async () => {
    const falso = crearFalso({ cerrar: { throw: new Error('sin conexión') } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    await cliente.cerrarSesion();
    assert.deepEqual(falso.llamadas, ['signOut:local']);
  });
});

describe('obtenerSesionActual', () => {
  it('con sesión activa se devuelve su correo', async () => {
    const falso = crearFalso();
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const sesion = await cliente.obtenerSesionActual();
    assert.equal(sesion?.correo, 'yo@ejemplo.com');
  });

  it('sin sesión se devuelve null', async () => {
    const falso = crearFalso({ obtenerSesion: respuestaFalsa(null) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerSesionActual(), null);
  });

  it('con sesión sin correo se devuelve null', async () => {
    const falso = crearFalso({ obtenerSesion: respuestaFalsa({ access_token: 'jwt', user: {} }) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerSesionActual(), null);
  });

  it('el fallo se traduce a null', async () => {
    const falso = crearFalso({ obtenerSesion: { throw: new Error('sin conexión') } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerSesionActual(), null);
  });
});

describe('obtenerToken', () => {
  it('con sesión activa se devuelve el access token', async () => {
    const falso = crearFalso({ obtenerSesion: respuestaFalsa(sesionFalsa('yo@ejemplo.com', 'jwt-de-sesion')) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerToken(), 'jwt-de-sesion');
  });

  it('sin sesión se devuelve null (modo anónimo)', async () => {
    const falso = crearFalso({ obtenerSesion: respuestaFalsa(null) });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerToken(), null);
  });

  it('el fallo se traduce a null', async () => {
    const falso = crearFalso({ obtenerSesion: { throw: new Error('sin conexión') } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    assert.equal(await cliente.obtenerToken(), null);
  });
});

describe('observarCambios', () => {
  it('los cambios de sesión se observan y el retorno desuscribe', () => {
    const falso = crearFalso();
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    const recibidos: Array<{ correo: string } | null> = [];
    const cancelar = cliente.observarCambios((sesion) => recibidos.push(sesion));
    falso.emitir('SIGNED_IN', sesionFalsa('yo@ejemplo.com'));
    assert.equal(recibidos.length, 1);
    assert.equal(recibidos[0]?.correo, 'yo@ejemplo.com');
    falso.emitir('SIGNED_OUT', null);
    assert.equal(recibidos.length, 2);
    assert.equal(recibidos[1], null);
    cancelar();
    assert.equal(falso.desuscripciones, 1);
    falso.emitir('TOKEN_REFRESHED', sesionFalsa('otro@ejemplo.com'));
    assert.equal(recibidos.length, 2);
  });
});

describe('refresco automático', () => {
  it('se inicia y se detiene en el proveedor', () => {
    const falso = crearFalso();
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    cliente.iniciarRefrescoAutomatico();
    cliente.detenerRefrescoAutomatico();
    assert.deepEqual(falso.llamadas, ['startAutoRefresh', 'stopAutoRefresh']);
  });

  it('el rechazo del refresco se traga', () => {
    const falso = crearFalso({ refresco: { throw: new Error('sin conexión') } });
    clienteActual = falso;
    const cliente = crearClienteSupabase({ url: 'https://ejemplo.com', anonKey: 'clave' });
    cliente.iniciarRefrescoAutomatico();
    cliente.detenerRefrescoAutomatico();
    assert.deepEqual(falso.llamadas, ['startAutoRefresh', 'stopAutoRefresh']);
  });
});