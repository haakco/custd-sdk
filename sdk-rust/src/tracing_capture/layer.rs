use std::any::type_name;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};

use tower_layer::Layer;
use tower_service::Service;
use ureq::http::{Extensions, Request, Response};

use super::recorder::Ending;
use super::{IncomingRequest, Tracer};

/// A tower layer that traces each request of an axum or other `http` service.
///
/// `route` gives the template of the route that matched, such as `/orders/{order}`, and never the address. In axum it
/// is the `MatchedPath`, which is there for a layer that `Router::layer` adds after the routes.
#[derive(Clone)]
pub struct TraceLayer<F> {
    tracer: Tracer,
    route: Arc<F>,
}

impl<F: Fn(&Extensions) -> Option<String>> TraceLayer<F> {
    pub fn new(tracer: Tracer, route: F) -> Self {
        Self {
            tracer,
            route: Arc::new(route),
        }
    }
}

impl<S, F> Layer<S> for TraceLayer<F> {
    type Service = TraceService<S, F>;

    fn layer(&self, inner: S) -> Self::Service {
        TraceService {
            inner,
            tracer: self.tracer.clone(),
            route: self.route.clone(),
        }
    }
}

/// The service that [`TraceLayer`] makes.
pub struct TraceService<S, F> {
    inner: S,
    tracer: Tracer,
    route: Arc<F>,
}

impl<S: Clone, F> Clone for TraceService<S, F> {
    fn clone(&self) -> Self {
        Self {
            inner: self.inner.clone(),
            tracer: self.tracer.clone(),
            route: self.route.clone(),
        }
    }
}

impl<S, F, Body, Answer> Service<Request<Body>> for TraceService<S, F>
where
    S: Service<Request<Body>, Response = Response<Answer>>,
    S::Error: 'static,
    S::Future: Send + 'static,
    Answer: 'static,
    F: Fn(&Extensions) -> Option<String>,
{
    type Response = S::Response;
    type Error = S::Error;
    type Future = Pin<Box<dyn Future<Output = Result<S::Response, S::Error>> + Send>>;

    fn poll_ready(&mut self, context: &mut Context<'_>) -> Poll<Result<(), S::Error>> {
        self.inner.poll_ready(context)
    }

    fn call(&mut self, request: Request<Body>) -> Self::Future {
        let traceparent = request.headers().get("traceparent");
        let running = self.tracer.start_request(|| IncomingRequest {
            method: request.method().as_str(),
            path: request.uri().path(),
            route: (self.route)(request.extensions()),
            traceparent: traceparent.and_then(|header| header.to_str().ok()),
        });
        let Some(running) = running else {
            return Box::pin(self.inner.call(request));
        };
        let answer = running.enter(|| self.inner.call(request));
        Box::pin(running.run(answer, |result| match result {
            Ok(response) => Ending::Answered(response.status().as_u16()),
            Err(_) => Ending::Failed(type_name::<S::Error>()),
        }))
    }
}
