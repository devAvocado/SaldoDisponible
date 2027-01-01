use backend::almacenamiento::Almacenamiento;
use backend::{construir_router, registro::{resolver, validar_configuracion}};
use jsonwebtoken::{Algorithm, EncodingKey, Header, encode, get_current_timestamp};
use reqwest::{Client, Method, StatusCode};
use serde_json::{json, Value};
use tokio::net::TcpListener;

const SECRETO_PRUEBAS: &str = "secreto-de-pruebas-conformidad";

struct Entorno {
    base_url: String,
    cliente: Client,
}

async fn entorno() -> Entorno {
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
        let _ = axum::serve(listener, construir_router(almacenamiento, Some(SECRETO_PRUEBAS.to_string()))).await;
    });
    Entorno {
        base_url: format!("http://{direccion}"),
        cliente: Client::new(),
    }
}

fn firmar_jwt(sub: &str) -> String {
    encode(
        &Header::new(Algorithm::HS256),
        &json!({ "sub": sub, "exp": get_current_timestamp() + 3_600 }),
        &EncodingKey::from_secret(SECRETO_PRUEBAS.as_bytes())
            .expect("el secreto de pruebas es válido"),
    )
    .expect("la firma de la prueba no falla")
}

impl Entorno {
    async fn pedir(
        &self,
        metodo: Method,
        ruta: &str,
        query: &str,
        cuerpo: Option<Value>,
        usuario: Option<&str>,
    ) -> (StatusCode, Value) {
        let url = if query.is_empty() {
            format!("{}{ruta}", self.base_url)
        } else {
            format!("{}{ruta}?{query}", self.base_url)
        };
        let mut peticion = self.cliente.request(metodo, url);
        if let Some(id) = usuario {
            peticion = peticion.header("Authorization", format!("Bearer {}", firmar_jwt(id)));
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
}

fn mensaje_de(valor: &Value) -> String {
    valor.get("mensaje").and_then(Value::as_str).unwrap_or_default().to_string()
}

fn iguales(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Null, Value::Null) => true,
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Bool(x), Value::Bool(y)) => x == y,
        (Value::String(x), Value::String(y)) => x == y,
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y.iter()).all(|(x, y)| iguales(x, y))
        }
        (Value::Object(x), Value::Object(y)) => {
            let mut claves: Vec<String> = x.keys().cloned().collect();
            for clave in y.keys() {
                if !x.contains_key(clave) {
                    claves.push(clave.clone());
                }
            }
            claves.iter().all(|clave| {
                let izquierda = x.get(clave.as_str()).unwrap_or(&Value::Null);
                let derecha = y.get(clave.as_str()).unwrap_or(&Value::Null);
                iguales(izquierda, derecha)
            })
        }
        _ => false,
    }
}

fn buscar_por_id<'a>(lista: &'a [Value], id: &str) -> Option<&'a Value> {
    lista.iter().find(|valor| valor["id"].as_str() == Some(id))
}

fn lista_de(valor: &Value) -> Vec<Value> {
    valor.as_array().cloned().unwrap_or_default()
}

fn registro(id: &str, libro: &str, moneda: &str, monto: i64, actualizado_en: i64) -> Value {
    json!({
        "id": id,
        "libroId": libro,
        "moneda": moneda,
        "monto": monto,
        "tipoDeMovimiento": "gasto",
        "fecha": 1_000,
        "cuentaId": "cuenta-1",
        "actualizadoEn": actualizado_en,
    })
}

fn cuenta(
    id: &str,
    libro: &str,
    nombre: &str,
    moneda: &str,
    saldo_inicial: i64,
    tasa: Option<f64>,
    minimo: Option<i64>,
    actualizado_en: i64,
) -> Value {
    let mut objeto = json!({
        "id": id,
        "libroId": libro,
        "nombre": nombre,
        "moneda": moneda,
        "saldoInicial": saldo_inicial,
        "actualizadoEn": actualizado_en,
    });
    if let Some(tasa) = tasa {
        objeto["tasaAnualPorCiento"] = json!(tasa);
    }
    if let Some(minimo) = minimo {
        objeto["montoMinimo"] = json!(minimo);
    }
    objeto
}

fn pool(id: &str, libro: &str, nombre: &str, moneda: &str, limite: i64, actualizado_en: i64) -> Value {
    json!({
        "id": id,
        "libroId": libro,
        "nombre": nombre,
        "moneda": moneda,
        "limite": limite,
        "actualizadoEn": actualizado_en,
    })
}

fn tarjeta(
    id: &str,
    libro: &str,
    nombre: &str,
    tipo: &str,
    corte: i32,
    pool_id: Option<&str>,
    gracia: Option<i64>,
    cuenta_id: Option<&str>,
    actualizado_en: i64,
) -> Value {
    let mut objeto = json!({
        "id": id,
        "libroId": libro,
        "nombre": nombre,
        "tipo": tipo,
        "moneda": "CRC",
        "diaDeCorte": corte,
        "actualizadoEn": actualizado_en,
    });
    objeto["poolId"] = match pool_id {
        Some(valor) => json!(valor),
        None => Value::Null,
    };
    objeto["diasDeGracia"] = match gracia {
        Some(valor) => json!(valor),
        None => Value::Null,
    };
    objeto["cuentaId"] = match cuenta_id {
        Some(valor) => json!(valor),
        None => Value::Null,
    };
    objeto
}

fn serie(id: &str, libro: &str, cuenta_id: &str, monto: i64, frecuencia: &str, fecha_inicio: i64, actualizado_en: i64) -> Value {
    json!({
        "id": id,
        "libroId": libro,
        "cuentaId": cuenta_id,
        "monto": monto,
        "moneda": "CRC",
        "frecuencia": frecuencia,
        "fechaInicio": fecha_inicio,
        "actualizadoEn": actualizado_en,
    })
}

fn categoria(id: &str, libro: &str, nombre: &str, actualizado_en: i64) -> Value {
    json!({ "id": id, "libroId": libro, "nombre": nombre, "actualizadoEn": actualizado_en })
}

fn subcategoria(id: &str, libro: &str, categoria_id: &str, nombre: &str, actualizado_en: i64) -> Value {
    json!({ "id": id, "libroId": libro, "categoriaId": categoria_id, "nombre": nombre, "actualizadoEn": actualizado_en })
}

async fn push(env: &Entorno, libro: &str, lote: Vec<Value>, usuario: Option<&str>) -> Vec<Value> {
    let (estado, valor) = env
        .pedir(Method::POST, "/registros", &format!("libroId={libro}"), Some(json!(lote)), usuario)
        .await;
    assert_eq!(estado, StatusCode::OK, "el push falló: {}", mensaje_de(&valor));
    lista_de(&valor)
}

async fn pull(env: &Entorno, libro: &str, desde: i64, usuario: Option<&str>) -> Vec<Value> {
    let (estado, valor) = env
        .pedir(Method::GET, "/registros", &format!("libroId={libro}&desde={desde}"), None, usuario)
        .await;
    assert_eq!(estado, StatusCode::OK, "el pull falló: {}", mensaje_de(&valor));
    lista_de(&valor)
}

async fn todos(env: &Entorno, libro: &str, usuario: Option<&str>) -> Vec<Value> {
    let (estado, valor) = env
        .pedir(Method::GET, "/registros", &format!("libroId={libro}"), None, usuario)
        .await;
    assert_eq!(estado, StatusCode::OK, "obtenerPorLibro falló: {}", mensaje_de(&valor));
    lista_de(&valor)
}

async fn guardar(env: &Entorno, registro: &Value, usuario: Option<&str>) {
    let id = registro["id"].as_str().expect("el fixture de registro lleva id");
    let (estado, valor) = env
        .pedir(Method::PUT, &format!("/registros/{id}"), "", Some(registro.clone()), usuario)
        .await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "el guardar directo falló: {}", mensaje_de(&valor));
}

async fn eliminar_registro(env: &Entorno, id: &str, usuario: Option<&str>) {
    let (estado, valor) = env.pedir(Method::DELETE, &format!("/registros/{id}"), "", None, usuario).await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "el eliminar falló: {}", mensaje_de(&valor));
}

async fn guardar_familia(env: &Entorno, familia: &str, libro: &str, entidad: &Value, usuario: Option<&str>) {
    let (estado, valor) = env
        .pedir(
            Method::POST,
            &format!("/{familia}"),
            &format!("libroId={libro}"),
            Some(entidad.clone()),
            usuario,
        )
        .await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "el guardar de {familia} falló: {}", mensaje_de(&valor));
}

async fn obtener_familia(env: &Entorno, familia: &str, libro: &str, usuario: Option<&str>) -> Vec<Value> {
    let (estado, valor) = env
        .pedir(Method::GET, &format!("/{familia}"), &format!("libroId={libro}"), None, usuario)
        .await;
    assert_eq!(estado, StatusCode::OK, "el obtener de {familia} falló: {}", mensaje_de(&valor));
    lista_de(&valor)
}

async fn eliminar_familia(env: &Entorno, familia: &str, id: &str, usuario: Option<&str>) {
    let (estado, valor) = env
        .pedir(Method::DELETE, &format!("/{familia}/{id}"), "", None, usuario)
        .await;
    assert_eq!(estado, StatusCode::NO_CONTENT, "el eliminar de {familia} falló: {}", mensaje_de(&valor));
}

async fn ultimo_cambio(env: &Entorno, libro: &str, usuario: Option<&str>) -> Value {
    let (estado, valor) = env.pedir(Method::GET, "/ultimo-cambio", &format!("libroId={libro}"), None, usuario).await;
    assert_eq!(estado, StatusCode::OK, "ultimoCambioEn falló: {}", mensaje_de(&valor));
    valor["ultimoCambioEn"].clone()
}

fn roto_campo(entidad: &Value, campo: &str) -> Value {
    let mut copia = entidad.clone();
    copia[campo] = json!(1.5);
    copia
}

#[tokio::test]
async fn condicion_1_conectar_sin_autenticarse_es_el_caso_normal() {
    let env = entorno().await;
    let (estado, valor) = env.pedir(Method::GET, "/ultimo-cambio", "libroId=c1-libro", None, None).await;
    assert_eq!(estado, StatusCode::OK, "la petición sin autenticarse debe funcionar: {}", mensaje_de(&valor));
    assert!(
        valor["ultimoCambioEn"].is_null(),
        "un libro sin registros responde con último cambio nulo"
    );
}

#[tokio::test]
async fn condicion_2_pull_desde_timestamp_trae_solo_registros_con_actualizado_en_mayor() {
    let env = entorno().await;
    push(
        &env,
        "c2-libro",
        vec![
            registro("c2-r1", "c2-libro", "CRC", 100, 1_000),
            registro("c2-r2", "c2-libro", "CRC", 200, 2_000),
        ],
        None,
    )
    .await;
    let desde = pull(&env, "c2-libro", 1_000, None).await;
    let ids: Vec<&str> = desde.iter().filter_map(|r| r["id"].as_str()).collect();
    assert_eq!(ids, vec!["c2-r2"], "el pull desde 1_000 debe traer solo el registro más nuevo (exclusivo)");
    let todo = pull(&env, "c2-libro", 0, None).await;
    assert_eq!(todo.len(), 2, "el pull desde 0 trae todo el libro");
}

#[tokio::test]
async fn condicion_3_push_idempotente_por_registro() {
    let env = entorno().await;
    let lote = vec![
        registro("c3-r1", "c3-libro", "USD", 250, 1_000),
        registro("c3-r2", "c3-libro", "CRC", 300, 1_000),
    ];
    let primero = push(&env, "c3-libro", lote.clone(), None).await;
    let segundo = push(&env, "c3-libro", lote.clone(), None).await;
    assert!(
        iguales(&json!(segundo), &json!(primero)),
        "el segundo push del mismo lote debe devolver el mismo resultado"
    );
    let pullados = pull(&env, "c3-libro", 0, None).await;
    assert_eq!(pullados.len(), 2, "el lote idempotente deja dos registros, no cuatro");
}

#[tokio::test]
async fn condicion_4_ultimo_cambio_en_refleja_el_maximo_de_los_actualizados_del_libro() {
    let env = entorno().await;
    push(
        &env,
        "c4-libro",
        vec![
            registro("c4-r1", "c4-libro", "CRC", 100, 1_500),
            registro("c4-r2", "c4-libro", "CRC", 200, 3_000),
        ],
        None,
    )
    .await;
    let ultimo = ultimo_cambio(&env, "c4-libro", None).await;
    assert_eq!(ultimo.as_i64(), Some(3_000), "el último cambio es el máximo de los updated_at");
}

#[tokio::test]
async fn condicion_5_tipo_de_movimiento_fecha_y_cuenta_id_viajan_en_push_y_pull() {
    let env = entorno().await;
    let ingreso = json!({
        "id": "c5-ing1",
        "libroId": "c5-libro",
        "moneda": "CRC",
        "monto": 1500,
        "tipoDeMovimiento": "ingreso",
        "fecha": 5_000,
        "cuentaId": "cuenta-1",
        "actualizadoEn": 1_000,
    });
    let gasto = registro("c5-gas1", "c5-libro", "CRC", 300, 2_000);
    push(&env, "c5-libro", vec![ingreso.clone(), gasto.clone()], None).await;
    let pullados = pull(&env, "c5-libro", 0, None).await;
    let por_id_ing = buscar_por_id(&pullados, "c5-ing1").expect("el ingreso debe estar en el pull");
    assert!(iguales(por_id_ing, &ingreso), "el ingreso debe viajar sin transformación");
    assert_eq!(por_id_ing["tipoDeMovimiento"].as_str(), Some("ingreso"));
    assert_eq!(por_id_ing["fecha"].as_i64(), Some(5_000));
    assert_eq!(por_id_ing["cuentaId"].as_str(), Some("cuenta-1"));
    let por_id_gas = buscar_por_id(&pullados, "c5-gas1").expect("el gasto debe estar en el pull");
    assert_eq!(por_id_gas["tipoDeMovimiento"].as_str(), Some("gasto"));
}

#[tokio::test]
async fn condicion_6_los_campos_de_gasto_viajan_en_push_y_pull_sin_transformacion() {
    let env = entorno().await;
    let gasto = json!({
        "id": "c6-gas",
        "libroId": "c6-libro",
        "moneda": "CRC",
        "monto": 1500,
        "tipoDeMovimiento": "gasto",
        "fecha": 1_000,
        "cuentaId": "cuenta-1",
        "actualizadoEn": 1_000,
        "categoria": "Comestible",
        "subcategoria": "Café",
        "detalle": "Dos cafés y un sándwich",
        "comercio": "Soda La Chanchita",
    });
    push(&env, "c6-libro", vec![gasto.clone()], None).await;
    let pullados = pull(&env, "c6-libro", 0, None).await;
    let encontrado = buscar_por_id(&pullados, "c6-gas").expect("el gasto debe estar en el pull");
    assert!(iguales(encontrado, &gasto), "los campos del gasto deben viajar sin transformación");
}

#[tokio::test]
async fn condicion_7_guardar_directo_es_idempotente_por_registro_y_rechaza_no_enteros() {
    let env = entorno().await;
    let r = registro("c7-directo", "c7-libro", "CRC", 1500, 1_000);
    guardar(&env, &r, None).await;
    guardar(&env, &r, None).await;
    let por_libro = todos(&env, "c7-libro", None).await;
    assert_eq!(por_libro.len(), 1, "el guardar doble deja un solo registro");
    assert!(iguales(&por_libro[0], &r), "el registro guardado es el mismo, sin transformación");
    let roto = roto_campo(&r, "monto");
    let (estado, valor) = env.pedir(Method::PUT, "/registros/c7-directo", "", Some(roto), None).await;
    assert_eq!(estado, StatusCode::BAD_REQUEST, "un monto no entero se rechaza antes de tocar la DB");
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "el rechazo debe hablar de enteros: {mensaje}");
    assert!(mensaje.contains("monto"), "el rechazo debe nombrar el campo monto: {mensaje}");
}

#[tokio::test]
async fn condicion_8_eliminar_borra_el_registro_y_no_se_ve_en_ningun_lado() {
    let env = entorno().await;
    guardar(&env, &registro("c8-borrado", "c8-libro", "CRC", 700, 1_000), None).await;
    eliminar_registro(&env, "c8-borrado", None).await;
    assert_eq!(todos(&env, "c8-libro", None).await.len(), 0, "el borrado desaparece de obtenerPorLibro");
    assert_eq!(pull(&env, "c8-libro", 0, None).await.len(), 0, "el borrado desaparece del pull");
}

#[tokio::test]
async fn condicion_9_push_de_un_registro_mas_viejo_no_sobrescribe_al_mas_nuevo() {
    let env = entorno().await;
    push(&env, "c9-libro", vec![registro("c9-lww", "c9-libro", "CRC", 200, 2_000)], None).await;
    let resultados = push(
        &env,
        "c9-libro",
        vec![registro("c9-lww", "c9-libro", "CRC", 99_000, 1_000)],
        None,
    )
    .await;
    assert_eq!(resultados.len(), 1);
    assert_eq!(
        resultados[0]["aplicado"], json!(false),
        "el push más viejo no se aplica (LWW)"
    );
    let pullados = pull(&env, "c9-libro", 0, None).await;
    assert_eq!(pullados.len(), 1, "el libro queda con un solo registro");
    assert_eq!(pullados[0]["monto"].as_i64(), Some(200), "sobrevive el monto más nuevo");
    assert_eq!(pullados[0]["actualizadoEn"].as_i64(), Some(2_000), "sobrevive el timestamp más nuevo");
}

#[tokio::test]
async fn condicion_10_crud_de_cuenta_crear_leer_por_libro_y_eliminar() {
    let env = entorno().await;
    let c = cuenta("c10-cuenta", "c10-libro", "Banco", "CRC", 1500, Some(5.0), Some(10_000), 1_000);
    guardar_familia(&env, "cuentas", "c10-libro", &c, None).await;
    let por_libro = obtener_familia(&env, "cuentas", "c10-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert!(iguales(&por_libro[0], &c), "la cuenta viaja sin transformación");
    eliminar_familia(&env, "cuentas", "c10-cuenta", None).await;
    assert_eq!(obtener_familia(&env, "cuentas", "c10-libro", None).await.len(), 0, "la cuenta eliminada desaparece");
}

#[tokio::test]
async fn condicion_11_cuenta_rechaza_no_enteros_en_saldo_inicial_y_monto_minimo() {
    let env = entorno().await;
    guardar_familia(
        &env,
        "cuentas",
        "c11-libro",
        &cuenta("c11-2", "c11-libro", "Efectivo", "USD", 199, None, None, 1_000),
        None,
    )
    .await;
    let saldo_roto = roto_campo(&cuenta("c11-3", "c11-libro", "Rotas", "CRC", 100, None, None, 1_000), "saldoInicial");
    let (estado, valor) = env
        .pedir(Method::POST, "/cuentas", "libroId=c11-libro", Some(saldo_roto), None)
        .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "el saldo inicial roto se rechaza hablando de enteros: {mensaje}");
    assert!(mensaje.contains("saldoInicial"), "el rechazo nombra el campo saldoInicial: {mensaje}");
    let minimo_roto = roto_campo(&cuenta("c11-4", "c11-libro", "Rotas", "CRC", 100, None, Some(100), 1_000), "montoMinimo");
    let (estado, valor) = env
        .pedir(Method::POST, "/cuentas", "libroId=c11-libro", Some(minimo_roto), None)
        .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "el monto mínimo roto se rechaza hablando de enteros: {mensaje}");
    assert!(mensaje.contains("montoMinimo"), "el rechazo nombra el campo montoMinimo: {mensaje}");
    let por_libro = obtener_familia(&env, "cuentas", "c11-libro", None).await;
    assert_eq!(por_libro.len(), 1, "las cuentas rotas no se persisten");
    assert_eq!(por_libro[0]["id"].as_str(), Some("c11-2"));
    eliminar_familia(&env, "cuentas", "c11-2", None).await;
}

#[tokio::test]
async fn condicion_12_cuenta_con_last_write_wins_por_actualizado_en() {
    let env = entorno().await;
    guardar_familia(&env, "cuentas", "c12-libro", &cuenta("c12-cuenta", "c12-libro", "Banco", "CRC", 100, Some(3.0), None, 1_000), None).await;
    guardar_familia(&env, "cuentas", "c12-libro", &cuenta("c12-cuenta", "c12-libro", "Banco", "CRC", 200, Some(5.0), None, 2_000), None).await;
    let por_libro = obtener_familia(&env, "cuentas", "c12-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert_eq!(por_libro[0]["saldoInicial"].as_i64(), Some(200), "gana el write más nuevo");
    assert_eq!(por_libro[0]["actualizadoEn"].as_i64(), Some(2_000));
    guardar_familia(&env, "cuentas", "c12-libro", &cuenta("c12-cuenta", "c12-libro", "Banco", "CRC", 50, None, None, 1_500), None).await;
    let tras = obtener_familia(&env, "cuentas", "c12-libro", None).await;
    assert_eq!(tras[0]["saldoInicial"].as_i64(), Some(200), "el write más viejo no sobrescribe al más nuevo");
}

#[tokio::test]
async fn condicion_13_crud_de_pool_crear_leer_por_libro_y_eliminar() {
    let env = entorno().await;
    let p = pool("c13-pool", "c13-libro", "Línea principal", "CRC", 2_000_000, 1_000);
    guardar_familia(&env, "pools", "c13-libro", &p, None).await;
    let por_libro = obtener_familia(&env, "pools", "c13-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert!(iguales(&por_libro[0], &p), "el pool viaja sin transformación");
    eliminar_familia(&env, "pools", "c13-pool", None).await;
    assert_eq!(obtener_familia(&env, "pools", "c13-libro", None).await.len(), 0);
}

#[tokio::test]
async fn condicion_14_pool_rechaza_limite_no_entero_y_negativo() {
    let env = entorno().await;
    guardar_familia(&env, "pools", "c14-libro", &pool("c14-pool-2", "c14-libro", "Línea sana", "USD", 50_000, 1_000), None).await;
    let limite_roto = roto_campo(&pool("c14-pool-3", "c14-libro", "Rotas", "CRC", 2_000_000, 1_000), "limite");
    let (estado, valor) = env
        .pedir(Method::POST, "/pools", "libroId=c14-libro", Some(limite_roto), None)
        .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "el límite roto se rechaza hablando de enteros: {mensaje}");
    assert!(mensaje.contains("limite"), "el rechazo nombra el campo limite: {mensaje}");
    let limite_negativo = pool("c14-pool-4", "c14-libro", "Rotas", "CRC", -1, 1_000);
    let (estado, valor) = env
        .pedir(Method::POST, "/pools", "libroId=c14-libro", Some(limite_negativo), None)
        .await;
    let mensaje = mensaje_de(&valor).to_lowercase();
    assert!(
        mensaje.contains("check constraint"),
        "el límite negativo lo rechaza el CHECK de la DB: {mensaje} (estado {estado})"
    );
    let por_libro = obtener_familia(&env, "pools", "c14-libro", None).await;
    assert_eq!(por_libro.len(), 1, "los pools rotos no se persisten");
    assert_eq!(por_libro[0]["id"].as_str(), Some("c14-pool-2"));
    eliminar_familia(&env, "pools", "c14-pool-2", None).await;
}

#[tokio::test]
async fn condicion_15_pool_con_last_write_wins_y_guardado_idempotente() {
    let env = entorno().await;
    let nueva = pool("c15-pool", "c15-libro", "Línea nueva", "USD", 100_000, 2_000);
    guardar_familia(&env, "pools", "c15-libro", &nueva, None).await;
    guardar_familia(&env, "pools", "c15-libro", &nueva, None).await;
    let por_libro = obtener_familia(&env, "pools", "c15-libro", None).await;
    assert_eq!(por_libro.len(), 1, "el guardado doble deja un solo pool");
    assert!(iguales(&por_libro[0], &nueva), "el pool guardado es el mismo, sin transformación");
    guardar_familia(
        &env,
        "pools",
        "c15-libro",
        &pool("c15-pool", "c15-libro", "Línea vieja", "CRC", 50_000, 1_500),
        None,
    )
    .await;
    let tras = obtener_familia(&env, "pools", "c15-libro", None).await;
    assert_eq!(tras[0]["limite"].as_i64(), Some(100_000), "el write más viejo no toca el límite");
    assert_eq!(tras[0]["actualizadoEn"].as_i64(), Some(2_000), "el write más viejo no toca el timestamp");
}

#[tokio::test]
async fn condicion_16_varias_tarjetas_de_credito_comparten_el_mismo_pool() {
    let env = entorno().await;
    guardar_familia(&env, "pools", "c16-libro", &pool("c16-pool", "c16-libro", "Línea común", "CRC", 3_000_000, 1_000), None).await;
    guardar_familia(
        &env,
        "tarjetas",
        "c16-libro",
        &tarjeta("c16-tarjeta-c1", "c16-libro", "Crédito A", "credito", 15, Some("c16-pool"), Some(10), None, 1_000),
        None,
    )
    .await;
    guardar_familia(
        &env,
        "tarjetas",
        "c16-libro",
        &tarjeta("c16-tarjeta-c2", "c16-libro", "Crédito B", "credito", 20, Some("c16-pool"), Some(5), None, 1_000),
        None,
    )
    .await;
    let tarjetas = obtener_familia(&env, "tarjetas", "c16-libro", None).await;
    assert_eq!(tarjetas.len(), 2, "las dos tarjetas de crédito se guardan");
    assert_eq!(
        tarjetas[0]["poolId"].as_str(),
        tarjetas[1]["poolId"].as_str(),
        "las dos tarjetas ligan el mismo pool"
    );
    let pools = obtener_familia(&env, "pools", "c16-libro", None).await;
    assert_eq!(pools.len(), 1, "el pool es una sola línea de crédito");
}

#[tokio::test]
async fn condicion_17_crud_de_tarjeta_crear_leer_por_libro_y_eliminar() {
    let env = entorno().await;
    let t = tarjeta("c17-tarjeta", "c17-libro", "Banco Nacional", "credito", 15, Some("c17-pool"), Some(10), None, 1_000);
    guardar_familia(&env, "tarjetas", "c17-libro", &t, None).await;
    let por_libro = obtener_familia(&env, "tarjetas", "c17-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert!(iguales(&por_libro[0], &t), "la tarjeta viaja sin transformación");
    eliminar_familia(&env, "tarjetas", "c17-tarjeta", None).await;
    assert_eq!(obtener_familia(&env, "tarjetas", "c17-libro", None).await.len(), 0);
}

#[tokio::test]
async fn condicion_18_tarjeta_rechaza_no_enteros_y_el_dia_de_corte_queda_entre_1_y_28() {
    let env = entorno().await;
    guardar_familia(
        &env,
        "tarjetas",
        "c18-libro",
        &tarjeta("c18-2", "c18-libro", "Débito Nómina", "debito", 1, None, None, Some("cuenta-1"), 1_000),
        None,
    )
    .await;
    let gracia_rota = roto_campo(&tarjeta("c18-3", "c18-libro", "Rotas", "credito", 15, Some("c18-pool"), Some(10), None, 1_000), "diasDeGracia");
    let (estado, valor) = env
        .pedir(Method::POST, "/tarjetas", "libroId=c18-libro", Some(gracia_rota), None)
        .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "la gracia rota se rechaza hablando de enteros: {mensaje}");
    assert!(mensaje.contains("diasDeGracia"), "el rechazo nombra el campo diasDeGracia: {mensaje}");
    let gracia_negativa = tarjeta("c18-4", "c18-libro", "Rotas", "credito", 15, Some("c18-pool"), Some(-5), None, 1_000);
    let (estado, valor) = env
        .pedir(Method::POST, "/tarjetas", "libroId=c18-libro", Some(gracia_negativa), None)
        .await;
    let mensaje = mensaje_de(&valor).to_lowercase();
    assert!(
        mensaje.contains("check constraint"),
        "la gracia negativa la rechaza el CHECK de la DB: {mensaje} (estado {estado})"
    );
    for corte in [0, 29, -1] {
        let (estado, valor) = env
            .pedir(
                Method::POST,
                "/tarjetas",
                "libroId=c18-libro",
                Some(tarjeta("c18-rot", "c18-libro", "Rotas", "credito", corte, Some("c18-pool"), Some(10), None, 1_000)),
                None,
            )
            .await;
        let mensaje = mensaje_de(&valor).to_lowercase();
        assert!(
            mensaje.contains("check constraint"),
            "el día de corte {corte} lo rechaza el CHECK de la DB: {mensaje} (estado {estado})"
        );
    }
    let por_libro = obtener_familia(&env, "tarjetas", "c18-libro", None).await;
    assert_eq!(por_libro.len(), 1, "las tarjetas rotas no se persisten");
    assert_eq!(por_libro[0]["id"].as_str(), Some("c18-2"));
    eliminar_familia(&env, "tarjetas", "c18-2", None).await;
}

#[tokio::test]
async fn condicion_19_tarjeta_con_last_write_wins_y_guardado_idempotente() {
    let env = entorno().await;
    let nueva = tarjeta("c19-8", "c19-libro", "Banco", "credito", 20, Some("c19-pool"), Some(10), None, 2_000);
    guardar_familia(&env, "tarjetas", "c19-libro", &nueva, None).await;
    guardar_familia(&env, "tarjetas", "c19-libro", &nueva, None).await;
    let por_libro = obtener_familia(&env, "tarjetas", "c19-libro", None).await;
    assert_eq!(por_libro.len(), 1, "el guardado doble deja una sola tarjeta");
    assert!(iguales(&por_libro[0], &nueva), "la tarjeta guardada es la misma, sin transformación");
    guardar_familia(
        &env,
        "tarjetas",
        "c19-libro",
        &tarjeta("c19-8", "c19-libro", "Banco", "credito", 5, Some("c19-pool"), Some(0), None, 1_500),
        None,
    )
    .await;
    let tras = obtener_familia(&env, "tarjetas", "c19-libro", None).await;
    assert_eq!(tras[0]["diaDeCorte"].as_i64(), Some(20), "el write más viejo no toca el día de corte");
    assert_eq!(tras[0]["poolId"].as_str(), Some("c19-pool"), "el write más viejo no toca el pool");
}

#[tokio::test]
async fn condicion_20_los_campos_por_tipo_viajan_con_separacion_estricta() {
    let env = entorno().await;
    let credito = tarjeta("c20-9", "c20-libro", "Crédito", "credito", 15, Some("c20-pool"), Some(10), None, 1_000);
    let debito = tarjeta("c20-10", "c20-libro", "Débito", "debito", 1, None, None, Some("cuenta-1"), 1_000);
    guardar_familia(&env, "tarjetas", "c20-libro", &credito, None).await;
    guardar_familia(&env, "tarjetas", "c20-libro", &debito, None).await;
    let por_libro = obtener_familia(&env, "tarjetas", "c20-libro", None).await;
    let por_credito = buscar_por_id(&por_libro, "c20-9").expect("la tarjeta de crédito debe estar");
    assert!(iguales(por_credito, &credito), "la tarjeta de crédito viaja sin transformación");
    assert_eq!(por_credito["cuentaId"], Value::Null, "crédito no lleva cuenta");
    assert_eq!(por_credito["poolId"].as_str(), Some("c20-pool"), "crédito lleva su pool");
    let por_debito = buscar_por_id(&por_libro, "c20-10").expect("la tarjeta de débito debe estar");
    assert!(iguales(por_debito, &debito), "la tarjeta de débito viaja sin transformación");
    assert_eq!(por_debito["poolId"], Value::Null, "débito no lleva pool");
    assert_eq!(por_debito["diasDeGracia"], Value::Null, "débito no lleva gracia");
}

#[tokio::test]
async fn condicion_21_el_check_tipo_pool_rechaza_credito_sin_pool_y_debito_con_pool() {
    let env = entorno().await;
    guardar_familia(
        &env,
        "tarjetas",
        "c21-libro",
        &tarjeta("c21-1", "c21-libro", "Crédito con línea", "credito", 15, Some("c21-pool"), Some(10), None, 1_000),
        None,
    )
    .await;
    guardar_familia(
        &env,
        "tarjetas",
        "c21-libro",
        &tarjeta("c21-2", "c21-libro", "Débito con cuenta", "debito", 1, None, None, Some("cuenta-1"), 1_000),
        None,
    )
    .await;
    let credito_sin_pool = tarjeta("c21-3", "c21-libro", "Crédito sin línea", "credito", 15, None, Some(10), None, 1_000);
    let (estado, valor) = env
        .pedir(Method::POST, "/tarjetas", "libroId=c21-libro", Some(credito_sin_pool), None)
        .await;
    let mensaje = mensaje_de(&valor).to_lowercase();
    assert!(
        mensaje.contains("check constraint"),
        "crédito sin pool lo rechaza el CHECK tipo↔pool de la DB: {mensaje} (estado {estado})"
    );
    let debito_con_pool = tarjeta("c21-4", "c21-libro", "Débito con línea", "debito", 1, Some("c21-pool"), None, None, 1_000);
    let (estado, valor) = env
        .pedir(Method::POST, "/tarjetas", "libroId=c21-libro", Some(debito_con_pool), None)
        .await;
    let mensaje = mensaje_de(&valor).to_lowercase();
    assert!(
        mensaje.contains("check constraint"),
        "débito con pool lo rechaza el CHECK tipo↔pool de la DB: {mensaje} (estado {estado})"
    );
    let por_libro = obtener_familia(&env, "tarjetas", "c21-libro", None).await;
    assert_eq!(por_libro.len(), 2, "las tarjetas rotas no se persisten");
}

#[tokio::test]
async fn condicion_22_crud_de_ingreso_recurrente_con_enteros_y_last_write_wins() {
    let env = entorno().await;
    let s = serie("c17-1", "c17-libro", "cuenta-1", 5000, "quincenal", 20_000, 1_000);
    guardar_familia(&env, "ingresos-recurrentes", "c17-libro", &s, None).await;
    let por_libro = obtener_familia(&env, "ingresos-recurrentes", "c17-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert!(iguales(&por_libro[0], &s), "la serie viaja sin transformación");
    let monto_roto = roto_campo(&serie("c17-2", "c17-libro", "cuenta-1", 5000, "mensual", 20_000, 1_000), "monto");
    let (estado, valor) = env
        .pedir(Method::POST, "/ingresos-recurrentes", "libroId=c17-libro", Some(monto_roto), None)
        .await;
    assert_eq!(estado, StatusCode::BAD_REQUEST);
    let mensaje = mensaje_de(&valor);
    assert!(mensaje.contains("entero"), "el monto de la serie rota se rechaza hablando de enteros: {mensaje}");
    assert!(mensaje.contains("monto"), "el rechazo nombra el campo monto: {mensaje}");
    guardar_familia(
        &env,
        "ingresos-recurrentes",
        "c17-libro",
        &serie("c17-1", "c17-libro", "cuenta-1", 6000, "quincenal", 20_000, 2_000),
        None,
    )
    .await;
    let tras = obtener_familia(&env, "ingresos-recurrentes", "c17-libro", None).await;
    assert_eq!(tras.len(), 1, "la serie actualizada sigue siendo una sola");
    assert_eq!(tras[0]["monto"].as_i64(), Some(6000), "gana el write más nuevo");
    eliminar_familia(&env, "ingresos-recurrentes", "c17-1", None).await;
    assert_eq!(obtener_familia(&env, "ingresos-recurrentes", "c17-libro", None).await.len(), 0);
}

#[tokio::test]
async fn condicion_23_crud_de_categoria_con_last_write_wins() {
    let env = entorno().await;
    guardar_familia(&env, "categorias", "c18-libro", &categoria("c18-1", "c18-libro", "Comestible", 1_000), None).await;
    guardar_familia(&env, "categorias", "c18-libro", &categoria("c18-1", "c18-libro", "Alimentos", 2_000), None).await;
    let por_libro = obtener_familia(&env, "categorias", "c18-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert_eq!(por_libro[0]["nombre"].as_str(), Some("Alimentos"), "gana el write más nuevo");
    assert_eq!(por_libro[0]["actualizadoEn"].as_i64(), Some(2_000));
    guardar_familia(&env, "categorias", "c18-libro", &categoria("c18-1", "c18-libro", "Comestible", 1_500), None).await;
    let tras = obtener_familia(&env, "categorias", "c18-libro", None).await;
    assert_eq!(tras[0]["nombre"].as_str(), Some("Alimentos"), "el write más viejo no sobrescribe al más nuevo");
    eliminar_familia(&env, "categorias", "c18-1", None).await;
    assert_eq!(obtener_familia(&env, "categorias", "c18-libro", None).await.len(), 0);
}

#[tokio::test]
async fn condicion_24_crud_de_subcategoria_con_last_write_wins() {
    let env = entorno().await;
    guardar_familia(&env, "categorias", "c19-libro", &categoria("c19-2", "c19-libro", "Comestible", 1_000), None).await;
    guardar_familia(&env, "subcategorias", "c19-libro", &subcategoria("c19-1", "c19-libro", "c19-2", "Café", 1_000), None).await;
    guardar_familia(&env, "subcategorias", "c19-libro", &subcategoria("c19-1", "c19-libro", "c19-2", "Desayuno", 2_000), None).await;
    let por_libro = obtener_familia(&env, "subcategorias", "c19-libro", None).await;
    assert_eq!(por_libro.len(), 1);
    assert_eq!(por_libro[0]["nombre"].as_str(), Some("Desayuno"), "gana el write más nuevo");
    guardar_familia(&env, "subcategorias", "c19-libro", &subcategoria("c19-1", "c19-libro", "c19-2", "Café", 1_500), None).await;
    let tras = obtener_familia(&env, "subcategorias", "c19-libro", None).await;
    assert_eq!(tras[0]["nombre"].as_str(), Some("Desayuno"), "el write más viejo no sobrescribe al más nuevo");
    eliminar_familia(&env, "subcategorias", "c19-1", None).await;
    assert_eq!(obtener_familia(&env, "subcategorias", "c19-libro", None).await.len(), 0);
}

#[tokio::test]
async fn condicion_25_user_id_acota_los_datos_dos_usuarios_no_se_ven_entre_si_y_null_ve_todo() {
    let env = entorno().await;
    guardar(&env, &registro("c20-acotado-a", "c20-libro", "CRC", 100, 1_000), Some("usuario-a")).await;
    guardar(&env, &registro("c20-acotado-b", "c20-libro", "CRC", 200, 1_000), Some("usuario-b")).await;
    let por_libro_b = todos(&env, "c20-libro", Some("usuario-b")).await;
    assert_eq!(por_libro_b.len(), 1, "usuario-b solo ve su propio registro");
    assert_eq!(por_libro_b[0]["id"].as_str(), Some("c20-acotado-b"));
    let por_libro_todo = todos(&env, "c20-libro", None).await;
    assert_eq!(por_libro_todo.len(), 2, "sin usuario (null) se ven los dos registros del libro");
}