"""Unit tests for pure-stdlib RS256 ApplicationTokenVerifier."""

from __future__ import annotations

import base64
import json
import unittest
from datetime import UTC, datetime

from custd.application_token_verifier import (
    ApplicationTokenKeysUnavailableError,
    ApplicationTokenRefusedError,
    ApplicationTokenVerifier,
    ApplicationTokenVerifierConfig,
    application_audience_group,
)
from custd.testing import FakeCustd, _generate_rsa_test_keypair

TEST_ENV = "01a104c3-fd1a-7f1e-8cf4-442b200c62dc"
TEST_OTHER_ENV = "01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10"
TEST_AUDIENCE = "meridian-api"
TEST_PRINCIPAL = "0190f1a2-0000-7000-8000-000000000001"
TEST_ORG = "0190f1a2-0000-7000-8000-0000000000bb"


class ApplicationTokenVerifierTest(unittest.TestCase):
    def setUp(self) -> None:
        self.now = 1_760_000_000.0
        self.fake = FakeCustd(
            issuer="https://login.custd.test",
            environment_id=TEST_ENV,
            audience=TEST_AUDIENCE,
        )

    def _verifier(
        self,
        *,
        issuer: str | None = None,
        audience: str = TEST_AUDIENCE,
        environment_id: str = TEST_ENV,
        key_refresh_interval: float = 900.0,
        leeway: float = 30.0,
        jwks_fetcher: object = None,
    ) -> ApplicationTokenVerifier:
        fetcher = self.fake.jwks_fetcher if jwks_fetcher is None else jwks_fetcher
        return ApplicationTokenVerifier(
            ApplicationTokenVerifierConfig(
                issuer=issuer or (self.fake.issuer + "/"),
                audience=audience,
                environment_id=environment_id,
                key_refresh_interval=key_refresh_interval,
                leeway=leeway,
                jwks_fetcher=fetcher,  # type: ignore[arg-type]
                now=lambda: self.now,
            )
        )

    def test_accepts_valid_token_and_extracts_principal_claims(self) -> None:
        verifier = self._verifier()
        auth_ts = int(self.now) - 300
        token = self.fake.mint_token(
            subject=TEST_PRINCIPAL,
            organisation_id=TEST_ORG,
            role="clinician",
            roles=["clinician", "supervisor"],
            permissions=["records:read", "records:write"],
            acr="aal2",
            amr=["pwd", "totp"],
            auth_time=auth_ts,
            issuer=self.fake.issuer + "/",
            environment_id=TEST_ENV.upper(),
            now=self.now,
        )
        principal = verifier.verify(token)
        self.assertEqual(principal.subject, TEST_PRINCIPAL)
        self.assertEqual(principal.environment_id, TEST_ENV.upper())
        self.assertEqual(principal.organisation_id, TEST_ORG)
        self.assertEqual(principal.role, "clinician")
        self.assertEqual(principal.roles, ["clinician", "supervisor"])
        self.assertEqual(principal.permissions, ["records:read", "records:write"])
        self.assertEqual(principal.acr, "aal2")
        self.assertEqual(principal.amr, ["pwd", "totp"])
        self.assertEqual(principal.auth_time, datetime.fromtimestamp(auth_ts, tz=UTC))
        self.assertEqual(principal.expires_at, datetime.fromtimestamp(int(self.now) + 270, tz=UTC))
        self.assertTrue(principal.has_permission("records:read"))
        self.assertFalse(principal.has_permission("records:delete"))
        self.assertFalse(principal.has_permission(""))
        self.assertTrue(principal.has_any_permission("records:delete", "records:write"))
        self.assertFalse(principal.has_any_permission("records:delete"))
        self.assertFalse(principal.has_any_permission())
        self.assertTrue(principal.has_all_permissions("records:read", "records:write"))
        self.assertFalse(principal.has_all_permissions("records:read", "records:delete"))
        self.assertTrue(principal.has_all_permissions())
        self.assertEqual(self.fake.jwks_fetches, 1)

    def test_accepts_single_string_aud_and_top_level_fallbacks(self) -> None:
        verifier = self._verifier()
        auth_ts = int(self.now) - 120
        token = self.fake.mint_token(
            subject=TEST_PRINCIPAL,
            organisation_id=TEST_ORG,
            role="billing_viewer",
            roles=[],
            permissions=[],
            audience=TEST_AUDIENCE,
            now=self.now,
            extra_ext={"acr": "aal1", "auth_time": auth_ts, "amr": ["pwd"]},
            extra_claims={"permissions": ["billing:read"], "application_roles": ["billing_viewer"]},
        )
        principal = verifier.verify(token)
        self.assertEqual(principal.roles, ["billing_viewer"])
        self.assertEqual(principal.permissions, ["billing:read"])
        self.assertEqual(principal.acr, "aal1")
        self.assertEqual(principal.amr, ["pwd"])
        self.assertEqual(principal.auth_time, datetime.fromtimestamp(auth_ts, tz=UTC))

    def test_refuses_invalid_tokens_matching_go_reasons(self) -> None:
        verifier = self._verifier()
        other_key = _generate_rsa_test_keypair("fake-key-1")
        valid_token = self.fake.mint_token(subject=TEST_PRINCIPAL, organisation_id=TEST_ORG, now=self.now)
        parts = valid_token.split(".")
        wrong_sig = (
            base64.urlsafe_b64encode(other_key.sign_rs256(f"{parts[0]}.{parts[1]}".encode())).rstrip(b"=").decode()
        )
        tampered_sig_token = f"{parts[0]}.{parts[1]}.{wrong_sig}"

        non_rs256_header = (
            base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "kid": "fake-key-1"}).encode()).rstrip(b"=").decode()
        )

        cases: list[tuple[str, str]] = [
            ("issuer mismatch", self.fake.mint_token(issuer="https://other.custd.test", now=self.now)),
            ("audience mismatch", self.fake.mint_token(audience=["other-app"], now=self.now)),
            ("audience mismatch", self.fake.mint_token(audience=[TEST_AUDIENCE, "extra"], now=self.now)),
            ("token expired", self.fake.mint_token(expires_in=-31, now=self.now)),
            ("token not yet valid", self.fake.mint_token(not_before=int(self.now) + 31, now=self.now)),
            ("environment mismatch", self.fake.mint_token(environment_id=TEST_OTHER_ENV, now=self.now)),
            (
                "audience group missing",
                self.fake.mint_token(groups=[f"custd-group-{TEST_ENV}-other-app"], now=self.now),
            ),
            (
                "not an application access token",
                self.fake.mint_token(extra_ext={"token_purpose": "application_identity"}, now=self.now),
            ),
            (
                "not an application access token",
                self.fake.mint_token(extra_ext={"principal_kind": "machine"}, now=self.now),
            ),
            ("principal incomplete", self.fake.mint_token(organisation_id="", now=self.now)),
            (
                "principal incomplete",
                self.fake.mint_token(extra_ext={"application_principal_id": "different-sub"}, now=self.now),
            ),
            ("token signature is invalid", tampered_sig_token),
            ("token must be RS256 with a key ID", f"{non_rs256_header}.{parts[1]}.{parts[2]}"),
            ("token is empty or too large", ""),
            ("token is not a signed JWT", "not-a-jwt"),
        ]

        for expected_reason, token in cases:
            with self.subTest(expected_reason=expected_reason):
                with self.assertRaises(ApplicationTokenRefusedError) as ctx:
                    verifier.verify(token)
                self.assertIn(expected_reason, str(ctx.exception))
                if token:
                    self.assertNotIn(token, str(ctx.exception))

    def test_leeway_boundary_accepts_within_30s(self) -> None:
        verifier = self._verifier(leeway=30.0)
        token = self.fake.mint_token(expires_in=-29, now=self.now)
        principal = verifier.verify(token)
        self.assertEqual(principal.subject, TEST_PRINCIPAL)

    def test_long_audience_group_matches_go_derivation_and_verifies(self) -> None:
        long_aud = "meridian-clinical-records-application-audience-for-staff-portal"
        expected = f"custd-group-{TEST_ENV}-meridian-clinical-records-application-audience-f-b20dcd93"
        self.assertEqual(application_audience_group(TEST_ENV, long_aud), expected)

        long_fake = FakeCustd(issuer="https://login.custd.test", environment_id=TEST_ENV, audience=long_aud)
        verifier = ApplicationTokenVerifier(
            ApplicationTokenVerifierConfig(
                issuer=long_fake.issuer,
                audience=long_aud,
                environment_id=TEST_ENV,
                jwks_fetcher=long_fake.jwks_fetcher,
                now=lambda: self.now,
            )
        )
        token = long_fake.mint_token(subject=TEST_PRINCIPAL, organisation_id=TEST_ORG, now=self.now)
        principal = verifier.verify(token)
        self.assertEqual(principal.groups, [expected])

    def test_jwks_rotation_and_3s_refetch_cooldown(self) -> None:
        verifier = self._verifier()
        t1 = self.fake.mint_token(now=self.now)
        verifier.verify(t1)
        self.assertEqual(self.fake.jwks_fetches, 1)

        # Rotate key and advance clock past the 3s floor -> refetches automatically.
        self.fake.rotate_signing_key("fake-key-2")
        self.now += 5.0
        t2 = self.fake.mint_token(now=self.now)
        verifier.verify(t2)
        self.assertEqual(self.fake.jwks_fetches, 2)

        # Unknown kid within 3s cooldown does NOT hit JWKS again.
        junk_token = self.fake.mint_token(kid="unknown-kid", now=self.now)
        with self.assertRaises(ApplicationTokenRefusedError):
            verifier.verify(junk_token)
        self.assertEqual(self.fake.jwks_fetches, 2)

    def test_unavailable_jwks_raises_keys_unavailable_and_preserves_cached_keys(self) -> None:
        fail = False

        def flaky_fetcher(url: str, timeout: float) -> tuple[int, bytes]:
            if fail:
                return 503, b"service unavailable"
            return self.fake.jwks_fetcher(url, timeout)

        verifier = self._verifier(key_refresh_interval=10.0, jwks_fetcher=flaky_fetcher)
        t1 = self.fake.mint_token(now=self.now)
        verifier.verify(t1)

        # When JWKS starts failing after TTL expires, previously cached key still works!
        fail = True
        self.now += 15.0
        verifier.verify(t1)

        # An unknown key while JWKS is failing reports keys unavailable (possible unseen rotation).
        unknown = self.fake.mint_token(kid="unseen-rotated", now=self.now)
        with self.assertRaises(ApplicationTokenKeysUnavailableError) as ctx:
            verifier.verify(unknown)
        self.assertNotIn(unknown, str(ctx.exception))

    def test_config_validation(self) -> None:
        with self.assertRaises(ValueError):
            ApplicationTokenVerifier(
                ApplicationTokenVerifierConfig(issuer="", audience=TEST_AUDIENCE, environment_id=TEST_ENV)
            )
        with self.assertRaises(ValueError):
            ApplicationTokenVerifier(
                ApplicationTokenVerifierConfig(
                    issuer="http://remote.example.com", audience=TEST_AUDIENCE, environment_id=TEST_ENV
                )
            )
        with self.assertRaises(ValueError):
            ApplicationTokenVerifier(
                ApplicationTokenVerifierConfig(
                    issuer="https://login.custd.test", audience=TEST_AUDIENCE, environment_id=TEST_ENV, leeway=121.0
                )
            )


if __name__ == "__main__":
    unittest.main()
