import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Cuentas y categorías de É1 (HU-104): edición y borrado de cuenta, los avisos
// ⚠️ de la estimación anual de tasa (la estimación nunca se suma al saldo ni se
// guarda como registro), la fidelidad histórica del renombrado de categorías y
// la visualización multi-moneda ₡/$. Desde HU-101 la web persiste vía el backend:
// cada test empieza con una DB limpia (resetearBaseDeDatos).

async function crearCuenta(page: import('@playwright/test').Page, nombre: string, saldo: string) {
  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill(nombre);
  await cuentas.locator('input[name="saldo"]').fill(saldo);
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();
}

test('editar una cuenta precarga el formulario y guarda los cambios', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const cuentas = page.locator('app-cuentas');
  const tarjeta = cuentas.locator('[data-testid="cuenta-tarjeta"]');
  await expect(tarjeta).toContainText('Saldo inicial: ₡500000');

  // El botón de editar entra en modo edición: el formulario se precarga, el
  // botón pasa a «Guardar cambios» y aparecen eliminar/cancelar.
  await tarjeta.locator('[data-testid="cuenta-editar"]').click();
  await expect(cuentas.locator('input[name="nombre"]')).toHaveValue('Bolsillo');
  await expect(cuentas.locator('input[name="saldo"]')).toHaveValue('500000');
  await expect(cuentas.locator('[data-testid="cuenta-guardar"]')).toHaveText('Guardar cambios');
  await expect(cuentas.locator('[data-testid="cuenta-eliminar"]')).toBeVisible();

  await cuentas.locator('input[name="saldo"]').fill('600000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  await expect(tarjeta).toContainText('Saldo inicial: ₡600000');
  await expect(cuentas.locator('p.notas').filter({ hasText: 'en cuentas' })).toHaveText(
    '₡600000 en cuentas',
  );
  // El formulario vuelve al modo alta (tras guardar se resetea).
  await expect(cuentas.locator('[data-testid="cuenta-guardar"]')).toHaveText('Crear cuenta');
  await expect(cuentas.locator('[data-testid="cuenta-eliminar"]')).toHaveCount(0);
});

test('eliminar una cuenta solo está disponible mientras se edita y no pide confirmación', async ({
  page,
}) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const cuentas = page.locator('app-cuentas');
  // fuera de edición no hay botón de eliminar
  await expect(cuentas.locator('[data-testid="cuenta-eliminar"]')).toHaveCount(0);

  await cuentas.locator('[data-testid="cuenta-editar"]').click();
  await cuentas.locator('[data-testid="cuenta-eliminar"]').click();

  await expect(cuentas.locator('[data-testid="cuenta-tarjeta"]')).toHaveCount(0);
  await expect(
    cuentas.locator('p.notas').filter({ hasText: 'Aún no hay cuentas' }),
  ).toContainText('Aún no hay cuentas. Crea la primera con tu saldo inicial.');
  await expect(cuentas.locator('[data-testid="cuenta-guardar"]')).toHaveText('Crear cuenta');
});

test('la estimación anual por tasa es un aviso de apoyo que nunca se suma al saldo', async ({
  page,
}) => {
  await page.goto('/');
  const cuentas = page.locator('app-cuentas');

  // La estimación se ve en el formulario mientras se escribe la tasa.
  await cuentas.locator('input[name="nombre"]').fill('Ahorro');
  await cuentas.locator('input[name="saldo"]').fill('1000000');
  await cuentas.locator('input[name="tasa"]').fill('5');
  const avisoFormulario = cuentas
    .locator('p.notas')
    .filter({ hasText: 'Con esta tasa podrías generar' });
  await expect(avisoFormulario).toContainText('Con esta tasa podrías generar ~₡50000 al año.');
  await expect(avisoFormulario).toContainText('Nunca se suma a tu saldo ni se guarda como registro.');

  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  // La tarjeta muestra la estimación con su disclaimer ⚠️ y el saldo inicial
  // queda intacto (la estimación no se suma ni se persiste como registro).
  const tarjeta = cuentas.locator('[data-testid="cuenta-tarjeta"]');
  await expect(
    tarjeta.locator('p.notas').filter({ hasText: 'Con una tasa del 5% al año' }),
  ).toContainText('podrías generar ~₡50000 al año');
  await expect(tarjeta.locator('p.notas').filter({ hasText: 'Nunca se suma a tu saldo' })).toBeVisible();
  await expect(tarjeta.locator('p.notas').filter({ hasText: 'Saldo inicial' })).toHaveText(
    'Saldo inicial: ₡1000000',
  );
  await expect(cuentas.locator('p.notas').filter({ hasText: 'en cuentas' })).toHaveText(
    '₡1000000 en cuentas',
  );
});

test('renombrar una categoría no toca el historial de gastos ya registrados', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const gastos = page.locator('app-gastos');
  await gastos.getByRole('button', { name: 'Bolsillo' }).click();
  await gastos.getByRole('button', { name: 'Comestible' }).click();
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toHaveCount(1);

  const categorias = page.locator('app-categorias');
  const fila = categorias.locator('[data-testid="categoria-fila"]', { hasText: 'Comestible' });
  await fila.locator('[data-testid="categoria-editar"]').click();
  await expect(
    categorias.locator('p.notas').filter({ hasText: 'Editar categoría' }),
  ).toHaveText('Editar categoría «Comestible»');
  await categorias.locator('[data-testid="categoria-nombre"]').fill('Comidas y snacks');
  await categorias.locator('[data-testid="categoria-guardar"]').click();

  // El catálogo muestra el nombre nuevo...
  await expect(
    categorias.locator('[data-testid="categoria-fila"]', { hasText: 'Comidas y snacks' }),
  ).toHaveCount(1);
  // ...pero el gasto conservado en el historial sigue con la etiqueta con la
  // que se registró (fidelidad histórica ⚠️: cada gasto guarda su categoría).
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toContainText('Comestible');
});

test('las cuentas en ₡ y en $ conviven con sus totales por moneda', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const cuentas = page.locator('app-cuentas');
  // La cuenta en dólares se crea eligiendo su moneda en el selector.
  await expect(cuentas.locator('input[name="saldo"]')).toHaveValue('');
  await cuentas.getByRole('button', { name: '$ dólares' }).click();
  await cuentas.locator('input[name="nombre"]').fill('Tarjeta USD');
  await cuentas.locator('input[name="saldo"]').fill('100.50');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();

  const tarjetaUsd = cuentas.locator('[data-testid="cuenta-tarjeta"]', { hasText: 'Tarjeta USD' });
  await expect(tarjetaUsd).toContainText('Saldo inicial: $100.50');
  // El total de cuentas muestra ambas monedas sin mezclarlas.
  const totales = cuentas.locator('p.notas').filter({ hasText: 'en cuentas' });
  await expect(totales).toContainText('₡500000');
  await expect(totales).toContainText('$100.50');

  // Un gasto en la cuenta USD se registra y visualiza en dólares.
  const gastos = page.locator('app-gastos');
  await gastos.getByRole('button', { name: 'Tarjeta USD' }).click();
  await gastos.getByRole('button', { name: 'Comestible' }).click();
  await gastos.locator('[data-testid="gasto-monto"]').fill('12.34');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toContainText('$12.34');
  await expect(gastos.locator('[data-testid="historial-totales"]')).toHaveText(
    'Gastos registrados: $12.34',
  );
});
