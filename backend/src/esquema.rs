pub const VERSION_ESQUEMA: i32 = 1;

const CLAVE_BLOQUEO_ESQUEMA: i64 = 105;

pub const ESQUEMA: &str = r#"CREATE TABLE IF NOT EXISTS sd_esquema (
  version INTEGER PRIMARY KEY NOT NULL
);
CREATE TABLE IF NOT EXISTS registros (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  monto BIGINT NOT NULL,
  "tipoDeMovimiento" TEXT NOT NULL CHECK ("tipoDeMovimiento" IN ('ingreso', 'gasto')),
  fecha BIGINT NOT NULL,
  "cuentaId" TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  categoria TEXT,
  subcategoria TEXT,
  detalle TEXT,
  comercio TEXT,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_registros_libro_usuario ON registros ("libroId", user_id);
CREATE TABLE IF NOT EXISTS cuentas (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  "saldoInicial" BIGINT NOT NULL,
  "tasaAnualPorCiento" NUMERIC(6,2) CHECK ("tasaAnualPorCiento" IS NULL OR "tasaAnualPorCiento" >= 0),
  "montoMinimo" BIGINT,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_cuentas_libro ON cuentas ("libroId");
CREATE TABLE IF NOT EXISTS ingresos_recurrentes (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  "cuentaId" TEXT NOT NULL,
  monto BIGINT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('semanal', 'quincenal', 'mensual')),
  "fechaInicio" BIGINT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_ingresos_recurrentes_libro ON ingresos_recurrentes ("libroId");
CREATE TABLE IF NOT EXISTS categorias (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_categorias_libro ON categorias ("libroId");
CREATE TABLE IF NOT EXISTS subcategorias (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  "categoriaId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_subcategorias_libro ON subcategorias ("libroId");
CREATE TABLE IF NOT EXISTS tarjetas (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  "diaDeCorte" INTEGER NOT NULL CHECK ("diaDeCorte" BETWEEN 1 AND 28),
  limite BIGINT CHECK (limite IS NULL OR limite >= 0),
  "diasDeGracia" BIGINT CHECK ("diasDeGracia" IS NULL OR "diasDeGracia" >= 0),
  "cuentaId" TEXT,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tarjetas_libro ON tarjetas ("libroId");"#;

pub const INSERTAR_VERSION_SQL: &str =
    "INSERT INTO sd_esquema (version) VALUES (1) ON CONFLICT DO NOTHING";

pub async fn aplicar_esquema(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(CLAVE_BLOQUEO_ESQUEMA)
        .execute(&mut *tx)
        .await?;
    sqlx::raw_sql(ESQUEMA).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn registrar_version(pool: &sqlx::PgPool) -> sqlx::Result<()> {
    sqlx::query(INSERTAR_VERSION_SQL)
        .execute(pool)
        .await
        .map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn el_esquema_es_auto_reparable_idempotente() {
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS"));
        assert!(ESQUEMA.contains("CREATE INDEX IF NOT EXISTS"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS sd_esquema"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS registros"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS cuentas"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS ingresos_recurrentes"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS categorias"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS subcategorias"));
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS tarjetas"));
    }

    #[test]
    fn el_esquema_espeja_el_contrato_de_dinero_entero_por_moneda() {
        assert!(ESQUEMA.contains("monto BIGINT NOT NULL"));
        assert!(ESQUEMA.contains("moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD'))"));
        assert!(ESQUEMA.contains("user_id TEXT"));
        assert!(ESQUEMA.contains("\"libroId\" TEXT NOT NULL"));
        assert!(ESQUEMA.contains("\"actualizadoEn\" BIGINT NOT NULL"));
        assert!(ESQUEMA.contains("\"saldoInicial\" BIGINT NOT NULL"));
        assert!(!ESQUEMA.contains("DOUBLE PRECISION"));
        assert!(!ESQUEMA.contains("REAL"));
        assert!(!ESQUEMA.contains("FLOAT"));
    }

    #[test]
    fn la_version_del_esquema_es_una_entera_y_se_inserta_sin_duplicar() {
        assert_eq!(VERSION_ESQUEMA, 1);
        assert!(INSERTAR_VERSION_SQL.contains("ON CONFLICT DO NOTHING"));
        assert!(INSERTAR_VERSION_SQL.contains("(version) VALUES (1)"));
    }
}
