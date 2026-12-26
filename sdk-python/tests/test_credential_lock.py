"""The lock of one stored login, inside a process and between processes."""

from __future__ import annotations

import contextlib
import json
import pathlib
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd.credential_lock import credential_lock, lock_path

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


if __name__ == "__main__":
    unittest.main()
