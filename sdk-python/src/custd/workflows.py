"""Durable workflows: the generated calls and the export."""

from __future__ import annotations

from ._wire import answer_bytes, query_string, segment
from .workflow_calls import WorkflowCalls

__all__ = ["WorkflowsClient"]


class WorkflowsClient(WorkflowCalls):
    """Durable workflows: Custd calls your app for each step, saves the answer and decides what comes next."""

    def export_workflow_data(self, environment_uuid: str, *, reference: str | None = None) -> bytes:
        """Download the environment's definitions and runs, one JSON object a line.

        ``reference`` limits it to the runs about that reference. The last line has the type ``end``: a file without
        it is not complete.
        """
        path = f"/api/v1/workflows/environments/{segment(environment_uuid)}/export"
        return answer_bytes(self._api.exchange("GET", path + query_string({"reference": reference})), path)
