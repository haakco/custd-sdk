"""Zero-dependency stdlib RFC 6455 WebSocket subscriber for Custd app realtime channels."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import random
import socket
import ssl
import struct
import threading
import time
import urllib.parse
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal, cast

from .admin_auth_projects import AppRealtimeGrant

__all__ = [
    "APP_REALTIME_PATH",
    "CLOSE_EXPIRED",
    "CLOSE_NORMAL",
    "CLOSE_REFUSED",
    "CLOSE_TOO_SLOW",
    "CLOSE_TRY_AGAIN_LATER",
    "DEFAULT_ANSWER_TIMEOUT_SECONDS",
    "DEFAULT_MAX_REFUSED_RETRY_SECONDS",
    "DEFAULT_MAX_RETRY_SECONDS",
    "DEFAULT_MIN_REFUSED_RETRY_SECONDS",
    "DEFAULT_MIN_RETRY_SECONDS",
    "DEFAULT_STABLE_CONNECTION_SECONDS",
    "GRANT_RENEW_FRACTION",
    "GRANT_REUSE_MARGIN_SECONDS",
    "MAX_REFUSED_RETRIES",
    "AppChannelChangeEvent",
    "AppChannelChangeReason",
    "AppChannelPushEvents",
    "AppChannelPushTarget",
    "AppRealtimeErrorEvent",
    "AppRealtimeSubscriber",
    "WebSocketHandshakeError",
    "WebSocketProtocolError",
    "app_realtime_url",
]

APP_REALTIME_PATH = "/api/v1/realtime"

CLOSE_NORMAL = 1000
CLOSE_NO_STATUS = 1005
CLOSE_ABNORMAL = 1006
CLOSE_REFUSED = 1008
CLOSE_TRY_AGAIN_LATER = 1013
CLOSE_EXPIRED = 4001
CLOSE_TOO_SLOW = 4008

DEFAULT_MIN_RETRY_SECONDS = 1.0
DEFAULT_MAX_RETRY_SECONDS = 30.0
DEFAULT_ANSWER_TIMEOUT_SECONDS = 15.0
DEFAULT_STABLE_CONNECTION_SECONDS = 10.0
DEFAULT_MIN_REFUSED_RETRY_SECONDS = 120.0
DEFAULT_MAX_REFUSED_RETRY_SECONDS = 300.0
DEFAULT_MAX_MESSAGE_BYTES = 1_048_576
DEFAULT_MAX_HEADER_BYTES = 65_536

GRANT_RENEW_FRACTION = 0.8
GRANT_REUSE_MARGIN_SECONDS = 1.0
MAX_REFUSED_RETRIES = 3

_WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
_OPCODE_CONTINUATION = 0x0
_OPCODE_TEXT = 0x1
_OPCODE_BINARY = 0x2
_OPCODE_CLOSE = 0x8
_OPCODE_PING = 0x9
_OPCODE_PONG = 0xA
_MAX_CONTROL_PAYLOAD = 125

AppChannelChangeReason = Literal["subscribed", "pushed"]


@dataclass(frozen=True, slots=True)
class AppChannelChangeEvent:
    """Notification that a watched channel subscribed or changed revision."""

    channel: str
    reason: AppChannelChangeReason
    revision: int | None = None


@dataclass(frozen=True, slots=True)
class AppRealtimeErrorEvent:
    """Error frame delivered by the realtime server."""

    code: str
    message: str | None = None
    subscription: str | None = None


@dataclass(frozen=True, slots=True)
class AppChannelPushTarget:
    """Channel name and grant supplier for one watched app realtime channel."""

    channel: str
    get_grant: Callable[[], AppRealtimeGrant]


@dataclass(frozen=True, slots=True)
class AppChannelPushEvents:
    """Callbacks invoked as a channel's push subscription changes state."""

    on_change: Callable[[AppChannelChangeEvent], None]
    on_pushed: Callable[[bool], None]
    on_error: Callable[[AppRealtimeErrorEvent], None] | None = None


class WebSocketHandshakeError(RuntimeError):
    """Raised when the HTTP Upgrade to WebSocket fails validation."""


class WebSocketProtocolError(RuntimeError):
    """Raised when the server sends a malformed RFC 6455 frame."""


def app_realtime_url(api_base_url: str) -> str:
    """Return the ws(s) realtime URL for an API origin."""
    parsed = urllib.parse.urlsplit(f"{api_base_url.rstrip('/')}{APP_REALTIME_PATH}")
    if parsed.scheme == "http":
        scheme = "ws"
    elif parsed.scheme == "https":
        scheme = "wss"
    else:
        raise ValueError(f"unsupported API URL scheme: {parsed.scheme!r}")
    return urllib.parse.urlunsplit((scheme, parsed.netloc, parsed.path, parsed.query, ""))


@dataclass(slots=True)
class _ChannelEntry:
    name: str
    target: AppChannelPushTarget
    events: AppChannelPushEvents
    grant: AppRealtimeGrant | None = None
    grant_fetch_id: int = 0
    grant_in_flight_id: int | None = None
    grant_retries: int = 0
    has_place: bool = False
    limited_until: float = 0.0
    renew_deadline: float | None = None
    grant_retry_deadline: float | None = None
    subscribe_pending: bool = False
    subscribe_force_fresh: bool = False
    renew_pending: bool = False
    active: bool = True


@dataclass(slots=True)
class _PendingCallbacks:
    items: list[Callable[[], None]] = field(default_factory=list)

    def add_pushed(self, events: AppChannelPushEvents, on: bool) -> None:
        callback = events.on_pushed
        self.items.append(lambda: callback(on))

    def add_change(self, events: AppChannelPushEvents, event: AppChannelChangeEvent) -> None:
        callback = events.on_change
        self.items.append(lambda: callback(event))

    def add_error(self, events: AppChannelPushEvents, event: AppRealtimeErrorEvent) -> None:
        callback = events.on_error
        if callback is not None:
            self.items.append(lambda: callback(event))

    def flush(self) -> None:
        for fn in self.items:
            fn()


class _WebSocketConnection:
    """Minimal blocking RFC 6455 client connection over stdlib sockets."""

    def __init__(
        self,
        sock: socket.socket,
        initial_buffer: bytes,
        *,
        max_message_bytes: int,
    ) -> None:
        self._sock = sock
        self._buffer = bytearray(initial_buffer)
        self._max_message_bytes = max_message_bytes
        self._write_lock = threading.Lock()
        self._closed_lock = threading.Lock()
        self._closed = False
        self._close_sent = False

    @classmethod
    def connect(
        cls,
        url: str,
        *,
        timeout: float,
        origin: str | None = None,
        headers: Mapping[str, str] | None = None,
        ssl_context: ssl.SSLContext | None = None,
        max_message_bytes: int = DEFAULT_MAX_MESSAGE_BYTES,
    ) -> _WebSocketConnection:
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme not in ("ws", "wss"):
            raise ValueError(f"unsupported WebSocket URL scheme: {parsed.scheme!r}")
        host = parsed.hostname
        if not host:
            raise ValueError(f"WebSocket URL is missing host: {url!r}")
        default_port = 443 if parsed.scheme == "wss" else 80
        port = parsed.port if parsed.port is not None else default_port
        path = parsed.path or "/"
        if parsed.query:
            path = f"{path}?{parsed.query}"

        raw_sock = socket.create_connection((host, port), timeout=timeout)
        sock: socket.socket = raw_sock
        try:
            if parsed.scheme == "wss":
                ctx = ssl_context if ssl_context is not None else ssl.create_default_context()
                sock = ctx.wrap_socket(raw_sock, server_hostname=host)
                sock.settimeout(timeout)
            host_header = _format_host_header(host, port, default_port)
            sec_key = base64.b64encode(os.urandom(16)).decode("ascii")
            request_bytes = _build_handshake_request(path, host_header, sec_key, origin, headers)
            sock.sendall(request_bytes)
            header_bytes, leftover = _read_http_headers(sock)
            _validate_handshake_response(header_bytes, sec_key)
            sock.settimeout(None)
        except BaseException:
            _close_socket_quietly(sock)
            raise
        return cls(sock, leftover, max_message_bytes=max_message_bytes)

    def send_text(self, text: str) -> None:
        self._send_frame(_OPCODE_TEXT, text.encode("utf-8"))

    def send_pong(self, payload: bytes) -> None:
        if len(payload) > _MAX_CONTROL_PAYLOAD:
            payload = payload[:_MAX_CONTROL_PAYLOAD]
        self._send_frame(_OPCODE_PONG, payload)

    def close(self, code: int = CLOSE_NORMAL, reason: str = "") -> None:
        with self._closed_lock:
            already_closed = self._closed
            send_close = not self._close_sent
            self._closed = True
            self._close_sent = True
        if not already_closed and send_close:
            reason_bytes = reason.encode("utf-8")[: _MAX_CONTROL_PAYLOAD - 2]
            payload = struct.pack("!H", code) + reason_bytes
            try:
                self._send_frame(_OPCODE_CLOSE, payload, allow_closed=True)
            except OSError:
                pass
        _close_socket_quietly(self._sock)

    def read_next_event(self) -> tuple[str, Any]:
        """Read until a complete text message, pong, close, or protocol error occurs.

        Automatically answers RFC 6455 ping frames with masked pong frames.
        Returns ``("text", str)``, ``("pong", None)``, or ``("close", int)``.
        """
        frag_opcode: int | None = None
        frag_parts: list[bytes] = []
        frag_size = 0

        while True:
            fin, opcode, payload = self._read_frame()
            if opcode == _OPCODE_PING:
                try:
                    self.send_pong(payload)
                except OSError:
                    return ("close", CLOSE_ABNORMAL)
                return ("pong", None)
            if opcode == _OPCODE_PONG:
                return ("pong", None)
            if opcode == _OPCODE_CLOSE:
                code = _parse_close_code(payload)
                self._echo_close(code)
                return ("close", code)
            if opcode in (_OPCODE_TEXT, _OPCODE_BINARY):
                if frag_opcode is not None:
                    raise WebSocketProtocolError("received data frame during fragmented message")
                if fin:
                    if opcode == _OPCODE_TEXT:
                        return ("text", payload.decode("utf-8"))
                    continue
                frag_opcode = opcode
                frag_parts = [payload]
                frag_size = len(payload)
                continue
            if opcode == _OPCODE_CONTINUATION:
                if frag_opcode is None:
                    raise WebSocketProtocolError("received unexpected continuation frame")
                frag_size += len(payload)
                if frag_size > self._max_message_bytes:
                    raise WebSocketProtocolError("fragmented WebSocket message exceeds limit")
                frag_parts.append(payload)
                if fin:
                    combined = b"".join(frag_parts)
                    is_text = frag_opcode == _OPCODE_TEXT
                    frag_opcode = None
                    frag_parts = []
                    frag_size = 0
                    if is_text:
                        return ("text", combined.decode("utf-8"))
                continue
            raise WebSocketProtocolError(f"unsupported WebSocket opcode: {opcode}")

    def _echo_close(self, code: int) -> None:
        with self._closed_lock:
            send_close = not self._close_sent
            self._close_sent = True
            self._closed = True
        if send_close:
            reply_code = code if 1000 <= code < 5000 and code not in (1005, 1006, 1015) else CLOSE_NORMAL
            try:
                self._send_frame(_OPCODE_CLOSE, struct.pack("!H", reply_code), allow_closed=True)
            except OSError:
                pass
        _close_socket_quietly(self._sock)

    def _send_frame(self, opcode: int, payload: bytes, *, allow_closed: bool = False) -> None:
        if not allow_closed and self._is_closed():
            raise OSError("WebSocket connection is closed")
        frame = _encode_masked_frame(opcode, payload)
        with self._write_lock:
            if not allow_closed and self._is_closed():
                raise OSError("WebSocket connection is closed")
            self._sock.sendall(frame)

    def _is_closed(self) -> bool:
        with self._closed_lock:
            return self._closed

    def _read_exact(self, count: int) -> bytes:
        if count == 0:
            return b""
        while len(self._buffer) < count:
            chunk = self._sock.recv(max(4096, count - len(self._buffer)))
            if not chunk:
                raise EOFError("WebSocket stream closed")
            self._buffer.extend(chunk)
        data = bytes(self._buffer[:count])
        del self._buffer[:count]
        return data

    def _read_frame(self) -> tuple[bool, int, bytes]:
        b0, b1 = self._read_exact(2)
        if b0 & 0x70:
            raise WebSocketProtocolError("unexpected reserved bits in WebSocket frame")
        fin = bool(b0 & 0x80)
        opcode = b0 & 0x0F
        if b1 & 0x80:
            raise WebSocketProtocolError("server sent masked WebSocket frame")
        length = b1 & 0x7F
        if length == 126:
            (length,) = struct.unpack("!H", self._read_exact(2))
        elif length == 127:
            (length,) = struct.unpack("!Q", self._read_exact(8))
            if length & (1 << 63):
                raise WebSocketProtocolError("invalid 64-bit WebSocket payload length")
        if opcode >= 0x8:
            if not fin:
                raise WebSocketProtocolError("fragmented WebSocket control frame")
            if length > _MAX_CONTROL_PAYLOAD:
                raise WebSocketProtocolError("WebSocket control frame payload too large")
        if length > self._max_message_bytes:
            raise WebSocketProtocolError("WebSocket frame exceeds max_message_bytes")
        payload = self._read_exact(length)
        return fin, opcode, payload


class AppRealtimeSubscriber:
    """Multiplexes watched Custd app realtime channels over one RFC 6455 WebSocket.

    Thread-safe. Starts a background coordinator thread lazily on the first
    ``watch_channel`` call and closes cleanly when the last watch stops or
    ``close()`` is called.
    """

    def __init__(
        self,
        url: str,
        *,
        origin: str | None = None,
        headers: Mapping[str, str] | None = None,
        ssl_context: ssl.SSLContext | None = None,
        min_retry_seconds: float = DEFAULT_MIN_RETRY_SECONDS,
        max_retry_seconds: float = DEFAULT_MAX_RETRY_SECONDS,
        answer_timeout_seconds: float = DEFAULT_ANSWER_TIMEOUT_SECONDS,
        stable_connection_seconds: float = DEFAULT_STABLE_CONNECTION_SECONDS,
        min_refused_retry_seconds: float = DEFAULT_MIN_REFUSED_RETRY_SECONDS,
        max_refused_retry_seconds: float = DEFAULT_MAX_REFUSED_RETRY_SECONDS,
        max_message_bytes: int = DEFAULT_MAX_MESSAGE_BYTES,
        random_fn: Callable[[], float] = random.random,
        clock: Callable[[], float] = time.monotonic,
        wall_clock: Callable[[], float] = time.time,
    ) -> None:
        self._url = url
        self._origin = origin
        self._headers = dict(headers) if headers is not None else None
        self._ssl_context = ssl_context
        self._min_retry_seconds = min_retry_seconds
        self._max_retry_seconds = max_retry_seconds
        self._answer_timeout_seconds = answer_timeout_seconds
        self._stable_connection_seconds = stable_connection_seconds
        self._min_refused_retry_seconds = min_refused_retry_seconds
        self._max_refused_retry_seconds = max_refused_retry_seconds
        self._max_message_bytes = max_message_bytes
        self._random = random_fn
        self._clock = clock
        self._wall_clock = wall_clock

        self._lock = threading.RLock()
        self._cond = threading.Condition(self._lock)
        self._entries: dict[str, _ChannelEntry] = {}
        self._conn: _WebSocketConnection | None = None
        self._conn_gen = 0
        self._connecting = False
        self._ready = False
        self._closed = False
        self._refused = False
        self._refused_retries = 0
        self._force_fresh_hello = False
        self._last_seed_name: str | None = None
        self._retries = 0
        self._heartbeat_seconds = 0.0
        self._max_subscriptions: float = float("inf")
        self._next_name = 0

        self._retry_deadline: float | None = None
        self._ready_deadline: float | None = None
        self._stable_deadline: float | None = None
        self._idle_ping_deadline: float | None = None
        self._pong_deadline: float | None = None

        self._coordinator_thread: threading.Thread | None = None
        self._reader_thread: threading.Thread | None = None

    @property
    def is_ready(self) -> bool:
        """Return True when the connection has completed the ``ready`` handshake."""
        with self._lock:
            return self._ready

    def __enter__(self) -> AppRealtimeSubscriber:
        return self

    def __exit__(self, _exc_type: object, _exc: object, _tb: object) -> None:
        self.close()

    def watch_channel(self, target: AppChannelPushTarget, events: AppChannelPushEvents) -> Callable[[], None]:
        """Start watching one app realtime channel; call the returned function to stop."""
        callbacks = _PendingCallbacks()
        with self._cond:
            if self._closed:
                raise RuntimeError("AppRealtimeSubscriber is closed")
            self._next_name += 1
            entry = _ChannelEntry(name=f"c{self._next_name}", target=target, events=events)
            if self._limited_for_seconds(self._clock()) > 0:
                self._retry_deadline = None
            self._entries[entry.name] = entry
            if self._refused:
                self._refused = False
                self._refused_retries = 0
                self._retries = 0
            if self._refused_retries > MAX_REFUSED_RETRIES:
                self._refused_retries = MAX_REFUSED_RETRIES
                self._retry_deadline = None
            if self._ready:
                self._fill_places_locked(self._clock(), callbacks)
            self._ensure_coordinator_locked()
            self._cond.notify_all()
        callbacks.flush()
        return lambda: self._unwatch(entry)

    def close(self, *, timeout: float = 5.0) -> None:
        """Unsubscribe active watches, close the WebSocket cleanly, and stop background threads."""
        conn_to_close: _WebSocketConnection | None = None
        unsub_frames: list[dict[str, Any]] = []
        callbacks = _PendingCallbacks()
        with self._cond:
            if self._closed:
                return
            self._closed = True
            for entry in self._entries.values():
                entry.active = False
                entry.renew_deadline = None
                entry.grant_retry_deadline = None
                if self._ready:
                    unsub_frames.append({"type": "unsubscribe", "subscription": entry.name})
                callbacks.add_pushed(entry.events, False)
            self._entries.clear()
            conn_to_close = self._conn
            self._conn = None
            self._conn_gen += 1
            self._ready = False
            self._clear_connection_timers_locked()
            self._retry_deadline = None
            coord = self._coordinator_thread
            reader = self._reader_thread
            self._cond.notify_all()

        if conn_to_close is not None:
            for frame in unsub_frames:
                _send_json_quietly(conn_to_close, frame)
            conn_to_close.close(CLOSE_NORMAL, "subscriber closed")

        deadline = time.monotonic() + max(0.0, timeout)
        current = threading.current_thread()
        for thread in (coord, reader):
            if thread is not None and thread is not current:
                remaining = deadline - time.monotonic()
                if remaining > 0:
                    thread.join(timeout=remaining)
        callbacks.flush()

    def _ensure_coordinator_locked(self) -> None:
        if self._coordinator_thread is not None and self._coordinator_thread.is_alive():
            return
        thread = threading.Thread(target=self._coordinator_loop, name="custd-app-realtime", daemon=True)
        self._coordinator_thread = thread
        thread.start()

    def _unwatch(self, entry: _ChannelEntry) -> None:
        conn_to_send: _WebSocketConnection | None = None
        conn_to_close: _WebSocketConnection | None = None
        callbacks = _PendingCallbacks()
        with self._cond:
            if self._entries.pop(entry.name, None) is None:
                return
            entry.active = False
            entry.renew_deadline = None
            entry.grant_retry_deadline = None
            if self._ready and self._conn is not None:
                conn_to_send = self._conn
            if not self._entries:
                conn_to_close = self._disconnect_locked()
            elif self._ready:
                self._fill_places_locked(self._clock(), callbacks)
            self._cond.notify_all()

        if conn_to_send is not None:
            _send_json_quietly(conn_to_send, {"type": "unsubscribe", "subscription": entry.name})
        if conn_to_close is not None:
            conn_to_close.close(CLOSE_NORMAL, "no watched channels")
        callbacks.flush()

    def _disconnect_locked(self) -> _WebSocketConnection | None:
        self._retry_deadline = None
        self._clear_connection_timers_locked()
        conn = self._conn
        self._conn = None
        self._conn_gen += 1
        self._connecting = False
        self._ready = False
        self._heartbeat_seconds = 0.0
        self._refused = False
        self._refused_retries = 0
        self._force_fresh_hello = False
        self._retries = 0
        return conn

    def _clear_connection_timers_locked(self) -> None:
        self._ready_deadline = None
        self._stable_deadline = None
        self._idle_ping_deadline = None
        self._pong_deadline = None

    def _coordinator_loop(self) -> None:
        while True:
            callbacks = _PendingCallbacks()
            to_close: tuple[_WebSocketConnection, int, str] | None = None
            to_ping: _WebSocketConnection | None = None
            to_grant: list[tuple[_ChannelEntry, bool, int, int]] = []
            start_connect = False

            with self._cond:
                if self._closed:
                    return
                now = self._clock()
                to_close, to_ping, to_grant, start_connect = self._step_locked(now, callbacks)
                if not to_close and not to_ping and not to_grant and not start_connect:
                    wait = self._next_wait_seconds_locked(now)
                    self._cond.wait(timeout=wait)
                    continue

            if to_ping is not None:
                if not _send_json_quietly(to_ping, {"type": "ping"}):
                    self._drop_connection_object(to_ping, CLOSE_TRY_AGAIN_LATER)
            if to_close is not None:
                to_close[0].close(to_close[1], to_close[2])
            for entry, force_fresh, gen, fetch_id in to_grant:
                self._spawn_grant_fetch(entry, force_fresh, gen, fetch_id)
            if start_connect:
                self._connect_attempt()
            callbacks.flush()

    def _step_locked(
        self,
        now: float,
        callbacks: _PendingCallbacks,
    ) -> tuple[
        tuple[_WebSocketConnection, int, str] | None,
        _WebSocketConnection | None,
        list[tuple[_ChannelEntry, bool, int, int]],
        bool,
    ]:
        if self._ready_deadline is not None and now >= self._ready_deadline and self._conn is not None:
            conn = self._conn
            self._handle_closed_locked(conn, self._conn_gen, CLOSE_TRY_AGAIN_LATER, callbacks)
            return ((conn, CLOSE_TRY_AGAIN_LATER, "ready timeout"), None, [], False)

        if self._pong_deadline is not None and now >= self._pong_deadline and self._conn is not None:
            conn = self._conn
            self._handle_closed_locked(conn, self._conn_gen, CLOSE_TRY_AGAIN_LATER, callbacks)
            return ((conn, CLOSE_TRY_AGAIN_LATER, "heartbeat timeout"), None, [], False)

        if self._stable_deadline is not None and now >= self._stable_deadline:
            self._stable_deadline = None
            self._retries = 0
            self._refused_retries = 0

        to_ping: _WebSocketConnection | None = None
        if self._idle_ping_deadline is not None and now >= self._idle_ping_deadline and self._ready:
            self._idle_ping_deadline = None
            self._pong_deadline = now + self._answer_timeout_seconds
            to_ping = self._conn

        to_grant: list[tuple[_ChannelEntry, bool, int, int]] = []
        if self._ready:
            place_changed = False
            for entry in list(self._entries.values()):
                if entry.grant_retry_deadline is not None and now >= entry.grant_retry_deadline:
                    entry.grant_retry_deadline = None
                    if entry.subscribe_pending:
                        entry.subscribe_pending = False
                        force = entry.subscribe_force_fresh
                        entry.subscribe_force_fresh = False
                        fetch_id = self._begin_grant_fetch_locked(entry)
                        if fetch_id is not None:
                            to_grant.append((entry, force, self._conn_gen, fetch_id))
                    else:
                        place_changed = True
                if entry.renew_deadline is not None and now >= entry.renew_deadline:
                    entry.renew_deadline = None
                    entry.renew_pending = True
                    fetch_id = self._begin_grant_fetch_locked(entry)
                    if fetch_id is not None:
                        to_grant.append((entry, True, self._conn_gen, fetch_id))
            if place_changed:
                self._fill_places_locked(now, callbacks, to_grant)

        if self._retry_deadline is not None and now >= self._retry_deadline:
            self._retry_deadline = None

        start_connect = (
            self._conn is None
            and not self._connecting
            and not self._refused
            and self._retry_deadline is None
            and bool(self._entries)
        )
        return (None, to_ping, to_grant, start_connect)

    def _next_wait_seconds_locked(self, now: float) -> float | None:
        deadlines: list[float] = []
        for d in (
            self._retry_deadline,
            self._ready_deadline,
            self._stable_deadline,
            self._idle_ping_deadline,
            self._pong_deadline,
        ):
            if d is not None:
                deadlines.append(d)
        for entry in self._entries.values():
            if entry.grant_retry_deadline is not None:
                deadlines.append(entry.grant_retry_deadline)
            if entry.renew_deadline is not None:
                deadlines.append(entry.renew_deadline)
        if not deadlines:
            return None
        return max(0.0, min(deadlines) - now)

    def _connect_attempt(self) -> None:
        with self._cond:
            if (
                self._closed
                or self._conn is not None
                or self._connecting
                or self._refused
                or not self._entries
            ):
                return
            self._connecting = True
            self._conn_gen += 1
            gen = self._conn_gen
            force_fresh = self._force_fresh_hello

        picked = self._acquire_hello_grant(gen, force_fresh)
        if picked is None:
            callbacks = _PendingCallbacks()
            with self._cond:
                if gen != self._conn_gen:
                    return
                self._connecting = False
                if not self._closed and self._conn is None and not self._refused and self._entries:
                    for entry in self._entries.values():
                        callbacks.add_pushed(entry.events, False)
                    self._schedule_reconnect_locked(self._clock())
                    self._cond.notify_all()
            callbacks.flush()
            return

        _entry, grant = picked
        try:
            conn = _WebSocketConnection.connect(
                self._url,
                timeout=self._answer_timeout_seconds,
                origin=self._origin,
                headers=self._headers,
                ssl_context=self._ssl_context,
                max_message_bytes=self._max_message_bytes,
            )
        except (OSError, ValueError, WebSocketHandshakeError, WebSocketProtocolError):
            callbacks = _PendingCallbacks()
            with self._cond:
                if gen != self._conn_gen:
                    return
                self._connecting = False
                if not self._closed and self._entries:
                    for entry in self._entries.values():
                        callbacks.add_pushed(entry.events, False)
                    self._schedule_reconnect_locked(self._clock())
                    self._cond.notify_all()
            callbacks.flush()
            return

        should_close = False
        with self._cond:
            if self._closed or gen != self._conn_gen or not self._entries:
                self._connecting = False
                should_close = True
            else:
                self._connecting = False
                self._conn = conn
                self._ready = False
                self._ready_deadline = self._clock() + self._answer_timeout_seconds
                reader = threading.Thread(
                    target=self._read_loop,
                    args=(conn, gen),
                    name=f"custd-app-realtime-rx-{gen}",
                    daemon=True,
                )
                self._reader_thread = reader
                self._cond.notify_all()

        if should_close:
            conn.close(CLOSE_NORMAL, "connect cancelled")
            return

        if not _send_json_quietly(conn, {"type": "hello", "mode": "app", "grant": grant["token"]}):
            self._drop_connection_object(conn, CLOSE_TRY_AGAIN_LATER)
            return
        reader.start()

    def _acquire_hello_grant(self, gen: int, force_fresh: bool) -> tuple[_ChannelEntry, AppRealtimeGrant] | None:
        tried: set[str] = set()
        while True:
            with self._cond:
                if self._closed or self._refused or gen != self._conn_gen or not self._entries:
                    return None
                candidate = next(
                    (e for e in self._ordered_entries_locked() if e.active and e.name not in tried),
                    None,
                )
                if candidate is None:
                    return None
                tried.add(candidate.name)
                self._last_seed_name = candidate.name
                cached = candidate.grant
            if not force_fresh and cached is not None:
                if _grant_remaining_seconds(cached, self._wall_clock()) > GRANT_REUSE_MARGIN_SECONDS:
                    return (candidate, cached)
            grant = self._fetch_grant_with_timeout(candidate)
            with self._cond:
                if self._closed or self._refused or gen != self._conn_gen or not self._entries:
                    return None
                if grant is not None and candidate.active:
                    candidate.grant = grant
                    return (candidate, grant)

    def _fetch_grant_with_timeout(self, entry: _ChannelEntry) -> AppRealtimeGrant | None:
        result_box: list[AppRealtimeGrant | None] = [None]
        done = threading.Event()

        def worker() -> None:
            try:
                result_box[0] = entry.target.get_grant()
            except Exception:
                result_box[0] = None
            finally:
                done.set()

        t = threading.Thread(target=worker, daemon=True)
        t.start()
        if not done.wait(timeout=self._answer_timeout_seconds):
            return None
        return result_box[0]

    def _read_loop(self, conn: _WebSocketConnection, gen: int) -> None:
        close_code = CLOSE_ABNORMAL
        try:
            while True:
                kind, value = conn.read_next_event()
                if kind == "pong":
                    self._handle_activity(conn, gen)
                elif kind == "text":
                    self._handle_text_frame(conn, gen, str(value))
                elif kind == "close":
                    close_code = int(value)
                    break
        except (EOFError, OSError, UnicodeDecodeError, WebSocketProtocolError):
            close_code = CLOSE_ABNORMAL
        finally:
            self._handle_socket_closed(conn, gen, close_code)

    def _handle_activity(self, conn: _WebSocketConnection, gen: int) -> None:
        with self._cond:
            if self._conn is not conn or gen != self._conn_gen:
                return
            if self._ready and self._heartbeat_seconds > 0:
                self._arm_idle_ping_locked(self._clock())
                self._cond.notify_all()

    def _handle_text_frame(self, conn: _WebSocketConnection, gen: int, raw: str) -> None:
        frame = _parse_frame(raw)
        if frame is None:
            return
        frame_type = frame.get("type")
        callbacks = _PendingCallbacks()
        to_grant: list[tuple[_ChannelEntry, bool, int, int]] = []
        with self._cond:
            if self._conn is not conn or gen != self._conn_gen:
                return
            now = self._clock()
            if self._ready and self._heartbeat_seconds > 0:
                self._arm_idle_ping_locked(now)
            if frame_type == "pong":
                self._cond.notify_all()
                return
            if frame_type == "ready":
                self._handle_ready_locked(frame, now, callbacks, to_grant)
                self._cond.notify_all()
            elif frame_type == "error":
                self._handle_error_locked(frame, callbacks)
            else:
                sub_name = frame.get("subscription")
                entry = self._entries.get(sub_name) if isinstance(sub_name, str) else None
                if entry is not None:
                    self._handle_channel_frame_locked(entry, frame, now, callbacks, to_grant)
                    self._cond.notify_all()

        for entry, force_fresh, fetch_gen, fetch_id in to_grant:
            self._spawn_grant_fetch(entry, force_fresh, fetch_gen, fetch_id)
        callbacks.flush()

    def _handle_ready_locked(
        self,
        frame: Mapping[str, Any],
        now: float,
        callbacks: _PendingCallbacks,
        to_grant: list[tuple[_ChannelEntry, bool, int, int]],
    ) -> None:
        self._ready = True
        self._force_fresh_hello = False
        self._ready_deadline = None
        hb = frame.get("heartbeatSeconds")
        self._heartbeat_seconds = (
            float(hb) if isinstance(hb, (int, float)) and not isinstance(hb, bool) and hb > 0 else 0.0
        )
        if self._heartbeat_seconds > 0:
            self._arm_idle_ping_locked(now)
        max_subs = frame.get("maxSubscriptions")
        if isinstance(max_subs, (int, float)) and not isinstance(max_subs, bool) and max_subs > 0:
            self._max_subscriptions = float(max_subs)
        else:
            self._max_subscriptions = float("inf")
        for entry in self._entries.values():
            entry.has_place = False
        self._fill_places_locked(now, callbacks, to_grant)

    def _handle_error_locked(self, frame: Mapping[str, Any], callbacks: _PendingCallbacks) -> None:
        code = frame.get("code")
        code_str = code if isinstance(code, str) else "error"
        message = frame.get("message")
        msg_str = message if isinstance(message, str) else None
        sub = frame.get("subscription")
        sub_str = sub if isinstance(sub, str) else None
        event = AppRealtimeErrorEvent(code=code_str, message=msg_str, subscription=sub_str)
        if sub_str is not None and sub_str in self._entries:
            callbacks.add_error(self._entries[sub_str].events, event)
            return
        for entry in self._entries.values():
            callbacks.add_error(entry.events, event)

    def _handle_channel_frame_locked(
        self,
        entry: _ChannelEntry,
        frame: Mapping[str, Any],
        now: float,
        callbacks: _PendingCallbacks,
        to_grant: list[tuple[_ChannelEntry, bool, int, int]],
    ) -> None:
        frame_type = frame.get("type")
        rev_raw = frame.get("revision")
        revision = (
            int(rev_raw) if isinstance(rev_raw, (int, float)) and not isinstance(rev_raw, bool) else None
        )
        if frame_type == "subscribed":
            if self._stable_deadline is None:
                self._stable_deadline = now + self._stable_connection_seconds
            if entry.grant is not None and _grant_remaining_seconds(entry.grant, self._wall_clock()) > 0:
                entry.grant_retries = 0
            callbacks.add_pushed(entry.events, True)
            callbacks.add_change(
                entry.events,
                AppChannelChangeEvent(channel=entry.target.channel, reason="subscribed", revision=revision),
            )
            self._schedule_renew_locked(entry, now)
            return
        if frame_type == "channel.changed":
            callbacks.add_change(
                entry.events,
                AppChannelChangeEvent(channel=entry.target.channel, reason="pushed", revision=revision),
            )
            return
        if frame_type == "refused":
            code = frame.get("code")
            if code == "duplicate_subscription":
                callbacks.add_pushed(entry.events, True)
                self._schedule_renew_locked(entry, now)
                return
            if code == "subscription_limit":
                entry.renew_deadline = None
                entry.has_place = False
                entry.limited_until = now + self._slow_retry_delay()
                callbacks.add_pushed(entry.events, False)
                entry.grant_retry_deadline = entry.limited_until
                entry.subscribe_pending = False
                return
            entry.renew_deadline = None
            entry.grant = None
            callbacks.add_pushed(entry.events, False)
            if code == "grant_expired":
                delay = self._bounded_backoff_delay(entry.grant_retries)
                entry.grant_retries += 1
                entry.grant_retry_deadline = now + delay
                entry.subscribe_pending = True
                entry.subscribe_force_fresh = True
            else:
                entry.has_place = False
                delay = self._jittered_delay(entry.grant_retries)
                entry.grant_retries += 1
                entry.grant_retry_deadline = now + delay
                entry.subscribe_pending = False
                self._fill_places_locked(now, callbacks, to_grant)

    def _fill_places_locked(
        self,
        now: float,
        callbacks: _PendingCallbacks | None = None,
        to_grant: list[tuple[_ChannelEntry, bool, int, int]] | None = None,
    ) -> None:
        used = sum(1 for entry in self._entries.values() if entry.has_place)
        for entry in self._entries.values():
            if entry.has_place or entry.grant_retry_deadline is not None:
                continue
            if entry.limited_until > now:
                if callbacks is not None:
                    callbacks.add_pushed(entry.events, False)
                entry.grant_retry_deadline = entry.limited_until
                entry.subscribe_pending = False
            elif used < self._max_subscriptions:
                used += 1
                entry.has_place = True
                if to_grant is not None:
                    fetch_id = self._begin_grant_fetch_locked(entry)
                    if fetch_id is not None:
                        to_grant.append((entry, False, self._conn_gen, fetch_id))
                else:
                    entry.grant_retry_deadline = now
                    entry.subscribe_pending = True
                    entry.subscribe_force_fresh = False
            elif callbacks is not None:
                callbacks.add_pushed(entry.events, False)

    def _begin_grant_fetch_locked(self, entry: _ChannelEntry) -> int | None:
        if entry.grant_in_flight_id is not None:
            return None
        entry.grant_fetch_id += 1
        entry.grant_in_flight_id = entry.grant_fetch_id
        return entry.grant_fetch_id

    def _spawn_grant_fetch(self, entry: _ChannelEntry, force_fresh: bool, gen: int, fetch_id: int) -> None:
        thread = threading.Thread(
            target=self._run_channel_grant_fetch,
            args=(entry, force_fresh, gen, fetch_id),
            daemon=True,
        )
        thread.start()

    def _run_channel_grant_fetch(self, entry: _ChannelEntry, force_fresh: bool, gen: int, fetch_id: int) -> None:
        with self._cond:
            is_renew = entry.renew_pending
            cached = entry.grant
        grant: AppRealtimeGrant | None
        if (
            not force_fresh
            and cached is not None
            and _grant_remaining_seconds(cached, self._wall_clock()) > GRANT_REUSE_MARGIN_SECONDS
        ):
            grant = cached
        else:
            grant = self._fetch_grant_with_timeout(entry)

        callbacks = _PendingCallbacks()
        conn_to_send: _WebSocketConnection | None = None
        payload: dict[str, Any] | None = None
        with self._cond:
            if entry.grant_in_flight_id == fetch_id:
                entry.grant_in_flight_id = None
            if not entry.active or not self._ready or gen != self._conn_gen or self._conn is None:
                self._cond.notify_all()
                return
            entry.renew_pending = False
            if grant is not None:
                entry.grant = grant
            now = self._clock()
            if grant is None:
                if is_renew:
                    if entry.grant is None or _grant_remaining_seconds(entry.grant, self._wall_clock()) <= 0:
                        callbacks.add_pushed(entry.events, False)
                    delay = self._jittered_delay(entry.grant_retries)
                    entry.grant_retries += 1
                    entry.renew_deadline = now + delay
                else:
                    callbacks.add_pushed(entry.events, False)
                    entry.has_place = False
                    delay = self._jittered_delay(entry.grant_retries)
                    entry.grant_retries += 1
                    entry.grant_retry_deadline = now + delay
                    entry.subscribe_pending = False
                self._cond.notify_all()
            else:
                conn_to_send = self._conn
                if is_renew:
                    if _grant_remaining_seconds(grant, self._wall_clock()) > 0:
                        entry.grant_retries = 0
                    payload = {"type": "renew", "grant": grant["token"]}
                    self._schedule_renew_locked(entry, now)
                else:
                    payload = {
                        "type": "subscribe",
                        "subscription": entry.name,
                        "channel": entry.target.channel,
                        "grant": grant["token"],
                    }
                self._cond.notify_all()

        if conn_to_send is not None and payload is not None:
            if not _send_json_quietly(conn_to_send, payload):
                self._drop_connection_object(conn_to_send, CLOSE_TRY_AGAIN_LATER)
        callbacks.flush()

    def _schedule_renew_locked(self, entry: _ChannelEntry, now: float) -> None:
        entry.renew_deadline = None
        if not entry.active or entry.grant is None:
            return
        remaining = _grant_remaining_seconds(entry.grant, self._wall_clock())
        if remaining <= 0:
            delay = self._bounded_backoff_delay(entry.grant_retries)
            entry.grant_retries += 1
        else:
            delay = remaining * GRANT_RENEW_FRACTION
        entry.renew_deadline = now + delay

    def _drop_connection_object(self, conn: _WebSocketConnection, code: int) -> None:
        callbacks = _PendingCallbacks()
        with self._cond:
            if self._conn is conn:
                self._handle_closed_locked(conn, self._conn_gen, code, callbacks)
        conn.close(code)
        callbacks.flush()

    def _handle_socket_closed(self, conn: _WebSocketConnection, gen: int, code: int) -> None:
        callbacks = _PendingCallbacks()
        with self._cond:
            self._handle_closed_locked(conn, gen, code, callbacks)
        callbacks.flush()

    def _handle_closed_locked(
        self,
        conn: _WebSocketConnection,
        gen: int,
        code: int,
        callbacks: _PendingCallbacks,
    ) -> None:
        if self._conn is not conn or gen != self._conn_gen:
            return
        self._conn = None
        self._conn_gen += 1
        self._ready = False
        self._heartbeat_seconds = 0.0
        self._clear_connection_timers_locked()
        for entry in self._entries.values():
            entry.renew_deadline = None
            entry.grant_retry_deadline = None
            entry.subscribe_pending = False
            entry.subscribe_force_fresh = False
            entry.renew_pending = False
            entry.has_place = False
            entry.grant_in_flight_id = None
            callbacks.add_pushed(entry.events, False)
        if code == CLOSE_REFUSED:
            for entry in self._entries.values():
                entry.grant = None
            self._force_fresh_hello = True
            self._refused_retries += 1
        elif code == CLOSE_EXPIRED:
            for entry in self._entries.values():
                entry.grant = None
            self._force_fresh_hello = True
        if not self._closed:
            self._schedule_reconnect_locked(self._clock())
        self._cond.notify_all()

    def _schedule_reconnect_locked(self, now: float) -> None:
        if not self._entries or self._retry_deadline is not None or self._closed:
            return
        base_delay = (
            self._jittered_delay(self._retries)
            if self._refused_retries <= MAX_REFUSED_RETRIES
            else self._slow_retry_delay()
        )
        delay = max(base_delay, self._limited_for_seconds(now))
        self._retries += 1
        self._retry_deadline = now + delay

    def _arm_idle_ping_locked(self, now: float) -> None:
        self._idle_ping_deadline = None
        self._pong_deadline = None
        if self._conn is not None and self._ready and self._heartbeat_seconds > 0:
            self._idle_ping_deadline = now + self._heartbeat_seconds

    def _limited_for_seconds(self, now: float) -> float:
        if not self._entries:
            return 0.0
        return min(entry.limited_until for entry in self._entries.values()) - now

    def _bounded_backoff_delay(self, attempt: int) -> float:
        return float(min(self._min_retry_seconds * (2 ** min(attempt, 30)), self._max_retry_seconds))

    def _jittered_delay(self, attempt: int) -> float:
        return self._random() * self._bounded_backoff_delay(attempt)

    def _slow_retry_delay(self) -> float:
        span = self._max_refused_retry_seconds - self._min_refused_retry_seconds
        return self._min_refused_retry_seconds + (self._random() * span)

    def _ordered_entries_locked(self) -> list[_ChannelEntry]:
        entries = list(self._entries.values())
        if len(entries) <= 1 or self._last_seed_name is None:
            return entries
        for idx, entry in enumerate(entries):
            if entry.name == self._last_seed_name:
                start = (idx + 1) % len(entries)
                return entries[start:] + entries[:start]
        return entries


def _format_host_header(host: str, port: int, default_port: int) -> str:
    formatted_host = f"[{host}]" if ":" in host else host
    return formatted_host if port == default_port else f"{formatted_host}:{port}"


def _build_handshake_request(
    path: str,
    host_header: str,
    sec_key: str,
    origin: str | None,
    headers: Mapping[str, str] | None,
) -> bytes:
    lines = [
        f"GET {path} HTTP/1.1",
        f"Host: {host_header}",
        "Upgrade: websocket",
        "Connection: Upgrade",
        f"Sec-WebSocket-Key: {sec_key}",
        "Sec-WebSocket-Version: 13",
    ]
    if origin is not None:
        _reject_header_crlf("origin", origin)
        lines.append(f"Origin: {origin}")
    if headers is not None:
        reserved = {"host", "upgrade", "connection", "sec-websocket-key", "sec-websocket-version", "origin"}
        for key, value in headers.items():
            _reject_header_crlf("header name", key)
            _reject_header_crlf("header value", value)
            if key.lower() not in reserved:
                lines.append(f"{key}: {value}")
    lines.append("")
    lines.append("")
    return "\r\n".join(lines).encode("latin-1")


def _reject_header_crlf(label: str, value: str) -> None:
    if "\r" in value or "\n" in value:
        raise ValueError(f"WebSocket handshake {label} must not contain CR or LF characters")


def _read_http_headers(sock: socket.socket) -> tuple[bytes, bytes]:
    data = bytearray()
    while True:
        marker = data.find(b"\r\n\r\n")
        if marker != -1:
            return (bytes(data[:marker]), bytes(data[marker + 4 :]))
        if len(data) >= DEFAULT_MAX_HEADER_BYTES:
            raise WebSocketHandshakeError("WebSocket handshake response headers exceed limit")
        chunk = sock.recv(4096)
        if not chunk:
            raise WebSocketHandshakeError("WebSocket handshake ended before response headers")
        data.extend(chunk)


def _validate_handshake_response(raw_headers: bytes, sec_key: str) -> None:
    lines = raw_headers.decode("latin-1").split("\r\n")
    if not lines:
        raise WebSocketHandshakeError("empty WebSocket handshake response")
    parts = lines[0].split(" ", 2)
    if len(parts) < 2 or not parts[0].startswith("HTTP/1.1") or parts[1] != "101":
        raise WebSocketHandshakeError(f"unexpected WebSocket handshake status: {lines[0]!r}")
    header_map: dict[str, str] = {}
    for line in lines[1:]:
        if ":" not in line:
            continue
        name, val = line.split(":", 1)
        header_map[name.strip().lower()] = val.strip()
    if header_map.get("upgrade", "").lower() != "websocket":
        raise WebSocketHandshakeError("missing Upgrade: websocket header")
    conn_tokens = {tok.strip().lower() for tok in header_map.get("connection", "").split(",")}
    if "upgrade" not in conn_tokens:
        raise WebSocketHandshakeError("missing Connection: Upgrade header")
    expected_accept = base64.b64encode(hashlib.sha1(f"{sec_key}{_WS_GUID}".encode("ascii")).digest()).decode("ascii")
    if header_map.get("sec-websocket-accept") != expected_accept:
        raise WebSocketHandshakeError("invalid Sec-WebSocket-Accept header")


def _encode_masked_frame(opcode: int, payload: bytes) -> bytes:
    header = bytearray()
    header.append(0x80 | (opcode & 0x0F))
    length = len(payload)
    if length < 126:
        header.append(0x80 | length)
    elif length <= 0xFFFF:
        header.append(0x80 | 126)
        header.extend(struct.pack("!H", length))
    else:
        header.append(0x80 | 127)
        header.extend(struct.pack("!Q", length))
    mask = os.urandom(4)
    header.extend(mask)
    if payload:
        masked = bytes(b ^ mask[idx & 3] for idx, b in enumerate(payload))
        return bytes(header) + masked
    return bytes(header)


def _parse_close_code(payload: bytes) -> int:
    if len(payload) >= 2:
        code = int(struct.unpack("!H", payload[:2])[0])
        return code
    return CLOSE_NO_STATUS


def _close_socket_quietly(sock: socket.socket) -> None:
    try:
        sock.shutdown(socket.SHUT_RDWR)
    except OSError:
        pass
    try:
        sock.close()
    except OSError:
        pass


def _send_json_quietly(conn: _WebSocketConnection, frame: Mapping[str, Any]) -> bool:
    try:
        conn.send_text(json.dumps(frame, separators=(",", ":")))
        return True
    except OSError:
        return False


def _parse_frame(raw: str) -> dict[str, Any] | None:
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return None
    if not isinstance(parsed, dict):
        return None
    return cast(dict[str, Any], parsed)


def _grant_remaining_seconds(grant: AppRealtimeGrant, wall_now: float) -> float:
    expires_at = grant.get("expiresAt")
    if not isinstance(expires_at, str) or not expires_at:
        return 0.0
    try:
        parsed = datetime.fromisoformat(expires_at)
    except ValueError:
        return 0.0
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.timestamp() - wall_now
