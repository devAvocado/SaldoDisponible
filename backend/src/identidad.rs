use axum::http::HeaderMap;
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, errors::ErrorKind};
use serde_json::Value;

use crate::errores::ErrorPeticion;

const CABECERA_AUTORIZACION: &str = "authorization";
const PREFIJO_BEARER: &str = "bearer ";

const MENSAJE_FIRMA: &str = "El token de sesión no es válido. Vuelve a iniciar sesión.";
const MENSAJE_EXPIRADO: &str = "Tu sesión expiró. Vuelve a iniciar sesión.";
const MENSAJE_SIN_SUB: &str = "El token de sesión no contiene la identidad del usuario.";
const MENSAJE_SIN_SECRETO: &str = "El backend no tiene configurado el secreto de sesiones (SUPABASE_JWT_SECRET en su .env): no se puede verificar el token. Para operar sin autenticación, omite el header Authorization.";

pub fn resolver_usuario(headers: &HeaderMap, secreto: Option<&str>) -> Result<Option<String>, ErrorPeticion> {
    let valor = match headers.get(CABECERA_AUTORIZACION) {
        None => return Ok(None),
        Some(valor) => match valor.to_str() {
            Ok(texto) => texto,
            Err(_) => return Err(ErrorPeticion::nueva(401, MENSAJE_FIRMA)),
        },
    };
    let texto = valor.trim();
    if !texto.to_ascii_lowercase().starts_with(PREFIJO_BEARER) {
        return Err(ErrorPeticion::nueva(401, MENSAJE_FIRMA));
    }
    let token = texto[PREFIJO_BEARER.len()..].trim();
    if token.is_empty() {
        return Err(ErrorPeticion::nueva(401, MENSAJE_FIRMA));
    }
    let secreto = match secreto {
        None => return Err(ErrorPeticion::nueva(401, MENSAJE_SIN_SECRETO)),
        Some(secreto) => secreto,
    };
    let clave = match DecodingKey::from_secret(secreto.as_bytes()) {
        Ok(clave) => clave,
        Err(_) => return Err(ErrorPeticion::nueva(401, MENSAJE_FIRMA)),
    };
    let mut validacion = Validation::new(Algorithm::HS256);
    validacion.validate_aud = false;
    let datos = match decode::<Value>(token, &clave, &validacion) {
        Ok(datos) => datos,
        Err(error) => {
            let mensaje = match error.kind() {
                ErrorKind::ExpiredSignature => MENSAJE_EXPIRADO,
                _ => MENSAJE_FIRMA,
            };
            return Err(ErrorPeticion::nueva(401, mensaje));
        }
    };
    match datos.claims.get("sub").and_then(Value::as_str) {
        Some(sub) if !sub.is_empty() => Ok(Some(sub.to_owned())),
        _ => Err(ErrorPeticion::nueva(401, MENSAJE_SIN_SUB)),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use jsonwebtoken::{EncodingKey, Header, encode, get_current_timestamp};
    use serde_json::json;

    const SECRETO: &str = "secreto-de-pruebas-identidad";

    fn cabecera() -> Header {
        Header::new(Algorithm::HS256)
    }

    fn firmar(claims: Value) -> String {
        encode(&cabecera(), &claims, &EncodingKey::from_secret(SECRETO.as_bytes()).expect("el secreto de pruebas es válido"))
            .expect("la firma de la prueba no falla")
    }

    fn firmar_valido(sub: &str) -> String {
        firmar(json!({ "sub": sub, "exp": get_current_timestamp() + 3_600 }))
    }

    fn headers_con(token: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert(CABECERA_AUTORIZACION, format!("Bearer {token}").parse().expect("el header de pruebas es válido"));
        headers
    }

    #[test]
    fn sin_header_resuelve_anonimo() {
        let resultado = resolver_usuario(&HeaderMap::new(), Some(SECRETO));
        assert!(resultado.expect("sin header nunca falla").is_none(), "sin header el usuario es anónimo");
    }

    #[test]
    fn jwt_valido_con_sub_resuelve_su_usuario() {
        let resultado = resolver_usuario(&headers_con(&firmar_valido("usuario-1")), Some(SECRETO));
        assert_eq!(resultado.expect("el token válido se acepta").as_deref(), Some("usuario-1"));
    }

    #[test]
    fn jwt_con_claims_de_supabase_valida() {
        let claims = json!({
            "sub": "usuario-supabase",
            "aud": "authenticated",
            "iss": "https://proj.supabase.co",
            "role": "authenticated",
            "exp": get_current_timestamp() + 3_600,
        });
        let resultado = resolver_usuario(&headers_con(&firmar(claims)), Some(SECRETO));
        assert_eq!(resultado.expect("los claims extra de Supabase no rompen la validación").as_deref(), Some("usuario-supabase"));
    }

    #[test]
    fn firma_invalida_falla_con_mensaje_de_apoyo() {
        let otro_secreto = "otro-secreto-cualquiera";
        let token = encode(
            &cabecera(),
            &json!({ "sub": "usuario-1", "exp": get_current_timestamp() + 3_600 }),
            &EncodingKey::from_secret(otro_secreto.as_bytes()).expect("el secreto es válido"),
        )
        .expect("la firma con otro secreto no falla");
        let error = resolver_usuario(&headers_con(&token), Some(SECRETO)).expect_err("la firma ajena se rechaza");
        assert_eq!(error.codigo, 401);
        assert!(error.mensaje.contains("no es válido"), "mensaje de apoyo: {}", error.mensaje);
    }

    #[test]
    fn token_expirado_falla_con_mensaje_de_expiracion() {
        let claims = json!({ "sub": "usuario-1", "exp": get_current_timestamp() - 3_600 });
        let error = resolver_usuario(&headers_con(&firmar(claims)), Some(SECRETO)).expect_err("el expirado se rechaza");
        assert_eq!(error.codigo, 401);
        assert!(error.mensaje.contains("expiró"), "mensaje de expiración: {}", error.mensaje);
    }

    #[test]
    fn token_malformado_falla() {
        let error = resolver_usuario(&headers_con("no-es-un-jwt"), Some(SECRETO)).expect_err("el malformado se rechaza");
        assert_eq!(error.codigo, 401);
        assert!(error.mensaje.contains("no es válido"), "mensaje de apoyo: {}", error.mensaje);
    }

    #[test]
    fn token_sin_sub_falla_con_mensaje_de_identidad() {
        let claims = json!({ "exp": get_current_timestamp() + 3_600 });
        let error = resolver_usuario(&headers_con(&firmar(claims)), Some(SECRETO)).expect_err("sin sub se rechaza");
        assert_eq!(error.codigo, 401);
        assert!(error.mensaje.contains("identidad"), "mensaje de identidad: {}", error.mensaje);
    }

    #[test]
    fn sin_secreto_configurado_con_token_falla_hablando_del_env() {
        let error = resolver_usuario(&headers_con(&firmar_valido("usuario-1")), None).expect_err("sin secreto el token se rechaza");
        assert_eq!(error.codigo, 401);
        assert!(error.mensaje.contains("SUPABASE_JWT_SECRET"), "el mensaje señala el secreto del .env: {}", error.mensaje);
    }

    #[test]
    fn header_sin_prefijo_bearer_falla() {
        let mut headers = HeaderMap::new();
        headers.insert(CABECERA_AUTORIZACION, "Basic abc123".parse().expect("el header de pruebas es válido"));
        let error = resolver_usuario(&headers, Some(SECRETO)).expect_err("el esquema ajeno se rechaza");
        assert_eq!(error.codigo, 401);
    }

    #[test]
    fn bearer_vacio_falla() {
        let mut headers = HeaderMap::new();
        headers.insert(CABECERA_AUTORIZACION, "Bearer ".parse().expect("el header de pruebas es válido"));
        let error = resolver_usuario(&headers, Some(SECRETO)).expect_err("el bearer vacío se rechaza");
        assert_eq!(error.codigo, 401);
    }
}
