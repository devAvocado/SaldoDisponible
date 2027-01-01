use rust_decimal::Decimal;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::Value;

pub const LIMITE_ENTERO_SEGURO: i64 = 9_007_199_254_740_881;

#[derive(sqlx::Type, Debug, Clone, Copy, PartialEq, Eq)]
#[sqlx(transparent)]
pub struct EnteroSeguro(pub i64);

impl EnteroSeguro {
    pub fn valor(self) -> i64 {
        self.0
    }
}

fn es_entero_seguro(crudo: &Value) -> Option<i64> {
    match crudo.as_i64() {
        Some(valor) if valor.unsigned_abs() <= LIMITE_ENTERO_SEGURO as u64 => Some(valor),
        Some(_) => None,
        None => match crudo.as_f64() {
            Some(f) if f.is_finite() && f.fract() == 0.0 && f.abs() <= LIMITE_ENTERO_SEGURO as f64 => {
                Some(f as i64)
            }
            _ => None,
        },
    }
}

fn mensaje_entero(campo: &str) -> String {
    format!(
        "El campo {campo} debe ser un entero seguro: el dinero va en minor units enteras por moneda y los timestamps en milisegundos desde epoch."
    )
}

macro_rules! entero_con_campo {
    ($nombre:ident, $campo:literal) => {
        fn $nombre<'de, D>(deserializer: D) -> Result<EnteroSeguro, D::Error>
        where
            D: Deserializer<'de>,
        {
            let crudo = Value::deserialize(deserializer)?;
            es_entero_seguro(&crudo)
                .map(EnteroSeguro)
                .ok_or_else(|| serde::de::Error::custom(mensaje_entero($campo)))
        }
    };
}

macro_rules! entero_opcional {
    ($nombre:ident, $campo:literal) => {
        fn $nombre<'de, D>(deserializer: D) -> Result<Option<EnteroSeguro>, D::Error>
        where
            D: Deserializer<'de>,
        {
            let crudo = Option::<Value>::deserialize(deserializer)?;
            match crudo {
                None => Ok(None),
                Some(valor) => es_entero_seguro(&valor)
                    .map(EnteroSeguro)
                    .map(Some)
                    .ok_or_else(|| serde::de::Error::custom(mensaje_entero($campo))),
            }
        }
    };
}

entero_con_campo!(monto_con_campo, "monto");
entero_con_campo!(fecha_con_campo, "fecha");
entero_con_campo!(fecha_inicio_con_campo, "fechaInicio");
entero_con_campo!(actualizado_en_con_campo, "actualizadoEn");
entero_con_campo!(saldo_inicial_con_campo, "saldoInicial");
entero_opcional!(monto_minimo_con_campo_opcional, "montoMinimo");
entero_con_campo!(limite_con_campo, "limite");
entero_opcional!(dias_de_gracia_con_campo_opcional, "diasDeGracia");

impl<'de> Deserialize<'de> for EnteroSeguro {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let crudo = Value::deserialize(deserializer)?;
        es_entero_seguro(&crudo)
            .map(EnteroSeguro)
            .ok_or_else(|| serde::de::Error::custom("El campo debe ser un entero seguro."))
    }
}

impl Serialize for EnteroSeguro {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_i64(self.0)
    }
}

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, sqlx::Type,
)]
#[sqlx(type_name = "text", rename_all = "SCREAMING_SNAKE_CASE")]
#[serde(rename_all = "UPPERCASE")]
pub enum Moneda {
    Crc,
    Usd,
}

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, sqlx::Type,
)]
#[sqlx(type_name = "text", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum TipoDeMovimiento {
    Ingreso,
    Gasto,
}

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, sqlx::Type,
)]
#[sqlx(type_name = "text", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum TipoDeTarjeta {
    Credito,
    Debito,
}

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize, sqlx::Type,
)]
#[sqlx(type_name = "text", rename_all = "lowercase")]
#[serde(rename_all = "lowercase")]
pub enum Frecuencia {
    Semanal,
    Quincenal,
    Mensual,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Registro {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    pub moneda: Moneda,
    #[serde(deserialize_with = "monto_con_campo")]
    pub monto: EnteroSeguro,
    #[serde(rename = "tipoDeMovimiento")]
    #[sqlx(rename = "tipoDeMovimiento")]
    pub tipo_de_movimiento: TipoDeMovimiento,
    #[serde(deserialize_with = "fecha_con_campo")]
    pub fecha: EnteroSeguro,
    #[serde(rename = "cuentaId")]
    #[sqlx(rename = "cuentaId")]
    pub cuenta_id: String,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub categoria: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subcategoria: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub detalle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comercio: Option<String>,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Cuenta {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    pub nombre: String,
    pub moneda: Moneda,
    #[serde(rename = "saldoInicial", deserialize_with = "saldo_inicial_con_campo")]
    #[sqlx(rename = "saldoInicial")]
    pub saldo_inicial: EnteroSeguro,
    #[serde(
        default,
        rename = "tasaAnualPorCiento",
        skip_serializing_if = "Option::is_none"
    )]
    #[sqlx(rename = "tasaAnualPorCiento")]
    pub tasa_anual_por_ciento: Option<Decimal>,
    #[serde(
        default,
        rename = "montoMinimo",
        deserialize_with = "monto_minimo_con_campo_opcional",
        skip_serializing_if = "Option::is_none"
    )]
    #[sqlx(rename = "montoMinimo")]
    pub monto_minimo: Option<EnteroSeguro>,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Pool {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    pub nombre: String,
    pub moneda: Moneda,
    #[serde(rename = "limite", deserialize_with = "limite_con_campo")]
    #[sqlx(rename = "limite")]
    pub limite: EnteroSeguro,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Tarjeta {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    pub nombre: String,
    pub tipo: TipoDeTarjeta,
    pub moneda: Moneda,
    #[serde(rename = "diaDeCorte")]
    #[sqlx(rename = "diaDeCorte")]
    pub dia_de_corte: i32,
    #[serde(
        default,
        rename = "diasDeGracia",
        deserialize_with = "dias_de_gracia_con_campo_opcional"
    )]
    #[sqlx(rename = "diasDeGracia")]
    pub dias_de_gracia: Option<EnteroSeguro>,
    #[serde(default, rename = "poolId")]
    #[sqlx(rename = "poolId")]
    pub pool_id: Option<String>,
    #[serde(default, rename = "cuentaId")]
    #[sqlx(rename = "cuentaId")]
    pub cuenta_id: Option<String>,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct IngresoRecurrente {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    #[serde(rename = "cuentaId")]
    #[sqlx(rename = "cuentaId")]
    pub cuenta_id: String,
    #[serde(deserialize_with = "monto_con_campo")]
    pub monto: EnteroSeguro,
    pub moneda: Moneda,
    pub frecuencia: Frecuencia,
    #[serde(rename = "fechaInicio", deserialize_with = "fecha_inicio_con_campo")]
    #[sqlx(rename = "fechaInicio")]
    pub fecha_inicio: EnteroSeguro,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Categoria {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    pub nombre: String,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(sqlx::FromRow, Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Subcategoria {
    pub id: String,
    #[serde(rename = "libroId")]
    #[sqlx(rename = "libroId")]
    pub libro_id: String,
    #[serde(rename = "categoriaId")]
    #[sqlx(rename = "categoriaId")]
    pub categoria_id: String,
    pub nombre: String,
    #[serde(rename = "actualizadoEn", deserialize_with = "actualizado_en_con_campo")]
    #[sqlx(rename = "actualizadoEn")]
    pub actualizado_en: EnteroSeguro,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultadoPush {
    pub registro_id: String,
    pub aplicado: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn el_entero_seguro_acepta_enteros_y_rechaza_no_enteros() {
        let bueno: Registro = serde_json::from_str(
            r#"{"id":"r1","libroId":"l1","moneda":"CRC","monto":1500,"tipoDeMovimiento":"gasto","fecha":1000,"cuentaId":"c1","actualizadoEn":1000}"#,
        )
        .unwrap();
        assert_eq!(bueno.monto.valor(), 1500);
        let uno_cero: Registro = serde_json::from_str(
            r#"{"id":"r1","libroId":"l1","moneda":"CRC","monto":1.0,"tipoDeMovimiento":"gasto","fecha":1000,"cuentaId":"c1","actualizadoEn":1000}"#,
        )
        .unwrap();
        assert_eq!(uno_cero.monto.valor(), 1);
        let roto: Result<Registro, _> = serde_json::from_str(
            r#"{"id":"r1","libroId":"l1","moneda":"CRC","monto":1.5,"tipoDeMovimiento":"gasto","fecha":1000,"cuentaId":"c1","actualizadoEn":1000}"#,
        );
        assert!(roto.is_err());
        let mensaje = roto.unwrap_err().to_string();
        assert!(mensaje.contains("entero"));
        assert!(mensaje.contains("monto"));
        let fuera_de_rango: Result<Registro, _> = serde_json::from_str(
            r#"{"id":"r1","libroId":"l1","moneda":"CRC","monto":9007199254740992,"tipoDeMovimiento":"gasto","fecha":1000,"cuentaId":"c1","actualizadoEn":1000}"#,
        );
        assert!(fuera_de_rango.is_err());
    }

    #[test]
    fn los_enums_serializan_en_sus_dominios_de_check() {
        assert_eq!(serde_json::to_string(&Moneda::Crc).unwrap(), "\"CRC\"");
        assert_eq!(serde_json::to_string(&Moneda::Usd).unwrap(), "\"USD\"");
        assert_eq!(
            serde_json::to_string(&TipoDeMovimiento::Ingreso).unwrap(),
            "\"ingreso\""
        );
        assert_eq!(
            serde_json::to_string(&TipoDeMovimiento::Gasto).unwrap(),
            "\"gasto\""
        );
        assert_eq!(
            serde_json::to_string(&TipoDeTarjeta::Debito).unwrap(),
            "\"debito\""
        );
        assert_eq!(
            serde_json::to_string(&Frecuencia::Quincenal).unwrap(),
            "\"quincenal\""
        );
        let desde: Moneda = serde_json::from_str("\"CRC\"").unwrap();
        assert_eq!(desde, Moneda::Crc);
    }

    #[test]
    fn los_nulos_de_cada_familia_son_el_espejo_del_adapter() {
        let tarjeta_debito: Tarjeta = serde_json::from_str(
            r#"{"id":"t1","libroId":"l1","nombre":"Débito","tipo":"debito","moneda":"CRC","diaDeCorte":1,"cuentaId":"c1","actualizadoEn":1000}"#,
        )
        .unwrap();
        assert!(tarjeta_debito.pool_id.is_none());
        assert!(tarjeta_debito.dias_de_gracia.is_none());
        assert!(tarjeta_debito.cuenta_id.is_some());
        let json = serde_json::to_string(&tarjeta_debito).unwrap();
        assert!(json.contains("\"poolId\":null"));
        assert!(json.contains("\"diasDeGracia\":null"));
        let cuenta_sin_opcionales: Cuenta = serde_json::from_str(
            r#"{"id":"c1","libroId":"l1","nombre":"Banco","moneda":"CRC","saldoInicial":100,"actualizadoEn":1000}"#,
        )
        .unwrap();
        assert!(cuenta_sin_opcionales.tasa_anual_por_ciento.is_none());
        assert!(cuenta_sin_opcionales.monto_minimo.is_none());
        let json = serde_json::to_string(&cuenta_sin_opcionales).unwrap();
        assert!(!json.contains("tasaAnualPorCiento"));
        assert!(!json.contains("montoMinimo"));
        let registro_sin_opcionales: Registro = serde_json::from_str(
            r#"{"id":"r1","libroId":"l1","moneda":"CRC","monto":100,"tipoDeMovimiento":"gasto","fecha":1000,"cuentaId":"c1","actualizadoEn":1000}"#,
        )
        .unwrap();
        assert!(registro_sin_opcionales.categoria.is_none());
        let json = serde_json::to_string(&registro_sin_opcionales).unwrap();
        assert!(!json.contains("categoria"));
    }
}