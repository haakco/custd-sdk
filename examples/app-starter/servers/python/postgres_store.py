"""Tasks in PostgreSQL. A write whose reply is lost fails; it is never sent twice."""

from collections.abc import Iterable
from datetime import UTC, datetime

from psycopg.rows import class_row
from psycopg_pool import ConnectionPool
from store import OrgDigest, Task, imported_task_prefix

COLUMNS = """
    id, organisation_id, title, completed, created_by, created_at, updated_at,
    attachment_file_id, attachment_filename
"""

INSERT = """
    INSERT INTO tasks (id, organisation_id, title, completed, created_by, created_at, updated_at)
    VALUES (%s, %s, %s, %s, %s, %s, %s)
"""


def _insert_values(task: Task) -> tuple[object, ...]:
    return (
        task.id,
        task.organisation_id,
        task.title,
        task.completed,
        task.created_by,
        task.created_at,
        task.updated_at,
    )


class PostgresTaskStore:
    storage_name = "postgres"

    def __init__(self, url: str) -> None:
        # The URL carries the TLS settings. The check replaces a connection that the database has closed.
        self._pool = ConnectionPool(
            url, min_size=1, max_size=10, timeout=10, check=ConnectionPool.check_connection, open=False
        )
        self._pool.open(wait=True, timeout=10)

    def close(self) -> None:
        self._pool.close()

    def _query(self, query: str, values: Iterable[object]) -> list[Task]:
        with self._pool.connection() as connection, connection.cursor(row_factory=class_row(Task)) as cursor:
            return cursor.execute(query, tuple(values)).fetchall()

    def _query_one(self, query: str, values: Iterable[object]) -> Task | None:
        return next(iter(self._query(query, values)), None)

    def list_tasks(self, org_id: str) -> list[Task]:
        return self._query(
            f"SELECT {COLUMNS} FROM tasks WHERE organisation_id = %s ORDER BY created_at DESC", (org_id,)
        )

    def summarize_by_organisation(self) -> list[OrgDigest]:
        with self._pool.connection() as connection, connection.cursor(row_factory=class_row(OrgDigest)) as cursor:
            return cursor.execute("""
                SELECT organisation_id,
                       COUNT(*) FILTER (WHERE NOT completed) AS open_count,
                       COUNT(*) FILTER (WHERE completed) AS completed_count,
                       COUNT(*) AS total_count
                FROM tasks GROUP BY organisation_id ORDER BY organisation_id
            """).fetchall()

    def create(self, task: Task) -> Task:
        return self._query(f"{INSERT} RETURNING {COLUMNS}", _insert_values(task))[0]

    def create_missing(self, tasks: Iterable[Task]) -> None:
        with self._pool.connection() as connection, connection.cursor() as cursor:
            cursor.executemany(f"{INSERT} ON CONFLICT (id) DO NOTHING", [_insert_values(task) for task in tasks])

    def delete_imported(self, org_id: str, import_id: str) -> None:
        with self._pool.connection() as connection:
            connection.execute(
                "DELETE FROM tasks WHERE organisation_id = %s AND starts_with(id, %s)",
                (org_id, imported_task_prefix(import_id)),
            )

    def update(self, org_id: str, task_id: str, title: str | None, completed: bool | None) -> Task | None:
        return self._query_one(
            f"""
            UPDATE tasks
            SET title = COALESCE(%s, title), completed = COALESCE(%s, completed), updated_at = %s
            WHERE id = %s AND organisation_id = %s RETURNING {COLUMNS}
            """,
            (title, completed, datetime.now(UTC), task_id, org_id),
        )

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None:
        return self._query_one(
            f"""
            UPDATE tasks SET completed = NOT completed, updated_at = %s
            WHERE id = %s AND organisation_id = %s RETURNING {COLUMNS}
            """,
            (datetime.now(UTC), task_id, org_id),
        )

    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None:
        return self._query_one(
            f"""
            UPDATE tasks SET attachment_file_id = %s, attachment_filename = %s, updated_at = %s
            WHERE id = %s AND organisation_id = %s RETURNING {COLUMNS}
            """,
            (file_id, filename, datetime.now(UTC), task_id, org_id),
        )

    def get(self, org_id: str, task_id: str) -> Task | None:
        return self._query_one(f"SELECT {COLUMNS} FROM tasks WHERE id = %s AND organisation_id = %s", (task_id, org_id))

    def delete(self, org_id: str, task_id: str) -> bool:
        with self._pool.connection() as connection:
            deleted = connection.execute("DELETE FROM tasks WHERE id = %s AND organisation_id = %s", (task_id, org_id))
            return deleted.rowcount > 0
