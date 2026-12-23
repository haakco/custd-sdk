import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import (
    CustdClient,
    PreviewOwnedCampaignEmailDraftRequest,
    PreviewOwnedCampaignEmailRevisionRequest,
    PublishOwnedCampaignEmailRevisionRequest,
)


class CapturingProvisioningTransport:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def __call__(self, method, url, payload, headers, timeout):
        self.calls.append(
            {
                "method": method,
                "url": url,
                "payload": payload,
                "headers": headers,
                "timeout": timeout,
            }
        )
        return self.responses.pop(0)


class ProvisioningClientTest(unittest.TestCase):
    def test_owned_campaign_revision_publication_uses_typed_contract(self):
        revision = "a" * 64
        transport = CapturingProvisioningTransport(
            [
                {
                    "status": 200,
                    "body": {
                        "artifactJson": '{"subject":"Hello"}',
                        "publishedAt": "2026-12-02T10:00:00Z",
                        "revision": revision,
                    },
                }
            ]
        )
        client = CustdClient(base_url="http://localhost:8080", token="broker-token", admin_transport=transport)
        request: PublishOwnedCampaignEmailRevisionRequest = {
            "artifactJson": '{"subject":"Hello"}',
            "ownerSubject": "actor-123",
            "revision": revision,
        }

        result = client.provisioning.data_spaces.publish_owned_campaign_email_revision("agency store/001", request)

        self.assertEqual(revision, result["revision"])
        self.assertEqual(
            (
                "POST",
                "http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions",
            ),
            (transport.calls[0]["method"], transport.calls[0]["url"]),
        )
        self.assertEqual(dict(request), transport.calls[0]["payload"])

    def test_owned_campaign_revision_preview_uses_typed_contract(self):
        revision = "a" * 64
        transport = CapturingProvisioningTransport(
            [
                {
                    "status": 200,
                    "body": {
                        "companyUuid": "company-123",
                        "companySlug": "agency-store-001",
                        "html": "<p>Hello Ada</p>",
                        "subject": "Hello Ada",
                        "text": "Hello Ada",
                    },
                }
            ]
        )
        client = CustdClient(base_url="http://localhost:8080", token="broker-token", admin_transport=transport)
        request: PreviewOwnedCampaignEmailRevisionRequest = {
            "ownerSubject": "actor-123",
            "slots": {"name": "Ada"},
        }

        result = client.provisioning.data_spaces.preview_owned_campaign_email_revision(
            "agency store/001", revision, request
        )

        self.assertEqual("company-123", result["companyUuid"])
        self.assertEqual("agency-store-001", result["companySlug"])
        self.assertEqual(
            (
                "POST",
                f"http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-revisions/{revision}/preview",
            ),
            (transport.calls[0]["method"], transport.calls[0]["url"]),
        )
        self.assertEqual(dict(request), transport.calls[0]["payload"])

    def test_owned_campaign_draft_preview_uses_typed_contract(self):
        revision = "a" * 64
        transport = CapturingProvisioningTransport(
            [
                {
                    "status": 200,
                    "body": {
                        "preview": {
                            "html": "<p>Hello Ada</p>",
                            "subject": "Hello Ada",
                            "text": "Hello Ada",
                        },
                        "publication": {
                            "artifactJson": '{"subject":"Hello Ada"}',
                            "revision": revision,
                        },
                    },
                }
            ]
        )
        client = CustdClient(base_url="http://localhost:8080", token="broker-token", admin_transport=transport)
        request: PreviewOwnedCampaignEmailDraftRequest = {
            "ownerSubject": "actor-123",
            "source": {
                "sourceFormat": "mjml",
                "markup": "<mjml></mjml>",
                "subject": "Hello {{name}}",
                "previewText": "Preview",
                "text": "Hello {{name}}",
                "variables": {"name": "string"},
            },
            "values": {"name": "Ada"},
        }

        result = client.provisioning.data_spaces.preview_owned_campaign_email_draft("agency store/001", request)

        self.assertEqual("Hello Ada", result["preview"]["subject"])
        self.assertEqual(revision, result["publication"]["revision"])
        self.assertEqual(
            (
                "POST",
                "http://localhost:8080/api/v1/data-spaces/agency%20store%2F001/campaign-email-drafts/preview",
            ),
            (transport.calls[0]["method"], transport.calls[0]["url"]),
        )
        self.assertEqual(dict(request), transport.calls[0]["payload"])

    def test_data_spaces_use_public_api(self):
        transport = CapturingProvisioningTransport(
            [
                {
                    "status": 201,
                    "body": {
                        "slug": "agency-store-001",
                        "companyName": "Agency Store 001",
                        "parentCompanySlug": "agency",
                        "enabled": True,
                    },
                },
                {
                    "status": 200,
                    "body": {
                        "dataSpaces": [],
                        "entitlement": {
                            "enabled": True,
                            "activeDataSpaces": 0,
                            "maxActiveDataSpaces": 5,
                            "maxActiveProducersPerDataSpace": 3,
                        },
                    },
                },
                {"status": 204, "body": None},
            ]
        )
        client = CustdClient(base_url="http://localhost:8080/", token="broker-token", admin_transport=transport)

        created = client.provisioning.data_spaces.create(
            {
                "slug": "agency-store-001",
                "companyName": "Agency Store 001",
            }
        )
        listed = client.provisioning.data_spaces.list()
        client.provisioning.data_spaces.revoke("agency store/001")

        self.assertEqual("agency-store-001", created["slug"])
        self.assertEqual(5, listed["entitlement"]["maxActiveDataSpaces"])
        self.assertEqual(
            [
                ("POST", "http://localhost:8080/api/v1/data-spaces"),
                ("GET", "http://localhost:8080/api/v1/data-spaces"),
                ("DELETE", "http://localhost:8080/api/v1/data-spaces/agency%20store%2F001"),
            ],
            [(call["method"], call["url"]) for call in transport.calls],
        )

    def test_producers_keep_one_time_secret_explicit(self):
        transport = CapturingProvisioningTransport(
            [
                {
                    "status": 201,
                    "body": {
                        "clientId": "custd-agency-store-001-webhook",
                        "clientSecret": "once",
                        "companySlug": "agency-store-001",
                        "producerSlug": "webhook",
                        "scopes": ["events.write"],
                    },
                },
                {
                    "status": 200,
                    "body": {
                        "producers": [
                            {
                                "clientId": "custd-agency-store-001-webhook",
                                "companySlug": "agency-store-001",
                                "producerSlug": "webhook",
                                "scopes": ["events.write"],
                            },
                        ]
                    },
                },
                {"status": 200, "body": {"clientId": "custd-x", "clientSecret": "next", "scopes": ["events.write"]}},
                {
                    "status": 200,
                    "body": {
                        "clientId": "custd-agency-store-001-webhook",
                        "companySlug": "agency-store-001",
                        "producerSlug": "webhook",
                        "environment": "staging",
                    },
                },
                {"status": 204, "body": None},
            ]
        )
        client = CustdClient(base_url="http://localhost:8080", token="broker-token", admin_transport=transport)

        created = client.provisioning.producers.provision(
            {
                "companySlug": "agency-store-001",
                "producerSlug": "webhook",
                "scopeTemplate": "managed-audit",
            }
        )
        producers = client.provisioning.producers.list("agency-store-001")
        rotated = client.provisioning.producers.rotate_secret("custd/agency store")
        updated = client.provisioning.producers.update_environment("custd/agency store", "staging")
        client.provisioning.producers.revoke("custd/agency store")

        self.assertEqual("once", created["clientSecret"])
        self.assertEqual("webhook", producers["producers"][0]["producerSlug"])
        self.assertEqual("next", rotated["clientSecret"])
        self.assertEqual("staging", updated["environment"])
        self.assertEqual(
            [
                ("POST", "http://localhost:8080/api/v1/producer-provisioning"),
                ("GET", "http://localhost:8080/api/v1/producer-provisioning?companySlug=agency-store-001"),
                ("POST", "http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store/rotate-secret"),
                ("PATCH", "http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store/environment"),
                ("DELETE", "http://localhost:8080/api/v1/producer-provisioning/custd%2Fagency%20store"),
            ],
            [(call["method"], call["url"]) for call in transport.calls],
        )

    def test_allowed_environments_are_kept_unless_given_and_an_empty_list_clears_them(self) -> None:
        transport = CapturingProvisioningTransport([{"status": 200, "body": {}} for _ in range(3)])
        producers = CustdClient(
            base_url="http://localhost:8080", token="broker-token", admin_transport=transport
        ).provisioning.producers

        producers.update_environment("c1", "staging")
        producers.update_environment("c1", "staging", allowed_environments=["staging"])
        producers.update_environment("c1", "staging", allowed_environments=[])

        self.assertEqual(
            [
                {"environment": "staging"},
                {"environment": "staging", "allowedEnvironments": ["staging"]},
                {"environment": "staging", "allowedEnvironments": []},
            ],
            [call["payload"] for call in transport.calls],
        )


if __name__ == "__main__":
    unittest.main()
