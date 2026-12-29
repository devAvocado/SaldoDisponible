import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Flujos de ingresos de É1 (HU-104): puntual con fecha fija, serie recurrente
// con fecha pasada, edición con aviso ⚠️ de corrección de monto y etiqueta
// conservada, borrado y totales por moneda sin mezclar. Desde HU-101 la web
// persiste vía el backend: cada test empieza con una DB limpia
// (resetearBaseDeDatos).

test('un ingreso puntual con fecha fija queda en el historial con su cuenta y monto', async ({
  page,
}) => {
  await page.goto('/');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const ingresos = page.locator('app-ingresos');
  await ingresos.getByRole('button', { name: 'Nómina', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('50000');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();

  const fila = ingresos.locator('[data-testid="ingreso-fila"]');
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText('15/01/2026');
  await expect(fila).toContainText('Nómina · ₡50000');

  await expect(
    ingresos.locator('p.notas').filter({ hasText: 'Ingresos registrados' }),
  ).toHaveText('Ingresos registrados: ₡50000');
});

test('un ingreso recurrente mensual con fecha pasada genera filas etiquetadas «recurrente mensual»', async ({
  page,
}) => {
  await page.goto('/');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const ingresos = page.locator('app-ingresos');
  await ingresos.getByRole('button', { name: 'Nómina', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('50000');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.getByRole('button', { name: 'Recurrente' }).click();
  await ingresos.getByRole('button', { name: 'Mensual' }).click();
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();

  // La generación determinista al guardar produce todas las instancias
  // vencidas desde la fecha de la serie; con fecha pasada hay al menos una.
  const filas = ingresos.locator('[data-testid="ingreso-fila"]');
  // Assertion web-first: el DOM puede tardar un ciclo de change detection
  // tras el click de guardar (un count() crudo lee antes de que Angular renderice).
  await expect(filas.first()).toBeVisible();
  for (const fila of await filas.all()) {
    await expect(fila).toContainText('recurrente mensual');
  }
  await expect(filas.first()).toContainText('15/01/2026');
  await expect(filas.first()).toContainText('₡50000');
});

test('editar un ingreso recurrente muestra el aviso de corrección de monto y conserva la etiqueta', async ({
  page,
}) => {
  await page.goto('/');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const ingresos = page.locator('app-ingresos');
  await ingresos.getByRole('button', { name: 'Nómina', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('50000');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.getByRole('button', { name: 'Recurrente' }).click();
  await ingresos.getByRole('button', { name: 'Mensual' }).click();
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();

  // Editar precarga el monto original; cambiarlo dispara el aviso ⚠️ de
  // corrección (la edición está pensada para corregir errores reales).
  const primera = ingresos.locator('[data-testid="ingreso-fila"]').first();
  await primera.locator('[data-testid="ingreso-editar"]').click();
  await ingresos.locator('input[name="monto"]').fill('60000');
  await expect(ingresos.locator('p.error').first()).toContainText(
    'Estás corrigiendo el monto de un ingreso ya registrado',
  );
  // Mientras se edita, el selector Puntual/Recurrente no se muestra.
  await expect(ingresos.getByRole('button', { name: 'Recurrente' })).toHaveCount(0);

  await ingresos.locator('[data-testid="ingreso-guardar"]').click();
  await expect(ingresos.locator('[data-testid="ingreso-fila"]').first()).toContainText('₡60000');
  // La etiqueta de la serie se conserva al editar.
  await expect(ingresos.locator('[data-testid="ingreso-fila"]').first()).toContainText(
    'recurrente mensual',
  );
});

test('borrar un ingreso lo quita del historial de inmediato', async ({ page }) => {
  await page.goto('/');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const ingresos = page.locator('app-ingresos');
  await ingresos.getByRole('button', { name: 'Nómina', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('50000');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();

  const fila = ingresos.locator('[data-testid="ingreso-fila"]');
  await expect(fila).toHaveCount(1);
  await fila.locator('[data-testid="ingreso-eliminar"]').click();

  await expect(ingresos.locator('[data-testid="ingreso-fila"]')).toHaveCount(0);
  await expect(
    ingresos.locator('p.notas').filter({ hasText: 'Aún no hay ingresos' }),
  ).toHaveText('Aún no hay ingresos. Registra el primero para empezar a ver tu flujo.');
});

test('ingresos en ₡ y $ quedan en los totales por moneda sin mezclarse', async ({ page }) => {
  await page.goto('/');

  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Nómina');
  await cuentas.locator('input[name="saldo"]').fill('100000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();
  await expect(cuentas.locator('input[name="saldo"]')).toHaveValue('');
  await cuentas.getByRole('button', { name: '$ dólares' }).click();
  await cuentas.locator('input[name="nombre"]').fill('Bolsillo');
  await cuentas.locator('input[name="saldo"]').fill('50');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const ingresos = page.locator('app-ingresos');
  await ingresos.getByRole('button', { name: 'Nómina', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('50000');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();
  await expect(ingresos.locator('input[name="monto"]')).toHaveValue('');
  await ingresos.getByRole('button', { name: 'Bolsillo', exact: true }).click();
  await ingresos.locator('input[name="monto"]').fill('25');
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await ingresos.locator('[data-testid="ingreso-guardar"]').click();

  await expect(ingresos.locator('[data-testid="ingreso-fila"]')).toHaveCount(2);
  await expect(
    ingresos.locator('p.notas').filter({ hasText: 'Ingresos registrados' }),
  ).toHaveText('Ingresos registrados: ₡50000 · $25.00');
});
