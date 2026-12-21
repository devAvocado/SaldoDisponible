import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mapearRespuestaAuth } from '../src/adaptador-supabase.ts';

describe('mapearRespuestaAuth (mapeo de la respuesta del proveedor)', () => {
  it('inicio de sesión sin sesión activa y sin error devuelve error, no confirmación', () => {
    const respuesta = mapearRespuestaAuth(null, 'yo@ejemplo.com', null, false);
    assert.ok(respuesta.error, 'el login sin sesión debe devolver un error');
    assert.equal(respuesta.requiereConfirmacion, undefined);
    assert.match(respuesta.error?.mensaje ?? '', /sin sesión activa/);
  });

  it('registro sin sesión activa y sin error queda pendiente de confirmación', () => {
    const respuesta = mapearRespuestaAuth(null, 'yo@ejemplo.com', null, true);
    assert.equal(respuesta.requiereConfirmacion, true);
    assert.equal(respuesta.error, undefined);
  });

  it('con sesión activa se usa el correo del proveedor', () => {
    const respuesta = mapearRespuestaAuth(
      { user: { email: 'proveador@ejemplo.com' } },
      'yo@ejemplo.com',
      null,
      false,
    );
    assert.equal(respuesta.sesion?.correo, 'proveador@ejemplo.com');
    assert.equal(respuesta.requiereConfirmacion, undefined);
    assert.equal(respuesta.error, undefined);
  });

  it('con sesión activa sin correo se usa el correo de respaldo', () => {
    const respuesta = mapearRespuestaAuth({ user: {} }, 'yo@ejemplo.com', null, false);
    assert.equal(respuesta.sesion?.correo, 'yo@ejemplo.com');
  });

  it('el error del proveedor se propaga con su estado', () => {
    const respuesta = mapearRespuestaAuth(
      null,
      'yo@ejemplo.com',
      Object.assign(new Error('Invalid login credentials'), { status: 400 }),
      false,
    );
    assert.equal(respuesta.error?.mensaje, 'Invalid login credentials');
    assert.equal(respuesta.error?.estado, 400);
    assert.equal(respuesta.requiereConfirmacion, undefined);
  });

  it('el error del proveedor tiene prioridad sobre la sesión', () => {
    const respuesta = mapearRespuestaAuth(
      { user: { email: 'otro@ejemplo.com' } },
      'yo@ejemplo.com',
      new Error('falló'),
      true,
    );
    assert.equal(respuesta.error?.mensaje, 'falló');
    assert.equal(respuesta.sesion, undefined);
    assert.equal(respuesta.requiereConfirmacion, undefined);
  });
});
