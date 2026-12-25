"""Reads the code locations of an exception, without its arguments or local variables."""

from __future__ import annotations

import sysconfig
from types import CodeType, TracebackType
from typing import Any

_MAX_FUNCTION_LENGTH = 200
_DEPENDENCY_FOLDERS = ("/site-packages/", "/dist-packages/")


def _folder(path: str) -> str:
    return path.replace("\\", "/").rstrip("/") + "/"


_STANDARD_LIBRARY = tuple(_folder(sysconfig.get_paths()[name]) for name in ("stdlib", "platstdlib"))


class FrameReader:
    """Turns a traceback into frames with paths relative to the application's repository."""

    def __init__(self, repo_root: str | None, repo_path: str | None) -> None:
        self._root = _folder(repo_root.strip()) if repo_root and repo_root.strip() else ""
        prefix = (repo_path or "").strip().replace("\\", "/")
        is_inside = not prefix.startswith("/") and ".." not in prefix.split("/")
        self._prefix = _folder(prefix) if prefix.strip("/") and is_inside else ""

    def read(self, traceback: TracebackType | None) -> list[Any]:
        """Return the frames, oldest first."""
        frames = []
        while traceback is not None:
            frames.append(self._frame(traceback.tb_frame.f_code, traceback.tb_lineno))
            traceback = traceback.tb_next
        return frames

    def _frame(self, code: CodeType, line: int | None) -> dict[str, Any]:
        path = code.co_filename.replace("\\", "/")
        is_inside = bool(self._root) and path.startswith(self._root)
        relative = path[len(self._root) :] if is_inside else path.rsplit("/", 1)[-1]
        frame: dict[str, Any] = {"filename": self._prefix + relative if is_inside else relative, "lineno": line or 0}
        # Python writes the functions around a nested one as outer.<locals>.inner.
        if code.co_name != "<module>" and len(code.co_qualname) <= _MAX_FUNCTION_LENGTH and code.co_qualname.isascii():
            frame["function"] = code.co_qualname
        in_app = _in_app(path, is_inside=is_inside)
        if in_app is not None:
            frame["in_app"] = in_app
        return frame


def _in_app(path: str, *, is_inside: bool) -> bool | None:
    """Whether a file is the application's own code; None when that is not known."""
    is_builtin = path.startswith("<frozen ")
    if is_builtin or path.startswith(_STANDARD_LIBRARY) or any(folder in path for folder in _DEPENDENCY_FOLDERS):
        return False
    return True if is_inside else None
