"""Billing and audit fields for platform staff who act for a company."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit

from custd import CustdClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

import test_surface_conformance as surface

FIXTURES = Path(__file__).resolve().parents[2] / "contract-fixtures"
BILLING = json.loads((FIXTURES / "storefront-platform-billing.json").read_text(encoding="utf-8"))


class PlatformBillingTest(unittest.TestCase):
    def client(self, body: object, acting_company: str = "") -> tuple[CustdClient, list[tuple[str, Any]]]:
        calls: list[tuple[str, Any]] = []

        def transport(method: str, url: str, payload: Any, headers: dict[str, str], timeout: float) -> dict[str, Any]:
            calls.append((url, payload))
            return {"status": 200, "body": json.dumps(body)}

        client = CustdClient(
            base_url="http://localhost:8080",
            token="token",
            admin_transport=transport,
            acting_company_slug=acting_company,
        )
        return client, calls

    def test_every_billing_call_names_the_acting_company(self) -> None:
        cases = {name: case for name, case in surface.ROUTES.items() if name.startswith("billing ")}
        self.assertTrue(cases)
        for name, case in cases.items():
            with self.subTest(name):
                self.assertIn("companySlug", surface.query_sent(case.call, "acme"))
                self.assertNotIn("companySlug", surface.query_sent(case.call))

    def test_acting_company_keeps_the_calls_own_query(self) -> None:
        client, calls = self.client({"invoices": []}, BILLING["companySlug"])
        client.storefronts.list_seller_invoices({"storefront": "shop", "before": "previous"})
        self.assertEqual(
            {"before": ["previous"], "companySlug": ["acme"]}, parse_qs(urlsplit(calls[0][0]).query)
        )

    def test_invoices_name_the_buyer_address_only_when_given(self) -> None:
        buyer = BILLING["buyerEmail"]
        purchase = json.loads((FIXTURES / "storefront-purchase.json").read_text(encoding="utf-8"))
        client, calls = self.client(purchase)
        client.storefronts.checkout("shop", "quote")
        client.storefronts.checkout("shop", "quote", {"buyerEmail": buyer})
        client.storefronts.issue_storefront_invoice("shop", "quote", {"buyerEmail": buyer})
        self.assertEqual([None, {"buyerEmail": buyer}, {"buyerEmail": buyer}], [body for _, body in calls])

        client, calls = self.client(BILLING["issuedUsage"])
        result = client.storefronts.issue_usage_invoice("shop", "enrollment", {"buyerEmail": buyer})
        self.assertEqual({"buyerEmail": buyer}, calls[0][1])
        self.assertEqual("platform-operator", result["invoice"]["buyerClientId"])
        self.assertNotIn("buyerUserUuid", result["invoice"])

    def test_scheduled_issuance_names_the_buyer_address_and_who_consented(self) -> None:
        client, calls = self.client(BILLING["usageSchedule"])
        opt_in = {"invoiceOnlyAttested": True, "buyerEmail": BILLING["buyerEmail"]}
        schedule = client.storefronts.schedule_usage_invoice(
            "shop", "enrollment", {"invoiceOnlyAttested": True, "buyerEmail": BILLING["buyerEmail"]}
        )
        self.assertEqual(opt_in, calls[0][1])
        self.assertEqual("platform_operator", schedule["consentBasis"])
        self.assertEqual("platform-operator", schedule["consentedByClientId"])
        self.assertNotIn("consentedByUserUuid", schedule)
        self.assertEqual("support_automation_off", schedule["reason"])

    def test_partner_terms_name_the_person_or_machine_that_recorded_them(self) -> None:
        products, _ = self.client(BILLING["partnerProductTerms"])
        referrals, _ = self.client(BILLING["referralTerms"])
        product = products.storefronts.list_partner_product_terms({"storefront": "shop", "offerUuid": "offer"})
        referral = referrals.storefronts.list_partner_referral_terms("partner", {})
        for versions in (product["versions"], referral["versions"]):
            self.assertEqual("platform-operator", versions[0].get("recordedByClientId"))
            self.assertIsNone(versions[0].get("recordedByUserUuid"))
            self.assertEqual("0198a3b2-0000-7000-8000-000000000011", versions[1].get("recordedByUserUuid"))
            self.assertIsNone(versions[1].get("recordedByClientId"))

    def test_audit_events_keep_the_request_they_describe(self) -> None:
        page = json.loads((FIXTURES / "audit-request-details.json").read_text(encoding="utf-8"))
        client, _ = self.client(page)
        self.assertEqual(page["events"], client.admin.audit.list_events()["events"])


if __name__ == "__main__":
    unittest.main()
