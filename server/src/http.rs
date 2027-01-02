use std::convert::Infallible;
use std::future::Future;
use std::pin::pin;
use std::time::Duration;

use bytes::Bytes;
use http_body_util::Full;
use hyper::body::Incoming;
use hyper::header::{
    ALLOW, CACHE_CONTROL, CONNECTION, CONTENT_LENGTH, CONTENT_TYPE, HeaderName, HeaderValue,
    REFERRER_POLICY, TRANSFER_ENCODING, X_CONTENT_TYPE_OPTIONS,
};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Request, Response, StatusCode};
use hyper_util::rt::{TokioIo, TokioTimer};
use tokio::net::TcpListener;
use tokio::sync::watch;
use tokio::task::JoinSet;
use tokio::time::Instant;

use crate::domain::route::{
    ContentLengthField, RequestBody, RequestMethod, RequestPath, Route, TransferEncodingField,
};

const ACCEPT_RETRY_DELAY: Duration = Duration::from_millis(100);

#[derive(Clone, Copy)]
pub struct Limits {
    pub header_read_timeout: Duration,
    pub max_header_bytes: usize,
    pub max_connections: usize,
    pub connection_lifetime: Duration,
    pub shutdown_timeout: Duration,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            header_read_timeout: Duration::from_secs(10),
            max_header_bytes: 16 * 1024,
            max_connections: 512,
            connection_lifetime: Duration::from_secs(60),
            shutdown_timeout: Duration::from_secs(10),
        }
    }
}

pub async fn serve(
    listener: TcpListener,
    jwks: Bytes,
    limits: Limits,
    shutdown: impl Future<Output = ()>,
) {
    let mut builder = http1::Builder::new();
    builder
        .timer(TokioTimer::new())
        .header_read_timeout(limits.header_read_timeout)
        .max_header_size(limits.max_header_bytes);
    let (stop, stopped) = watch::channel(());
    let mut connections: JoinSet<()> = JoinSet::new();
    let mut shutdown = pin!(shutdown);

    loop {
        tokio::select! {
            () = &mut shutdown => break,
            Some(_) = connections.join_next() => {}
            accepted = listener.accept(), if connections.len() < limits.max_connections => match accepted {
                Ok((stream, _)) => {
                    let jwks = jwks.clone();
                    let last_reuse = Instant::now() + limits.connection_lifetime;
                    let service = service_fn(move |request: Request<Incoming>| {
                        let mut response = respond(&request, &jwks);
                        if Instant::now() >= last_reuse {
                            response
                                .headers_mut()
                                .insert(CONNECTION, HeaderValue::from_static("close"));
                        }
                        async move { Ok::<_, Infallible>(response) }
                    });
                    let connection = builder.serve_connection(TokioIo::new(stream), service);
                    let mut stopped = stopped.clone();
                    connections.spawn(async move {
                        let mut connection = pin!(connection);
                        // The header timeout does not run while a client leaves a response unread.
                        let end = last_reuse + limits.shutdown_timeout;
                        tokio::select! {
                            _ = connection.as_mut() => return,
                            () = tokio::time::sleep_until(end) => return,
                            _ = stopped.changed() => {}
                        }
                        connection.as_mut().graceful_shutdown();
                        let _ = tokio::time::timeout(limits.shutdown_timeout, connection).await;
                    });
                }
                Err(_) => tokio::time::sleep(ACCEPT_RETRY_DELAY).await,
            },
        }
    }

    drop(listener);
    drop(stop);
    let drained = async { while connections.join_next().await.is_some() {} };
    let _ = tokio::time::timeout(limits.shutdown_timeout, drained).await;
    connections.shutdown().await;
}

fn respond(request: &Request<Incoming>, jwks: &Bytes) -> Response<Full<Bytes>> {
    let headers = request.headers();
    let transfer_encoding = if headers.contains_key(TRANSFER_ENCODING) {
        TransferEncodingField::Present
    } else {
        TransferEncodingField::Absent
    };
    let content_lengths = headers
        .get_all(CONTENT_LENGTH)
        .iter()
        .map(|value| ContentLengthField::new(value.as_bytes()));
    let route = Route::of(
        RequestMethod::new(request.method().as_str()),
        RequestPath::new(request.uri().path()),
        RequestBody::from_framing(transfer_encoding, content_lengths),
    );
    match route {
        Route::Jwks => response(
            StatusCode::OK,
            jwks.clone(),
            &[(CONTENT_TYPE, "application/json"), (CACHE_CONTROL, "public, max-age=300")],
        ),
        Route::Health => response(
            StatusCode::OK,
            Bytes::from_static(b"ok"),
            &[(CONTENT_TYPE, "text/plain; charset=utf-8"), (CACHE_CONTROL, "no-store")],
        ),
        Route::NotFound => response(StatusCode::NOT_FOUND, Bytes::new(), &[]),
        Route::MethodNotAllowed => {
            response(StatusCode::METHOD_NOT_ALLOWED, Bytes::new(), &[(ALLOW, "GET")])
        }
        Route::ContentTooLarge => {
            response(StatusCode::PAYLOAD_TOO_LARGE, Bytes::new(), &[(CONNECTION, "close")])
        }
    }
}

fn response(
    status: StatusCode,
    body: Bytes,
    headers: &[(HeaderName, &'static str)],
) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::new(body));
    *response.status_mut() = status;
    let common = [(X_CONTENT_TYPE_OPTIONS, "nosniff"), (REFERRER_POLICY, "no-referrer")];
    for (name, value) in common.iter().chain(headers) {
        response.headers_mut().insert(name.clone(), HeaderValue::from_static(value));
    }
    response
}
