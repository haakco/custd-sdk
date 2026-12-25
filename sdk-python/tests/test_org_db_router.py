"""Unit tests for OrgDBRouter."""

from __future__ import annotations

import json
import os
import tempfile
import threading
import unittest
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from unittest.mock import patch

from custd.application_token_verifier import ApplicationPrincipal
from custd.org_db_router import (
    DEFAULT_ORG_DB_IDLE_TTL_SECONDS,
    DEFAULT_ORG_DB_REFRESH_INTERVAL_SECONDS,
    ENV_HOSTING_DATABASE_CREDENTIALS_DIR,
    ORG_DATABASE_SCHEMA_VERSION,
    OrgDatabaseCredential,
    OrgDatabaseInvalidKeyError,
    OrgDatabaseRouterClosedError,
    OrgDatabaseUnavailableError,
    OrgDBRouter,
    OrgDBRouterConfig,
    default_org_db_router_config,
)


@dataclass
class _FakeHandle:
    handle_id: int
    key: str
    version: int
    url: str
    closed: bool = False


class _Tracker:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.seq = 0
        self.opened: list[_FakeHandle] = []
        self.closed: list[_FakeHandle] = []
        self.on_open = None

    def open(self, cred: OrgDatabaseCredential) -> _FakeHandle:
        if callable(self.on_open):
            self.on_open(cred)
        with self.lock:
            self.seq += 1
            handle = _FakeHandle(self.seq, cred.key, cred.credential_version, cred.url)
            self.opened.append(handle)
            return handle

    def close(self, handle: _FakeHandle) -> None:
        handle.closed = True
        with self.lock:
            self.closed.append(handle)


def _sample_cred(key: str, version: int, secret: str) -> dict[str, object]:
    return {
        "schemaVersion": ORG_DATABASE_SCHEMA_VERSION,
        "key": key,
        "databaseUuid": "0198a3b2-0000-7000-8000-000000000001",
        "engine": "postgres",
        "host": "pg.internal",
        "port": 5432,
        "database": key,
        "user": f"app_{key}",
        "password": secret,
        "url": f"postgres://app_{key}:{secret}@pg.internal:5432/{key}?sslmode=require",
        "tlsCaPath": "/run/hosting/ca.crt",
        "credentialVersion": version,
        "desiredGeneration": version,
    }


def _write_cred(directory: Path, key: str, payload: dict[str, object]) -> None:
    raw = json.dumps(payload).encode("utf-8")
    target = directory / f"{key}.json"
    tmp = directory / f".{key}.json.tmp"
    tmp.write_bytes(raw)
    os.replace(tmp, target)


class OrgDBRouterTest(unittest.TestCase):
    def test_lazy_open_cache_hit_and_cross_org_isolation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write_cred(root, "org_a", _sample_cred("org_a", 1, "pw-a"))
            _write_cred(root, "org_b", _sample_cred("org_b", 1, "pw-b"))
            tracker = _Tracker()
            mapping = {"uuid-a": "org_a", "uuid-b": "org_b", "uuid-missing": "org_missing"}

            def mapper(org_id: str) -> str:
                if org_id not in mapping:
                    raise OrgDatabaseUnavailableError("unknown org")
                return mapping[org_id]

            with OrgDBRouter(
                OrgDBRouterConfig(dir=str(root), refresh_interval=0.0, key_for_organisation=mapper),
                tracker.open,
                tracker.close,
            ) as router:
                self.assertEqual(len(tracker.opened), 0)
                ha1 = router.for_organisation("uuid-a")
                ha2 = router.for_organisation("uuid-a")
                hb = router.for_organisation("uuid-b")
                self.assertIs(ha1, ha2)
                self.assertIsNot(ha1, hb)
                self.assertEqual(ha1.key, "org_a")
                self.assertEqual(hb.key, "org_b")
                self.assertEqual(len(tracker.opened), 2)

                with self.assertRaises(OrgDatabaseUnavailableError):
                    router.for_organisation("uuid-missing")
                self.assertIs(router.for_organisation("uuid-a"), ha1)

            self.assertTrue(ha1.closed)
            self.assertTrue(hb.closed)

    def test_rejects_invalid_keys(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tracker = _Tracker()
            router = OrgDBRouter(OrgDBRouterConfig(dir=tmp), tracker.open, tracker.close)
            invalid_keys = [
                "",
                "   ",
                "../etc",
                "_meta",
                "ORG_A",
                "org-a",
                "org.a",
                "org/a",
                "1org",
                "org_a\n",
                "a" + "b" * 63,
            ]
            for bad in invalid_keys:
                with self.subTest(bad=bad):
                    with self.assertRaises(OrgDatabaseInvalidKeyError):
                        router.for_organisation(bad)
            self.assertEqual(len(tracker.opened), 0)
            router.close()

    def test_atomic_symlink_swap_and_digest_hot_rotation(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data1 = root / "..data_1"
            data2 = root / "..data_2"
            data1.mkdir()
            data2.mkdir()
            _write_cred(data1, "org_rot", _sample_cred("org_rot", 1, "pw-v1"))
            _write_cred(data2, "org_rot", _sample_cred("org_rot", 2, "pw-v2"))
            os.symlink("..data_1", root / "..data")
            os.symlink("..data/org_rot.json", root / "org_rot.json")

            tracker = _Tracker()
            with OrgDBRouter(
                OrgDBRouterConfig(dir=str(root), refresh_interval=0.0), tracker.open, tracker.close
            ) as router:
                h1 = router.for_organisation("org_rot")
                self.assertEqual(h1.version, 1)

                # Atomic kubelet ..data symlink swap.
                os.symlink("..data_2", root / "..data_tmp")
                os.replace(root / "..data_tmp", root / "..data")
                h2 = router.for_organisation("org_rot")
                self.assertIsNot(h1, h2)
                self.assertEqual(h2.version, 2)
                self.assertTrue(h1.closed)
                self.assertFalse(h2.closed)

                # Same version, changed content digest still rotates.
                _write_cred(data2, "org_rot", _sample_cred("org_rot", 2, "pw-v2-changed"))
                h3 = router.for_organisation("org_rot")
                self.assertIsNot(h2, h3)
                self.assertTrue(h2.closed)

    def test_file_removal_and_corrupt_payload_fail_closed_without_secret_leak(self) -> None:
        secret_pw = "super-secret-password-do-not-leak"
        secret_url = f"postgres://app_org_bad:{secret_pw}@pg.internal:5432/org_bad"
        cred = OrgDatabaseCredential(
            schema_version=1,
            key="org_bad",
            database_uuid="uuid",
            engine="postgres",
            host="pg.internal",
            port=5432,
            database="org_bad",
            user="app_org_bad",
            password=secret_pw,
            url=secret_url,
        )
        self.assertNotIn(secret_pw, repr(cred))
        self.assertNotIn(secret_url, str(cred))

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write_cred(root, "org_bad", _sample_cred("org_bad", 1, secret_pw))
            tracker = _Tracker()
            with OrgDBRouter(
                OrgDBRouterConfig(dir=str(root), refresh_interval=0.0), tracker.open, tracker.close
            ) as router:
                h1 = router.for_organisation("org_bad")
                self.assertNotIn(secret_pw, repr(router))

                bad_payloads = [
                    f'{{"schemaVersion":1,"password":"{secret_pw}","url":"{secret_url}"',
                    json.dumps({"schemaVersion": 2, "key": "org_bad", "password": secret_pw, "url": secret_url}),
                    json.dumps({"schemaVersion": 1, "key": "other_org", "password": secret_pw, "url": secret_url}),
                    json.dumps({"schemaVersion": 1, "key": "org_bad", "password": secret_pw, "url": ""}),
                ]
                for raw in bad_payloads:
                    (root / "org_bad.json").write_text(raw, encoding="utf-8")
                    with self.assertRaises(OrgDatabaseUnavailableError) as ctx:
                        router.for_organisation("org_bad")
                    self.assertNotIn(secret_pw, str(ctx.exception))
                    self.assertNotIn(secret_url, str(ctx.exception))

                self.assertTrue(h1.closed)

                # Re-open, then remove file -> evicts and fails closed.
                _write_cred(root, "org_bad", _sample_cred("org_bad", 2, secret_pw))
                h2 = router.for_organisation("org_bad")
                (root / "org_bad.json").unlink()
                with self.assertRaises(OrgDatabaseUnavailableError):
                    router.for_organisation("org_bad")
                self.assertTrue(h2.closed)

    def test_idle_eviction_and_refresh_interval(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write_cred(root, "org_stale", _sample_cred("org_stale", 1, "pw-stale"))
            _write_cred(root, "org_active", _sample_cred("org_active", 1, "pw-active"))

            now = 1_760_000_000.0
            tracker = _Tracker()
            with OrgDBRouter(
                OrgDBRouterConfig(dir=str(root), idle_ttl=300.0, refresh_interval=2.0, now=lambda: now),
                tracker.open,
                tracker.close,
            ) as router:
                stale_h = router.for_organisation("org_stale")
                active_h = router.for_organisation("org_active")

                # Within refresh interval (1s < 2s), cached handle returned without disk reload.
                _write_cred(root, "org_active", _sample_cred("org_active", 2, "pw-active-2"))
                now += 1.0
                self.assertIs(router.for_organisation("org_active"), active_h)

                # After 4m, active refreshes to v2 while stale stays idle.
                now += 240.0
                active_v2 = router.for_organisation("org_active")
                self.assertEqual(active_v2.version, 2)
                self.assertTrue(active_h.closed)

                # After 2m more, stale is 6m01s idle (>5m) and evicted; active is 2m idle.
                now += 120.0
                evicted = router.evict_idle(now)
                self.assertEqual(evicted, 1)
                self.assertTrue(stale_h.closed)
                self.assertFalse(active_v2.closed)

    def test_for_principal_meta_env_defaults_and_close(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write_cred(root, "org_p", _sample_cred("org_p", 1, "pw-p"))
            (root / "_meta.json").write_text(
                json.dumps(
                    {
                        "schemaVersion": 1,
                        "desiredGeneration": 7,
                        "credentialRevision": 3,
                        "keys": ["org_p"],
                        "digest": "sha256:abc",
                    }
                ),
                encoding="utf-8",
            )
            with patch.dict(os.environ, {ENV_HOSTING_DATABASE_CREDENTIALS_DIR: str(root)}):
                defaults = default_org_db_router_config()
                self.assertEqual(defaults.dir, str(root))
                self.assertEqual(defaults.idle_ttl, DEFAULT_ORG_DB_IDLE_TTL_SECONDS)
                self.assertEqual(defaults.refresh_interval, DEFAULT_ORG_DB_REFRESH_INTERVAL_SECONDS)

                tracker = _Tracker()
                router = OrgDBRouter(OrgDBRouterConfig(), tracker.open, tracker.close)
                meta = router.meta()
                self.assertEqual(meta.schema_version, 1)
                self.assertEqual(meta.desired_generation, 7)
                self.assertEqual(meta.credential_revision, 3)
                self.assertEqual(meta.keys, ["org_p"])
                self.assertEqual(meta.digest, "sha256:abc")

                with self.assertRaises(OrgDatabaseUnavailableError):
                    router.for_principal(None)

                principal = ApplicationPrincipal(
                    subject="u1",
                    environment_id="env1",
                    organisation_id="org_p",
                    role="member",
                    roles=["member"],
                    permissions=[],
                    acr="",
                    auth_time=None,
                    amr=[],
                    groups=[],
                    expires_at=datetime.now(UTC),
                )
                handle = router.for_principal(principal)
                self.assertEqual(handle.key, "org_p")

                router.close()
                self.assertTrue(handle.closed)
                router.close()  # idempotent
                with self.assertRaises(OrgDatabaseRouterClosedError):
                    router.for_organisation("org_p")

    def test_per_key_locking_does_not_block_other_orgs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            _write_cred(root, "org_slow", _sample_cred("org_slow", 1, "pw-slow"))
            _write_cred(root, "org_fast", _sample_cred("org_fast", 1, "pw-fast"))

            slow_started = threading.Event()
            release_slow = threading.Event()
            slow_opens = 0
            lock = threading.Lock()

            tracker = _Tracker()

            def on_open(cred: OrgDatabaseCredential) -> None:
                nonlocal slow_opens
                if cred.key == "org_slow":
                    with lock:
                        slow_opens += 1
                        first = slow_opens == 1
                    if first:
                        slow_started.set()
                        release_slow.wait(timeout=5.0)

            tracker.on_open = on_open
            with OrgDBRouter(
                OrgDBRouterConfig(dir=str(root), refresh_interval=0.0), tracker.open, tracker.close
            ) as router:
                results: list[_FakeHandle | None] = [None, None]

                def worker(idx: int) -> None:
                    results[idx] = router.for_organisation("org_slow")

                t1 = threading.Thread(target=worker, args=(0,))
                t2 = threading.Thread(target=worker, args=(1,))
                t1.start()
                t2.start()

                self.assertTrue(slow_started.wait(timeout=2.0))
                fast_h = router.for_organisation("org_fast")
                self.assertEqual(fast_h.key, "org_fast")

                release_slow.set()
                t1.join(timeout=2.0)
                t2.join(timeout=2.0)
                self.assertEqual(slow_opens, 1)
                self.assertIsNotNone(results[0])
                self.assertIs(results[0], results[1])


if __name__ == "__main__":
    unittest.main()
