use backend::construir_router;

#[cfg(unix)]
async fn señal_de_cierre() {
    let mut ctrl_c = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::interrupt())
        .expect("no se pudo suscribir a la señal de interrupción");
    let mut terminar = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        .expect("no se pudo suscribir a la señal de terminación");
    tokio::select! {
        _ = ctrl_c.recv() => {}
        _ = terminar.recv() => {}
    }
}

#[cfg(not(unix))]
async fn señal_de_cierre() {
    let _ = tokio::signal::ctrl_c().await;
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    let url = match std::env::var("POSTGRES_URL") {
        Ok(valor) => valor,
        Err(_) => {
            eprintln!(
                "El backend necesita POSTGRES_URL en su .env: es la DB de datos del camino \
online y no es opcional. Crea backend/.env con POSTGRES_URL=postgres://usuario:clave@host:puerto/db."
            );
            std::process::exit(1);
        }
    };
    let pool = sqlx::postgres::PgPoolOptions::new()
        .connect(&url)
        .await
        .unwrap_or_else(|error| {
            eprintln!("No se pudo conectar a la DB del backend (revisa POSTGRES_URL en el .env): {error}");
            std::process::exit(1);
        });
    backend::esquema::aplicar_esquema(&pool)
        .await
        .unwrap_or_else(|error| {
            eprintln!("No se pudo aplicar el esquema de la DB del backend: {error}");
            std::process::exit(1);
        });
    backend::esquema::registrar_version(&pool)
        .await
        .unwrap_or_else(|error| {
            eprintln!("No se pudo registrar la versión del esquema de la DB del backend: {error}");
            std::process::exit(1);
        });
    let puerto: u16 = std::env::var("BACKEND_PORT")
        .ok()
        .and_then(|valor| valor.parse().ok())
        .unwrap_or(3_002);
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", puerto))
        .await
        .unwrap_or_else(|error| {
            eprintln!("No se pudo abrir el puerto {puerto}: {error}");
            std::process::exit(1);
        });
    println!("Backend escuchando en http://localhost:{puerto} (adapter postgres del contrato OnlineAdapter, sin auth).");
    axum::serve(listener, construir_router(pool).into_make_service())
        .with_graceful_shutdown(señal_de_cierre())
        .await
        .unwrap_or_else(|error| {
            eprintln!("El servidor terminó con error: {error}");
            std::process::exit(1);
        });
    println!("Backend detenido.");
}
