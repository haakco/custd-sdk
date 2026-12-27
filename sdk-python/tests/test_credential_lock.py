"""The lock of one stored login, inside a process and between processes."""

from __future__ import annotations

import contextlib
import errno
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import threading
import time
import types
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import credential_lock as credential_lock_module
from custd.credential_lock import _lock_file, credential_lock, lock_path

SRC = pathlib.Path(__file__).resolve().parents[1] / "src"
FIXTURE = json.loads((SRC.parents[1] / "contract-fixtures" / "native-credential.json").read_text("utf-8"))["lock"]

HOLDER = """
import pathlib, sys
from custd.credential_lock import credential_lock
with credential_lock("child", pathlib.Path(sys.argv[1])):
    print("locked", flush=True)
    sys.stdin.read()
"""


class CredentialLockTest(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.home = pathlib.Path(directory.name)

    def test_the_lock_file_is_shared_by_every_sdk(self) -> None:
        with mock.patch.dict("os.environ", {"HOME": str(self.home), "USERPROFILE": str(self.home)}):
            self.assertEqual(self.home / FIXTURE["file"], lock_path(FIXTURE["service"], FIXTURE["account"]))

    def test_a_killed_holder_releases_the_lock_and_waiting_is_bounded(self) -> None:
        path = self.home / "locks" / "x.lock"
        with subprocess.Popen(
            [sys.executable, "-c", HOLDER, str(path)],
            env={"PYTHONPATH": str(SRC)},
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        ) as child:
            assert child.stdout is not None
            self.assertEqual("locked\n", child.stdout.readline())
            with self.assertRaisesRegex(RuntimeError, "has not finished"), credential_lock("parent", path, wait=0.1):
                self.fail("the lock was held twice")
            child.kill()
        with credential_lock("parent", path, wait=5):
            pass

    def test_the_lock_is_shared_inside_the_process_and_released_after_an_error(self) -> None:
        with contextlib.suppress(ZeroDivisionError), credential_lock("process"):
            errors: list[BaseException] = []

            def wait() -> None:
                try:
                    with credential_lock("process", wait=0.05):
                        pass
                except RuntimeError as error:
                    errors.append(error)

            thread = threading.Thread(target=wait)
            thread.start()
            thread.join(5)
            self.assertEqual(1, len(errors))
            raise ZeroDivisionError
        with credential_lock("process", wait=0.05):
            pass

    def test_the_lock_works_without_a_usable_file(self) -> None:
        (self.home / "file").write_text("")
        with credential_lock("no-file", self.home / "file" / "x.lock", wait=1):
            pass

    def test_windows_open_retries_sharing_violations_until_acquired_or_deadline(self) -> None:
        class WinOSError(PermissionError):
            winerror: int

        def sharing_error(err_no: int, winerror: int) -> PermissionError:
            error = WinOSError(err_no, "sharing violation")
            error.winerror = winerror
            return error

        path = self.home / "locks" / "win.lock"
        fake_msvcrt = types.ModuleType("msvcrt")
        fake_msvcrt.__dict__["LK_NBLCK"] = 2
        fake_msvcrt.__dict__["locking"] = mock.Mock()
        real_open = os.open
        attempts = 0

        def flaky_open(file_path: os.PathLike[str] | str, flags: int, mode: int = 0o777) -> int:
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                raise sharing_error(errno.EACCES, 32)
            return real_open(file_path, flags, mode)

        with (
            mock.patch.object(sys, "platform", "win32"),
            mock.patch.dict(sys.modules, {"msvcrt": fake_msvcrt}),
            mock.patch.object(credential_lock_module, "_POLL_SECONDS", 0.01),
            mock.patch.object(os, "open", side_effect=flaky_open),
        ):
            fd = _lock_file(path, time.monotonic() + 1.0)
            self.assertIsNotNone(fd)
            self.assertEqual(attempts, 2)
            if fd is not None:
                os.close(fd)

        for error in (
            sharing_error(errno.EACCES, 32),
            sharing_error(0, 33),
            PermissionError(errno.EACCES, "access denied"),
        ):
            with (
                self.subTest(error=error),
                mock.patch.object(sys, "platform", "win32"),
                mock.patch.dict(sys.modules, {"msvcrt": fake_msvcrt}),
                mock.patch.object(credential_lock_module, "_POLL_SECONDS", 0.01),
                mock.patch.object(os, "open", side_effect=error),
                self.assertRaisesRegex(RuntimeError, "has not finished"),
            ):
                _lock_file(path, time.monotonic() + 0.05)

        with (
            mock.patch.object(sys, "platform", "win32"),
            mock.patch.object(os, "open", side_effect=OSError(errno.EROFS, "read-only")),
        ):
            self.assertIsNone(_lock_file(path, time.monotonic() + 0.05))


if __name__ == "__main__":
    unittest.main()
