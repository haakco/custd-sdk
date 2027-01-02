//! The app's server: a JSON API for the web app, checked by Custd sign-in and stored in PostgreSQL.
//!
//! ```text
//! server             serve the API
//! server --migrate   bring the database up to date, then exit
//! server --digest    count tasks and email the totals, then exit
//! ```

mod api;
mod custd;
mod digest;
mod requests;
mod store;
mod visitor;

use std::{env, error::Error, time::Duration};

use custd_sdk::CustdClient;
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
    time::sleep,
};

use store::Store;

/// How long requests in hand may take to finish once the server is told to stop.
const DRAIN: Duration = Duration::from_secs(10);

type Outcome = Result<(), Box<dyn Error + Send + Sync>>;

#[tokio::main]
async fn main() -> Outcome {
    match env::args().nth(1).as_deref() {
        Some("--migrate") => migrate().await,
        Some("--digest") => run_digest().await,
        _ => serve().await,
    }
}

fn setting(name: &str) -> Option<String> {
    env::var(name).ok().filter(|value| !value.is_empty())
}

/// Uses PostgreSQL when DATABASE_URL is set, and memory for a first look without a database.
async fn open_store() -> Result<Store, sqlx::Error> {
    match setting("DATABASE_URL") {
        Some(url) => Ok(Store::Postgres(store::connect(&url).await?)),
        None => Ok(Store::memory()),
    }
}

/// Applies the files in migrations/ that this database has not had yet. A second release waits for the first.
async fn migrate() -> Outcome {
    let url = setting("DATABASE_URL").ok_or("DATABASE_URL is not set")?;
    sqlx::migrate!().run(&store::connect(&url).await?).await?;
    Ok(())
}

async fn run_digest() -> Outcome {
    let store = open_store().await?;
    let email = match setting("DIGEST_RECIPIENT_EMAIL") {
        Some(recipient) => Some((CustdClient::from_environment()?, recipient)),
        None => None,
    };
    let report = digest::run(&store, email).await?;
    println!("{}", serde_json::to_string(&report)?);
    Ok(())
}

async fn serve() -> Outcome {
    let store = open_store().await?;
    let storage = store.name();
    let app = api::router(CustdClient::from_environment()?, store)?;
    let host = setting("HOST").unwrap_or_else(|| "0.0.0.0".to_owned());
    let port = setting("PORT").unwrap_or_else(|| "3000".to_owned());
    let listener = TcpListener::bind(format!("{host}:{port}")).await?;
    println!("listening on {host}:{port}, storage {storage}");

    let drain_expired = async {
        told_to_stop().await;
        sleep(DRAIN).await;
    };
    tokio::select! {
        served = axum::serve(listener, app).with_graceful_shutdown(told_to_stop()) => Ok(served?),
        () = drain_expired => {
            eprintln!("closing requests that did not finish");
            std::process::exit(0);
        }
    }
}

async fn told_to_stop() {
    let mut terminate = signal(SignalKind::terminate()).expect("SIGTERM can be handled");
    let mut interrupt = signal(SignalKind::interrupt()).expect("SIGINT can be handled");
    tokio::select! {
        _ = terminate.recv() => {}
        _ = interrupt.recv() => {}
    }
}
