"""The public address of a status page; its calls are generated."""

from .admin_site_domain_calls import SiteStatusPublication
from .public_status_pages import confirm_public_status_page_subscription as confirm_public_status_page_subscription
from .public_status_pages import read_public_status_page as read_public_status_page
from .public_status_pages import subscribe_to_public_status_page as subscribe_to_public_status_page
from .public_status_pages import unsubscribe_from_public_status_page as unsubscribe_from_public_status_page

__all__ = [
    "site_status_page_public_url",
]


def site_status_page_public_url(publication: SiteStatusPublication, panel_origin: str) -> str:
    """The link customers open, on the Custd panel origin (https://custd.com in production).

    The key stays in the fragment, so it is never sent to a server or written to an access log.
    """
    return panel_origin.rstrip("/") + "/status-page#" + publication["publicKey"]
