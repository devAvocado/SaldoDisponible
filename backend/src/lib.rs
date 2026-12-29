pub mod adapters;
pub mod api;
pub mod almacenamiento;
pub mod errores;
pub mod identidad;
pub mod modelos;
pub mod registro;

use std::sync::Arc;

use almacenamiento::Almacenamiento;

pub fn construir_router(almacenamiento: Arc<dyn Almacenamiento>, secreto_jwt: Option<String>) -> axum::Router {
    api::router(almacenamiento, secreto_jwt)
}
