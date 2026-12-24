import { expect, test } from '@playwright/test';

// Auth E2E (HU-104): flujo real contra el stack Supabase local que sube el
// globalSetup. Con "Confirm email" desactivado en el stack local el registro
// devuelve sesión directa (logueado). La validación local (correo →
// contraseña) se verifica con los mensajes de apoyo del paquete auth que no
// exponen detalles internos. Si la app carga sin credenciales de Supabase el
// spec se salta con una razón explícita (la app funciona sin cuenta, HU-08).

let contador = 0;

function correoUnico(): string {
  contador += 1;
  return `e2e-${Date.now()}-${contador}@example.com`;
}

async function cargarApp(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/');
  const sinSupabase = page.locator('p.notas').filter({ hasText: 'falta configurar Supabase' });
  if ((await sinSupabase.count()) > 0) {
    test.skip(
      true,
      'Sin credenciales de Supabase en el .env de la web: la app carga sin auth ' +
        '(HU-08). Levanta el stack local (supabase start) y configura el .env para correr este spec.',
    );
  }
}

// El botón «Crear cuenta» de auth colisiona con el de cuentas (mismo texto
// fuera de edición): se acota al formulario de auth, el único con los campos
// de correo/contraseña.
function formularioAuth(page: import('@playwright/test').Page) {
  return page.locator('div.formulario:has(input[name="correo"])');
}

async function registrar(page: import('@playwright/test').Page, correo: string): Promise<void> {
  await page.locator('input[name="correo"]').fill(correo);
  await page.locator('input[name="contrasena"]').fill('contrasena123');
  await formularioAuth(page).getByRole('button', { name: 'Crear cuenta' }).click();
}

test('el registro con un correo único crea la cuenta y queda logueado directo', async ({
  page,
}) => {
  await cargarApp(page);
  const correo = correoUnico();

  await registrar(page, correo);

  // Confirm email está desactivado en el stack local: el registro devuelve
  // sesión y la app muestra el estado activo con el correo.
  const activo = page.locator('p.notas').filter({ hasText: 'Tu cuenta está activa' });
  await expect(activo).toHaveText(`Tu cuenta está activa en este navegador (${correo}).`);
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
});

test('cerrar sesión borra la sesión activa y vuelve al formulario', async ({ page }) => {
  await cargarApp(page);
  await registrar(page, correoUnico());
  await expect(
    page.locator('p.notas').filter({ hasText: 'Tu cuenta está activa' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  await expect(formularioAuth(page).getByRole('button', { name: 'Crear cuenta' })).toBeVisible();
  await expect(page.locator('input[name="correo"]')).toBeVisible();
  await expect(page.locator('input[name="contrasena"]')).toBeVisible();
  await expect(
    page.locator('p.notas').filter({ hasText: 'Tu cuenta está activa' }),
  ).toHaveCount(0);
});

test('la validación local rechaza datos incompletos sin llamar al servidor', async ({
  page,
}) => {
  await cargarApp(page);

  // Sin datos: la validación local pide correo y contraseña (datosInvalidos).
  await formularioAuth(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.locator('p.error').first()).toContainText('Faltan datos');

  // Correo con formato inválido (aunque haya contraseña): misma validación.
  await page.locator('input[name="correo"]').fill('no-es-correo');
  await page.locator('input[name="contrasena"]').fill('contrasena123');
  await formularioAuth(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.locator('p.error').first()).toContainText('Faltan datos');

  // Correo válido pero contraseña de menos de 6 caracteres: mensaje distinto
  // (contrasenaCorta). El orden es correo primero, contraseña después.
  await page.locator('input[name="correo"]').fill(correoUnico());
  await page.locator('input[name="contrasena"]').fill('abc');
  await formularioAuth(page).getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.locator('p.error').first()).toContainText('Contraseña muy corta');

  // Ninguna cuenta se creó con los datos inválidos.
  await expect(
    page.locator('p.notas').filter({ hasText: 'Tu cuenta está activa' }),
  ).toHaveCount(0);
});

test('iniciar sesión con un correo no registrado reporta credenciales incorrectas', async ({
  page,
}) => {
  await cargarApp(page);

  await page.locator('input[name="correo"]').fill(correoUnico());
  await page.locator('input[name="contrasena"]').fill('contrasena123');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();

  // El error del proveedor se mapea a un mensaje de apoyo sin exponer
  // detalles internos (credencialesIncorrectas).
  await expect(page.locator('p.error').first()).toContainText('Correo o contraseña incorrectos');
  await expect(
    page.locator('p.notas').filter({ hasText: 'Tu cuenta está activa' }),
  ).toHaveCount(0);
});