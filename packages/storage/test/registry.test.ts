import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { LocalStore, OnlineAdapter } from '../src/contratos.ts';
import { validarConfiguracion, resolverAdapters } from '../src/registry.ts';

function storeFalso(): LocalStore {
  return {
    guardar: async () => undefined,
    obtenerPorLibro: async () => [],
    obtenerCambiosDesde: async () => [],
    eliminar: async () => undefined,
  };
}

function adapterFalso(): OnlineAdapter {
  return {
    conectar: async () => undefined,
    desconectar: async () => undefined,
    ultimoCambioEn: async () => null,
    pull: async () => [],
    push: async () => [],
  };
}

test('la configuración mínima válida es solo local', () => {
  const configuracion = validarConfiguracion({ local: { adapter: 'sqlite' } });
  assert.equal(configuracion.local.adapter, 'sqlite');
  assert.equal(configuracion.online, undefined);
});

test('se rechaza todo lo que no sea un objeto', () => {
  assert.throws(() => validarConfiguracion(null), /objeto JSON/);
  assert.throws(() => validarConfiguracion('sqlite'), /objeto JSON/);
  assert.throws(() => validarConfiguracion([]), /objeto JSON/);
});

test('la sección local es obligatoria (local-first)', () => {
  assert.throws(() => validarConfiguracion({ online: { adapter: 'postgres' } }), /local/);
});

test('el config no guarda secretos: claves extra se rechazan', () => {
  assert.throws(
    () => validarConfiguracion({ local: { adapter: 'sqlite' }, password: 'secreto' }),
    /\.env/,
  );
  assert.throws(
    () => validarConfiguracion({ local: { adapter: 'sqlite', url: 'postgres://usuario:clave@host' } }),
    /\.env/,
  );
});

test('el nombre del adapter debe ser un texto no vacío', () => {
  assert.throws(() => validarConfiguracion({ local: {} }), /adapter/);
  assert.throws(() => validarConfiguracion({ local: { adapter: '' } }), /adapter/);
  assert.throws(() => validarConfiguracion({ local: { adapter: 42 } }), /adapter/);
});

test('la sección online es opcional y admite opciones', () => {
  const configuracion = validarConfiguracion({
    local: { adapter: 'sqlite' },
    online: { adapter: 'postgres', opciones: { esquema: 'finanzas' } },
  });
  assert.equal(configuracion.online?.adapter, 'postgres');
  assert.deepEqual(configuracion.online?.opciones, { esquema: 'finanzas' });
});

test('opciones que no sean objeto se rechazan', () => {
  assert.throws(
    () => validarConfiguracion({ local: { adapter: 'sqlite', opciones: 'x' } }),
    /opciones/,
  );
});

test('sin sección online el resultado queda 100% offline', () => {
  const configuracion = validarConfiguracion({ local: { adapter: 'sqlite' } });
  const resueltos = resolverAdapters(configuracion, { local: { sqlite: () => storeFalso() } });
  assert.ok(resueltos.local);
  assert.equal(resueltos.online, undefined);
});

test('las opciones del config llegan a las fábricas', () => {
  const recibidas: Array<Readonly<Record<string, unknown>> | undefined> = [];
  const configuracion = validarConfiguracion({
    local: { adapter: 'sqlite', opciones: { nombreBaseDatos: 'personal.db' } },
    online: { adapter: 'postgres', opciones: { esquema: 'finanzas' } },
  });
  const resueltos = resolverAdapters(configuracion, {
    local: {
      sqlite: (opciones) => {
        recibidas.push(opciones);
        return storeFalso();
      },
    },
    online: {
      postgres: (opciones) => {
        recibidas.push(opciones);
        return adapterFalso();
      },
    },
  });
  assert.ok(resueltos.local);
  assert.ok(resueltos.online);
  assert.deepEqual(recibidas, [{ nombreBaseDatos: 'personal.db' }, { esquema: 'finanzas' }]);
});

test('un adapter no registrado se rechaza listando los registrados', () => {
  const configuracion = validarConfiguracion({ local: { adapter: 'mongo' } });
  assert.throws(
    () => resolverAdapters(configuracion, { local: { sqlite: () => storeFalso() } }),
    /Registrados: sqlite/,
  );
});

test('online en el config sin fábrica registrada se rechaza', () => {
  const configuracion = validarConfiguracion({
    local: { adapter: 'sqlite' },
    online: { adapter: 'postgres' },
  });
  assert.throws(
    () => resolverAdapters(configuracion, { local: { sqlite: () => storeFalso() } }),
    /postgres/,
  );
});

test('el storage.config.json raíz selecciona sqlite local y postgres online (la sección online la reservan HU-108 y el camino online de mobile)', () => {
  const ruta = new URL('../../../storage.config.json', import.meta.url);
  const configuracion = validarConfiguracion(JSON.parse(readFileSync(ruta, 'utf8')));
  assert.equal(configuracion.local.adapter, 'sqlite');
  assert.equal(configuracion.online?.adapter, 'postgres');
});