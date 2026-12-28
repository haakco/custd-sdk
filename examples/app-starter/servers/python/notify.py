"""Email through Custd."""

from collections.abc import Mapping
from typing import Any

from custd import CustdClient


def send_email(
    client: CustdClient, *, source_key: str, event_key: str, recipient: str, title: str, body: str
) -> Mapping[str, Any]:
    """Email someone. It needs no template: Custd sends the title and body.

    Custd sends each source key once, so every email needs its own.
    """
    sent = client.app.inbox.notify(
        {
            "sourceKey": source_key,
            "eventKey": event_key,
            # The address may belong to someone without an account, so it stands in for the person.
            "recipientSubject": recipient,
            "recipientEmail": recipient,
            "preferredChannels": ["email"],
            "title": title,
            "body": body,
        }
    )
    if sent.get("chosenChannel") != "email":
        raise RuntimeError(f"the email was not sent: {sent['status']}")
    return sent
