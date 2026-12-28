"""The daily digest that custd.yaml schedules."""

import uuid
from datetime import UTC, datetime
from typing import Any

from custd import CustdClient
from notify import send_email
from store import TaskStore, to_json_time


def run_daily_digest(store: TaskStore, client: CustdClient | None = None, recipient: str = "") -> dict[str, Any]:
    """Count every organisation's tasks, and email the totals when a recipient is given."""
    organisations = store.summarize_by_organisation()
    open_tasks = sum(organisation.open_count for organisation in organisations)
    completed = sum(organisation.completed_count for organisation in organisations)
    if client and recipient:
        send_email(
            client,
            source_key=f"daily-digest:{uuid.uuid4()}",
            event_key="task.daily_digest",
            recipient=recipient,
            title=f"Daily task digest: {open_tasks} open tasks",
            body=f"Daily digest across {len(organisations)} organisations: "
            f"{open_tasks} open, {completed} completed ({open_tasks + completed} total).",
        )
    return {
        "event": "daily_digest",
        "storage": store.storage_name,
        "organisations": [organisation.to_json() for organisation in organisations],
        "totalTasks": open_tasks + completed,
        "openTasks": open_tasks,
        "completedTasks": completed,
        "notified": 1 if client and recipient else 0,
        "generatedAt": to_json_time(datetime.now(UTC)),
    }
