"""Custd's ready-made screens (team, inbox, CSV import) for the web app."""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime

from custd import (
    ApplicationPrincipal,
    ApplicationTokenVerifier,
    AppUserGateway,
    AppUserGatewayImports,
    AppUserImportedRow,
    CustdClient,
)
from store import Task, TaskStore, imported_task_prefix

log = logging.getLogger("app")


def create_gateway(client: CustdClient, verifier: ApplicationTokenVerifier, store: TaskStore) -> AppUserGateway:
    def create_tasks(principal: ApplicationPrincipal, import_id: str, rows: list[AppUserImportedRow]) -> None:
        now = datetime.now(UTC)
        with log_failure(import_id):
            store.create_missing(
                Task(
                    id=f"{imported_task_prefix(import_id)}{row['rowNumber']}",
                    organisation_id=principal.organisation_id,
                    title=str(row["values"].get("title") or "").strip(),
                    completed=False,
                    created_by=principal.subject,
                    created_at=now,
                    updated_at=now,
                )
                for row in rows
            )

    def delete_tasks(principal: ApplicationPrincipal, import_id: str) -> None:
        with log_failure(import_id):
            store.delete_imported(principal.organisation_id, import_id)

    return AppUserGateway(
        client.app,
        verifier=verifier,
        imports=AppUserGatewayImports(
            fields=[{"name": "title", "type": "string", "required": True, "label": "Task title"}],
            on_committed=create_tasks,
            on_undone=delete_tasks,
        ),
    )


@contextmanager
def log_failure(import_id: str) -> Iterator[None]:
    """Keep the reason: the gateway tells the browser only that the import did not finish."""
    try:
        yield
    except Exception as error:
        log.error("import %s: %s", import_id, error)
        raise
