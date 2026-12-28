"""The app's server: a JSON API for the web app, checked by Custd sign-in and stored in PostgreSQL.

python3 server.py             serve the API
python3 server.py --migrate   bring the database up to date, then exit
python3 server.py --digest    count tasks and email the totals, then exit
"""

import json
import logging
import os
import signal
import sys
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).with_name(".hosting-deps")))  # Where custd.yaml installs the packages.

import uvicorn
from app import create_app
from custd import CustdClient
from digest import run_daily_digest
from migrate import migrate
from postgres_store import PostgresTaskStore
from store import MemoryTaskStore, TaskStore

DATABASE_URL = os.environ.get("DATABASE_URL", "")

# How long requests in hand may take to finish once the server is told to stop.
DRAIN_SECONDS = 10


def open_store() -> TaskStore:
    """Use PostgreSQL when DATABASE_URL is set, and memory for a first look without a database."""
    return PostgresTaskStore(DATABASE_URL) if DATABASE_URL else MemoryTaskStore()


def digest() -> None:
    recipient = os.environ.get("DIGEST_RECIPIENT_EMAIL", "")
    client = CustdClient.from_environment() if recipient else None
    with closing(open_store()) as store:
        print(json.dumps(run_daily_digest(store, client, recipient)))


def serve() -> None:
    # uvicorn stops by itself on these signals, then sends them again. By then there is nothing left to do.
    for stop in (signal.SIGINT, signal.SIGTERM):
        signal.signal(stop, lambda *_: None)
    with closing(open_store()) as store:
        uvicorn.run(
            create_app(CustdClient.from_environment(), store),
            host=os.environ.get("HOST", "0.0.0.0"),
            port=int(os.environ.get("PORT", "3000")),
            access_log=False,
            timeout_graceful_shutdown=DRAIN_SECONDS,
        )


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    if "--migrate" in sys.argv:
        migrate(DATABASE_URL)
    elif "--digest" in sys.argv:
        digest()
    else:
        serve()
