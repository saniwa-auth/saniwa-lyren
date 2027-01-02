use std::net::SocketAddr;
use std::time::Duration;

use bytes::Bytes;
use saniwa_server::http::{Limits, serve};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use tokio::time::{sleep, timeout};

const JWKS: &str = r#"{"keys":[]}"#;
const DEADLINE: Duration = Duration::from_secs(30);
// No socket buffer holds this response, so the server cannot finish writing it unread.
const LARGE_RESPONSE: usize = 64 * 1024 * 1024;
const HEALTH: &str = "GET /healthz HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\r\n";
const HALF_REQUEST: &str = "GET /healthz HTTP/1.1\r\nHost: test\r\n";

struct Server {
    address: SocketAddr,
    stop: oneshot::Sender<()>,
    task: JoinHandle<()>,
}

impl Server {
    async fn start(limits: Limits) -> Self {
        Self::start_with(limits, Bytes::from_static(JWKS.as_bytes())).await
    }

    async fn start_with(limits: Limits, jwks: Bytes) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let (stop, stopped) = oneshot::channel::<()>();
        let task = tokio::spawn(serve(listener, jwks, limits, async move {
            let _ = stopped.await;
        }));
        Self { address, stop, task }
    }

    async fn send(&self, request: &str) -> TcpStream {
        let mut stream = TcpStream::connect(self.address).await.unwrap();
        stream.write_all(request.as_bytes()).await.unwrap();
        stream
    }

    async fn exchange(&self, request: &str) -> String {
        read_until_close(&mut self.send(request).await).await
    }
}

async fn read_until_close(stream: &mut TcpStream) -> String {
    let mut received = Vec::new();
    let _ = timeout(DEADLINE, stream.read_to_end(&mut received))
        .await
        .expect("the server did not close the connection");
    String::from_utf8(received).unwrap().to_ascii_lowercase()
}

async fn exchange_on(stream: &mut TcpStream) -> String {
    stream.write_all(b"GET /healthz HTTP/1.1\r\nHost: test\r\n\r\n").await.unwrap();
    let mut received = Vec::new();
    while !received.ends_with(b"\r\n\r\nok") {
        let read = timeout(DEADLINE, stream.read_buf(&mut received)).await.unwrap().unwrap();
        assert_ne!(read, 0, "the server closed the connection without a response");
    }
    String::from_utf8(received).unwrap().to_ascii_lowercase()
}

fn assert_response(response: &str, status: &str, headers: &[&str], body: &str) {
    assert!(response.starts_with(&format!("http/1.1 {status}")), "{response}");
    let (head, received) = response.split_once("\r\n\r\n").unwrap();
    let lines: Vec<&str> = head.lines().collect();
    for header in headers
        .iter()
        .chain(&["x-content-type-options: nosniff", "referrer-policy: no-referrer"])
    {
        assert!(lines.contains(header), "{header} is missing in {response}");
    }
    assert_eq!(received, body, "{response}");
}

fn get(path: &str) -> String {
    format!("GET {path} HTTP/1.1\r\nHost: test\r\nConnection: close\r\n\r\n")
}

#[tokio::test]
async fn publishes_the_keys_and_the_health() {
    let server = Server::start(Limits::default()).await;
    assert_response(
        &server.exchange(&get("/jwks")).await,
        "200",
        &["content-type: application/json", "cache-control: public, max-age=300"],
        JWKS,
    );
    assert_response(
        &server.exchange(HEALTH).await,
        "200",
        &["content-type: text/plain; charset=utf-8", "cache-control: no-store"],
        "ok",
    );
}

#[tokio::test]
async fn refuses_other_paths_and_methods() {
    let server = Server::start(Limits::default()).await;
    assert_response(&server.exchange(&get("/token")).await, "404", &[], "");
    let post = "POST /jwks HTTP/1.1\r\nHost: test\r\nContent-Length: 0\r\n\
                Connection: close\r\n\r\n";
    assert_response(&server.exchange(post).await, "405", &["allow: get"], "");
}

#[tokio::test]
async fn refuses_a_body_without_reading_it() {
    let server = Server::start(Limits::default()).await;
    for framing in ["Content-Length: 5", "Transfer-Encoding: chunked"] {
        let request = format!("POST /jwks HTTP/1.1\r\nHost: test\r\n{framing}\r\n\r\n");
        assert_response(&server.exchange(&request).await, "413", &["connection: close"], "");
    }
}

#[tokio::test]
async fn closes_a_connection_whose_header_stops() {
    let limits = Limits { header_read_timeout: Duration::from_secs(5), ..Limits::default() };
    let server = Server::start(limits).await;
    let response = server.exchange("GET /healthz HTTP/1.1\r\nHost: te").await;
    assert!(!response.starts_with("http/1.1 200"), "{response}");
}

#[tokio::test]
async fn closes_a_connection_that_stays_idle_after_a_request() {
    let limits = Limits { header_read_timeout: Duration::from_secs(5), ..Limits::default() };
    let server = Server::start(limits).await;
    let response = server.exchange("GET /healthz HTTP/1.1\r\nHost: test\r\n\r\n").await;
    assert!(response.starts_with("http/1.1 200"), "{response}");
}

#[tokio::test]
async fn refuses_a_header_over_the_limit() {
    let limits = Limits { max_header_bytes: 1024, ..Limits::default() };
    let server = Server::start(limits).await;
    let long = "a".repeat(2048);
    let request = format!("GET /healthz HTTP/1.1\r\nHost: test\r\nX-Long: {long}\r\n\r\n");
    let response = server.exchange(&request).await;
    assert!(response.starts_with("http/1.1 431"), "{response}");
}

#[tokio::test]
async fn answers_the_next_request_after_the_lifetime_and_then_closes() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        connection_lifetime: Duration::from_secs(5),
        shutdown_timeout: Duration::from_secs(300),
        ..Limits::default()
    };
    let server = Server::start(limits).await;
    let mut stream = server.send("").await;
    assert!(!exchange_on(&mut stream).await.contains("connection: close"));

    sleep(Duration::from_secs(6)).await;
    assert!(exchange_on(&mut stream).await.contains("connection: close"));
    assert_eq!(read_until_close(&mut stream).await, "");
}

#[tokio::test]
async fn loses_no_request_of_a_client_that_keeps_using_connections() {
    let limits = Limits {
        connection_lifetime: Duration::from_millis(200),
        ..Limits::default()
    };
    let server = Server::start(limits).await;
    let mut stream = server.send("").await;
    let mut replaced = 0;
    while replaced < 3 {
        if exchange_on(&mut stream).await.contains("connection: close") {
            stream = server.send("").await;
            replaced += 1;
        }
    }
}

#[tokio::test]
async fn closes_an_idle_connection_after_the_lifetime() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        connection_lifetime: Duration::from_secs(1),
        shutdown_timeout: Duration::from_secs(1),
        ..Limits::default()
    };
    let server = Server::start(limits).await;
    let mut stream = server.send("").await;
    assert_eq!(read_until_close(&mut stream).await, "");
}

#[tokio::test]
async fn completes_a_response_that_is_under_way_at_the_time_limit() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        connection_lifetime: Duration::from_secs(1),
        shutdown_timeout: Duration::from_secs(8),
        ..Limits::default()
    };
    let body = Bytes::from(vec![b' '; LARGE_RESPONSE]);
    let server = Server::start_with(limits, body).await;
    let mut stream = server.send(&get("/jwks")).await;
    sleep(Duration::from_secs(10)).await;
    let response = read_until_close(&mut stream).await;
    let (_, received) = response.split_once("\r\n\r\n").unwrap();
    assert_eq!(received.len(), LARGE_RESPONSE);
}

#[tokio::test]
async fn closes_a_connection_that_leaves_a_response_unread() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        max_connections: 1,
        connection_lifetime: Duration::from_secs(1),
        shutdown_timeout: Duration::from_secs(1),
        ..Limits::default()
    };
    let body = Bytes::from(vec![b' '; LARGE_RESPONSE]);
    let server = Server::start_with(limits, body).await;
    let unread = server.send(&get("/jwks")).await;
    assert_response(&server.exchange(HEALTH).await, "200", &[], "ok");
    drop(unread);
}

#[tokio::test]
async fn accepts_the_next_connection_when_another_one_closes() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        max_connections: 1,
        connection_lifetime: Duration::from_secs(300),
        ..Limits::default()
    };
    let server = Server::start(limits).await;
    let first = server.send(HALF_REQUEST).await;
    let mut second = server.send(HEALTH).await;
    let mut byte = [0];
    assert!(timeout(Duration::from_millis(500), second.peek(&mut byte)).await.is_err());

    drop(first);
    assert_response(&read_until_close(&mut second).await, "200", &[], "ok");
}

#[tokio::test]
async fn waits_for_an_open_request_when_it_stops() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        shutdown_timeout: Duration::from_secs(300),
        ..Limits::default()
    };
    let mut server = Server::start(limits).await;
    let mut open = server.send(HALF_REQUEST).await;
    server.exchange(HEALTH).await;
    server.stop.send(()).unwrap();
    assert!(timeout(Duration::from_millis(500), &mut server.task).await.is_err());

    open.write_all(b"\r\n").await.unwrap();
    assert_response(&read_until_close(&mut open).await, "200", &[], "ok");
    timeout(DEADLINE, server.task).await.unwrap().unwrap();
}

#[tokio::test]
async fn cuts_a_connection_that_outlasts_the_shutdown_limit() {
    let limits = Limits {
        header_read_timeout: Duration::from_secs(300),
        shutdown_timeout: Duration::from_millis(500),
        ..Limits::default()
    };
    let server = Server::start(limits).await;
    let mut open = server.send(HALF_REQUEST).await;
    server.exchange(HEALTH).await;
    server.stop.send(()).unwrap();
    timeout(DEADLINE, server.task).await.unwrap().unwrap();
    assert_eq!(read_until_close(&mut open).await, "");
}
