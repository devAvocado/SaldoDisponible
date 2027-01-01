use std::sync::LazyLock;

use async_trait::async_trait;
use sqlx::postgres::{PgPool, PgPoolOptions, PgRow};
use sqlx::{AssertSqlSafe, Row};

use crate::almacenamiento::{Almacenamiento, validar_entero_seguro};
use crate::errores::ErrorPeticion;
use crate::modelos::{
    Categoria, Cuenta, IngresoRecurrente, Pool, Registro, ResultadoPush, Subcategoria,
    Tarjeta,
};

pub const VERSION_ESQUEMA: i32 = 2;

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
CREATE TABLE IF NOT EXISTS pools (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  limite BIGINT NOT NULL CHECK (limite >= 0),
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_pools_libro ON pools ("libroId");
CREATE TABLE IF NOT EXISTS tarjetas (
  id TEXT PRIMARY KEY NOT NULL,
  "libroId" TEXT NOT NULL,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('credito', 'debito')),
  moneda TEXT NOT NULL CHECK (moneda IN ('CRC', 'USD')),
  "diaDeCorte" INTEGER NOT NULL CHECK ("diaDeCorte" BETWEEN 1 AND 28),
  "poolId" TEXT,
  "diasDeGracia" BIGINT CHECK ("diasDeGracia" IS NULL OR "diasDeGracia" >= 0),
  "cuentaId" TEXT,
  "actualizadoEn" BIGINT NOT NULL,
  user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tarjetas_libro ON tarjetas ("libroId");"#;

pub const MIGRACION_V1_A_V2: &str = r#"ALTER TABLE tarjetas ADD COLUMN IF NOT EXISTS "poolId" TEXT;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'tarjetas' AND column_name = 'limite'
  ) THEN
    INSERT INTO pools (id, "libroId", nombre, moneda, limite, "actualizadoEn", user_id)
    SELECT id, "libroId", nombre, moneda, limite, "actualizadoEn", user_id
    FROM tarjetas
    WHERE tipo = 'credito' AND limite IS NOT NULL
      AND id NOT IN (SELECT id FROM pools);
    UPDATE tarjetas SET "poolId" = id
    WHERE tipo = 'credito' AND "poolId" IS NULL;
    ALTER TABLE tarjetas DROP COLUMN IF EXISTS limite;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'tarjetas'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%poolId%'
  ) THEN
    ALTER TABLE tarjetas ADD CONSTRAINT tarjetas_tipo_pool_check
      CHECK ((tipo = 'credito' AND "poolId" IS NOT NULL) OR (tipo = 'debito' AND "poolId" IS NULL));
  END IF;
END
$$;"#;

pub const INSERTAR_VERSION_SQL: &str =
    "INSERT INTO sd_esquema (version) VALUES (2) ON CONFLICT DO NOTHING";

pub async fn aplicar_esquema(pool: &PgPool) -> sqlx::Result<()> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(CLAVE_BLOQUEO_ESQUEMA)
        .execute(&mut *tx)
        .await?;
    sqlx::raw_sql(ESQUEMA).execute(&mut *tx).await?;
    sqlx::raw_sql(MIGRACION_V1_A_V2).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn registrar_version(pool: &PgPool) -> sqlx::Result<()> {
    sqlx::query(INSERTAR_VERSION_SQL)
        .execute(pool)
        .await
        .map(|_| ())
}

pub fn construir_upsert(tabla: &str, columnas: &[&str]) -> String {
    let insertar: Vec<String> = columnas
        .iter()
        .enumerate()
        .map(|(indice, _)| format!("${}", indice + 1))
        .collect();
    let actualizar: Vec<String> = columnas
        .iter()
        .skip(1)
        .map(|columna| format!("  \"{columna}\" = excluded.\"{columna}\""))
        .collect();
    let cabecera: Vec<String> =
        columnas.iter().map(|columna| format!("\"{columna}\"")).collect();
    format!(
        "INSERT INTO {tabla} ({})\nVALUES ({})\nON CONFLICT (id) DO UPDATE SET\n{}\nWHERE excluded.\"actualizadoEn\" >= {tabla}.\"actualizadoEn\"\nRETURNING id",
        cabecera.join(", "),
        insertar.join(", "),
        actualizar.join(",\n")
    )
}

static COLUMNAS_REGISTRO: &str =
    "id, \"libroId\", moneda, monto, \"tipoDeMovimiento\", fecha, \"cuentaId\", \"actualizadoEn\", categoria, subcategoria, detalle, comercio";

static GUARDAR_REGISTRO_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "registros",
        &[
            "id",
            "libroId",
            "moneda",
            "monto",
            "tipoDeMovimiento",
            "fecha",
            "cuentaId",
            "actualizadoEn",
            "categoria",
            "subcategoria",
            "detalle",
            "comercio",
            "user_id",
        ],
    )
});

static PULL_REGISTROS_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_REGISTRO}\nFROM registros\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2) AND \"actualizadoEn\" > $3\nORDER BY \"actualizadoEn\", id"
    )
});

static POR_LIBRO_REGISTROS_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_REGISTRO}\nFROM registros\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY \"actualizadoEn\", id"
    )
});

static ULTIMO_CAMBIO_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT MAX(\"actualizadoEn\") AS \"ultimoCambioEn\"\nFROM registros\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static ELIMINAR_REGISTRO_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM registros WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_CUENTA: &str =
    "id, \"libroId\", nombre, moneda, \"saldoInicial\", \"tasaAnualPorCiento\", \"montoMinimo\", \"actualizadoEn\"";

static GUARDAR_CUENTA_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "cuentas",
        &[
            "id",
            "libroId",
            "nombre",
            "moneda",
            "saldoInicial",
            "tasaAnualPorCiento",
            "montoMinimo",
            "actualizadoEn",
            "user_id",
        ],
    )
});

static POR_LIBRO_CUENTA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_CUENTA}\nFROM cuentas\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY nombre, id"
    )
});

static ELIMINAR_CUENTA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM cuentas WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_SERIE: &str =
    "id, \"libroId\", \"cuentaId\", monto, moneda, frecuencia, \"fechaInicio\", \"actualizadoEn\"";

static GUARDAR_SERIE_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "ingresos_recurrentes",
        &[
            "id",
            "libroId",
            "cuentaId",
            "monto",
            "moneda",
            "frecuencia",
            "fechaInicio",
            "actualizadoEn",
            "user_id",
        ],
    )
});

static POR_LIBRO_SERIE_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_SERIE}\nFROM ingresos_recurrentes\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY \"fechaInicio\", id"
    )
});

static ELIMINAR_SERIE_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM ingresos_recurrentes WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_CATEGORIA: &str = "id, \"libroId\", nombre, \"actualizadoEn\"";

static GUARDAR_CATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "categorias",
        &["id", "libroId", "nombre", "actualizadoEn", "user_id"],
    )
});

static POR_LIBRO_CATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_CATEGORIA}\nFROM categorias\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY nombre, id"
    )
});

static ELIMINAR_CATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM categorias WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_SUBCATEGORIA: &str =
    "id, \"libroId\", \"categoriaId\", nombre, \"actualizadoEn\"";

static GUARDAR_SUBCATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "subcategorias",
        &[
            "id",
            "libroId",
            "categoriaId",
            "nombre",
            "actualizadoEn",
            "user_id",
        ],
    )
});

static POR_LIBRO_SUBCATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_SUBCATEGORIA}\nFROM subcategorias\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY nombre, id"
    )
});

static ELIMINAR_SUBCATEGORIA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM subcategorias WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_TARJETA: &str =
    "id, \"libroId\", nombre, tipo, moneda, \"diaDeCorte\", \"poolId\", \"diasDeGracia\", \"cuentaId\", \"actualizadoEn\"";

static GUARDAR_TARJETA_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "tarjetas",
        &[
            "id",
            "libroId",
            "nombre",
            "tipo",
            "moneda",
            "diaDeCorte",
            "poolId",
            "diasDeGracia",
            "cuentaId",
            "actualizadoEn",
            "user_id",
        ],
    )
});

static POR_LIBRO_TARJETA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_TARJETA}\nFROM tarjetas\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY nombre, id"
    )
});

static ELIMINAR_TARJETA_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "DELETE FROM tarjetas WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)"
    )
});

static COLUMNAS_POOL: &str =
    "id, \"libroId\", nombre, moneda, limite, \"actualizadoEn\"";

static GUARDAR_POOL_SQL: LazyLock<String> = LazyLock::new(|| {
    construir_upsert(
        "pools",
        &["id", "libroId", "nombre", "moneda", "limite", "actualizadoEn", "user_id"],
    )
});

static POR_LIBRO_POOL_SQL: LazyLock<String> = LazyLock::new(|| {
    format!(
        "SELECT {COLUMNAS_POOL}\nFROM pools\nWHERE \"libroId\" = $1 AND ($2::text IS NULL OR user_id = $2)\nORDER BY nombre, id"
    )
});

static ELIMINAR_POOL_SQL: LazyLock<String> = LazyLock::new(|| {
    format!("DELETE FROM pools WHERE id = $1 AND ($2::text IS NULL OR user_id = $2)")
});

pub struct AlmacenamientoPostgres {
    pool: PgPool,
}

#[async_trait]
impl Almacenamiento for AlmacenamientoPostgres {
    async fn ultimo_cambio_en(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Option<i64>, ErrorPeticion> {
        let fila: Option<PgRow> = sqlx::query(AssertSqlSafe(ULTIMO_CAMBIO_SQL.as_str()))
            .bind(libro_id)
            .bind(usuario_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        match fila {
            None => Ok(None),
            Some(f) => Ok(f
                .try_get::<Option<i64>, _>("ultimoCambioEn")
                .map_err(ErrorPeticion::from)?),
        }
    }

    async fn pull_registros(
        &self,
        libro_id: &str,
        desde_timestamp: i64,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Registro>, ErrorPeticion> {
        let filas: Vec<Registro> = sqlx::query_as::<_, Registro>(AssertSqlSafe(PULL_REGISTROS_SQL.as_str()))
            .bind(libro_id)
            .bind(usuario_id)
            .bind(desde_timestamp)
            .fetch_all(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn push_registros(
        &self,
        registros: &[Registro],
        usuario_id: Option<&str>,
    ) -> Result<Vec<ResultadoPush>, ErrorPeticion> {
        let mut resultados = Vec::with_capacity(registros.len());
        for registro in registros {
            validar_entero_seguro("monto", registro.monto)?;
            validar_entero_seguro("fecha", registro.fecha)?;
            validar_entero_seguro("actualizadoEn", registro.actualizado_en)?;
            let filas: Vec<PgRow> = sqlx::query(AssertSqlSafe(GUARDAR_REGISTRO_SQL.as_str()))
                .bind(&registro.id)
                .bind(&registro.libro_id)
                .bind(registro.moneda)
                .bind(registro.monto.valor())
                .bind(registro.tipo_de_movimiento)
                .bind(registro.fecha.valor())
                .bind(&registro.cuenta_id)
                .bind(registro.actualizado_en.valor())
                .bind(registro.categoria.as_deref())
                .bind(registro.subcategoria.as_deref())
                .bind(registro.detalle.as_deref())
                .bind(registro.comercio.as_deref())
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
            resultados.push(ResultadoPush {
                registro_id: registro.id.clone(),
                aplicado: !filas.is_empty(),
            });
        }
        Ok(resultados)
    }

    async fn guardar_registro(
        &self,
        registro: &Registro,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("monto", registro.monto)?;
        validar_entero_seguro("fecha", registro.fecha)?;
        validar_entero_seguro("actualizadoEn", registro.actualizado_en)?;
        sqlx::query(AssertSqlSafe(GUARDAR_REGISTRO_SQL.as_str()))
            .bind(&registro.id)
            .bind(&registro.libro_id)
            .bind(registro.moneda)
            .bind(registro.monto.valor())
            .bind(registro.tipo_de_movimiento)
            .bind(registro.fecha.valor())
            .bind(&registro.cuenta_id)
            .bind(registro.actualizado_en.valor())
            .bind(registro.categoria.as_deref())
            .bind(registro.subcategoria.as_deref())
            .bind(registro.detalle.as_deref())
            .bind(registro.comercio.as_deref())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn eliminar_registro(
        &self,
        registro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_REGISTRO_SQL.as_str()))
            .bind(registro_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_registros_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Registro>, ErrorPeticion> {
        let filas: Vec<Registro> =
            sqlx::query_as::<_, Registro>(AssertSqlSafe(POR_LIBRO_REGISTROS_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn guardar_cuenta(
        &self,
        cuenta: &Cuenta,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("saldoInicial", cuenta.saldo_inicial)?;
        validar_entero_seguro("actualizadoEn", cuenta.actualizado_en)?;
        if let Some(minimo) = cuenta.monto_minimo {
            validar_entero_seguro("montoMinimo", minimo)?;
        }
        sqlx::query(AssertSqlSafe(GUARDAR_CUENTA_SQL.as_str()))
            .bind(&cuenta.id)
            .bind(&cuenta.libro_id)
            .bind(&cuenta.nombre)
            .bind(cuenta.moneda)
            .bind(cuenta.saldo_inicial.valor())
            .bind(cuenta.tasa_anual_por_ciento)
            .bind(cuenta.monto_minimo.map(|m| m.valor()))
            .bind(cuenta.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_cuentas_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Cuenta>, ErrorPeticion> {
        let filas: Vec<Cuenta> =
            sqlx::query_as::<_, Cuenta>(AssertSqlSafe(POR_LIBRO_CUENTA_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_cuenta(
        &self,
        cuenta_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_CUENTA_SQL.as_str()))
            .bind(cuenta_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn guardar_ingreso_recurrente(
        &self,
        serie: &IngresoRecurrente,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("monto", serie.monto)?;
        validar_entero_seguro("fechaInicio", serie.fecha_inicio)?;
        validar_entero_seguro("actualizadoEn", serie.actualizado_en)?;
        sqlx::query(AssertSqlSafe(GUARDAR_SERIE_SQL.as_str()))
            .bind(&serie.id)
            .bind(&serie.libro_id)
            .bind(&serie.cuenta_id)
            .bind(serie.monto.valor())
            .bind(serie.moneda)
            .bind(serie.frecuencia)
            .bind(serie.fecha_inicio.valor())
            .bind(serie.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_ingresos_recurrentes_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<IngresoRecurrente>, ErrorPeticion> {
        let filas: Vec<IngresoRecurrente> =
            sqlx::query_as::<_, IngresoRecurrente>(AssertSqlSafe(POR_LIBRO_SERIE_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_ingreso_recurrente(
        &self,
        serie_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_SERIE_SQL.as_str()))
            .bind(serie_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn guardar_categoria(
        &self,
        categoria: &Categoria,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("actualizadoEn", categoria.actualizado_en)?;
        sqlx::query(AssertSqlSafe(GUARDAR_CATEGORIA_SQL.as_str()))
            .bind(&categoria.id)
            .bind(&categoria.libro_id)
            .bind(&categoria.nombre)
            .bind(categoria.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_categorias_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Categoria>, ErrorPeticion> {
        let filas: Vec<Categoria> =
            sqlx::query_as::<_, Categoria>(AssertSqlSafe(POR_LIBRO_CATEGORIA_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_categoria(
        &self,
        categoria_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_CATEGORIA_SQL.as_str()))
            .bind(categoria_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn guardar_subcategoria(
        &self,
        subcategoria: &Subcategoria,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("actualizadoEn", subcategoria.actualizado_en)?;
        sqlx::query(AssertSqlSafe(GUARDAR_SUBCATEGORIA_SQL.as_str()))
            .bind(&subcategoria.id)
            .bind(&subcategoria.libro_id)
            .bind(&subcategoria.categoria_id)
            .bind(&subcategoria.nombre)
            .bind(subcategoria.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_subcategorias_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Subcategoria>, ErrorPeticion> {
        let filas: Vec<Subcategoria> =
            sqlx::query_as::<_, Subcategoria>(AssertSqlSafe(POR_LIBRO_SUBCATEGORIA_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_subcategoria(
        &self,
        subcategoria_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_SUBCATEGORIA_SQL.as_str()))
            .bind(subcategoria_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn guardar_tarjeta(
        &self,
        tarjeta: &Tarjeta,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("actualizadoEn", tarjeta.actualizado_en)?;
        if let Some(gracia) = tarjeta.dias_de_gracia {
            validar_entero_seguro("diasDeGracia", gracia)?;
        }
        sqlx::query(AssertSqlSafe(GUARDAR_TARJETA_SQL.as_str()))
            .bind(&tarjeta.id)
            .bind(&tarjeta.libro_id)
            .bind(&tarjeta.nombre)
            .bind(tarjeta.tipo)
            .bind(tarjeta.moneda)
            .bind(tarjeta.dia_de_corte)
            .bind(tarjeta.pool_id.as_deref())
            .bind(tarjeta.dias_de_gracia.map(|g| g.valor()))
            .bind(tarjeta.cuenta_id.as_deref())
            .bind(tarjeta.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_tarjetas_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Tarjeta>, ErrorPeticion> {
        let filas: Vec<Tarjeta> =
            sqlx::query_as::<_, Tarjeta>(AssertSqlSafe(POR_LIBRO_TARJETA_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_tarjeta(
        &self,
        tarjeta_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_TARJETA_SQL.as_str()))
            .bind(tarjeta_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn guardar_pool(
        &self,
        pool: &Pool,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("limite", pool.limite)?;
        validar_entero_seguro("actualizadoEn", pool.actualizado_en)?;
        sqlx::query(AssertSqlSafe(GUARDAR_POOL_SQL.as_str()))
            .bind(&pool.id)
            .bind(&pool.libro_id)
            .bind(&pool.nombre)
            .bind(pool.moneda)
            .bind(pool.limite.valor())
            .bind(pool.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    async fn obtener_pools_por_libro(
        &self,
        libro_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<Vec<Pool>, ErrorPeticion> {
        let filas: Vec<Pool> =
            sqlx::query_as::<_, Pool>(AssertSqlSafe(POR_LIBRO_POOL_SQL.as_str()))
                .bind(libro_id)
                .bind(usuario_id)
                .fetch_all(&self.pool)
                .await
                .map_err(ErrorPeticion::from)?;
        Ok(filas)
    }

    async fn eliminar_pool(
        &self,
        pool_id: &str,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        sqlx::query(AssertSqlSafe(ELIMINAR_POOL_SQL.as_str()))
            .bind(pool_id)
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }
}

pub async fn crear_almacenamiento_postgres(
    _opciones: Option<&serde_json::Map<String, serde_json::Value>>,
) -> Result<AlmacenamientoPostgres, String> {
    let url = std::env::var("POSTGRES_URL").map_err(|_| {
        "El backend necesita POSTGRES_URL en su .env: es la DB de datos del camino online y no es opcional. Crea backend/.env con POSTGRES_URL=postgres://usuario:clave@host:puerto/db."
            .to_string()
    })?;
    let pool = PgPoolOptions::new()
        .connect(&url)
        .await
        .map_err(|error| {
            format!("No se pudo conectar a la DB del backend (revisa POSTGRES_URL en el .env): {error}")
        })?;
    aplicar_esquema(&pool)
        .await
        .map_err(|error| format!("No se pudo aplicar el esquema de la DB del backend: {error}"))?;
    registrar_version(&pool)
        .await
        .map_err(|error| {
            format!("No se pudo registrar la versión del esquema de la DB del backend: {error}")
        })?;
    Ok(AlmacenamientoPostgres { pool })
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
        assert!(ESQUEMA.contains("CREATE TABLE IF NOT EXISTS pools"));
        assert!(ESQUEMA.contains("CREATE INDEX IF NOT EXISTS idx_pools_libro"));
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
        assert!(ESQUEMA.contains("limite BIGINT NOT NULL CHECK (limite >= 0)"));
        assert!(ESQUEMA.contains("\"poolId\" TEXT"));
        assert!(!ESQUEMA.contains("limite BIGINT CHECK"));
        assert!(!ESQUEMA.contains("DOUBLE PRECISION"));
        assert!(!ESQUEMA.contains("REAL"));
        assert!(!ESQUEMA.contains("FLOAT"));
    }

    #[test]
    fn la_migracion_v1_a_v2_es_idempotente_y_espeja_el_contrato() {
        assert!(MIGRACION_V1_A_V2.contains("ADD COLUMN IF NOT EXISTS \"poolId\" TEXT"));
        assert!(MIGRACION_V1_A_V2.contains("DROP COLUMN IF EXISTS limite"));
        assert!(MIGRACION_V1_A_V2.contains("tarjetas_tipo_pool_check"));
        assert!(MIGRACION_V1_A_V2.contains("(tipo = 'credito' AND \"poolId\" IS NOT NULL)"));
        assert!(MIGRACION_V1_A_V2.contains("(tipo = 'debito' AND \"poolId\" IS NULL)"));
    }

    #[test]
    fn la_version_del_esquema_es_una_entera_y_se_inserta_sin_duplicar() {
        assert_eq!(VERSION_ESQUEMA, 2);
        assert!(INSERTAR_VERSION_SQL.contains("ON CONFLICT DO NOTHING"));
        assert!(INSERTAR_VERSION_SQL.contains("(version) VALUES (2)"));
    }
}