use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{json, Value};

#[derive(Debug)]
pub struct ErrorPeticion {
    pub codigo: u16,
    pub mensaje: String,
}

impl ErrorPeticion {
    pub fn nueva(codigo: u16, mensaje: impl Into<String>) -> Self {
        Self { codigo, mensaje: mensaje.into() }
    }
}

impl From<serde_json::Error> for ErrorPeticion {
    fn from(error: serde_json::Error) -> Self {
        Self::nueva(400, error.to_string())
    }
}

impl From<sqlx::Error> for ErrorPeticion {
    fn from(error: sqlx::Error) -> Self {
        Self::nueva(500, error.to_string())
    }
}

impl IntoResponse for ErrorPeticion {
    fn into_response(self) -> Response {
        let estado =
            StatusCode::from_u16(self.codigo).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        (estado, Json(json!({ "mensaje": self.mensaje }))).into_response()
    }
}

pub fn cuerpo_error(mensaje: impl std::fmt::Display) -> Value {
    json!({ "mensaje": mensaje.to_string() })
}