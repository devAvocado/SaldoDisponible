pub mod adapters;
pub mod api;
pub mod almacenamiento;
pub mod errores;
pub mod modelos;
pub mod registro;

use std::sync::Arc;

use almacenamiento::Almacenamiento;

pub fn construir_router(almacenamiento: Arc<dyn Almacenamiento>) -> axum::Router {
    api::router(almacenamiento)
}
