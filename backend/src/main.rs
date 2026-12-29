use std::sync::Arc;

use backend::almacenamiento::Almacenamiento;
use backend::construir_router;
use backend::registro::{validar_configuracion, resolver};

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
    let texto = match std::fs::read_to_string("backend.config.json") {
        Ok(texto) => texto,
        Err(_) => {
            eprintln!(
                "El backend necesita backend.config.json en su carpeta: selecciona el motor de \
                datos. Crea backend/backend.config.json con {{ \"adapter\": \"postgres\" }}."
            );
            std::process::exit(1);
        }
    };
    let entrada: serde_json::Value = match serde_json::from_str(&texto) {
        Ok(entrada) => entrada,
        Err(error) => {
            eprintln!("backend.config.json no es JSON válido: {error}");
            std::process::exit(1);
        }
    };
    let config = match validar_configuracion(entrada) {
        Ok(config) => config,
        Err(mensaje) => {
            eprintln!("{mensaje}");
            std::process::exit(1);
        }
    };
    let motor = config.adapter.clone();
    let almacenamiento: Arc<dyn Almacenamiento> = match resolver(config).await {
        Ok(almacenamiento) => almacenamiento,
        Err(mensaje) => {
            eprintln!("{mensaje}");
            std::process::exit(1);
        }
    };
    let puerto: u16 = std::env::var("BACKEND_PORT")
        .ok()
        .and_then(|valor| valor.parse().ok())
        .unwrap_or(3_002);
    let secreto_jwt: Option<String> = std::env::var("SUPABASE_JWT_SECRET").ok();
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", puerto))
        .await
        .unwrap_or_else(|error| {
            eprintln!("No se pudo abrir el puerto {puerto}: {error}");
            std::process::exit(1);
        });
    match &secreto_jwt {
        Some(_) => println!(
            "Backend escuchando en http://localhost:{puerto} (motor {motor} del contrato \
            OnlineAdapter, auth opcional por JWT de Supabase)."
        ),
        None => println!(
            "Backend escuchando en http://localhost:{puerto} (motor {motor} del contrato \
            OnlineAdapter, sin auth)."
        ),
    }
    axum::serve(listener, construir_router(almacenamiento, secreto_jwt).into_make_service())
        .with_graceful_shutdown(señal_de_cierre())
        .await
        .unwrap_or_else(|error| {
            eprintln!("El servidor terminó con error: {error}");
            std::process::exit(1);
        });
    println!("Backend detenido.");
}