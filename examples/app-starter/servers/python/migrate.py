"""Brings the database up to date."""

from datetime import UTC, datetime
from pathlib import Path

import psycopg

MIGRATIONS = Path(__file__).with_name("migrations")

# Any number works, as long as every release of this app uses the same one.
MIGRATION_LOCK = 7226321


def migrate(url: str) -> None:
    """Apply the files in migrations/ that this database has not had yet, in name order.

    It is one transaction: all of them apply or none do, and a second release waits for the first to finish.
    """
    if not url:
        raise SystemExit("DATABASE_URL is not set")
    with psycopg.connect(url, connect_timeout=10) as connection:
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (MIGRATION_LOCK,))
        connection.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL)"
        )
        for file in sorted(MIGRATIONS.glob("*.sql")):
            recorded = connection.execute(
                "INSERT INTO schema_migrations (name, applied_at) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                (file.name, datetime.now(UTC)),
            )
            if recorded.rowcount:
                connection.execute(file.read_bytes())
