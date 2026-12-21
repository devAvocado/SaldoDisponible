import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mensajeLocal, mapearError } from '../src/errores.ts';

describe('mapearError', () => {
  it('mapea 429 a demasiados intentos', () => {
    const mensaje = mapearError({ estado: 429, mensaje: 'rate limit' });
    assert.equal(mensaje.codigo, 'demasiadosIntentos');
  });

  it('mapea 503 a proyecto pausado', () => {
    const mensaje = mapearError({ estado: 503, mensaje: 'service unavailable' });
    assert.equal(mensaje.codigo, 'proyectoPausado');
  });

  it('mapea credenciales inválidas sin revelar detalles internos', () => {
    const mensaje = mapearError({ estado: 400, mensaje: 'Invalid login credentials' });
    assert.equal(mensaje.codigo, 'credencialesIncorrectas');
    assert.equal(mensaje.detalle, undefined);
    assert.ok(!mensaje.titulo.includes('Invalid'));
  });

  it('mapea correo no confirmado', () => {
    const mensaje = mapearError({ estado: 400, mensaje: 'Email not confirmed' });
    assert.equal(mensaje.codigo, 'correoNoConfirmado');
  });

  it('mapea correo ya registrado', () => {
    const mensaje = mapearError({ estado: 400, mensaje: 'User already registered' });
    assert.equal(mensaje.codigo, 'correoYaRegistrado');
  });

  it('mapea fallos de red a sin conexión', () => {
    assert.equal(mapearError({ mensaje: 'fetch failed' }).codigo, 'sinConexion');
    assert.equal(mapearError({ mensaje: 'connect ECONNREFUSED 127.0.0.1:54321' }).codigo, 'sinConexion');
    assert.equal(mapearError({ mensaje: 'getaddrinfo ENOTFOUND host' }).codigo, 'sinConexion');
  });

  it('sin descripción queda como desconocido', () => {
    assert.equal(mapearError(null).codigo, 'desconocido');
    assert.equal(mapearError(undefined).codigo, 'desconocido');
  });

  it('mensaje no reconocido queda como desconocido', () => {
    assert.equal(mapearError({ estado: 418, mensaje: 'algo inesperado' }).codigo, 'desconocido');
  });
});

describe('mensajeLocal', () => {
  it('devuelve una copia independiente por llamada', () => {
    const primera = mensajeLocal('sinConexion');
    const segunda = mensajeLocal('sinConexion');
    assert.notEqual(primera, segunda);
    assert.equal(primera.codigo, segunda.codigo);
  });

  it('todos los códigos tienen titulo y detalle (salvo credencialesIncorrectas)', () => {
    const codigos = [
      'datosInvalidos',
      'contrasenaCorta',
      'credencialesIncorrectas',
      'correoYaRegistrado',
      'correoNoConfirmado',
      'sinConexion',
      'proyectoPausado',
      'demasiadosIntentos',
      'desconocido',
    ] as const;
    for (const codigo of codigos) {
      const mensaje = mensajeLocal(codigo);
      assert.equal(mensaje.codigo, codigo);
      assert.ok(mensaje.titulo.length > 0);
      if (codigo !== 'credencialesIncorrectas') {
        assert.ok(mensaje.detalle !== undefined);
        assert.ok(mensaje.detalle.length > 0);
      }
    }
  });
});
