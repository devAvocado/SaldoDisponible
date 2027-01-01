use std::sync::Arc;

use axum::Json;
use axum::body::Bytes;
use axum::extract::{Request, State};
use axum::http::{
    HeaderMap, HeaderValue, Method, StatusCode, Uri,
    header::{ACCESS_CONTROL_ALLOW_HEADERS, ACCESS_CONTROL_ALLOW_METHODS, ACCESS_CONTROL_ALLOW_ORIGIN},
};
use axum::middleware::{Next, from_fn};
use axum::response::{IntoResponse, Response};
use axum::Router;
use percent_encoding::percent_decode;
use serde_json::{Value, json};

use crate::almacenamiento::Almacenamiento;
use crate::errores::ErrorPeticion;
use crate::identidad::resolver_usuario;
use crate::modelos::{Categoria, Cuenta, IngresoRecurrente, Pool, Registro, Subcategoria, Tarjeta};

#[derive(Clone)]
struct Estado {
    almacenamiento: Arc<dyn Almacenamiento>,
    secreto_jwt: Option<String>,
}

pub fn router(almacenamiento: Arc<dyn Almacenamiento>, secreto_jwt: Option<String>) -> Router {
    Router::new()
        .fallback(atender)
        .with_state(Estado { almacenamiento, secreto_jwt })
        .layer(from_fn(cors))
}

async fn cors(request: Request, next: Next) -> Response {
    let mut respuesta = next.run(request).await;
    let cabeceras = respuesta.headers_mut();
    cabeceras.insert(ACCESS_CONTROL_ALLOW_ORIGIN, HeaderValue::from_static("*"));
    cabeceras.insert(
        ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET, POST, PUT, DELETE, OPTIONS"),
    );
    cabeceras.insert(
        ACCESS_CONTROL_ALLOW_HEADERS,
        HeaderValue::from_static("Content-Type, Authorization"),
    );
    respuesta
}

async fn atender(
    State(estado): State<Estado>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Response, ErrorPeticion> {
    if method == Method::OPTIONS {
        return Ok(StatusCode::NO_CONTENT.into_response());
    }

    let Estado { almacenamiento, secreto_jwt } = estado;
    let usuario_id = resolver_usuario(&headers, secreto_jwt.as_deref())?;
    let usuario_ref = usuario_id.as_deref();

    let ruta = uri.path();

    let query = uri.query();

    if ruta == "/ultimo-cambio" {
        if method != Method::GET {
            return Err(ErrorPeticion::nueva(405, "\"/ultimo-cambio\" solo admite GET."));
        }
        let libro_id = pedir_libro_id(query)?;
        let ultimo = almacenamiento.ultimo_cambio_en(&libro_id, usuario_ref).await?;
        let valor = match ultimo {
            Some(cantidad) => json!(cantidad),
            None => Value::Null,
        };
        return Ok(Json(json!({ "ultimoCambioEn": valor })).into_response());
    }

    if ruta == "/registros" {
        let libro_id = pedir_libro_id(query)?;
        if method == Method::GET {
            match pedir_desde(query)? {
                None => {
                    let registros = almacenamiento.obtener_registros_por_libro(&libro_id, usuario_ref).await?;
                    return Ok(Json(registros).into_response());
                }
                Some(desde) => {
                    let registros = almacenamiento.pull_registros(&libro_id, desde, usuario_ref).await?;
                    return Ok(Json(registros).into_response());
                }
            }
        }
        if method == Method::POST {
            let cuerpo = cuerpo_json(&body)?;
            if !cuerpo.is_array() {
                return Err(ErrorPeticion::nueva(
                    400,
                    "\"/registros\" con POST necesita una lista de registros.",
                ));
            }
            let registros: Vec<Registro> = deserializar(cuerpo)?;
            let resultados = almacenamiento.push_registros(&registros, usuario_ref).await?;
            return Ok(Json(resultados).into_response());
        }
        return Err(ErrorPeticion::nueva(405, "\"/registros\" solo admite GET y POST."));
    }

    if let Some(segmento) = ruta.strip_prefix("/registros/") {
        let registro_id = pedir_segmento(segmento, "/registros/")?;
        if method == Method::DELETE {
            almacenamiento.eliminar_registro(&registro_id, usuario_ref).await?;
            return Ok(StatusCode::NO_CONTENT.into_response());
        }
        if method == Method::PUT {
            let cuerpo = cuerpo_json(&body)?;
            let registro: Registro = deserializar(exigir_objeto(cuerpo, ruta)?)?;
            almacenamiento.guardar_registro(&registro, usuario_ref).await?;
            return Ok(StatusCode::NO_CONTENT.into_response());
        }
        return Err(ErrorPeticion::nueva(
            405,
            "\"/registros/<id>\" solo admite PUT y DELETE.",
        ));
    }

    let secciones: Vec<&str> = ruta.split('/').filter(|seccion| !seccion.is_empty()).collect();
    let familia = match secciones.first().copied() {
        None => {
            return Err(ErrorPeticion::nueva(
                404,
                format!("La ruta \"{ruta}\" no existe en el relay."),
            ))
        }
        Some(f) if matches!(f, "cuentas" | "tarjetas" | "pools" | "ingresos-recurrentes" | "categorias" | "subcategorias") => f,
        Some(_) => {
            return Err(ErrorPeticion::nueva(
                404,
                format!("La ruta \"{ruta}\" no existe en el relay."),
            ))
        }
    };

    if secciones.len() == 1 {
        let libro_id = pedir_libro_id(query)?;
        if method == Method::GET {
            let entidad = obtener_familia(&*almacenamiento, familia, &libro_id, usuario_ref).await?;
            return Ok(Json(entidad).into_response());
        }
        if method == Method::POST {
            let cuerpo = cuerpo_json(&body)?;
            guardar_familia(&*almacenamiento, familia, deserializar(exigir_objeto(cuerpo, ruta)?)?, usuario_ref).await?;
            return Ok(StatusCode::NO_CONTENT.into_response());
        }
        return Err(ErrorPeticion::nueva(
            405,
            format!("\"{ruta}\" solo admite GET y POST."),
        ));
    }
    if secciones.len() == 2 && method == Method::DELETE {
        let prefijo = format!("/{familia}/");
        let id = pedir_segmento(&ruta[prefijo.len()..], &prefijo)?;
        eliminar_familia(&*almacenamiento, familia, &id, usuario_ref).await?;
        return Ok(StatusCode::NO_CONTENT.into_response());
    }
    Err(ErrorPeticion::nueva(
        405,
        format!("\"{ruta}\" no admite el método {}.", method.as_str()),
    ))
}

fn cuerpo_json(bytes: &[u8]) -> Result<Value, ErrorPeticion> {
    serde_json::from_slice(bytes)
        .map_err(|_| ErrorPeticion::nueva(400, "El cuerpo de la petición no es JSON válido."))
}

fn deserializar<T: serde::de::DeserializeOwned>(cuerpo: Value) -> Result<T, ErrorPeticion> {
    serde_json::from_value(cuerpo)
        .map_err(|error| ErrorPeticion::nueva(400, error.to_string()))
}

fn exigir_objeto(cuerpo: Value, ruta: &str) -> Result<Value, ErrorPeticion> {
    match cuerpo {
        Value::Object(objeto) => Ok(Value::Object(objeto)),
        _ => Err(ErrorPeticion::nueva(
            400,
            format!("El cuerpo de \"{ruta}\" debe ser un objeto JSON."),
        )),
    }
}

fn pares(query: Option<&str>) -> Vec<(String, String)> {
    match query {
        Some(texto) => form_urlencoded::parse(texto.as_bytes())
            .map(|(clave, valor)| (clave.into_owned(), valor.into_owned()))
            .collect(),
        None => Vec::new(),
    }
}

fn pedir_libro_id(query: Option<&str>) -> Result<String, ErrorPeticion> {
    let valor = pares(query)
        .into_iter()
        .find(|(clave, _)| clave == "libroId")
        .map(|(_, valor)| valor);
    match valor {
        None => Err(ErrorPeticion::nueva(
            400,
            "La petición necesita el parámetro \"libroId\".",
        )),
        Some(valor) if valor.trim().is_empty() => Err(ErrorPeticion::nueva(
            400,
            "La petición necesita el parámetro \"libroId\".",
        )),
        Some(valor) => Ok(valor),
    }
}

fn pedir_desde(query: Option<&str>) -> Result<Option<i64>, ErrorPeticion> {
    let valor = pares(query)
        .into_iter()
        .find(|(clave, _)| clave == "desde")
        .map(|(_, valor)| valor);
    match valor {
        None => Ok(None),
        Some(valor) if valor.trim().is_empty() => Err(ErrorPeticion::nueva(
            400,
            "El parámetro \"desde\" necesita un número.",
        )),
        Some(valor) => {
            let numero: f64 = valor.trim().parse().unwrap_or(f64::NAN);
            if !numero.is_finite() {
                return Err(ErrorPeticion::nueva(
                    400,
                    "El parámetro \"desde\" necesita un número válido.",
                ));
            }
            Ok(Some(numero as i64))
        }
    }
}

fn pedir_segmento(segmento: &str, prefijo: &str) -> Result<String, ErrorPeticion> {
    if segmento.is_empty() {
        return Err(ErrorPeticion::nueva(
            400,
            format!("La petición necesita el id en la ruta \"{prefijo}<id>\"."),
        ));
    }
    let texto = String::from_utf8(percent_decode(segmento.as_bytes()).collect())
        .map_err(|_| ErrorPeticion::nueva(400, "El id de la ruta no está correctamente codificado."))?;
    Ok(texto)
}

async fn obtener_familia(
    almacenamiento: &dyn Almacenamiento,
    familia: &str,
    libro_id: &str,
    usuario_id: Option<&str>,
) -> Result<Value, ErrorPeticion> {
    match familia {
        "cuentas" => a_value(almacenamiento.obtener_cuentas_por_libro(libro_id, usuario_id).await?),
        "tarjetas" => a_value(almacenamiento.obtener_tarjetas_por_libro(libro_id, usuario_id).await?),
        "pools" => a_value(almacenamiento.obtener_pools_por_libro(libro_id, usuario_id).await?),
        "ingresos-recurrentes" => a_value(almacenamiento.obtener_ingresos_recurrentes_por_libro(libro_id, usuario_id).await?),
        "categorias" => a_value(almacenamiento.obtener_categorias_por_libro(libro_id, usuario_id).await?),
        "subcategorias" => a_value(almacenamiento.obtener_subcategorias_por_libro(libro_id, usuario_id).await?),
        _ => unreachable!(),
    }
}

fn a_value<T: serde::Serialize>(valor: T) -> Result<Value, ErrorPeticion> {
    serde_json::to_value(valor).map_err(|error| ErrorPeticion::nueva(500, error.to_string()))
}

async fn guardar_familia(
    almacenamiento: &dyn Almacenamiento,
    familia: &str,
    cuerpo: Value,
    usuario_id: Option<&str>,
) -> Result<(), ErrorPeticion> {
    match familia {
        "cuentas" => {
            let entidad: Cuenta = deserializar(cuerpo)?;
            almacenamiento.guardar_cuenta(&entidad, usuario_id).await
        }
        "tarjetas" => {
            let entidad: Tarjeta = deserializar(cuerpo)?;
            almacenamiento.guardar_tarjeta(&entidad, usuario_id).await
        }
        "pools" => {
            let entidad: Pool = deserializar(cuerpo)?;
            almacenamiento.guardar_pool(&entidad, usuario_id).await
        }
        "ingresos-recurrentes" => {
            let entidad: IngresoRecurrente = deserializar(cuerpo)?;
            almacenamiento.guardar_ingreso_recurrente(&entidad, usuario_id).await
        }
        "categorias" => {
            let entidad: Categoria = deserializar(cuerpo)?;
            almacenamiento.guardar_categoria(&entidad, usuario_id).await
        }
        "subcategorias" => {
            let entidad: Subcategoria = deserializar(cuerpo)?;
            almacenamiento.guardar_subcategoria(&entidad, usuario_id).await
        }
        _ => unreachable!(),
    }
}

async fn eliminar_familia(
    almacenamiento: &dyn Almacenamiento,
    familia: &str,
    id: &str,
    usuario_id: Option<&str>,
) -> Result<(), ErrorPeticion> {
    match familia {
        "cuentas" => almacenamiento.eliminar_cuenta(id, usuario_id).await,
        "tarjetas" => almacenamiento.eliminar_tarjeta(id, usuario_id).await,
        "pools" => almacenamiento.eliminar_pool(id, usuario_id).await,
        "ingresos-recurrentes" => almacenamiento.eliminar_ingreso_recurrente(id, usuario_id).await,
        "categorias" => almacenamiento.eliminar_categoria(id, usuario_id).await,
        "subcategorias" => almacenamiento.eliminar_subcategoria(id, usuario_id).await,
        _ => unreachable!(),
    }
}
