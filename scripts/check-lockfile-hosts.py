#!/usr/bin/env python3
"""Refuse a tracked lockfile that points anywhere but the public package registries.

A machine-wide package manager setting can write a private mirror into a lockfile, and then nobody
outside that network can install from it. With no arguments this checks every tracked lockfile.
"""

from __future__ import annotations

import json
import pathlib
import re
import subprocess
import sys
import urllib.parse
from collections.abc import Callable, Iterable

NPM_HOSTS = {"registry.npmjs.org"}
COMPOSER_HOSTS = {"api.github.com", "github.com", "packagist.org"}
PYPI_HOSTS = {"files.pythonhosted.org", "pypi.org"}
CARGO_HOSTS = {"github.com", "index.crates.io"}
GO_HOSTS = {"github.com", "go.uber.org", "go.yaml.in", "golang.org", "google.golang.org", "gopkg.in"}


def url_hosts(pattern: str) -> Callable[[str], Iterable[str]]:
    def hosts(text: str) -> Iterable[str]:
        return (urllib.parse.urlsplit(url).hostname or url for url in re.findall(pattern, text, re.MULTILINE))

    return hosts


def composer_hosts(text: str) -> Iterable[str]:
    """Only where Composer downloads from; a package's funding and support links are not that."""
    lock = json.loads(text)
    for package in lock.get("packages", []) + lock.get("packages-dev", []):
        urls = [package.get(kind, {}).get("url") for kind in ("dist", "source")] + [package.get("notification-url")]
        for url in filter(None, urls):
            yield urllib.parse.urlsplit(url).hostname or url


def go_hosts(text: str) -> Iterable[str]:
    return (line.split("/", 1)[0].split(" ", 1)[0] for line in text.splitlines() if line.strip())


NPM = (url_hosts(r"""\b(?:resolved|tarball|registry)["']?:?\s+["']?([a-z+]+://[^\s"',}]+)"""), NPM_HOSTS)
PYPI = (url_hosts(r"""\b(?:url|registry|git) = "([^"]+)"""), PYPI_HOSTS)
CHECKS: dict[str, tuple[Callable[[str], Iterable[str]], set[str]]] = {
    "Cargo.lock": (url_hosts(r"""^source = "(?:\w+\+)?([^"]+)"""), CARGO_HOSTS),
    "composer.lock": (composer_hosts, COMPOSER_HOSTS),
    "go.sum": (go_hosts, GO_HOSTS),
    "package-lock.json": NPM,
    "pnpm-lock.yaml": NPM,
    "uv.lock": PYPI,
    "yarn.lock": NPM,
}


def tracked_lockfiles() -> list[pathlib.Path]:
    root = pathlib.Path(__file__).resolve().parents[1]
    listed = subprocess.run(["git", "ls-files", "-z"], cwd=root, check=True, capture_output=True, text=True).stdout
    return [root / path for path in listed.split("\0") if pathlib.PurePath(path).name in CHECKS]


def main(arguments: list[str]) -> int:
    lockfiles = [pathlib.Path(argument) for argument in arguments] or tracked_lockfiles()
    if not lockfiles:
        print("no lockfiles found to check", file=sys.stderr)
        return 1
    failed = False
    for path in lockfiles:
        hosts, allowed = CHECKS[path.name]
        for host in sorted(set(hosts(path.read_text(encoding="utf-8"))) - allowed):
            print(f"{path}: {host} is not a public registry this repository installs from", file=sys.stderr)
            failed = True
    if failed:
        print("regenerate it against the public registry, for example `uv lock --default-index https://pypi.org/simple`", file=sys.stderr)
    return int(failed)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
