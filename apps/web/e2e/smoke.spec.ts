import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

test('el saludo del dominio se ve y una cuenta creada aparece en la lista con su total', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hola desde el dominio');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.getByRole('button', { name: 'Crear cuenta' }).click();

  await expect(cuentas.locator('.cuenta strong')).toHaveText('Nómina');
  await expect(cuentas.locator('.cuenta')).toContainText('Saldo inicial: ₡100000');
  await expect(cuentas.locator('p.notas').filter({ hasText: 'en cuentas' })).toHaveText(
    '₡100000 en cuentas',
  );
});