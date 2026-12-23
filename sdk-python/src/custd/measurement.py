"""The measurement clients of ``client.admin.measurement`` and ``client.measurement``."""

from __future__ import annotations

from typing import TYPE_CHECKING

from ._checks import imported_rows
from ._wire import decode, segment, send
from .measurement_admin_calls import (
    MeasurementObservationBulkResponse,
    MeasurementObservationRow,
    MeasurementProjectAdminCalls,
)
from .measurement_overview_calls import MeasurementOverviewCalls
from .measurement_predictions import PredictionReadClient
from .measurement_projects import MeasurementProjectClient
from .uncertainty_model_runs import UncertaintyModelClient

if TYPE_CHECKING:
    from .client import AdminClient

__all__ = [
    "MeasurementAdminClient",
    "MeasurementClient",
    "MeasurementProjectAdminClient",
]


class MeasurementAdminClient:
    """Measurement administration: ``projects`` manages the tenant's measurement projects."""

    def __init__(self, admin: AdminClient) -> None:
        self.projects = MeasurementProjectAdminClient(admin)


class MeasurementProjectAdminClient(MeasurementProjectAdminCalls):
    """The tenant's measurement projects, their observations and decisions."""

    def submit_observation(
        self, project_uuid: str, observation: MeasurementObservationRow, *, company_slug: str | None = None
    ) -> MeasurementObservationBulkResponse:
        """Submit one observation."""
        return self.submit_observations(project_uuid, {"rows": [observation]}, company_slug=company_slug)

    def import_csv_string(
        self, project_uuid: str, csv: str, expected_rows: int, *, company_slug: str | None = None
    ) -> MeasurementObservationBulkResponse:
        """Import observations from CSV text and check that each row has its result."""
        path = f"/api/v1/admin/measurement/projects/{segment(project_uuid)}/observations:csv"
        value = send(self._api, "POST", path, query={"companySlug": company_slug}, body={"csv": csv})
        return imported_rows(decode(MeasurementObservationBulkResponse, value), expected_rows)


class MeasurementClient(MeasurementOverviewCalls):
    """Reads measurement results from the analytics API; the credential names the tenant."""

    def __init__(self, admin: AdminClient) -> None:
        super().__init__(admin)
        self.projects = MeasurementProjectClient(admin)
        self.predictions = PredictionReadClient(admin)
        self.uncertainty_models = UncertaintyModelClient(admin)
