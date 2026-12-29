use std::sync::Arc;

use serde_json::{Map, Value};

use crate::almacenamiento::Almacenamiento;

#[derive(Debug)]
pub struct ConfiguracionBackend {
    pub adapter: String,
    pub opciones: Option<Map<String, Value>>,
}

const ADAPTERS_REGISTRADOS: &[&str] = &["postgres"];

fn lista_de_nombres() -> String {
    if ADAPTERS_REGISTRADOS.len() == 1 {
        return ADAPTERS_REGISTRADOS[0].to_string();
    }
    let mut partes: Vec<String> = ADAPTERS_REGISTRADOS.iter().map(|s| s.to_string()).collect();
    partes.sort();
    let ultimo = partes.pop().expect("la lista de adapters no está vacía");
    format!("{} o {}", partes.join(", "), ultimo)
}

pub fn validar_configuracion(entrada: Value) -> Result<ConfiguracionBackend, String> {
    let objeto = match entrada.as_object() {
        Some(objeto) => objeto,
        None => {
            return Err("backend.config.json debe ser un objeto JSON con las claves \
                `adapter` y `opciones` (como el `storage.config.json` raíz)".to_string());
        }
    };
    let claves_extra: Vec<String> = objeto
        .keys()
        .filter(|clave| *clave != "adapter" && *clave != "opciones")
        .map(|clave| format!("\"{}\"", clave))
        .collect();
    if !claves_extra.is_empty() {
        return Err(format!(
            "backend.config.json tiene claves no permitidas: {}. El config selecciona el \
            adapter y guarda solo configuración no sensible (las credenciales del motor van \
            al .env que lee el adapter)",
            claves_extra.join(", ")
        ));
    }
    let adapter = match objeto.get("adapter") {
        Some(Value::String(nombre)) => nombre.clone(),
        Some(_) => {
            return Err("backend.config.json debe indicar el motor de datos con la clave \
                `adapter` (string con el nombre del adapter, p. ej. \"postgres\")".to_string());
        }
        None => {
            return Err("backend.config.json debe indicar el motor de datos con la clave \
                `adapter` (string con el nombre del adapter, p. ej. \"postgres\")".to_string());
        }
    };
    let opciones = match objeto.get("opciones") {
        None | Some(Value::Null) => None,
        Some(Value::Object(objeto)) => Some(objeto.clone()),
        Some(_) => {
            return Err("backend.config.json solo acepta la clave `opciones` como objeto \
                JSON (opcional)".to_string());
        }
    };
    Ok(ConfiguracionBackend { adapter, opciones })
}

pub async fn resolver(config: ConfiguracionBackend) -> Result<Arc<dyn Almacenamiento>, String> {
    match config.adapter.as_str() {
        "postgres" => {
            let almacenamiento =
                crate::adapters::postgres::crear_almacenamiento_postgres(config.opciones.as_ref())
                    .await
                    .map_err(|mensaje| mensaje.to_string())?;
            Ok(Arc::new(almacenamiento))
        }
        nombre => Err(format!(
            "El motor \"{}\" no está registrado en el backend. Adapters disponibles: {}",
            nombre,
            lista_de_nombres()
        )),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn valor(texto: &str) -> Value {
        serde_json::from_str(texto).expect("el JSON de la prueba es válido")
    }

    #[test]
    fn config_minimo_valido() {
        let config = validar_configuracion(valor(r#"{"adapter": "postgres"}"#))
            .expect("el motor postgres es válido");
        assert_eq!(config.adapter, "postgres");
        assert!(config.opciones.is_none());
    }

    #[test]
    fn config_con_opciones_valido() {
        let config = validar_configuracion(valor(r#"{"adapter": "postgres", "opciones": {"x": 1}}"#))
            .expect("las opciones válidas se aceptan");
        assert!(config.opciones.is_some());
    }

    #[test]
    fn config_sin_adapter_falla() {
        let error = validar_configuracion(valor(r#"{"opciones": {}}"#))
            .expect_err("sin adapter el config es inválido");
        assert!(error.contains("`adapter`"), "mensaje: {}", error);
    }

    #[test]
    fn config_adapter_no_string_falla() {
        let error = validar_configuracion(valor(r#"{"adapter": 42}"#))
            .expect_err("el adapter debe ser un string");
        assert!(error.contains("`adapter`"), "mensaje: {}", error);
    }

    #[test]
    fn config_con_clave_extra_falla() {
        let error = validar_configuracion(valor(r#"{"adapter": "postgres", "secretos": true}"#))
            .expect_err("las claves extra se rechazan");
        assert!(error.contains("\"secretos\""), "mensaje lista la clave: {}", error);
    }

    #[test]
    fn config_con_varias_claves_extra_lista_todas() {
        let error = validar_configuracion(valor(r#"{"url": "x", "clave": 1, "adapter": "postgres"}"#))
            .expect_err("las claves extra se rechazan");
        assert!(error.contains("\"url\""), "mensaje lista la clave url: {}", error);
        assert!(error.contains("\"clave\""), "mensaje lista la clave clave: {}", error);
        assert!(!error.contains("\"adapter\""), "adapter es permitido y no se lista");
    }

    #[test]
    fn config_opciones_no_objeto_falla() {
        let error = validar_configuracion(valor(r#"{"adapter": "postgres", "opciones": 5}"#))
            .expect_err("opciones solo acepta un objeto");
        assert!(error.contains("`opciones`"), "mensaje: {}", error);
    }

    #[test]
    fn config_raiz_no_objeto_falla() {
        let error = validar_configuracion(valor("\"postgres\""))
            .expect_err("la raíz debe ser un objeto");
        assert!(error.contains("objeto JSON"), "mensaje: {}", error);
    }

    #[tokio::test]
    async fn motor_desconocido_falla_con_lista() {
        let config = ConfiguracionBackend {
            adapter: "mongo".to_string(),
            opciones: None,
        };
        match resolver(config).await {
            Ok(_) => panic!("el motor no registrado se rechaza"),
            Err(error) => {
                assert!(error.contains("mongo"), "mensaje cita el motor pedido: {}", error);
                assert!(error.contains("postgres"), "mensaje lista los disponibles: {}", error);
            }
        }
    }
}
