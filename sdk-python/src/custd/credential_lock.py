"""The lock of one stored login.

Its holder may read the login, exchange its refresh token and save the answer without another
session, in this process or another one, doing the same.

Between processes the lock is an operating system lock on a small empty file, which the system
releases when its holder dies. Every Custd SDK uses the same file (see
contract-fixtures/native-credential.json). Where that file cannot be opened or locked, such as a
read-only home directory, the lock covers this process only: sign-in must not depend on it.
"""

from __future__ import annotations

import contextlib
import errno
import hashlib
import os
import sys
import threading
import time
from collections.abc import Iterator
from pathlib import Path

LOCK_WAIT_SECONDS = 60.0
_POLL_SECONDS = 0.05
_HELD_ERRORS = (errno.EACCES, errno.EAGAIN, errno.EDEADLK, errno.EINTR)
_WINDOWS_SHARING_ERRORS = (32, 33)  # ERROR_SHARING_VIOLATION, ERROR_LOCK_VIOLATION

_process_locks: dict[str, threading.Lock] = {}
_process_locks_guard = threading.Lock()


def lock_path(service: str, account: str) -> Path | None:
    """The lock file of one account, or None when this user has no home directory."""
    name = hashlib.sha256(f"{service}\n{account}".encode()).hexdigest()
    try:
        return Path.home() / ".custd" / "sign-in-locks" / f"{name}.lock"
    except RuntimeError:
        return None


@contextlib.contextmanager
def credential_lock(key: str, path: Path | None = None, wait: float = LOCK_WAIT_SECONDS) -> Iterator[None]:
    """Hold the lock named key in this process and then, when a path is given, on that file."""
    deadline = time.monotonic() + wait
    with _process_locks_guard:
        process_lock = _process_locks.setdefault(key, threading.Lock())
    if not process_lock.acquire(timeout=wait):
        raise _still_held()
    try:
        file = None if path is None else _lock_file(path, deadline)
        try:
            yield
        finally:
            if file is not None:
                os.close(file)
    finally:
        process_lock.release()


def _lock_file(path: Path, deadline: float) -> int | None:
    """Return the locked file, or None when files cannot be locked here."""
    file = _open_lock_file(path, deadline)
    if file is None:
        return None
    try:
        while not _try_lock(file):
            if time.monotonic() >= deadline:
                raise _still_held()
            time.sleep(_POLL_SECONDS)
    except (ImportError, OSError):
        os.close(file)
        return None
    except BaseException:
        os.close(file)
        raise
    return file


def _open_lock_file(path: Path, deadline: float) -> int | None:
    try:
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    except OSError:
        return None
    while True:
        try:
            return os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
        except OSError as error:
            if not _is_windows_open_held(error):
                return None
            if time.monotonic() >= deadline:
                raise _still_held() from error
            time.sleep(_POLL_SECONDS)


def _is_windows_open_held(error: OSError) -> bool:
    if sys.platform != "win32":
        return False
    winerror = getattr(error, "winerror", None)
    return isinstance(error, PermissionError) or error.errno == errno.EACCES or winerror in _WINDOWS_SHARING_ERRORS


def _try_lock(file: int) -> bool:
    try:
        if sys.platform == "win32":
            import msvcrt

            msvcrt.locking(file, msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as error:
        if error.errno in _HELD_ERRORS:
            return False
        raise
    return True


def _still_held() -> RuntimeError:
    return RuntimeError("custd: another sign-in or token refresh for this app has not finished; try again")
