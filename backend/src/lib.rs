pub mod api;
pub mod almacenamiento;
pub mod errores;
pub mod esquema;
pub mod modelos;

pub fn construir_router(pool: sqlx::PgPool) -> axum::Router {
    api::router(pool)
}
