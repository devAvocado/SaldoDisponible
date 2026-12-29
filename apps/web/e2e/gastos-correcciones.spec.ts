import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Correcciones de gastos de É1 (HU-104): edición con aviso ⚠️ de corrección de
// monto, borrado con confirmación y drill-down por comercio. Desde HU-101 la web
// persiste vía el backend: cada test empieza con una DB limpia
// (resetearBaseDeDatos).

async function crearCuentaPagos(page: import('@playwright/test').Page) {
  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill('Bolsillo');
  await cuentas.locator('input[name="saldo"]').fill('500000');
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();
}

async function seleccionarEnFormularioDeGastos(
  page: import('@playwright/test').Page,
  categoria: string,
) {
  const gastos = page.locator('app-gastos');
  await gastos.getByRole('button', { name: 'Bolsillo' }).click();
  await gastos.getByRole('button', { name: categoria }).click();
}

test('editar un gasto muestra el aviso de corrección de monto y actualiza el historial', async ({
  page,
}) => {
  await page.goto('/');
  await crearCuentaPagos(page);

  const gastos = page.locator('app-gastos');
  await seleccionarEnFormularioDeGastos(page, 'Comestible');
  await gastos.locator('[data-testid="gasto-comercio"]').fill('Supermercado');
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();

  const fila = gastos.locator('[data-testid="gasto-fila"]');
  await expect(fila).toHaveCount(1);

  // Editar precarga el monto original; cambiarlo dispara el aviso ⚠️ de
  // corrección (la edición está pensada para corregir errores reales). Los
  // botones de fila no llevan testid: se selectean por rol dentro de la fila.
  await fila.getByRole('button', { name: 'Editar' }).click();
  await gastos.locator('[data-testid="gasto-monto"]').fill('5000');
  await expect(gastos.locator('p.error').first()).toContainText(
    'Estás corrigiendo el monto de un gasto ya registrado',
  );

  await gastos.locator('[data-testid="gasto-guardar"]').click();
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText('₡5000');
  await expect(gastos.locator('[data-testid="historial-totales"]')).toHaveText(
    'Gastos registrados: ₡5000',
  );
});

test('borrar un gasto pide confirmación y lo quita del historial', async ({ page }) => {
  await page.goto('/');
  await crearCuentaPagos(page);

  const gastos = page.locator('app-gastos');
  await seleccionarEnFormularioDeGastos(page, 'Comestible');
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();

  const fila = gastos.locator('[data-testid="gasto-fila"]');
  await expect(fila).toHaveCount(1);

  // El botón pide confirmación: el primer click lo marca «¿Seguro?».
  await fila.getByRole('button', { name: 'Eliminar' }).click();
  await expect(fila.getByRole('button', { name: '¿Seguro?' })).toBeVisible();

  await fila.getByRole('button', { name: '¿Seguro?' }).click();
  await expect(fila).toHaveCount(0);
  await expect(
    gastos.locator('p.notas').filter({ hasText: 'Aún no hay gastos' }),
  ).toContainText('Aún no hay gastos. Registra el primero para empezar a ver');
});

test('el drill-down por comercio muestra sus compras y los totales del período', async ({
  page,
}) => {
  await page.goto('/');
  await crearCuentaPagos(page);

  const gastos = page.locator('app-gastos');
  await seleccionarEnFormularioDeGastos(page, 'Comestible');

  // Dos gastos del mismo comercio en dos períodos distintos: uno de enero
  // (fuera del mes actual) y uno de hoy (dentro del mes actual). El detalle
  // del comercio muestra por defecto solo el mes actual.
  await gastos.locator('[data-testid="gasto-comercio"]').fill('Supermercado');
  await gastos.locator('[data-testid="gasto-monto"]').fill('10000');
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await gastos.locator('[data-testid="gasto-guardar"]').click();
  await expect(gastos.locator('[data-testid="gasto-monto"]')).toHaveValue('');

  // La fecha de hoy en UTC (la UI compara el gasto contra el mes actual en UTC).
  const fechaActual = new Date().toISOString().slice(0, 10);
  await gastos.locator('[data-testid="gasto-comercio"]').fill('Supermercado');
  await gastos.locator('[data-testid="gasto-monto"]').fill('25000');
  await gastos.locator('[data-testid="gasto-fecha"]').fill(fechaActual);
  await gastos.locator('[data-testid="gasto-guardar"]').click();

  // El historial suma ambos y el resumen por comercio muestra el total.
  await expect(gastos.locator('[data-testid="historial-totales"]')).toHaveText(
    'Gastos registrados: ₡35000',
  );
  await expect(gastos.locator('[data-testid="comercio-fila"]')).toHaveCount(1);

  await gastos.getByRole('button', { name: 'Ver compras de Supermercado' }).click();

  // Vista de detalle: encabezado con el total del período visible (por defecto,
  // solo el mes actual: el gasto de enero queda fuera).
  // Filtro con texto literal, sin ancla ^: el textContent crudo del párrafo
  // arranca con el salto de línea de la plantilla y la ancla nunca casaría.
  const encabezado = gastos.locator('p.notas').filter({ hasText: 'Compras de Supermercado' });
  await expect(encabezado).toHaveText('Compras de Supermercado (este mes): ₡25000');

  // Una fila por compra visible (las filas del detalle no llevan testid).
  await expect(gastos.locator('div.gasto')).toHaveCount(1);

  // El toggle ve todas las compras del comercio, no solo el mes actual.
  await gastos.getByRole('button', { name: 'Ver todas las compras' }).click();
  await expect(encabezado).toHaveText('Compras de Supermercado (todas): ₡35000');
  await expect(gastos.locator('div.gasto')).toHaveCount(2);

  // Regresar al historial general.
  await gastos.getByRole('button', { name: 'Ver todos mis gastos' }).click();
  await expect(gastos.locator('[data-testid="historial-totales"]')).toHaveText(
    'Gastos registrados: ₡35000',
  );
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toHaveCount(2);
});
