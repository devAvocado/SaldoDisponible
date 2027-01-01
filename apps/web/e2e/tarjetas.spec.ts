import { expect, test } from '@playwright/test';
import { resetearBaseDeDatos } from './aislamiento';

test.beforeEach(() => {
  resetearBaseDeDatos();
});

// Tarjetas de É1 (HU-14, con los pools de crédito de HU-15): datos de referencia
// de tarjetas crédito/débito vía la UI (tipo, moneda, día de corte, nombre del
// pool de crédito con su límite y días de gracia), la liga de las tarjetas de
// débito a una cuenta (existente o creada con saldo inicial 0), el agrupamiento
// de varias tarjetas en un mismo pool, la edición con precarga, el borrado y
// las validaciones negativas con sus mensajes de apoyo. Desde HU-101 la web
// persiste contra un adapter real (backend Rust + Postgres): cada test empieza
// con una DB limpia (resetearBaseDeDatos).

async function crearCuenta(page: import('@playwright/test').Page, nombre: string, saldo: string) {
  const cuentas = page.locator('app-cuentas');
  await cuentas.locator('input[name="nombre"]').fill(nombre);
  await cuentas.locator('input[name="saldo"]').fill(saldo);
  await cuentas.locator('[data-testid="cuenta-guardar"]').click();
}

async function crearTarjetaCredito(
  page: import('@playwright/test').Page,
  nombre: string,
  pool: string,
  limite: string,
  gracia: string,
  dia: string,
) {
  const tarjetas = page.locator('app-tarjetas');
  await tarjetas.locator('[data-testid="tarjeta-nombre"]').fill(nombre);
  await tarjetas.locator('[data-testid="tarjeta-pool-nombre"]').fill(pool);
  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill(limite);
  await tarjetas.locator('[data-testid="tarjeta-gracia"]').fill(gracia);
  await tarjetas.locator('[data-testid="tarjeta-dia-corte"]').selectOption(dia);
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();
  await expect(tarjetas.locator('[data-testid="tarjeta-nombre"]')).toHaveValue('');
}

test('una tarjeta de crédito se guarda con su pool, su límite y sus días de gracia', async ({
  page,
}) => {
  await page.goto('/');
  const tarjetas = page.locator('app-tarjetas');

  // El texto de apoyo de la sección deja claro que nunca se guardan números
  // de tarjeta ni CVV (regla ⚠️ de HU-14, extendida a los pools en HU-15).
  await expect(
    tarjetas.locator('p.notas').filter({ hasText: 'Nunca se guardan números de tarjeta ni CVV' }),
  ).toBeVisible();

  await crearTarjetaCredito(page, 'Visa oro', 'Línea principal', '500000', '3', '20');

  const fila = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await expect(fila).toHaveCount(1);
  await expect(fila).toContainText('Visa oro');
  await expect(fila.locator('p.notas').first()).toHaveText(
    'Crédito · corte el día 20 · límite del pool: ₡500000 · 3 días de gracia',
  );
  await expect(fila.locator('[data-testid="tarjeta-pool"]')).toHaveText('Pool: Línea principal');
});

test('dos tarjetas comparten un pool y ambas muestran su límite', async ({ page }) => {
  await page.goto('/');
  const tarjetas = page.locator('app-tarjetas');

  await crearTarjetaCredito(page, 'Visa oro', 'Línea principal', '500000', '3', '20');
  await crearTarjetaCredito(page, 'Banco nacional', 'Línea principal', '500000', '5', '1');

  const filas = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await expect(filas).toHaveCount(2);
  const filaVisa = filas.filter({ hasText: 'Visa oro' });
  const filaBanco = filas.filter({ hasText: 'Banco nacional' });
  await expect(filaVisa.locator('[data-testid="tarjeta-pool"]')).toHaveText('Pool: Línea principal');
  await expect(filaBanco.locator('[data-testid="tarjeta-pool"]')).toHaveText('Pool: Línea principal');
  await expect(filaVisa.locator('p.notas').first()).toContainText('límite del pool: ₡500000');
  await expect(filaBanco.locator('p.notas').first()).toContainText('límite del pool: ₡500000');
});

test('una tarjeta de débito se liga a una cuenta existente y no tiene pool', async ({ page }) => {
  await page.goto('/');
  await crearCuenta(page, 'Bolsillo', '500000');

  const tarjetas = page.locator('app-tarjetas');
  await tarjetas.locator('[data-testid="tarjeta-tipo-debito"]').click();
  await tarjetas.locator('[data-testid="tarjeta-nombre"]').fill('Débito principal');
  await tarjetas.locator('[data-testid="tarjeta-cuenta"]', { hasText: 'Bolsillo' }).click();
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();

  const fila = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await expect(fila).toHaveCount(1);
  await expect(fila.locator('p.notas').first()).toHaveText('Débito · corte el día 15');
  await expect(fila.locator('p.notas').filter({ hasText: 'Ligada a:' })).toHaveText(
    'Ligada a: Bolsillo',
  );
  // El débito no se liga a ningún pool (regla del dominio): no muestra pool ni límite.
  await expect(fila.locator('[data-testid="tarjeta-pool"]')).toHaveCount(0);
  await expect(fila.locator('p.notas').first()).not.toContainText('límite del pool');
});

test('una tarjeta de débito sin cuentas crea su cuenta ligada con saldo inicial 0', async ({
  page,
}) => {
  await page.goto('/');
  const tarjetas = page.locator('app-tarjetas');

  await tarjetas.locator('[data-testid="tarjeta-tipo-debito"]').click();
  // Sin cuentas existe el campo para nombrar una cuenta nueva (saldo inicial 0).
  await expect(tarjetas.locator('[data-testid="tarjeta-cuenta-nueva"]')).toBeVisible();
  await tarjetas.locator('[data-testid="tarjeta-nombre"]').fill('Débito nuevo');
  await tarjetas.locator('[data-testid="tarjeta-cuenta-nueva"]').fill('Cuenta ligada');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();

  const fila = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await expect(fila).toHaveCount(1);
  await expect(fila.locator('p.notas').filter({ hasText: 'Ligada a:' })).toHaveText(
    'Ligada a: Cuenta ligada',
  );
  // La cuenta se creó con saldo inicial 0 y aparece en la sección de cuentas.
  const cuenta = page
    .locator('app-cuentas')
    .locator('[data-testid="cuenta-tarjeta"]', { hasText: 'Cuenta ligada' });
  await expect(cuenta).toContainText('Saldo inicial: ₡0');
});

test('editar una tarjeta precarga el formulario y guarda los cambios', async ({ page }) => {
  await page.goto('/');
  await crearTarjetaCredito(page, 'Visa oro', 'Línea principal', '500000', '3', '20');

  const tarjetas = page.locator('app-tarjetas');
  const fila = tarjetas.locator('[data-testid="tarjeta-fila"]');

  await fila.locator('[data-testid="tarjeta-editar"]').click();
  await expect(tarjetas.locator('[data-testid="tarjeta-nombre"]')).toHaveValue('Visa oro');
  await expect(tarjetas.locator('[data-testid="tarjeta-pool-nombre"]')).toHaveValue('Línea principal');
  await expect(tarjetas.locator('[data-testid="tarjeta-limite"]')).toHaveValue('500000');
  await expect(tarjetas.locator('[data-testid="tarjeta-gracia"]')).toHaveValue('3');
  await expect(tarjetas.locator('[data-testid="tarjeta-dia-corte"]')).toHaveValue('20');

  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill('600000');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();

  // La edición no duplica la fila ni el pool: la misma tarjeta se actualiza y
  // sigue ligada a su pool con el límite nuevo.
  await expect(fila).toHaveCount(1);
  await expect(fila.locator('p.notas').first()).toHaveText(
    'Crédito · corte el día 20 · límite del pool: ₡600000 · 3 días de gracia',
  );
  await expect(fila.locator('[data-testid="tarjeta-pool"]')).toHaveText('Pool: Línea principal');
});

test('eliminar una tarjeta la quita de la lista', async ({ page }) => {
  await page.goto('/');
  await crearTarjetaCredito(page, 'Visa oro', 'Línea principal', '500000', '3', '20');

  const tarjetas = page.locator('app-tarjetas');
  const fila = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await fila.locator('[data-testid="tarjeta-eliminar"]').click();

  await expect(fila).toHaveCount(0);
  await expect(
    tarjetas.locator('p.notas').filter({ hasText: 'Aún no hay tarjetas' }),
  ).toContainText('Aún no hay tarjetas. Guarda la primera con sus datos de referencia.');
});

test('los montos y días inválidos se rechazan con mensajes de apoyo y nada se registra', async ({
  page,
}) => {
  await page.goto('/');
  const tarjetas = page.locator('app-tarjetas');

  // Sin nombre de pool el crédito no se guarda (el pool es la entidad de la
  // línea de crédito): mensaje de apoyo y nada se registra.
  await tarjetas.locator('[data-testid="tarjeta-nombre"]').fill('Visa oro');
  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill('500000');
  await tarjetas.locator('[data-testid="tarjeta-gracia"]').fill('3');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();
  await expect(tarjetas.locator('p.error')).toHaveText('El pool de crédito necesita un nombre.');
  await expect(tarjetas.locator('[data-testid="tarjeta-fila"]')).toHaveCount(0);

  await tarjetas.locator('[data-testid="tarjeta-pool-nombre"]').fill('Línea principal');
  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill('-5');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();
  await expect(tarjetas.locator('p.error')).toHaveText(
    'El límite de crédito debe ser un entero de colones mayor o igual a cero.',
  );
  await expect(tarjetas.locator('[data-testid="tarjeta-fila"]')).toHaveCount(0);

  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill('500000');
  await tarjetas.locator('[data-testid="tarjeta-gracia"]').fill('-1');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();
  await expect(tarjetas.locator('p.error')).toHaveText(
    'Los días de gracia deben ser un entero mayor o igual a cero.',
  );
  await expect(tarjetas.locator('[data-testid="tarjeta-fila"]')).toHaveCount(0);

  // Con datos válidos sí se registra.
  await tarjetas.locator('[data-testid="tarjeta-gracia"]').fill('3');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();
  await expect(tarjetas.locator('[data-testid="tarjeta-fila"]')).toHaveCount(1);
});

test('las tarjetas en ₡ y en $ conviven con sus montos por moneda', async ({ page }) => {
  await page.goto('/');
  await crearTarjetaCredito(page, 'Visa oro', 'Línea principal', '500000', '3', '15');

  const tarjetas = page.locator('app-tarjetas');
  await tarjetas.locator('[data-testid="tarjeta-moneda-usd"]').click();
  await tarjetas.locator('[data-testid="tarjeta-nombre"]').fill('Amex');
  await tarjetas.locator('[data-testid="tarjeta-pool-nombre"]').fill('Línea en dólares');
  await tarjetas.locator('[data-testid="tarjeta-limite"]').fill('100.50');
  await tarjetas.locator('[data-testid="tarjeta-gracia"]').fill('5');
  await tarjetas.locator('[data-testid="tarjeta-guardar"]').click();

  const filas = tarjetas.locator('[data-testid="tarjeta-fila"]');
  await expect(filas).toHaveCount(2);
  await expect(filas.filter({ hasText: 'Visa oro' })).toContainText('límite del pool: ₡500000');
  await expect(filas.filter({ hasText: 'Amex' })).toContainText('límite del pool: $100.50');
});
