from __future__ import annotations

import base64
import hashlib
import json
import pathlib
import socket
import struct
import sys
import threading
import time
import unittest
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd.admin_auth_projects import AppRealtimeGrant
from custd.app_realtime_subscriber import (
    CLOSE_EXPIRED,
    CLOSE_NORMAL,
    CLOSE_REFUSED,
    AppChannelChangeEvent,
    AppChannelPushEvents,
    AppChannelPushTarget,
    AppRealtimeErrorEvent,
    AppRealtimeSubscriber,
    WebSocketHandshakeError,
    _build_handshake_request,
    _WebSocketConnection,
    app_realtime_url,
)

_WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def _make_grant(token: str, ttl_seconds: float = 60.0) -> AppRealtimeGrant:
    expires = datetime.now(UTC) + timedelta(seconds=ttl_seconds)
    return {"token": token, "expiresAt": expires.isoformat().replace("+00:00", "Z")}


def _wait_until(predicate: Callable[[], bool], timeout: float = 2.0, interval: float = 0.01) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return predicate()


def _encode_server_frame(opcode: int, payload: bytes, *, fin: bool = True) -> bytes:
    header = bytearray()
    header.append((0x80 if fin else 0x00) | (opcode & 0x0F))
    length = len(payload)
    if length < 126:
        header.append(length)
    elif length <= 0xFFFF:
        header.append(126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", length))
    return bytes(header) + payload


class _ServerSession:
    def __init__(self, sock: socket.socket, initial_buffer: bytes, server: _InProcessWebSocketServer) -> None:
        self._sock = sock
        self._buffer = bytearray(initial_buffer)
        self._server = server
        self._write_lock = threading.Lock()
        self._closed = False
        self.received_frames: list[dict[str, Any]] = []
        self.unmasked_violation = False
        self.pong_payloads: list[bytes] = []
        self.close_codes: list[int] = []
        self.closed_event = threading.Event()

    def send_json(self, frame: dict[str, Any]) -> None:
        payload = json.dumps(frame, separators=(",", ":")).encode("utf-8")
        self._send_raw(_encode_server_frame(0x1, payload))

    def send_fragmented_json(self, frame: dict[str, Any], split_at: int) -> None:
        payload = json.dumps(frame, separators=(",", ":")).encode("utf-8")
        self._send_raw(_encode_server_frame(0x1, payload[:split_at], fin=False))
        self._send_raw(_encode_server_frame(0x0, payload[split_at:], fin=True))

    def send_ping(self, payload: bytes) -> None:
        self._send_raw(_encode_server_frame(0x9, payload))

    def send_close(self, code: int) -> None:
        self._send_raw(_encode_server_frame(0x8, struct.pack("!H", code)))
        self.close()

    def close(self) -> None:
        self._closed = True
        try:
            self._sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        try:
            self._sock.close()
        except OSError:
            pass
        self.closed_event.set()

    def _send_raw(self, data: bytes) -> None:
        with self._write_lock:
            self._sock.sendall(data)

    def _read_exact(self, count: int) -> bytes:
        while len(self._buffer) < count:
            chunk = self._sock.recv(max(4096, count - len(self._buffer)))
            if not chunk:
                raise EOFError("client closed")
            self._buffer.extend(chunk)
        out = bytes(self._buffer[:count])
        del self._buffer[:count]
        return out

    def read_loop(self) -> None:
        try:
            while not self._closed:
                b0, b1 = self._read_exact(2)
                opcode = b0 & 0x0F
                masked = bool(b1 & 0x80)
                if not masked:
                    self.unmasked_violation = True
                length = b1 & 0x7F
                if length == 126:
                    (length,) = struct.unpack("!H", self._read_exact(2))
                elif length == 127:
                    (length,) = struct.unpack("!Q", self._read_exact(8))
                mask = self._read_exact(4) if masked else b"\x00\x00\x00\x00"
                raw = self._read_exact(length)
                payload = bytes(b ^ mask[i & 3] for i, b in enumerate(raw)) if masked else raw
                if opcode == 0x1:
                    parsed = json.loads(payload.decode("utf-8"))
                    if isinstance(parsed, dict):
                        with self._server.lock:
                            self.received_frames.append(parsed)
                        self._server.on_frame(self, parsed)
                elif opcode == 0xA:
                    with self._server.lock:
                        self.pong_payloads.append(payload)
                elif opcode == 0x9:
                    self._send_raw(_encode_server_frame(0xA, payload))
                elif opcode == 0x8:
                    code = struct.unpack("!H", payload[:2])[0] if len(payload) >= 2 else 1005
                    with self._server.lock:
                        self.close_codes.append(code)
                    self._closed = True
                    break
        except (EOFError, OSError):
            pass
        finally:
            self.close()


class _InProcessWebSocketServer:
    def __init__(
        self,
        on_frame: Callable[[_ServerSession, dict[str, Any]], None],
        *,
        bad_accept: bool = False,
    ) -> None:
        self.on_frame = on_frame
        self._bad_accept = bad_accept
        self.lock = threading.Lock()
        self.sessions: list[_ServerSession] = []
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self._sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self._sock.bind(("127.0.0.1", 0))
        self._sock.listen(16)
        self.port = int(self._sock.getsockname()[1])
        self._stop = False
        self._thread = threading.Thread(target=self._accept_loop, daemon=True)
        self._thread.start()

    @property
    def url(self) -> str:
        return f"ws://127.0.0.1:{self.port}/api/v1/realtime"

    def close(self) -> None:
        self._stop = True
        try:
            self._sock.close()
        except OSError:
            pass
        with self.lock:
            sessions = list(self.sessions)
        for session in sessions:
            session.close()
        self._thread.join(timeout=2.0)

    def _accept_loop(self) -> None:
        while not self._stop:
            try:
                conn, _addr = self._sock.accept()
            except OSError:
                break
            t = threading.Thread(target=self._serve_conn, args=(conn,), daemon=True)
            t.start()

    def _serve_conn(self, conn: socket.socket) -> None:
        try:
            buf = bytearray()
            while b"\r\n\r\n" not in buf:
                chunk = conn.recv(4096)
                if not chunk:
                    conn.close()
                    return
                buf.extend(chunk)
            marker = buf.find(b"\r\n\r\n")
            header_text = bytes(buf[:marker]).decode("latin-1")
            leftover = bytes(buf[marker + 4 :])
            headers: dict[str, str] = {}
            for line in header_text.split("\r\n")[1:]:
                if ":" in line:
                    k, v = line.split(":", 1)
                    headers[k.strip().lower()] = v.strip()
            sec_key = headers["sec-websocket-key"]
            accept = (
                "invalid-accept"
                if self._bad_accept
                else base64.b64encode(hashlib.sha1(f"{sec_key}{_WS_GUID}".encode("ascii")).digest()).decode("ascii")
            )
            response = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode("latin-1")
            conn.sendall(response)
            if self._bad_accept:
                conn.close()
                return
            session = _ServerSession(conn, leftover, self)
            with self.lock:
                self.sessions.append(session)
            session.read_loop()
        except OSError:
            conn.close()


class AppRealtimeSubscriberTests(unittest.TestCase):
    def test_app_realtime_url_converts_scheme_and_strips_trailing_slash(self) -> None:
        self.assertEqual(app_realtime_url("https://api.custd.com/"), "wss://api.custd.com/api/v1/realtime")
        self.assertEqual(app_realtime_url("http://127.0.0.1:8100"), "ws://127.0.0.1:8100/api/v1/realtime")
        with self.assertRaises(ValueError):
            app_realtime_url("ftp://example.com")

    def test_connect_ready_subscribe_change_and_fragmented_delivery(self) -> None:
        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25, "maxSubscriptions": 8})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )
            elif frame["type"] == "ping":
                session.send_json({"type": "pong"})

        server = _InProcessWebSocketServer(on_frame)
        changes: list[AppChannelChangeEvent] = []
        pushed: list[bool] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05, random_fn=lambda: 0.5)
        try:
            stop = sub.watch_channel(
                AppChannelPushTarget(channel="run.42", get_grant=lambda: _make_grant("grant-1")),
                AppChannelPushEvents(on_change=changes.append, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: len(changes) == 1))
            self.assertTrue(sub.is_ready)
            self.assertEqual(changes[0], AppChannelChangeEvent(channel="run.42", reason="subscribed", revision=1))
            self.assertEqual(pushed[-1], True)

            session = server.sessions[0]
            self.assertFalse(session.unmasked_violation)
            self.assertEqual(session.received_frames[0], {"type": "hello", "mode": "app", "grant": "grant-1"})
            sub_frame = session.received_frames[1]
            self.assertEqual(sub_frame["type"], "subscribe")
            self.assertEqual(sub_frame["channel"], "run.42")
            self.assertEqual(sub_frame["grant"], "grant-1")

            session.send_json(
                {
                    "type": "channel.changed",
                    "subscription": sub_frame["subscription"],
                    "channel": "run.42",
                    "revision": 2,
                }
            )
            session.send_fragmented_json(
                {
                    "type": "channel.changed",
                    "subscription": sub_frame["subscription"],
                    "channel": "run.42",
                    "revision": 3,
                },
                split_at=17,
            )
            self.assertTrue(_wait_until(lambda: len(changes) == 3))
            self.assertEqual(
                changes[1:],
                [
                    AppChannelChangeEvent(channel="run.42", reason="pushed", revision=2),
                    AppChannelChangeEvent(channel="run.42", reason="pushed", revision=3),
                ],
            )
            stop()
            self.assertTrue(_wait_until(lambda: bool(session.close_codes)))
            self.assertEqual(session.close_codes[0], CLOSE_NORMAL)
            self.assertEqual(
                session.received_frames[-1],
                {"type": "unsubscribe", "subscription": sub_frame["subscription"]},
            )
        finally:
            sub.close()
            server.close()

    def test_server_ws_ping_receives_masked_pong(self) -> None:
        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )

        server = _InProcessWebSocketServer(on_frame)
        pushed: list[bool] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.ping", get_grant=lambda: _make_grant("g1")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: bool(pushed) and pushed[-1]))
            session = server.sessions[0]
            session.send_ping(b"ping-payload-42")
            self.assertTrue(_wait_until(lambda: len(session.pong_payloads) == 1))
            self.assertEqual(session.pong_payloads[0], b"ping-payload-42")
            self.assertFalse(session.unmasked_violation)
            self.assertEqual(len(server.sessions), 1)
        finally:
            sub.close()
            server.close()

    def test_idle_heartbeat_json_ping_pong_keeps_connection_alive(self) -> None:
        pings_seen = 0

        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            nonlocal pings_seen
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 0.1})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )
            elif frame["type"] == "ping":
                pings_seen += 1
                session.send_json({"type": "pong"})

        server = _InProcessWebSocketServer(on_frame)
        pushed: list[bool] = []
        sub = AppRealtimeSubscriber(server.url, answer_timeout_seconds=0.3, min_retry_seconds=0.05)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.hb", get_grant=lambda: _make_grant("g1")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: pings_seen >= 2, timeout=2.0))
            self.assertEqual(len(server.sessions), 1)
            self.assertTrue(pushed[-1])
            self.assertNotIn(False, pushed)
        finally:
            sub.close()
            server.close()

    def test_blackholed_socket_disconnects_and_reconnects(self) -> None:
        conn_count = 0

        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            nonlocal conn_count
            if frame["type"] == "hello":
                with server.lock:
                    conn_count += 1
                    current = conn_count
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 0.08 if current == 1 else 25})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )
            elif frame["type"] == "ping":
                # First connection is blackholed: never reply to ping.
                if conn_count >= 2:
                    session.send_json({"type": "pong"})

        server = _InProcessWebSocketServer(on_frame)
        pushed: list[bool] = []
        sub = AppRealtimeSubscriber(
            server.url,
            answer_timeout_seconds=0.15,
            min_retry_seconds=0.05,
            random_fn=lambda: 0.2,
        )
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.bh", get_grant=lambda: _make_grant("g-bh")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: len(server.sessions) >= 2, timeout=3.0))
            self.assertTrue(_wait_until(lambda: pushed[-1] is True, timeout=2.0))
            self.assertIn(False, pushed)
            self.assertTrue(server.sessions[0].closed_event.wait(timeout=1.0))
        finally:
            sub.close()
            server.close()

    def test_grant_renewal_sends_renew_frame_without_subscription(self) -> None:
        seq = 0
        seq_lock = threading.Lock()

        def get_grant() -> AppRealtimeGrant:
            nonlocal seq
            with seq_lock:
                seq += 1
                current = seq
            return _make_grant(f"grant-{current}", ttl_seconds=1.3 if current == 1 else 60.0)

        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )

        server = _InProcessWebSocketServer(on_frame)
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.renew", get_grant=get_grant),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=lambda _on: None),
            )
            self.assertTrue(
                _wait_until(
                    lambda: any(
                        f["type"] == "renew" for s in server.sessions for f in s.received_frames
                    ),
                    timeout=2.0,
                )
            )
            renew = next(f for f in server.sessions[0].received_frames if f["type"] == "renew")
            self.assertEqual(renew, {"type": "renew", "grant": "grant-2"})
            self.assertNotIn("subscription", renew)
        finally:
            sub.close()
            server.close()

    def test_grant_expired_refusal_fetches_fresh_grant_and_resubscribes(self) -> None:
        seq = 0

        def get_grant() -> AppRealtimeGrant:
            nonlocal seq
            seq += 1
            return _make_grant(f"fresh-{seq}")

        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25})
            elif frame["type"] == "subscribe":
                if frame["grant"] == "fresh-1":
                    session.send_json(
                        {"type": "refused", "subscription": frame["subscription"], "code": "grant_expired"}
                    )
                else:
                    session.send_json(
                        {
                            "type": "subscribed",
                            "subscription": frame["subscription"],
                            "channel": frame["channel"],
                            "revision": 9,
                        }
                    )

        server = _InProcessWebSocketServer(on_frame)
        pushed: list[bool] = []
        changes: list[AppChannelChangeEvent] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05, random_fn=lambda: 0.5)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.exp", get_grant=get_grant),
                AppChannelPushEvents(on_change=changes.append, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: len(changes) == 1, timeout=2.0))
            self.assertEqual(changes[0].revision, 9)
            self.assertIn(False, pushed)
            self.assertTrue(pushed[-1])
        finally:
            sub.close()
            server.close()

    def _assert_close_refreshes_grant(self, close_code: int) -> None:
        seq = 0
        conn_idx = 0

        def get_grant() -> AppRealtimeGrant:
            nonlocal seq
            seq += 1
            return _make_grant(f"tok-{seq}")

        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            nonlocal conn_idx
            if frame["type"] == "hello":
                conn_idx += 1
                if conn_idx == 1:
                    session.send_json({"type": "error", "code": "grant_warning", "message": "refreshing"})
                    session.send_close(close_code)
                else:
                    session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 4,
                    }
                )

        server = _InProcessWebSocketServer(on_frame)
        errors: list[AppRealtimeErrorEvent] = []
        changes: list[AppChannelChangeEvent] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05, random_fn=lambda: 0.2)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.err", get_grant=get_grant),
                AppChannelPushEvents(
                    on_change=changes.append,
                    on_pushed=lambda _on: None,
                    on_error=errors.append,
                ),
            )
            self.assertTrue(_wait_until(lambda: len(changes) == 1, timeout=2.0))
            self.assertEqual(errors, [AppRealtimeErrorEvent(code="grant_warning", message="refreshing")])
            self.assertEqual(server.sessions[0].received_frames[0]["grant"], "tok-1")
            self.assertEqual(server.sessions[1].received_frames[0]["grant"], "tok-2")
        finally:
            sub.close()
            server.close()

    def test_error_frame_and_close_codes_1008_and_4001_refresh_grants(self) -> None:
        for close_code in (CLOSE_REFUSED, CLOSE_EXPIRED):
            with self.subTest(close_code=close_code):
                self._assert_close_refreshes_grant(close_code)

    def test_max_subscriptions_queues_and_promotes_on_unwatch(self) -> None:
        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25, "maxSubscriptions": 1})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )

        server = _InProcessWebSocketServer(on_frame)
        pushed_a: list[bool] = []
        pushed_b: list[bool] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05)
        try:
            stop_a = sub.watch_channel(
                AppChannelPushTarget(channel="run.a", get_grant=lambda: _make_grant("ga")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed_a.append),
            )
            self.assertTrue(_wait_until(lambda: bool(pushed_a) and pushed_a[-1]))
            sub.watch_channel(
                AppChannelPushTarget(channel="run.b", get_grant=lambda: _make_grant("gb")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed_b.append),
            )
            self.assertTrue(_wait_until(lambda: pushed_b == [False]))
            stop_a()
            self.assertTrue(_wait_until(lambda: bool(pushed_b) and pushed_b[-1]))
            sub_channels = [f["channel"] for f in server.sessions[0].received_frames if f["type"] == "subscribe"]
            self.assertEqual(sub_channels, ["run.a", "run.b"])
        finally:
            sub.close()
            server.close()

    def test_close_unsubscribes_and_prevents_new_watches(self) -> None:
        def on_frame(session: _ServerSession, frame: dict[str, Any]) -> None:
            if frame["type"] == "hello":
                session.send_json({"type": "ready", "mode": "app", "heartbeatSeconds": 25})
            elif frame["type"] == "subscribe":
                session.send_json(
                    {
                        "type": "subscribed",
                        "subscription": frame["subscription"],
                        "channel": frame["channel"],
                        "revision": 1,
                    }
                )

        server = _InProcessWebSocketServer(on_frame)
        pushed: list[bool] = []
        sub = AppRealtimeSubscriber(server.url, min_retry_seconds=0.05)
        try:
            sub.watch_channel(
                AppChannelPushTarget(channel="run.close", get_grant=lambda: _make_grant("g1")),
                AppChannelPushEvents(on_change=lambda _e: None, on_pushed=pushed.append),
            )
            self.assertTrue(_wait_until(lambda: bool(pushed) and pushed[-1]))
            sub.close()
            session = server.sessions[0]
            self.assertTrue(_wait_until(lambda: bool(session.close_codes)))
            self.assertEqual(session.close_codes[0], CLOSE_NORMAL)
            self.assertTrue(any(f["type"] == "unsubscribe" for f in session.received_frames))
            self.assertEqual(pushed[-1], False)
            with self.assertRaises(RuntimeError):
                sub.watch_channel(
                    AppChannelPushTarget(channel="run.after", get_grant=lambda: _make_grant("g2")),
                    AppChannelPushEvents(on_change=lambda _e: None, on_pushed=lambda _on: None),
                )
        finally:
            sub.close()
            server.close()

    def test_handshake_rejects_bad_accept_header(self) -> None:
        server = _InProcessWebSocketServer(lambda _s, _f: None, bad_accept=True)
        try:
            with self.assertRaises(WebSocketHandshakeError):
                _WebSocketConnection.connect(server.url, timeout=2.0)
        finally:
            server.close()

    def test_handshake_request_rejects_crlf_in_origin_or_headers(self) -> None:
        with self.assertRaises(ValueError):
            _build_handshake_request("/ws", "example.com", "key", "https://ok\r\nInjected: 1", None)
        with self.assertRaises(ValueError):
            _build_handshake_request("/ws", "example.com", "key", None, {"X-Bad\r\nKey": "val"})
        with self.assertRaises(ValueError):
            _build_handshake_request("/ws", "example.com", "key", None, {"X-Key": "val\nInjected: 1"})


if __name__ == "__main__":
    unittest.main()
