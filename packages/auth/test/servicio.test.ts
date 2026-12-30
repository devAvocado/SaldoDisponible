import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crearServicioAuth } from '../src/servicio.ts';
import type {
  ClienteAutenticacion,
  RespuestaAutenticacion,
  SesionActual,
} from '../src/tipos.ts';

interface ClienteFalso {
  cliente: ClienteAutenticacion;
  llamadas: string[];
  emitirSesion(sesion: SesionActual | null): void;
  desuscribir(): void;
}

function crearClienteFalso(opciones: {
  registro?: RespuestaAutenticacion;
  inicio?: RespuestaAutenticacion;
  sesionInicial?: SesionActual | null;
  tokenInicial?: string | null;
} = {}): ClienteFalso {
  const llamadas: string[] = [];
  const observadores: Array<(sesion: SesionActual | null) => void> = [];
  let activo = true;

  const cliente: ClienteAutenticacion = {
    async registrar(correo, contrasena) {
      llamadas.push(`registrar:${correo}:${contrasena}`);
      return opciones.registro ?? { requiereConfirmacion: true };
    },
    async iniciarSesion(correo, contrasena) {
      llamadas.push(`iniciarSesion:${correo}:${contrasena}`);
      return opciones.inicio ?? { sesion: { correo } };
    },
    async cerrarSesion() {
      llamadas.push('cerrarSesion');
    },
    async obtenerSesionActual() {
      return opciones.sesionInicial ?? null;
    },
    async obtenerToken() {
      llamadas.push('obtenerToken');
      return opciones.tokenInicial ?? null;
    },
    observarCambios(observador) {
      observadores.push(observador);
      return () => {
        activo = false;
      };
    },
    iniciarRefrescoAutomatico() {
      llamadas.push('iniciarRefresco');
    },
    detenerRefrescoAutomatico() {
      llamadas.push('detenerRefresco');
    },
  };

  return {
    cliente,
    llamadas,
    emitirSesion(sesion) {
      if (activo) {
        for (const observador of observadores) {
          observador(sesion);
        }
      }
    },
    desuscribir() {
      activo = false;
    },
  };
}

describe('registro', () => {
  it('con sesión activa queda logueado con el correo del proveedor', async () => {
    const falso = crearClienteFalso({
      registro: { sesion: { correo: 'proveador@ejemplo.com' } },
    });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.registrar(' yo@ejemplo.com ', 'secreta123');
    assert.equal(resultado.tipo, 'logueado');
    assert.equal(resultado.tipo === 'logueado' && resultado.correo, 'proveador@ejemplo.com');
    assert.deepEqual(falso.llamadas, ['registrar:yo@ejemplo.com:secreta123']);
  });

  it('sin sesión queda pendiente de confirmación con el correo enviado', async () => {
    const falso = crearClienteFalso({ registro: { requiereConfirmacion: true } });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.registrar('nuevo@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'pendienteConfirmacion');
    assert.equal(resultado.tipo === 'pendienteConfirmacion' && resultado.correo, 'nuevo@ejemplo.com');
  });

  it('error del proveedor se traduce a mensaje de apoyo', async () => {
    const falso = crearClienteFalso({
      registro: { error: { estado: 400, mensaje: 'User already registered' } },
    });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.registrar('ya@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'correoYaRegistrado');
  });

  it('correo inválido no llega al cliente', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.registrar('no-es-un-correo', 'secreta123');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'datosInvalidos');
    assert.deepEqual(falso.llamadas, []);
  });

  it('contraseña corta no llega al cliente', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.registrar('yo@ejemplo.com', 'corta');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'contrasenaCorta');
    assert.deepEqual(falso.llamadas, []);
  });
});

describe('inicio de sesión', () => {
  it('credenciales correctas quedan logueados', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'logueado');
    assert.equal(resultado.tipo === 'logueado' && resultado.correo, 'yo@ejemplo.com');
    assert.deepEqual(falso.llamadas, ['iniciarSesion:yo@ejemplo.com:secreta123']);
  });

  it('credenciales incorrectas producen mensaje de apoyo sin detalles internos', async () => {
    const falso = crearClienteFalso({
      inicio: { error: { estado: 400, mensaje: 'Invalid login credentials' } },
    });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.iniciarSesion('yo@ejemplo.com', 'mal12345');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'credencialesIncorrectas');
  });

  it('correo sin señal de conexión se comunica con apoyo', async () => {
    const falso = crearClienteFalso({
      inicio: { error: { mensaje: 'fetch failed' } },
    });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'sinConexion');
  });

  it('respuesta vacía del proveedor en el login se comunica como error desconocido', async () => {
    const falso = crearClienteFalso({ inicio: {} });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'desconocido');
  });

  it('el fallo sin sesión del adapter se traduce a error desconocido', async () => {
    const falso = crearClienteFalso({
      inicio: { error: { mensaje: 'Respuesta del proveedor sin sesión activa tras el inicio de sesión.' } },
    });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const resultado = await servicio.iniciarSesion('yo@ejemplo.com', 'secreta123');
    assert.equal(resultado.tipo, 'error');
    assert.equal(resultado.tipo === 'error' && resultado.mensaje.codigo, 'desconocido');
  });
});

describe('estado de sesión', () => {
  it('con sesión persistida al reabrir se sigue logueado', async () => {
    const falso = crearClienteFalso({ sesionInicial: { correo: 'yo@ejemplo.com' } });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    assert.equal(await servicio.obtenerEstado(), 'logueado');
  });

  it('sin sesión se está sin sesión', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    assert.equal(await servicio.obtenerEstado(), 'sinSesion');
  });

  it('los cambios de sesión se observan y pueden desuscribirse', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    const recibidos: string[] = [];
    const cancelar = servicio.observarSesion((estado) => recibidos.push(estado));
    falso.emitirSesion({ correo: 'yo@ejemplo.com' });
    assert.deepEqual(recibidos, ['logueado']);
    falso.emitirSesion(null);
    assert.deepEqual(recibidos, ['logueado', 'sinSesion']);
    cancelar();
    falso.emitirSesion({ correo: 'otro@ejemplo.com' });
    assert.deepEqual(recibidos, ['logueado', 'sinSesion']);
  });

  it('el cierre de sesión delega en el cliente', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    await servicio.cerrarSesion();
    assert.deepEqual(falso.llamadas, ['cerrarSesion']);
  });

  it('el refresco automático delega en el cliente', () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    servicio.iniciarRefrescoAutomatico();
    servicio.detenerRefrescoAutomatico();
    assert.deepEqual(falso.llamadas, ['iniciarRefresco', 'detenerRefresco']);
  });

  it('con sesión el servicio devuelve el token de acceso', async () => {
    const falso = crearClienteFalso({ tokenInicial: 'jwt-de-sesion' });
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    assert.equal(await servicio.obtenerToken(), 'jwt-de-sesion');
  });

  it('sin sesión el servicio devuelve null (modo anónimo)', async () => {
    const falso = crearClienteFalso();
    const servicio = crearServicioAuth({ url: 'https://ejemplo.com', anonKey: 'clave', crearCliente: () => falso.cliente });
    assert.equal(await servicio.obtenerToken(), null);
  });
});

describe('credenciales', () => {
  it('sin credenciales el servicio no se construye', () => {
    assert.throws(() => crearServicioAuth({ url: '', anonKey: '' }));
  });
});
