from __future__ import annotations

import json
import pathlib
import sys
import types
import unittest
from collections.abc import Callable
from dataclasses import asdict
from unittest import mock

from custd.credential_entries import CredentialEntries, _parse_manifest, windows_credential_target
from custd.native_sign_in import KeyringNativeTokenStore, NativeStoredTokens

ACCOUNT = "client"
WINDOWS_TARGET_FIXTURE = json.loads(
    (pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures" / "native-credential.json").read_text("utf-8")
)["windowsTarget"]


class StoppedError(Exception):
    """The credential store stopped, as a crash would."""


class LimitedKeyring(types.ModuleType):
    """A keyring with the Windows size limit for UTF-16 entries that can stop at one write."""

    def __init__(self, values: dict[str, str] | None = None, stop_at: int = 0) -> None:
        super().__init__("keyring")
        self.values = dict(values or {})
        self.writes = 0
        self.stop_at = stop_at

    def get_password(self, _service: str, account: str) -> str | None:
        return self.values.get(account)

    def set_password(self, _service: str, account: str, value: str) -> None:
        if len(value.encode("utf-16-le")) > 2560:
            raise ValueError("the stub received bad data")
        self._count_write()
        self.values[account] = value

    def delete_password(self, _service: str, account: str) -> None:
        self._count_write()
        del self.values[account]

    def _count_write(self) -> None:
        self.writes += 1
        if self.stop_at and self.writes >= self.stop_at:
            raise StoppedError


class HookedKeyring(LimitedKeyring):
    """A keyring that runs a hook before one write, as another process would."""

    hook_at = 0
    hook: Callable[[], None] | None = None

    def _count_write(self) -> None:
        hook = self.hook
        if hook is not None and self.writes + 1 >= self.hook_at:
            self.hook = None
            hook()
        super()._count_write()


def save_as_v3203(keyring: LimitedKeyring, credential: str) -> None:
    """The save of v3.203.0, which takes no lock."""
    store = entries(keyring)
    current = _parse_manifest(keyring.values.get(ACCOUNT, ""))
    slot, replaced = ("b", "a") if current is not None and current.slot == "a" else ("a", "b")
    manifest = store._write_parts(slot, credential)
    keyring.set_password("", ACCOUNT, json.dumps(asdict(manifest)))
    store._clear_slot(replaced)


def large(letter: str) -> str:
    return letter * 5000


def entries(keyring: LimitedKeyring) -> CredentialEntries:
    return CredentialEntries(keyring, "custd-sdk-test", ACCOUNT)


class CredentialEntriesTest(unittest.TestCase):
    def test_large_credential_fits_the_limit_and_is_replaced_and_cleared(self) -> None:
        keyring = LimitedKeyring()
        for credential in (large("a"), large("b"), large("é"), "small"):
            entries(keyring).save(credential)
            self.assertEqual(entries(keyring).load(), credential)
        self.assertEqual(keyring.values, {ACCOUNT: "small"})

        entries(keyring).save(large("a"))
        entries(keyring).clear()
        self.assertEqual(keyring.values, {})

    def test_single_entry_from_an_earlier_version_still_reads(self) -> None:
        self.assertEqual(entries(LimitedKeyring({ACCOUNT: large("a")})).load(), large("a"))

    def test_interrupted_save_keeps_a_whole_credential_and_clear_removes_every_part(self) -> None:
        saved = LimitedKeyring()
        entries(saved).save(large("a"))
        stop_at = 0
        finished = False
        while not finished:
            stop_at += 1
            keyring = LimitedKeyring(saved.values, stop_at)
            want = large("b")
            try:
                entries(keyring).save(large("b"))
            except StoppedError:
                want = large("a")
            finished = keyring.writes < stop_at
            with self.subTest(stop_at=stop_at):
                self.assertEqual(entries(keyring).load(), want)
                keyring.stop_at = 0
                entries(keyring).clear()
                self.assertEqual(keyring.values, {})

    def test_damaged_part_reads_as_signed_out(self) -> None:
        for damaged in ("mixed", None):
            keyring = LimitedKeyring()
            entries(keyring).save(large("a"))
            del keyring.values[f"{ACCOUNT}#c#1"]
            if damaged is not None:
                keyring.values[f"{ACCOUNT}#c#1"] = damaged
            with self.subTest(damaged=damaged):
                self.assertIsNone(entries(keyring).load())

    def test_save_is_safe_against_an_earlier_version_saving_at_the_same_time(self) -> None:
        def save(keyring: LimitedKeyring, credential: str) -> None:
            entries(keyring).save(credential)

        for paused, other in ((save, save_as_v3203), (save_as_v3203, save)):
            for first in (save, save_as_v3203):
                hook_at = 0
                finished = False
                while not finished:
                    hook_at += 1
                    keyring = HookedKeyring()
                    first(keyring, large("0"))
                    keyring.hook_at = keyring.writes + hook_at
                    keyring.hook = lambda keyring=keyring, other=other: other(keyring, large("2"))
                    paused(keyring, large("1"))
                    finished = keyring.hook is not None
                    with self.subTest(paused=paused, first=first, hook_at=hook_at):
                        self.assertIn(entries(keyring).load(), (large("1"), large("2")))


class KeyringNativeTokenStoreTest(unittest.TestCase):
    TOKENS: NativeStoredTokens = {"accessToken": "t" * 4096, "refreshToken": "rt", "expiresAt": 7.0}

    def test_store_keeps_a_token_larger_than_one_entry(self) -> None:
        keyring = LimitedKeyring()
        store = KeyringNativeTokenStore("custd-sdk-test")
        with mock.patch.dict(sys.modules, {"keyring": keyring}):
            store.save(ACCOUNT, self.TOKENS)
            self.assertEqual(store.load(ACCOUNT), self.TOKENS)
            store.clear(ACCOUNT)
            self.assertIsNone(store.load(ACCOUNT))
            store.clear(ACCOUNT)

    def test_clear_reports_a_credential_it_could_not_remove(self) -> None:
        keyring = LimitedKeyring({ACCOUNT: "{}"}, stop_at=1)
        with mock.patch.dict(sys.modules, {"keyring": keyring}), self.assertRaises(StoppedError):
            KeyringNativeTokenStore("custd-sdk-test").clear(ACCOUNT)

    def test_reads_go_keyring_macos_wrapped_single_and_split_entries(self) -> None:
        import base64

        small = '{"accessToken":"at-go","refreshToken":"rt-go","expiresAt":1766780000}'
        b64_wrapped = "go-keyring-base64:" + base64.b64encode(small.encode()).decode()
        hex_wrapped = "go-keyring-encoded:" + small.encode().hex()
        self.assertEqual(entries(LimitedKeyring({ACCOUNT: b64_wrapped})).load(), small)
        self.assertEqual(entries(LimitedKeyring({ACCOUNT: hex_wrapped})).load(), small)

        payload = json.dumps({"accessToken": "g" * 4000, "refreshToken": "rt-go", "expiresAt": 1766780000})
        raw = LimitedKeyring()
        entries(raw).save(payload)
        wrapped = LimitedKeyring(
            {k: "go-keyring-base64:" + base64.b64encode(v.encode()).decode() for k, v in raw.values.items()}
        )
        self.assertEqual(entries(wrapped).load(), payload)

    def test_windows_uses_canonical_target_with_legacy_fallback_and_delete(self) -> None:
        service = WINDOWS_TARGET_FIXTURE["service"]
        account = WINDOWS_TARGET_FIXTURE["account"]
        target = WINDOWS_TARGET_FIXTURE["target"]
        self.assertEqual(windows_credential_target(service, account), target)

        class KeyedKeyring(types.ModuleType):
            def __init__(self) -> None:
                super().__init__("keyring")
                self.values: dict[tuple[str, str], str] = {}

            def get_password(self, svc: str, user: str) -> str | None:
                return self.values.get((svc, user))

            def set_password(self, svc: str, user: str, value: str) -> None:
                self.values[(svc, user)] = value

            def delete_password(self, svc: str, user: str) -> None:
                del self.values[(svc, user)]

        keyring = KeyedKeyring()
        legacy_payload = json.dumps({"accessToken": "at-old", "refreshToken": "rt-old", "expiresAt": 100})
        keyring.values[(service, account)] = legacy_payload
        store = KeyringNativeTokenStore(service)
        with mock.patch.dict(sys.modules, {"keyring": keyring}), mock.patch.object(sys, "platform", "win32"):
            self.assertEqual(
                store.load(account),
                {"accessToken": "at-old", "refreshToken": "rt-old", "expiresAt": 100.0},
            )
            fresh: NativeStoredTokens = {"accessToken": "at-new", "refreshToken": "rt-new", "expiresAt": 200.0}
            store.save(account, fresh)
            self.assertIn((target, account), keyring.values)
            self.assertEqual(store.load(account), fresh)
            store.clear(account)
            self.assertEqual(keyring.values, {})


if __name__ == "__main__":
    unittest.main()
