use std::sync::LazyLock;

use sqlx::postgres::{PgPool, PgRow};
use sqlx::{AssertSqlSafe, Row};

use crate::errores::ErrorPeticion;
use crate::modelos::{
    Categoria, Cuenta, EnteroSeguro, IngresoRecurrente, LIMITE_ENTERO_SEGURO, Registro,
    ResultadoPush, Subcategoria, Tarjeta,
};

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

#[derive(Clone)]
pub struct Almacenamiento {
    pool: PgPool,
}

impl Almacenamiento {
    pub fn nuevo(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn ultimo_cambio_en(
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

    pub async fn pull_registros(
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

    pub async fn push_registros(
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

    pub async fn guardar_registro(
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

    pub async fn eliminar_registro(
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

    pub async fn obtener_registros_por_libro(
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
}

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
    "id, \"libroId\", nombre, tipo, moneda, \"diaDeCorte\", limite, \"diasDeGracia\", \"cuentaId\", \"actualizadoEn\"";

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
            "limite",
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

impl Almacenamiento {
    pub async fn guardar_cuenta(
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

    pub async fn obtener_cuentas_por_libro(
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

    pub async fn eliminar_cuenta(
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

    pub async fn guardar_ingreso_recurrente(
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

    pub async fn obtener_ingresos_recurrentes_por_libro(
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

    pub async fn eliminar_ingreso_recurrente(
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

    pub async fn guardar_categoria(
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

    pub async fn obtener_categorias_por_libro(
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

    pub async fn eliminar_categoria(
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

    pub async fn guardar_subcategoria(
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

    pub async fn obtener_subcategorias_por_libro(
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

    pub async fn eliminar_subcategoria(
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

    pub async fn guardar_tarjeta(
        &self,
        tarjeta: &Tarjeta,
        usuario_id: Option<&str>,
    ) -> Result<(), ErrorPeticion> {
        validar_entero_seguro("actualizadoEn", tarjeta.actualizado_en)?;
        if let Some(limite) = tarjeta.limite {
            validar_entero_seguro("limite", limite)?;
        }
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
            .bind(tarjeta.limite.map(|l| l.valor()))
            .bind(tarjeta.dias_de_gracia.map(|g| g.valor()))
            .bind(tarjeta.cuenta_id.as_deref())
            .bind(tarjeta.actualizado_en.valor())
            .bind(usuario_id)
            .execute(&self.pool)
            .await
            .map_err(ErrorPeticion::from)?;
        Ok(())
    }

    pub async fn obtener_tarjetas_por_libro(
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

    pub async fn eliminar_tarjeta(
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
}

fn validar_entero_seguro(campo: &str, valor: EnteroSeguro) -> Result<(), ErrorPeticion> {
    if valor.valor().unsigned_abs() <= LIMITE_ENTERO_SEGURO as u64 {
        Ok(())
    } else {
        Err(ErrorPeticion::nueva(
            400,
            format!(
                "El campo {campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch."
            ),
        ))
    }
}
