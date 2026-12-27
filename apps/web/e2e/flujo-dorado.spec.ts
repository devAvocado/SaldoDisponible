import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Flujo dorado de HU-88 Fase 2: cuenta + gasto con comercio → historial.
// Verifica el registro del gasto y la sección "Por comercio". No verifica la
// persistencia del saldo (eso es HU-102).
test('una cuenta y un gasto con comercio quedan en el historial y en la sección por comercio', async ({
  page,
}) => {
  await page.goto('/');

  // Prerrequisito: una cuenta CRC para asignarle el gasto.
  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.getByRole('button', { name: 'Crear cuenta' }).click();

  // Registrar el gasto: monto, categoría, comercio y fecha fija.
  const gastos = page.locator('app-gastos');
  await gastos.getByRole('button', { name: 'Nómina' }).click();
  await gastos.getByRole('button', { name: 'Comestible' }).click();
  await gastos.locator('[data-testid="gasto-comercio"]').fill('Supermercado');
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();

  // El historial muestra la fila del gasto con fecha, monto, categoría y comercio.
  const fila = gastos.locator('[data-testid="gasto-fila"]');
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText('15/01/2026');
  await expect(fila).toContainText('₡4500');
  await expect(fila).toContainText('Comestible');
  await expect(fila).toContainText('Supermercado');

  // El total por moneda del historial refleja el gasto.
  await expect(gastos.locator('[data-testid="historial-totales"]')).toHaveText(
    'Gastos registrados: ₡4500',
  );

  // La sección "Por comercio" agrupa la compra con su total.
  const filaComercio = gastos.locator('[data-testid="comercio-fila"]');
  await expect(filaComercio).toHaveCount(1);
  await expect(filaComercio).toContainText('Supermercado');
  await expect(filaComercio).toContainText('₡4500');
});
