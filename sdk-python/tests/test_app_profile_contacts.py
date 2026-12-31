from __future__ import annotations

import json
import unittest
from collections.abc import Mapping
from typing import Any

from custd import (
    CONTACT_POINT_KIND_EMAIL,
    CONTACT_POINT_KIND_PHONE,
    CurrentAppProfileClient,
)
from custd.transport import TransportResult


class CurrentAppProfileContactsTest(unittest.TestCase):
    def test_contact_point_routes_and_decoders(self) -> None:
        calls: list[tuple[str, str, Any]] = []
        email_point = {
            "id": "email-1",
            "email": "ada@example.com",
            "isPrimary": True,
            "verified": True,
            "createdAt": "2026-11-20T06:00:00Z",
            "updatedAt": "2026-11-20T06:00:00Z",
        }
        phone_point = {
            "id": "phone-1",
            "e164": "+27821234567",
            "epp": "+27.821234567",
            "international": "+27 82 123 4567",
            "national": "082 123 4567",
            "numberType": "mobile",
            "isPrimary": True,
            "verified": False,
            "createdAt": "2026-11-20T06:00:00Z",
            "updatedAt": "2026-11-20T06:00:00Z",
        }

        def transport(
            method: str,
            url: str,
            body: dict[str, Any] | bytes | None,
            headers: Mapping[str, str],
            timeout: float,
        ) -> TransportResult:
            self.assertEqual(headers.get("Authorization"), "Bearer app-user-token")
            path = url.removeprefix("https://api.custd.test")
            calls.append((method, path, body))
            if path == "/api/v1/app/profile/contacts" or method == "DELETE":
                payload: dict[str, Any] = {"emails": [email_point], "phones": None, "defaultPhoneRegion": "ZA"}
            elif path.endswith("/verify"):
                kind = CONTACT_POINT_KIND_PHONE if "/phones/" in path else CONTACT_POINT_KIND_EMAIL
                payload = {
                    "contactKind": kind,
                    "linkId": "link-1",
                    "destination": "masked",
                    "expiresAt": "2026-11-20T06:15:00Z",
                    "lastSentAt": "2026-11-20T06:00:00Z",
                }
            elif "/phones" in path:
                payload = phone_point
            else:
                payload = email_point
            return {"status": 200, "body": json.dumps(payload), "headers": {"content-type": "application/json"}}

        client = CurrentAppProfileClient("https://api.custd.test", "app-user-token", transport=transport)

        listed = client.list_contacts()
        self.assertEqual(listed["defaultPhoneRegion"], "ZA")
        self.assertEqual(listed["emails"], [email_point])
        self.assertEqual(listed["phones"], [])

        self.assertEqual(client.add_email({"email": "ada@example.com"})["email"], "ada@example.com")
        self.assertTrue(client.promote_email("email-1")["isPrimary"])
        self.assertEqual(client.start_email_verification("email-1")["contactKind"], CONTACT_POINT_KIND_EMAIL)
        self.assertTrue(client.confirm_email_verification("email-1", {"code": "123456"})["verified"])
        self.assertEqual(len(client.remove_email("email-1")["emails"]), 1)

        self.assertEqual(client.add_phone({"phone": "082 123 4567", "region": "ZA"})["epp"], "+27.821234567")
        self.assertEqual(client.promote_phone("phone-1")["e164"], "+27821234567")
        self.assertEqual(client.start_phone_verification("phone-1")["contactKind"], CONTACT_POINT_KIND_PHONE)
        self.assertEqual(client.confirm_phone_verification("phone-1", {"code": "654321"})["e164"], "+27821234567")
        self.assertEqual(client.remove_phone("phone-1")["phones"], [])

        self.assertEqual(
            [(m, p) for m, p, _ in calls],
            [
                ("GET", "/api/v1/app/profile/contacts"),
                ("POST", "/api/v1/app/profile/contacts/emails"),
                ("POST", "/api/v1/app/profile/contacts/emails/email-1/primary"),
                ("POST", "/api/v1/app/profile/contacts/emails/email-1/verify"),
                ("POST", "/api/v1/app/profile/contacts/emails/email-1/verify/confirm"),
                ("DELETE", "/api/v1/app/profile/contacts/emails/email-1"),
                ("POST", "/api/v1/app/profile/contacts/phones"),
                ("POST", "/api/v1/app/profile/contacts/phones/phone-1/primary"),
                ("POST", "/api/v1/app/profile/contacts/phones/phone-1/verify"),
                ("POST", "/api/v1/app/profile/contacts/phones/phone-1/verify/confirm"),
                ("DELETE", "/api/v1/app/profile/contacts/phones/phone-1"),
            ],
        )

    def test_rejects_empty_link_id(self) -> None:
        client = CurrentAppProfileClient("https://api.custd.test", "app-user-token")
        with self.assertRaises(ValueError):
            client.remove_email("   ")


if __name__ == "__main__":
    unittest.main()
