"""What a task is, and where tasks are kept."""

import threading
from collections.abc import Callable, Iterable
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from typing import Any, Protocol


@dataclass(frozen=True)
class Task:
    id: str
    organisation_id: str
    title: str
    completed: bool
    created_by: str
    created_at: datetime
    updated_at: datetime
    attachment_file_id: str | None = None
    attachment_filename: str | None = None

    def to_json(self) -> dict[str, Any]:
        """Give the names the web app reads. An attachment that is not there is left out."""
        fields = {
            "id": self.id,
            "organisationId": self.organisation_id,
            "title": self.title,
            "completed": self.completed,
            "createdBy": self.created_by,
            "createdAt": to_json_time(self.created_at),
            "updatedAt": to_json_time(self.updated_at),
            "attachmentFileId": self.attachment_file_id,
            "attachmentFilename": self.attachment_filename,
        }
        return {name: value for name, value in fields.items() if value is not None}


@dataclass
class OrgDigest:
    organisation_id: str
    open_count: int = 0
    completed_count: int = 0
    total_count: int = 0

    def to_json(self) -> dict[str, Any]:
        return {
            "organisationId": self.organisation_id,
            "openCount": self.open_count,
            "completedCount": self.completed_count,
            "totalCount": self.total_count,
        }


def to_json_time(time: datetime) -> str:
    return time.astimezone(UTC).isoformat().replace("+00:00", "Z")


def imported_task_prefix(import_id: str) -> str:
    """Start the ID of every task from one import.

    The row number completes it, so each row becomes at most one task however often the import is handed over.
    """
    return f"task-import-{import_id}-"


class TaskStore(Protocol):
    """Every call names the organisation, so one organisation never sees another's tasks."""

    storage_name: str

    def close(self) -> None: ...
    def list_tasks(self, org_id: str) -> list[Task]: ...
    def summarize_by_organisation(self) -> list[OrgDigest]: ...
    def create(self, task: Task) -> Task: ...
    def create_missing(self, tasks: Iterable[Task]) -> None:
        """Store the tasks whose ID is not stored yet, so a repeated import changes nothing."""

    def delete_imported(self, org_id: str, import_id: str) -> None: ...
    def update(self, org_id: str, task_id: str, title: str | None, completed: bool | None) -> Task | None:
        """Change one task. A value of None stays as it is."""

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None: ...
    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None: ...
    def get(self, org_id: str, task_id: str) -> Task | None: ...
    def delete(self, org_id: str, task_id: str) -> bool: ...


class MemoryTaskStore:
    """For tests and a first look without PostgreSQL. It forgets everything on exit."""

    storage_name = "memory"

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._tasks: dict[str, Task] = {}

    def close(self) -> None:
        pass

    def list_tasks(self, org_id: str) -> list[Task]:
        with self._lock:
            tasks = [task for task in self._tasks.values() if task.organisation_id == org_id]
        return sorted(tasks, key=lambda task: task.created_at, reverse=True)

    def summarize_by_organisation(self) -> list[OrgDigest]:
        digests: dict[str, OrgDigest] = {}
        with self._lock:
            for task in self._tasks.values():
                digest = digests.setdefault(task.organisation_id, OrgDigest(task.organisation_id))
                digest.total_count += 1
                digest.completed_count += task.completed
                digest.open_count += not task.completed
        return [digests[org_id] for org_id in sorted(digests)]

    def create(self, task: Task) -> Task:
        with self._lock:
            self._tasks[task.id] = task
        return task

    def create_missing(self, tasks: Iterable[Task]) -> None:
        with self._lock:
            for task in tasks:
                self._tasks.setdefault(task.id, task)

    def delete_imported(self, org_id: str, import_id: str) -> None:
        with self._lock:
            for task in self.list_tasks(org_id):
                if task.id.startswith(imported_task_prefix(import_id)):
                    del self._tasks[task.id]

    def update(self, org_id: str, task_id: str, title: str | None, completed: bool | None) -> Task | None:
        def change(task: Task) -> Task:
            return replace(
                task,
                title=task.title if title is None else title,
                completed=task.completed if completed is None else completed,
            )

        return self._change(org_id, task_id, change)

    def toggle_complete(self, org_id: str, task_id: str) -> Task | None:
        return self._change(org_id, task_id, lambda task: replace(task, completed=not task.completed))

    def set_attachment(self, org_id: str, task_id: str, file_id: str, filename: str) -> Task | None:
        return self._change(
            org_id, task_id, lambda task: replace(task, attachment_file_id=file_id, attachment_filename=filename)
        )

    def _change(self, org_id: str, task_id: str, change: Callable[[Task], Task]) -> Task | None:
        with self._lock:
            task = self.get(org_id, task_id)
            if task is None:
                return None
            self._tasks[task_id] = replace(change(task), updated_at=datetime.now(UTC))
            return self._tasks[task_id]

    def get(self, org_id: str, task_id: str) -> Task | None:
        with self._lock:
            task = self._tasks.get(task_id)
        return task if task is not None and task.organisation_id == org_id else None

    def delete(self, org_id: str, task_id: str) -> bool:
        with self._lock:
            return self.get(org_id, task_id) is not None and self._tasks.pop(task_id) is not None
