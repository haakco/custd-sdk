"""App item plan DTOs matching sdk-js/src/app-items.ts.

Named ``AppItemPlan`` for the item plan payload because ``custd.AppPlan`` is the
environment entitlements/billing plan generated from the Admin API.
"""

from typing import Annotated, Final, NotRequired, TypeAlias, TypedDict

from ._wire import SECRET
from .measurement_projects import MeasurementForecastInterval

APP_ITEM_KIND_PLAN: Final[str] = "plan"

AppForecastInterval: TypeAlias = MeasurementForecastInterval


class AppPlanPart(TypedDict):
    """One part in an app item plan's finish-to-start dependency graph."""

    itemUuid: str
    required: bool
    prerequisites: list[str]
    # True when the referenced item has expired or been deleted.
    missing: NotRequired[bool]
    # Minimum days the part takes once its prerequisites finish (for waiting parts).
    durationMinDays: NotRequired[float | None]
    # Maximum days the part takes once its prerequisites finish (for waiting parts).
    durationMaxDays: NotRequired[float | None]
    # RFC 3339 UTC timestamp when a duration-only part (with no prerequisites) started waiting.
    durationStartedAt: NotRequired[str | None]


class AppItemPlan(TypedDict):
    """The plan payload of a plan app item (mirrors AppPlan in sdk-js/src/app-items.ts)."""

    name: NotRequired[str]
    revision: int
    deadline: NotRequired[str]
    parts: list[AppPlanPart]


class AppPlanProgressPoint(TypedDict):
    """One observed completion count on a plan forecast timeline."""

    at: str
    completed: int


class AppPlanProgressBand(TypedDict):
    """One projected completion band on a plan forecast timeline."""

    at: str
    lower: float
    median: float
    upper: float


class AppPlanPartForecast(TypedDict):
    """Per-part completion and critical-path statistics within a plan forecast."""

    itemUuid: str
    required: bool
    criticalPathFraction: float
    completedAt: NotRequired[str]
    completionMedian: NotRequired[str]
    completionInterval: NotRequired[AppForecastInterval]
    horizonMissFraction: NotRequired[float]


class AppPlanForecast(TypedDict):
    """Completion forecast of an app item plan."""

    revision: int
    asOf: str
    horizon: str
    model: str
    requiredParts: int
    completedParts: int
    canceledParts: NotRequired[int]
    missingParts: list[str]
    deadlineProbability: NotRequired[float]
    median: NotRequired[str]
    # Median of the immediately preceding stored forecast, when available.
    previousMedian: NotRequired[str]
    lower: NotRequired[str]
    upper: NotRequired[str]
    horizonMissFraction: NotRequired[float]
    observedProgress: NotRequired[list[AppPlanProgressPoint]]
    projectedProgress: NotRequired[list[AppPlanProgressBand]]
    parts: NotRequired[list[AppPlanPartForecast]]


class AppPlanPartUpdate(TypedDict):
    """One part inside an AppPlanUpdate request."""

    itemUuid: str
    required: bool
    prerequisites: list[str]
    missing: NotRequired[bool]
    # Needed only when adding a part that the signed-in caller does not own.
    linkToken: NotRequired[Annotated[str, SECRET]]
    durationMinDays: NotRequired[float | None]
    durationMaxDays: NotRequired[float | None]
    durationStartedAt: NotRequired[str | None]


class AppPlanUpdate(TypedDict):
    """Request to update an app item plan's deadline and parts with optimistic concurrency."""

    expectedRevision: int
    deadline: NotRequired[str | None]
    parts: list[AppPlanPartUpdate]


__all__ = [
    "APP_ITEM_KIND_PLAN",
    "AppForecastInterval",
    "AppItemPlan",
    "AppPlanForecast",
    "AppPlanPart",
    "AppPlanPartForecast",
    "AppPlanPartUpdate",
    "AppPlanProgressBand",
    "AppPlanProgressPoint",
    "AppPlanUpdate",
]
