from __future__ import annotations

import sys
import types
import unittest
from unittest import mock

from custd.credential_entries import CredentialEntries
from custd.native_sign_in import KeyringNativeTokenStore, NativeStoredTokens

ACCOUNT = "client"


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
            del keyring.values[f"{ACCOUNT}#a#1"]
            if damaged is not None:
                keyring.values[f"{ACCOUNT}#a#1"] = damaged
            with self.subTest(damaged=damaged):
                self.assertIsNone(entries(keyring).load())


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


if __name__ == "__main__":
    unittest.main()
