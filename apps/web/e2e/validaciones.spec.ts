import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Validaciones negativas de É1 (HU-104): cada formulario rechaza datos
// incompletos o inválidos con su mensaje de apoyo literal y no registra nada.
// Desde HU-101 la web persiste vía el backend: cada test empieza con una DB limpia
// (resetearBaseDeDatos).

async function crearCuenta(page: import('@playwright/test').Page, nombre: string, saldo: string) {
  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill(nombre);
  await cuentas.locator('input[name="saldo"]').fill(saldo);
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();
}

test('gastos rechaza datos inválidos sin registrar nada', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const gastos = page.locator('app-gastos');
  const guardar = gastos.locator('[data-testid="gasto-guardar"]');

  // Orden de validación del gasto: cuenta → monto → categoría → fecha.
  // Sin cuenta seleccionada:
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText(
    'Selecciona la cuenta que paga el gasto.',
  );

  await gastos.getByRole('button', { name: 'Bolsillo' }).click();

  // Monto vacío, negativo y no entero (₡ exige enteros): el monto se limpia
  // antes de cada click para que la validación del monto sea la que dispare.
  await gastos.locator('[data-testid="gasto-monto"]').fill('');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText(
    'El monto debe ser un entero de colones mayor que cero.',
  );
  await gastos.locator('[data-testid="gasto-monto"]').fill('-500');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText(
    'El monto debe ser un entero de colones mayor que cero.',
  );
  await gastos.locator('[data-testid="gasto-monto"]').fill('12.5');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText(
    'El monto debe ser un entero de colones mayor que cero.',
  );

  // Sin categoría seleccionada:
  await gastos.locator('[data-testid="gasto-monto"]').fill('4500');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText(
    'Selecciona la categoría del gasto.',
  );

  // Fecha inválida (el input la sanitiza a vacía; el componente la rechaza):
  await gastos.getByRole('button', { name: 'Comestible' }).click();
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-02-30');
  await guardar.click();
  await expect(gastos.locator('p.error').first()).toHaveText('La fecha del gasto no es válida.');

  // Nada se registró durante todas las validaciones fallidas.
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toHaveCount(0);

  // Con datos válidos sí se registra.
  await gastos.locator('[data-testid="gasto-fecha"]').fill('2026-01-15');
  await guardar.click();
  await expect(gastos.locator('[data-testid="gasto-fila"]')).toHaveCount(1);
});

test('ingresos rechaza datos inválidos sin registrar nada', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const ingresos = page.locator('app-ingresos');
  const guardar = ingresos.locator('[data-testid="ingreso-guardar"]');

  // Sin cuenta seleccionada:
  await ingresos.locator('input[name="monto"]').fill('100000');
  await guardar.click();
  await expect(ingresos.locator('p.error').first()).toHaveText(
    'Selecciona la cuenta que recibe el ingreso.',
  );

  await ingresos.getByRole('button', { name: 'Bolsillo' }).click();

  // Monto vacío y cero (el monto debe ser mayor que cero): el monto se limpia
  // antes del click (con el monto válido de arriba y la fecha de hoy por defecto,
  // el ingreso se crearía y la validación del monto nunca dispararía).
  await ingresos.locator('input[name="monto"]').fill('');
  await guardar.click();
  await expect(ingresos.locator('p.error').first()).toHaveText(
    'El monto debe ser un entero de colones mayor que cero.',
  );
  await ingresos.locator('input[name="monto"]').fill('0');
  await guardar.click();
  await expect(ingresos.locator('p.error').first()).toHaveText(
    'El monto debe ser un entero de colones mayor que cero.',
  );

  // Fecha inválida:
  await ingresos.locator('input[name="monto"]').fill('100000');
  await ingresos.locator('input[name="fecha"]').fill('2026-02-30');
  await guardar.click();
  await expect(ingresos.locator('p.error').first()).toHaveText('La fecha del ingreso no es válida.');

  // Nada se registró durante todas las validaciones fallidas.
  await expect(ingresos.locator('[data-testid="ingreso-fila"]')).toHaveCount(0);

  // Con datos válidos sí se registra.
  await ingresos.locator('input[name="fecha"]').fill('2026-01-15');
  await guardar.click();
  await expect(ingresos.locator('[data-testid="ingreso-fila"]')).toHaveCount(1);
});

test('cuentas rechaza nombre y montos inválidos sin crear nada', async ({ page }) => {
  await page.goto('/');
  const cuentas = page.locator('app-cuentas');
  const guardar = cuentas.locator('[data-testid="cuenta-guardar"]');

  // Sin nombre:
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText('La cuenta necesita un nombre.');

  await cuentas.locator('input[name="nombre"]').fill('Bolsillo');

  // Saldo vacío, negativo y no entero (₡ exige enteros):
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText(
    'El saldo inicial debe ser un entero de colones mayor o igual a cero.',
  );
  await cuentas.locator('input[name="saldo"]').fill('-100');
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText(
    'El saldo inicial debe ser un entero de colones mayor o igual a cero.',
  );
  await cuentas.locator('input[name="saldo"]').fill('10.5');
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText(
    'El saldo inicial debe ser un entero de colones mayor o igual a cero.',
  );

  // Tasa y monto mínimo inválidos:
  await cuentas.locator('input[name="saldo"]').fill('500000');
  await cuentas.locator('input[name="tasa"]').fill('abc');
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText(
    'La tasa anual debe ser un número mayor o igual a cero.',
  );
  await cuentas.locator('input[name="tasa"]').fill('5');
  await cuentas.locator('input[name="montoMinimo"]').fill('7.7');
  await guardar.click();
  await expect(cuentas.locator('p.error').first()).toHaveText(
    'El monto mínimo debe ser un monto válido mayor o igual a cero.',
  );

  // Nada se registró durante todas las validaciones fallidas.
  await expect(cuentas.locator('[data-testid="cuenta-tarjeta"]')).toHaveCount(0);

  // Con datos válidos sí se registra.
  await cuentas.locator('input[name="montoMinimo"]').fill('10000');
  await guardar.click();
  await expect(cuentas.locator('[data-testid="cuenta-tarjeta"]')).toHaveCount(1);
});

test('categorías rechaza nombres vacíos sin crear nada', async ({ page }) => {
  await page.goto('/');
  const categorias = page.locator('app-categorias');

  await expect(categorias.locator('[data-testid="categoria-fila"]').first()).toBeVisible();
  const antes = await categorias.locator('[data-testid="categoria-fila"]').count();
  await categorias.getByRole('button', { name: 'Nueva categoría' }).click();
  await categorias.locator('[data-testid="categoria-guardar"]').click();
  await expect(categorias.locator('p.error').first()).toHaveText(
    'El nombre no puede estar vacío ni solo con espacios.',
  );

  // Nada se registró con el nombre vacío.
  await expect(categorias.locator('[data-testid="categoria-fila"]')).toHaveCount(antes);

  // Con nombre válido sí se crea.
  await categorias.locator('[data-testid="categoria-nombre"]').fill('Nueva prueba');
  await categorias.locator('[data-testid="categoria-guardar"]').click();
  await expect(categorias.locator('[data-testid="categoria-fila"]')).toHaveCount(antes + 1);
});
