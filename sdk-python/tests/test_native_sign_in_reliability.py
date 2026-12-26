"""Native sign-in when sessions and processes share one stored login."""

from __future__ import annotations

import json
import pathlib
import sys
import tempfile
import threading
import time
import unittest
import urllib.parse
import urllib.request
from collections.abc import Callable
from typing import Any
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from custd.native_sign_in import KeyringNativeTokenStore, MemoryNativeTokenStore, NativeStoredTokens, NativeTokenStore
from test_credential_entries import LimitedKeyring
from test_native_sign_in import FakeOpener, FakeResponse, session

ACCOUNT = "native-client-1"
FIXTURE: dict[str, Any] = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "native-credential.json").read_text("utf-8")
)


class RefreshOpener(FakeOpener):
    """Answers every refresh with a new login after running a callback."""

    def __init__(self, on_refresh: Callable[[], None]) -> None:
        super().__init__()
        self.on_refresh = on_refresh

    def __call__(self, request: urllib.request.Request, timeout: Any = None) -> FakeResponse:
        response = super().__call__(request, timeout)
        self.on_refresh()
        return response


def expiring_store() -> MemoryNativeTokenStore:
    store = MemoryNativeTokenStore()
    store.save(ACCOUNT, {"accessToken": "old", "expiresAt": 0.0, "refreshToken": "refresh-0"})
    return store


class SharedLoginTest(unittest.TestCase):
    def test_sign_out_during_a_refresh_stays_signed_out(self) -> None:
        store = expiring_store()
        started, finish = threading.Event(), threading.Event()

        def pause() -> None:
            started.set()
            finish.wait(5)

        refresh = threading.Thread(target=session(store, RefreshOpener(pause)).access_token)
        sign_out = threading.Thread(target=session(store, FakeOpener()).sign_out)
        refresh.start()
        self.assertTrue(started.wait(5))
        sign_out.start()
        time.sleep(0.05)
        finish.set()
        refresh.join(5)
        sign_out.join(5)
        self.assertIsNone(store.load(ACCOUNT))

    def test_refresh_keeps_what_another_writer_stored_meanwhile(self) -> None:
        # A version without the shared lock writes while this refresh is running.
        other: NativeStoredTokens = {
            "accessToken": "other",
            "expiresAt": time.time() + 3600,
            "refreshToken": "refresh-other",
        }
        store = expiring_store()
        opener = RefreshOpener(lambda: store.save(ACCOUNT, other))
        self.assertEqual("other", session(store, opener).access_token())
        self.assertEqual(other, store.load(ACCOUNT))

        store = expiring_store()
        with self.assertRaisesRegex(RuntimeError, "not signed in"):
            session(store, RefreshOpener(lambda: store.clear(ACCOUNT))).access_token()
        self.assertIsNone(store.load(ACCOUNT))

    def test_sessions_sharing_a_login_refresh_it_once(self) -> None:
        store = expiring_store()
        opener = RefreshOpener(lambda: time.sleep(0.02))
        answers: list[str] = []
        threads = [
            threading.Thread(target=lambda: answers.append(session(store, opener).access_token())) for _ in range(8)
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(5)
        self.assertEqual(["access-1"] * 8, answers)
        self.assertEqual(1, len(opener.calls))

    def test_the_lock_is_free_while_the_person_signs_in(self) -> None:
        store = MemoryNativeTokenStore()

        def announce(url: str) -> None:
            session(store, FakeOpener()).sign_out()
            query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
            callback = f"{query['redirect_uri'][0]}?code=code-1&state={query['state'][0]}"
            urllib.request.urlopen(callback, timeout=5).read()

        self.assertEqual("access-1", session(store, FakeOpener()).sign_in(announce))


class StoredCredentialFormatTest(unittest.TestCase):
    def test_every_sdk_shares_one_format_and_reads_the_earlier_ones(self) -> None:
        store: NativeTokenStore = KeyringNativeTokenStore("custd-sdk-test")
        for group, refresh in (("readable", "rt-1"), ("readableWithoutRefresh", "")):
            want = {**FIXTURE["tokens"], "refreshToken": refresh}
            for name, encoded in FIXTURE[group].items():
                keyring = LimitedKeyring({ACCOUNT: encoded})
                with self.subTest(name=name), mock.patch.dict(sys.modules, {"keyring": keyring}):
                    loaded = store.load(ACCOUNT)
                    self.assertEqual(want, loaded)
                    assert loaded is not None
                    store.save(ACCOUNT, loaded)
                    self.assertEqual(json.loads(FIXTURE[group]["shared"]), json.loads(keyring.values[ACCOUNT]))

    def test_an_unreadable_credential_is_signed_out(self) -> None:
        for encoded in FIXTURE["unreadable"]:
            with (
                self.subTest(encoded=encoded),
                mock.patch.dict(sys.modules, {"keyring": LimitedKeyring({ACCOUNT: encoded})}),
            ):
                self.assertIsNone(KeyringNativeTokenStore("custd-sdk-test").load(ACCOUNT))


class KeyringSessionTest(unittest.TestCase):
    def test_a_keyring_session_signs_in_and_out_with_the_shared_lock_file(self) -> None:
        with tempfile.TemporaryDirectory() as home:
            environment = mock.patch.dict("os.environ", {"HOME": home, "USERPROFILE": home})
            with environment, mock.patch.dict(sys.modules, {"keyring": LimitedKeyring()}):
                store = KeyringNativeTokenStore(FIXTURE["lock"]["service"])
                store.save(ACCOUNT, {"accessToken": "old", "expiresAt": 0.0, "refreshToken": "refresh-0"})
                entry = session(store, FakeOpener())
                self.assertEqual("access-1", entry.access_token())
                entry.sign_out()
                self.assertFalse(entry.is_signed_in())
                with store.lock_account(FIXTURE["lock"]["account"]):
                    self.assertTrue((pathlib.Path(home) / FIXTURE["lock"]["file"]).is_file())


if __name__ == "__main__":
    unittest.main()
