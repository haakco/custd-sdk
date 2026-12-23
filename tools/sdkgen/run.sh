#!/usr/bin/env bash
# Runs Python with the generator's pinned tools, from the repository root: `run.sh tools/sdkgen/generate.py --check`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
exec uv run --quiet --no-project --python ">=3.12" --with pyyaml==6.0.4 --with jinja2==3.1.6 --with ruff==0.17.6 python "$@"
