use backend::almacenamiento::Almacenamiento;
use backend::{construir_router, registro::{resolver, validar_configuracion}};
use jsonwebtoken::{Algorithm, EncodingKey, Header, encode, get_current_timestamp};
use reqwest::{Client, Method, StatusCode};
use serde_json::{json, Value};
use tokio::net::TcpListener;

const SECRETO: &str = "secreto-de-pruebas-auth";
const MENSAJE_FIRMA: &str = "El token de sesión no es válido. Vuelve a iniciar sesión.";
const MENSAJE_EXPIRADO: &str = "Tu sesión expiró. Vuelve a iniciar sesión.";
const MENSAJE_SIN_SUB: &str = "El token de sesión no contiene la identidad del usuario.";

struct Entorno {
    base_url: String,
    cliente: Client,
}

async fn entorno(secreto: Option<&str>) -> Entorno {
    let secreto_owned = secreto.map(str::to_owned);
    let _ = dotenvy::from_filename(concat!(env!("CARGO_MANIFEST_DIR"), "/.env"));
    let texto = std::fs::read_to_string("backend.config.json")
        .unwrap_or_else(|error| panic!("cargo test necesita backend.config.json: {error}"));
    let entrada: Value = serde_json::from_str(&texto)
        .unwrap_or_else(|error| panic!("backend.config.json no es JSON válido: {error}"));
    let config = validar_configuracion(entrada)
        .unwrap_or_else(|mensaje| panic!("backend.config.json es inválido: {mensaje}"));
    let almacenamiento: std::sync::Arc<dyn Almacenamiento> = resolver(config)
        .await
        .unwrap_or_else(|mensaje| panic!("no se pudo resolver el motor de datos: {mensaje}"));
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("no se pudo reservar un puerto para el servidor de pruebas");
    let direccion = listener.local_addr().expect("no se pudo leer la dirección del servidor");
    tokio::spawn(async move {
        let _ = axum::serve(listener, construir_router(almacenamiento, secreto_owned)).await;
    });
    Entorno {
        base_url: format!("http://{direccion}"),
        cliente: Client::new(),
    }
}

impl Entorno {
    async fn pedir(
        &self,
        metodo: Method,
        ruta: &str,
        query: &str,
        cuerpo: Option<Value>,
        token: Option<String>,
    ) -> (StatusCode, Value) {
        let url = if query.is_empty() {
            format!("{}{ruta}", self.base_url)
        } else {
            format!("{}{ruta}?{query}", self.base_url)
        };
        let mut peticion = self.cliente.request(metodo, url);
        if let Some(autorizacion) = token {
            peticion = peticion.header("Authorization", format!("Bearer {autorizacion}"));
        }
        if let Some(cuerpo) = cuerpo {
            peticion = peticion.json(&cuerpo);
        }
        let respuesta = peticion.send().await.expect("la petición al servidor de pruebas falló");
        let estado = respuesta.status();
        let bruto = respuesta.bytes().await.expect("no se pudo leer el cuerpo de la respuesta");
        let valor = if bruto.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bruto).unwrap_or_else(|error| {
                panic!("la respuesta no es JSON válido ({error}): {}", String::from_utf8_lossy(&bruto))
            })
        };
        (estado, valor)
    }

    async fn limpiar(&self, ids: &[&str]) {
        for id in ids {
            let _ = self
                .pedir(Method::DELETE, &format!("/registros/{id}"), "", None, None)
                .await;
        }
    }

    async fn guardar_con_token(&self, registro: &Value, token: Option<String>) -> (StatusCode, Value) {
        let id = registro["id"].as_str().expect("el registro de la prueba lleva id");
        self.pedir(Method::PUT, &format!("/registros/{id}"), "", Some(registro.clone()), token).await
    }

    async fn todos(&self, libro: &str, token: Option<String>) -> Vec<Value> {
        let (estado, valor) = self
            .pedir(Method::GET, "/registros", &format!("libroId={libro}"), None, token)
            .await;
        assert_eq!(estado, StatusCode::OK, "el obtener del libro falló: {}", valor.get("mensaje").and_then(Value::as_str).unwrap_or_default());
        valor.as_array().cloned().unwrap_or_default()
    }
}

fn registro(id: &str, libro: &str) -> Value {
    json!({
        "id": id,
        "libroId": libro,
        "moneda": "CRC",
        "monto": 100,
        "tipoDeMovimiento": "gasto",
        "fecha": 1_000,
        "cuentaId": "cuenta-1",
        "actualizadoEn": 1_000,
    })
}

fn firmar(claims: Value, secreto: &str) -> String {
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secreto.as_bytes())
            .expect("el secreto de las pruebas es válido"),
    )
    .expect("la firma de las pruebas no falla")
}

fn jwt_valido(sub: &str) -> String {
    firmar(json!({ "sub": sub, "exp": get_current_timestamp() + 3_600 }), SECRETO)
}

#[tokio::test]
async fn jwt_valido_estampa_la_escritura_con_su_sub() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth1-registro"]).await;
    let (estado, _) = env.guardar_con_token(&registro("auth1-registro", "auth1-libro"), Some(jwt_valido("usuario-a"))).await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "la escritura con JWT válido se aplica");
    let propios = env.todos("auth1-libro", Some(jwt_valido("usuario-a"))).await;
    assert_eq!(propios.len(), 1, "el usuario ve su propio registro");
    assert_eq!(propios[0]["id"].as_str(), Some("auth1-registro"));
    let ajenos = env.todos("auth1-libro", Some(jwt_valido("usuario-b"))).await;
    assert!(ajenos.is_empty(), "el usuario ajeno no ve el registro escrito por otro");
}

#[tokio::test]
async fn lectura_con_jwt_de_otro_usuario_no_ve_lo_escrito_por_el_primero() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth2-registro"]).await;
    let (estado, _) = env.guardar_con_token(&registro("auth2-registro", "auth2-libro"), Some(jwt_valido("usuario-a"))).await;
    assert_eq!(estado, StatusCode::NO_CONTENT);
    let con_jwt_b = env.todos("auth2-libro", Some(jwt_valido("usuario-b"))).await;
    assert!(con_jwt_b.is_empty(), "la lectura con el JWT de otro usuario no ve el registro del primero");
    let anonimo = env.todos("auth2-libro", None).await;
    assert_eq!(anonimo.len(), 1, "sin token el modo anónimo ve todo como en HU-105");
}

#[tokio::test]
async fn sin_header_opera_como_anonimo_de_hu_105() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth3-registro"]).await;
    let (estado, _) = env.guardar_con_token(&registro("auth3-registro", "auth3-libro"), None).await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "la escritura anónima se aplica");
    let anonimo = env.todos("auth3-libro", None).await;
    assert_eq!(anonimo.len(), 1, "el modo anónimo lee lo que escribió");
    assert_eq!(anonimo[0]["id"].as_str(), Some("auth3-registro"));
}

#[tokio::test]
async fn firma_invalida_se_rechaza_con_401_y_cero_escrituras() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth4-registro"]).await;
    let ajeno = firmar(json!({ "sub": "usuario-x", "exp": get_current_timestamp() + 3_600 }), "otro-secreto-cualquiera");
    let (estado, valor) = env.guardar_con_token(&registro("auth4-registro", "auth4-libro"), Some(ajeno)).await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED, "la firma ajena se rechaza antes de tocar el almacenamiento");
    assert_eq!(valor["mensaje"].as_str(), Some(MENSAJE_FIRMA), "mensaje de apoyo exacto");
    assert!(env.todos("auth4-libro", None).await.is_empty(), "tras el 401 el libro queda vacío: cero escrituras");
}

#[tokio::test]
async fn token_expirado_se_rechaza_con_mensaje_de_expiracion_y_cero_escrituras() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth5-registro"]).await;
    let expirado = firmar(json!({ "sub": "usuario-x", "exp": get_current_timestamp() - 3_600 }), SECRETO);
    let (estado, valor) = env.guardar_con_token(&registro("auth5-registro", "auth5-libro"), Some(expirado)).await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED);
    assert_eq!(valor["mensaje"].as_str(), Some(MENSAJE_EXPIRADO), "mensaje de expiración exacto");
    assert!(env.todos("auth5-libro", None).await.is_empty(), "tras el 401 el libro queda vacío: cero escrituras");
}

#[tokio::test]
async fn token_malformado_se_rechaza_con_401_y_cero_escrituras() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth6-registro"]).await;
    let (estado, valor) = env.guardar_con_token(&registro("auth6-registro", "auth6-libro"), Some("no-es-un-jwt".to_string())).await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED);
    assert_eq!(valor["mensaje"].as_str(), Some(MENSAJE_FIRMA), "el malformado cae en el mensaje de firma inválida");
    assert!(env.todos("auth6-libro", None).await.is_empty(), "tras el 401 el libro queda vacío: cero escrituras");
}

#[tokio::test]
async fn token_sin_sub_se_rechaza_con_mensaje_de_identidad_y_cero_escrituras() {
    let env = entorno(Some(SECRETO)).await;
    env.limpiar(&["auth7-registro"]).await;
    let sin_sub = firmar(json!({ "exp": get_current_timestamp() + 3_600 }), SECRETO);
    let (estado, valor) = env.guardar_con_token(&registro("auth7-registro", "auth7-libro"), Some(sin_sub)).await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED);
    assert_eq!(valor["mensaje"].as_str(), Some(MENSAJE_SIN_SUB), "mensaje de identidad exacto");
    assert!(env.todos("auth7-libro", None).await.is_empty(), "tras el 401 el libro queda vacío: cero escrituras");
}

#[tokio::test]
async fn sin_secreto_configurado_el_token_se_rechaza_hablando_del_env() {
    let env = entorno(None).await;
    env.limpiar(&["auth8-registro", "auth8b-registro"]).await;
    let (estado, valor) = env.guardar_con_token(&registro("auth8-registro", "auth8-libro"), Some(jwt_valido("usuario-a"))).await;
    assert_eq!(estado, StatusCode::UNAUTHORIZED, "sin secreto el token se rechaza aunque esté bien firmado");
    let mensaje = valor["mensaje"].as_str().expect("la respuesta lleva mensaje");
    assert!(mensaje.contains("SUPABASE_JWT_SECRET"), "el mensaje señala el secreto del .env: {mensaje}");
    assert!(env.todos("auth8-libro", None).await.is_empty(), "tras el 401 el libro queda vacío: cero escrituras");
    let (estado_anonimo, _) = env.guardar_con_token(&registro("auth8b-registro", "auth8-libro"), None).await;
    assert_eq!(estado_anonimo, StatusCode::NO_CONTENT, "sin secreto el modo anónimo sigue operando");
}

#[tokio::test]
async fn options_responde_204_antes_de_resolver_identidad() {
    let env = entorno(Some(SECRETO)).await;
    let ajeno = firmar(json!({ "sub": "usuario-x", "exp": get_current_timestamp() + 3_600 }), "otro-secreto-cualquiera");
    let (estado, _) = env.pedir(Method::OPTIONS, "/registros", "", None, Some(ajeno)).await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "el preflight nunca lleva Authorization y sigue 204");
}