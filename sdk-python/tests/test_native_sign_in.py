"""Native sign-in helper flows and the native/client-release admin operations."""

import io
import json
import pathlib
import sys
import time
import unittest
import urllib.error
import urllib.parse
import urllib.request
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.native_sign_in import (
    MemoryNativeTokenStore,
    NativeDeviceInstructions,
    NativeSignIn,
    NativeStoredTokens,
    NativeTokenStore,
)

NATIVE: dict[str, Any] = {
    "issuer": "https://issuer.example.com",
    "authorizationEndpoint": "https://issuer.example.com/oauth2/authorize",
    "tokenEndpoint": "https://issuer.example.com/oauth2/token",
    "clientId": "native-client-1",
    "audience": "app-native",
    "redirectUris": ["http://localhost/callback"],
    "endSessionEndpoint": "https://issuer.example.com/oauth2/logout",
    "deviceEndpoint": "https://issuer.example.com/oauth2/device_authorization",
    "customScheme": "donewhen",
}

TOKEN_BODY = {"access_token": "access-1", "refresh_token": "refresh-1", "expires_in": 3600}


class FakeResponse:
    def __init__(self, body: bytes):
        self._body = body

    def __enter__(self) -> "FakeResponse":
        return self

    def __exit__(self, *args: Any) -> None:
        return None

    def read(self) -> bytes:
        return self._body


def oauth_error(code: int, error: str) -> urllib.error.HTTPError:
    body = json.dumps({"error": error}).encode("utf-8")
    return urllib.error.HTTPError("https://issuer.example.com/oauth2/token", code, error, {}, io.BytesIO(body))


class FakeOpener:
    """Routes discovery, device authorization and token posts by URL and grant."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict[str, str]]] = []
        self.device_polls: list[Any] = []

    def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
        form: dict[str, str] = {}
        if request.data:
            form = {k: v[0] for k, v in urllib.parse.parse_qs(request.data.decode("ascii")).items()}
        self.calls.append((request.get_method(), request.full_url, form))
        url = request.full_url
        if url.endswith("/.well-known/custd.json"):
            return FakeResponse(json.dumps({"nativeSignIn": NATIVE}).encode("utf-8"))
        if url.endswith("/.well-known/openid-configuration"):
            return FakeResponse(b"{}")
        if "device_authorization" in url:
            return FakeResponse(
                json.dumps(
                    {
                        "device_code": "device-1",
                        "user_code": "ABCD-EFGH",
                        "verification_uri": "https://issuer.example.com/device",
                        "expires_in": 600,
                        "interval": 1,
                    }
                ).encode("utf-8")
            )
        if form.get("grant_type") == "refresh_token" and form.get("refresh_token") == "refresh-dead":
            raise oauth_error(400, "invalid_grant")
        if form.get("grant_type") == "urn:ietf:params:oauth:grant-type:device_code":
            outcome = self.device_polls.pop(0)
            if isinstance(outcome, Exception):
                raise outcome
            return FakeResponse(json.dumps(outcome).encode("utf-8"))
        return FakeResponse(json.dumps(TOKEN_BODY).encode("utf-8"))


class RefusingStore(MemoryNativeTokenStore):
    def save(self, account: str, tokens: NativeStoredTokens) -> None:
        raise RuntimeError("custd: no keychain available")


def session(store: NativeTokenStore, opener: FakeOpener) -> NativeSignIn:
    return NativeSignIn(native=NATIVE, store=store, opener=opener)  # type: ignore[arg-type]


class NativeSignInTest(unittest.TestCase):
    def test_open_reads_the_discovery_block(self) -> None:
        entry = NativeSignIn.open("https://app.example.com/", store=MemoryNativeTokenStore(), opener=FakeOpener())
        self.assertEqual("native-client-1", entry.native["clientId"])

    def test_open_without_native_sign_in_declared_refuses(self) -> None:
        class EmptyOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                return FakeResponse(b"{}")

        with self.assertRaises(RuntimeError):
            NativeSignIn.open("https://app.example.com", store=MemoryNativeTokenStore(), opener=EmptyOpener())

    def test_sign_in_refreshes_a_stored_credential_before_any_browser(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "old", "expiresAt": 1.0, "refreshToken": "refresh-0"})
        opener = FakeOpener()
        announced: list[str] = []

        token = session(store, opener).sign_in(announced.append)

        self.assertEqual("access-1", token)
        self.assertEqual([], announced)
        self.assertEqual("refresh_token", opener.calls[-1][2]["grant_type"])

    def test_sign_in_browser_flow_completes_through_the_loopback_callback(self) -> None:
        store = MemoryNativeTokenStore()
        opener = FakeOpener()

        def announce(url: str) -> None:
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            redirect = query["redirect_uri"][0] + "?code=code-1&state=" + query["state"][0]
            urllib.request.urlopen(redirect, timeout=5).read()

        token = session(store, opener).sign_in(announce)

        self.assertEqual("access-1", token)
        token_post = opener.calls[-1][2]
        self.assertEqual("authorization_code", token_post["grant_type"])
        self.assertEqual("code-1", token_post["code"])
        self.assertTrue(token_post["code_verifier"])

    def test_sign_in_with_a_dead_refresh_falls_back_to_the_browser(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "old", "expiresAt": 1.0, "refreshToken": "refresh-dead"})
        opener = FakeOpener()
        announced: list[str] = []

        def announce(url: str) -> None:
            announced.append(url)
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            redirect = query["redirect_uri"][0] + "?code=code-1&state=" + query["state"][0]
            urllib.request.urlopen(redirect, timeout=5).read()

        self.assertEqual("access-1", session(store, opener).sign_in(announce))
        self.assertEqual(1, len(announced))

    def test_sign_in_refuses_before_the_browser_when_the_store_cannot_write(self) -> None:
        announced: list[str] = []

        with self.assertRaises(RuntimeError):
            session(RefusingStore(), FakeOpener()).sign_in(announced.append)

        self.assertEqual([], announced)

    def test_access_token_refreshes_only_near_expiry(self) -> None:
        store = MemoryNativeTokenStore()
        opener = FakeOpener()
        entry = session(store, opener)
        store.save(
            "native-client-1",
            {"accessToken": "fresh", "expiresAt": time.time() + 3600, "refreshToken": "refresh-0"},
        )
        self.assertEqual("fresh", entry.access_token())
        self.assertEqual([], opener.calls)

        store.save("native-client-1", {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-0"})
        self.assertEqual("access-1", entry.access_token())
        self.assertEqual("refresh_token", opener.calls[-1][2]["grant_type"])

    def test_access_token_preserves_stored_tokens_on_network_error(self) -> None:
        store = MemoryNativeTokenStore()
        original: NativeStoredTokens = {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-0"}
        store.save("native-client-1", original)

        class NetworkFailOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                raise urllib.error.URLError("connection timed out")

        entry = session(store, NetworkFailOpener())
        with self.assertRaises(urllib.error.URLError):
            entry.access_token()

        self.assertTrue(entry.is_signed_in())
        self.assertEqual(original, store.load("native-client-1"))

    def test_access_token_and_sign_in_preserve_stored_tokens_on_503(self) -> None:
        store = MemoryNativeTokenStore()
        original: NativeStoredTokens = {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-0"}
        store.save("native-client-1", original)

        class UnavailableOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                raise oauth_error(503, "temporarily_unavailable")

        entry = session(store, UnavailableOpener())
        entry.timeout = 0.05
        with self.assertRaises(RuntimeError):
            entry.access_token()
        self.assertEqual(original, store.load("native-client-1"))

        announced: list[str] = []
        with self.assertRaises(RuntimeError):
            entry.sign_in(announced.append)
        self.assertEqual([], announced)
        self.assertEqual(original, store.load("native-client-1"))

    def test_access_token_clears_stored_tokens_on_invalid_grant_when_unchanged(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-dead"})
        entry = session(store, FakeOpener())

        with self.assertRaises(RuntimeError):
            entry.access_token()

        self.assertFalse(entry.is_signed_in())
        self.assertIsNone(store.load("native-client-1"))

    def test_access_token_returns_reloaded_token_on_invalid_grant_when_rotated_by_another_process(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-dead"})
        rotated: NativeStoredTokens = {
            "accessToken": "access-from-other-process",
            "expiresAt": time.time() + 3600,
            "refreshToken": "refresh-rotated",
        }

        class RacingOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                store.save("native-client-1", rotated)
                raise oauth_error(400, "invalid_grant")

        entry = session(store, RacingOpener())
        self.assertEqual("access-from-other-process", entry.access_token())
        self.assertEqual(rotated, store.load("native-client-1"))

    def test_access_token_returns_reloaded_token_on_invalid_grant_when_access_token_is_now_fresh(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-dead"})
        refreshed: NativeStoredTokens = {
            "accessToken": "fresh-access-same-refresh",
            "expiresAt": time.time() + 3600,
            "refreshToken": "refresh-dead",
        }

        class RacingOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                store.save("native-client-1", refreshed)
                raise oauth_error(400, "invalid_grant")

        entry = session(store, RacingOpener())
        self.assertEqual("fresh-access-same-refresh", entry.access_token())
        self.assertEqual(refreshed, store.load("native-client-1"))

    def test_sign_in_returns_reloaded_token_on_invalid_grant_when_rotated_by_another_process(self) -> None:
        store = MemoryNativeTokenStore()
        store.save("native-client-1", {"accessToken": "stale", "expiresAt": 1.0, "refreshToken": "refresh-dead"})
        rotated: NativeStoredTokens = {
            "accessToken": "access-from-other-process",
            "expiresAt": time.time() + 3600,
            "refreshToken": "refresh-rotated",
        }

        class RacingOpener(FakeOpener):
            def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
                store.save("native-client-1", rotated)
                raise oauth_error(400, "invalid_grant")

        announced: list[str] = []
        entry = session(store, RacingOpener())
        entry.timeout = 0.05
        self.assertEqual("access-from-other-process", entry.sign_in(announced.append))
        self.assertEqual([], announced)
        self.assertEqual(rotated, store.load("native-client-1"))

    def test_sign_in_clears_revoked_unexpired_credential_and_reopens_browser(self) -> None:
        store = MemoryNativeTokenStore()
        store.save(
            "native-client-1",
            {"accessToken": "revoked-unexpired", "expiresAt": time.time() + 3600, "refreshToken": "refresh-dead"},
        )
        opener = FakeOpener()
        announced: list[str] = []

        def announce(url: str) -> None:
            announced.append(url)
            self.assertIsNone(store.load("native-client-1"))
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            redirect = query["redirect_uri"][0] + "?code=code-1&state=" + query["state"][0]
            urllib.request.urlopen(redirect, timeout=5).read()

        token = session(store, opener).sign_in(announce)
        self.assertEqual("access-1", token)
        self.assertEqual(1, len(announced))

    def test_probe_store_uses_dedicated_probe_account_and_preserves_concurrent_login(self) -> None:
        inner = MemoryNativeTokenStore()
        saves: list[str] = []
        clears: list[str] = []
        probe_sizes: list[int] = []
        concurrent: NativeStoredTokens = {
            "accessToken": "concurrent-login",
            "expiresAt": time.time() + 3600,
            "refreshToken": "refresh-concurrent",
        }

        class TrackingStore:
            def load(self, account: str) -> NativeStoredTokens | None:
                return inner.load(account)

            def save(self, account: str, tokens: NativeStoredTokens) -> None:
                saves.append(account)
                inner.save(account, tokens)
                if tokens["accessToken"].startswith("probe"):
                    probe_sizes.append(len(tokens["accessToken"]))
                    inner.save("native-client-1", concurrent)

            def clear(self, account: str) -> None:
                clears.append(account)
                inner.clear(account)

        entry = session(TrackingStore(), FakeOpener())
        entry._probe_store()

        self.assertEqual(concurrent, inner.load("native-client-1"))
        self.assertNotIn("native-client-1", saves)
        self.assertNotIn("native-client-1", clears)
        self.assertIsNone(inner.load("native-client-1-probe"))
        # A token signed with a 4096-bit key is over 3000 characters.
        self.assertGreaterEqual(probe_sizes[0], 4096)

    def test_sign_out_clears_the_stored_credential(self) -> None:
        store = MemoryNativeTokenStore()
        store.save(
            "native-client-1",
            {"accessToken": "fresh", "expiresAt": time.time() + 3600, "refreshToken": "refresh-0"},
        )
        entry = session(store, FakeOpener())

        self.assertTrue(entry.is_signed_in())
        entry.sign_out()
        self.assertFalse(entry.is_signed_in())

    def test_device_flow_polls_through_pending_until_the_token_lands(self) -> None:
        store = MemoryNativeTokenStore()
        opener = FakeOpener()
        opener.device_polls = [oauth_error(400, "authorization_pending"), TOKEN_BODY]
        shown: list[NativeDeviceInstructions] = []

        with mock.patch.object(time, "sleep", lambda _seconds: None):
            token = session(store, opener).sign_in_device(shown.append)

        self.assertEqual("access-1", token)
        self.assertEqual("ABCD-EFGH", shown[0].user_code)


class RecordingTransport:
    def __init__(self, body: Any):
        self.body = body
        self.calls: list[dict[str, Any]] = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append({"method": method, "url": url, "payload": payload, "headers": headers})
        return {"status": 200, "body": self.body}


class NativeAndClientReleaseAdminTest(unittest.TestCase):
    def test_set_native_sign_in_posts_to_the_app_action_with_idempotency(self) -> None:
        transport = RecordingTransport({})
        auth = CustdClient(base_url="http://localhost:8080", token="t", admin_transport=transport).admin.auth_projects

        with self.assertRaises(ValueError):
            auth.set_app_native_sign_in("acme", {"enabled": True, "expectedRevision": 3})

        auth.set_app_native_sign_in(
            "acme",
            {"enabled": True, "expectedRevision": 3, "customScheme": "donewhen"},
            {"idempotency_key": "idem-1"},
        )

        self.assertEqual("POST", transport.calls[0]["method"])
        self.assertEqual(
            "http://localhost:8080/api/v1/admin/apps/acme/native-sign-in",
            transport.calls[0]["url"],
        )
        self.assertEqual(
            {"enabled": True, "expectedRevision": 3, "customScheme": "donewhen"},
            transport.calls[0]["payload"],
        )

    def test_client_release_operations_hit_the_environment_paths(self) -> None:
        transport = RecordingTransport({"releases": []})
        auth = CustdClient(base_url="http://localhost:8080", token="t", admin_transport=transport).admin.auth_projects
        base = "http://localhost:8080/api/v1/admin/auth-projects/p/environments/e/client-releases"

        auth.list_client_releases("p", "e", limit=3)
        auth.create_client_release("p", "e", {"version": "1.2.0", "files": []})
        auth.upload_client_release_file("p", "e", "r", "darwin", "arm64", "app.bin", b"bytes")
        auth.verify_client_release("p", "e", "r")
        auth.withdraw_client_release("p", "e", "r")

        self.assertEqual(
            [
                ("GET", base + "?limit=3"),
                ("POST", base),
                ("POST", base + "/r/files/darwin/arm64/app.bin"),
                ("POST", base + "/r/verify"),
                ("POST", base + "/r/withdraw"),
            ],
            [(call["method"], call["url"]) for call in transport.calls],
        )
        self.assertEqual(b"bytes", transport.calls[2]["payload"])
        self.assertEqual("application/octet-stream", transport.calls[2]["headers"]["Content-Type"])


if __name__ == "__main__":
    unittest.main()
