import json
import pathlib
import sys
import unittest
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import AdminRequestOptions, CustdClient


class AccountHelpTest(unittest.TestCase):
    def setUp(self) -> None:
        self.calls: list[tuple[str, str, Any, dict[str, str]]] = []

        def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> Any:
            self.calls.append((method, url, payload, headers))
            return {"status": 200, "body": json.dumps({})}

        self.help = CustdClient(base_url="http://localhost:8080", token="token", admin_transport=transport).account_help

    def test_open_and_reply_send_an_idempotency_key_only_when_given(self) -> None:
        options = AdminRequestOptions(idempotency_key="key-1")
        self.help.open_ticket({"subject": "Help", "text": "Hello"})
        self.help.open_ticket({"subject": "Help", "text": "Hello"}, options)
        self.help.reply_ticket("t1", {"text": "Hello"}, options)

        self.assertEqual([None, "key-1", "key-1"], [call[3].get("Idempotency-Key") for call in self.calls])

    def test_resolve_sends_no_body(self) -> None:
        self.help.resolve_ticket("a/b")

        method, url, payload, _ = self.calls[0]
        self.assertEqual("POST", method)
        self.assertTrue(url.endswith("/api/v1/account/help/tickets/a%2Fb/resolve"))
        self.assertIsNone(payload)


if __name__ == "__main__":
    unittest.main()
