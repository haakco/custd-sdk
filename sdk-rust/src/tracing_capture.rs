//! Sends an application's slow and failed requests, with their queries, to Custd, where they show under **Logs and
//! traces > Problems**. It is the `tracing-capture` feature, and it does nothing until `CUSTD_TRACE_KEY` is set.
//!
//! ```
//! use std::time::Duration;
//! use custd_sdk::tracing_capture::{TraceConfig, Tracer, time_query};
//!
//! # async fn example() {
//! // One for the whole process. Its clones share the limits and the sending thread.
//! let tracer = Tracer::new(&TraceConfig::from_env("orders-api").with_release("orders@1.4.0"));
//!
//! // Requests: `TraceLayer`, or `Tracer::trace_request` for a framework without tower. Jobs:
//! let sent: Result<u64, std::io::Error> = tracer
//!     .trace_job("SendInvoice", async {
//!         let sql = "update invoices set sent = true where id = $1";
//!         time_query("postgresql", sql, async { Ok(1) }).await
//!     })
//!     .await;
//!
//! // Only a program that is about to end needs this.
//! tracer.flush(Duration::from_secs(2));
//! # }
//! ```
//!
//! Custd gets the route template, the method, the status, how long it took, and each query with its values replaced by
//! `?`. It never gets addresses, query values, headers, bodies, users or error messages. A trace belongs to the tokio
//! task that runs the request, so requests never mix; a task that the application spawns itself is not a part of it.

mod config;
mod delivery;
mod layer;
mod otlp;
mod recorder;
mod sql_text;
#[cfg(test)]
mod tests;
mod trace;

use std::any::type_name;
use std::fmt;
use std::future::Future;
use std::sync::{Arc, Mutex, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

pub use config::{
    ENV_CUSTD_TRACE_KEY, ENV_CUSTD_TRACE_SAMPLE, ENV_CUSTD_TRACE_SLOW_MS, TraceConfig,
};
pub use layer::{TraceLayer, TraceService};
pub use trace::TraceIds;

use delivery::Outbox;
use recorder::{Ending, Recorder, Sources, Work, is_health_path};
use trace::Trace;

tokio::task_local! {
    static CURRENT: CurrentTrace;
}

/// The trace of the running task. It is empty once the request has ended.
#[derive(Clone)]
struct CurrentTrace {
    recorder: Arc<Recorder>,
    trace: Arc<Mutex<Option<Trace>>>,
}

impl CurrentTrace {
    fn take(&self) -> Option<Trace> {
        self.trace
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take()
    }

    fn with<T>(&self, step: impl FnOnce(&Recorder, &mut Trace) -> T) -> Option<T> {
        let mut trace = self.trace.lock().unwrap_or_else(PoisonError::into_inner);
        trace.as_mut().map(|trace| step(&self.recorder, trace))
    }
}

fn with_current<T>(step: impl FnOnce(&Recorder, &mut Trace) -> T) -> Option<T> {
    CURRENT
        .try_with(|current| current.with(step))
        .ok()
        .flatten()
}

/// Adds a query that just ended to the request or job that this task runs. Outside one it does nothing.
///
/// `system` is OpenTelemetry's `db.system.name`: `postgresql`, `mysql`, `mariadb`, `sqlite` or `microsoft.sql_server`.
/// The text of a query to any other system is not sent. `sql` is the query as the database got it; its values are
/// taken out before anything is sent.
pub fn record_query(system: &str, sql: &str, duration: Duration) {
    let duration_ns = u64::try_from(duration.as_nanos()).unwrap_or(u64::MAX);
    with_current(|recorder, trace| recorder.record_query(trace, system, sql, duration_ns));
}

/// Runs a query and records it with [`record_query`]. It fits sqlx and every other async database library:
///
/// ```ignore
/// let order = time_query("postgresql", SQL, sqlx::query(SQL).bind(id).fetch_one(&pool)).await?;
/// ```
pub async fn time_query<T>(system: &str, sql: &str, query: impl Future<Output = T>) -> T {
    let start = Instant::now();
    let result = query.await;
    record_query(system, sql, start.elapsed());
    result
}

/// Call this where the application reports an error, inside the request or job. The trace is then sent, also when the
/// request ends well, and the ids link the captured error to it. `None` outside a trace, and when the trace will not be
/// sent because this minute's limit is reached.
///
/// `error_type` is the name of the type, such as `PaymentError`, and never a message.
pub fn report_error(error_type: &'static str) -> Option<TraceIds> {
    with_current(|recorder, trace| recorder.report_error(trace, error_type)).flatten()
}

/// What [`Tracer::trace_request`] needs to know when a request comes in.
#[derive(Debug, Clone)]
pub struct IncomingRequest<'a> {
    pub method: &'a str,
    /// Only used to leave out health checks and metrics. It is never sent.
    pub path: &'a str,
    /// The template of the route, such as `/orders/{order}`, and never the address. `None` when no route matched.
    pub route: Option<String>,
    /// The caller's W3C `traceparent` header, whose trace then goes on.
    pub traceparent: Option<&'a str>,
}

/// Collects one trace for each request or job, and sends a sample of them and every one that failed, reported an error
/// or was slow. It sends from a thread of its own, tries once, and never fails or delays the application.
#[derive(Clone)]
pub struct Tracer(Option<Arc<Active>>);

struct Active {
    recorder: Arc<Recorder>,
    outbox: Outbox,
}

impl Tracer {
    /// It is off, and costs nothing, without a key. It is off too, and says so once on standard error, when the key is
    /// not valid or the server is not one that may get it.
    pub fn new(config: &TraceConfig) -> Self {
        if let Some(warning) = config.warning() {
            eprintln!("{warning}");
        }
        Self(Active::new(config).map(Arc::new))
    }

    /// Whether traces are recorded, for an application that wants to say so when it starts.
    pub fn is_on(&self) -> bool {
        self.0.is_some()
    }

    /// Traces `work`, which handles `request`. `status` reads the HTTP status from its result.
    ///
    /// Use it in a middleware of a framework without tower; [`TraceLayer`] does the same for one that has it. Inside
    /// another trace, `work` is a part of that one.
    pub async fn trace_request<T>(
        &self,
        request: IncomingRequest<'_>,
        work: impl Future<Output = T>,
        status: impl FnOnce(&T) -> u16,
    ) -> T {
        match self.start_request(|| request) {
            Some(running) => {
                running
                    .run(work, |result| Ending::Answered(status(result)))
                    .await
            }
            None => work.await,
        }
    }

    /// Traces `work`, which runs a job or a command. An `Err` is a failed job, named after the type of the error.
    ///
    /// `name` is the job's type, and never text that can hold a value. Inside a request or another job, `work` is a part
    /// of that one.
    pub async fn trace_job<T, E>(
        &self,
        name: &str,
        work: impl Future<Output = Result<T, E>>,
    ) -> Result<T, E> {
        let name = name.to_owned();
        match self.start(Work::Job { name }, None) {
            Some(running) => {
                running
                    .run(work, |result| match result {
                        Ok(_) => Ending::Done,
                        Err(_) => Ending::Failed(type_name::<E>()),
                    })
                    .await
            }
            None => work.await,
        }
    }

    /// Waits until every trace is sent or dropped, and says whether that was within `timeout`. A program that keeps
    /// running never needs it. It blocks the thread.
    pub fn flush(&self, timeout: Duration) -> bool {
        self.0
            .as_ref()
            .is_none_or(|active| active.outbox.flush(timeout))
    }

    /// Asks for the request only when tracing is on.
    fn start_request<'a>(
        &self,
        request: impl FnOnce() -> IncomingRequest<'a>,
    ) -> Option<RunningTrace> {
        self.0.as_ref()?;
        let request = request();
        if is_health_path(request.path) {
            return None;
        }
        let work = Work::Request {
            method: request.method.to_owned(),
            route: request.route,
        };
        self.start(work, request.traceparent)
    }

    fn start(&self, work: Work, traceparent: Option<&str>) -> Option<RunningTrace> {
        let active = self.0.as_ref()?;
        if CURRENT.try_with(|_| ()).is_ok() {
            return None;
        }
        let trace = active.recorder.start(traceparent)?;
        Some(RunningTrace {
            active: active.clone(),
            current: CurrentTrace {
                recorder: active.recorder.clone(),
                trace: Arc::new(Mutex::new(Some(trace))),
            },
            work: Some(work),
        })
    }
}

impl fmt::Debug for Tracer {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Tracer")
            .field("is_on", &self.is_on())
            .finish()
    }
}

impl Active {
    fn new(config: &TraceConfig) -> Option<Self> {
        let recorder = Arc::new(Recorder::new(config, Sources::system())?);
        let outbox = Outbox::open(recorder.clone())?;
        Some(Self { recorder, outbox })
    }
}

/// Ends its trace once: with the result of the work, or when the work panics or is dropped before its end.
struct RunningTrace {
    active: Arc<Active>,
    current: CurrentTrace,
    work: Option<Work>,
}

impl RunningTrace {
    /// Runs `step`, which only makes a future, as a part of this trace.
    fn enter<T>(&self, step: impl FnOnce() -> T) -> T {
        CURRENT.sync_scope(self.current.clone(), step)
    }

    async fn run<T>(
        mut self,
        work: impl Future<Output = T>,
        ending: impl FnOnce(&T) -> Ending,
    ) -> T {
        let result = CURRENT.scope(self.current.clone(), work).await;
        self.finish(ending(&result));
        result
    }

    fn finish(&mut self, ending: Ending) {
        let (Some(work), Some(trace)) = (self.work.take(), self.current.take()) else {
            return;
        };
        if let Some(finished) = self.active.recorder.finish(trace, work, ending) {
            self.active.outbox.put(finished);
        }
    }
}

impl Drop for RunningTrace {
    fn drop(&mut self) {
        self.finish(if thread::panicking() {
            Ending::Failed("panic")
        } else {
            Ending::Abandoned
        });
    }
}
