"""App reviews: the generated calls and the export."""

from __future__ import annotations

from ._wire import answer_bytes, query_string, segment
from .review_calls import ReviewCalls

__all__ = ["ReviewsClient"]


class ReviewsClient(ReviewCalls):
    """App reviews: your app asks for a decision, and a person or a program decides with a reason."""

    def export_reviews(self, environment_uuid: str, *, reference: str | None = None) -> bytes:
        """Download the environment's review types, reviews and decisions, one JSON object a line.

        ``reference`` limits it to the reviews about that reference. The last line has the type ``end``: a file without
        it is not complete.
        """
        path = f"/api/v1/reviews/environments/{segment(environment_uuid)}/export"
        return answer_bytes(self._api.exchange("GET", path + query_string({"reference": reference})), path)
