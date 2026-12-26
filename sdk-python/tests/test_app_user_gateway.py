"""The app-user gateway and signature check against the contract every SDK shares."""

from __future__ import annotations

import base64
import json
import pathlib
import sys
import unittest
import urllib.parse
from typing import Any

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

from custd import CustdClient
from custd.app_user_gateway import AppUserGateway, AppUserGatewayImports, AppUserGatewayRequest
from custd.custd_signature import verify_custd_signature
from custd.testing import FakeCustd

FIXTURES = pathlib.Path(__file__).resolve().parents[2] / "contract-fixtures"
GATEWAY = json.loads((FIXTURES / "app-user-gateway.json").read_text())
SIGNATURES = json.loads((FIXTURES / "custd-signature.json").read_text())


def without_nulls(value: Any) -> Any:
    """Null and absent are the same answer."""
    if isinstance(value, dict):
        return {key: without_nulls(item) for key, item in value.items() if item is not None}
    if isinstance(value, list):
        return [without_nulls(item) for item in value]
    return value


class AppUserGatewayContractTest(unittest.TestCase):
    maxDiff = None

    def test_contract(self) -> None:
        for case in GATEWAY["cases"]:
            with self.subTest(case["name"]):
                self._run(case)

    def _client(self, fake: FakeCustd, upstream: list[dict[str, Any]]) -> CustdClient:
        def transport(method: str, url: str, payload: Any, headers: dict[str, str], _timeout: float) -> Any:
            parsed = urllib.parse.urlsplit(url)
            want = upstream.pop(0)
            self.assertEqual(
                (method, parsed.path, dict(urllib.parse.parse_qsl(parsed.query))),
                (want["method"], want["path"], want.get("query", {})),
            )
            if "body" in want:
                self.assertEqual(payload, want["body"])
            authorization = {key.lower(): value for key, value in headers.items()}["authorization"]
            self.assertTrue(authorization.startswith("Bearer fake-machine-token-"))
            body = json.dumps(want["response"]) if "response" in want else ""
            return {"status": want["status"], "body": body, "headers": {"content-type": "application/json"}}

        return CustdClient.from_environment(
            fake.environment(),
            admin_transport=transport,
            token_transport=fake.token_transport,
            jwks_fetcher=fake.jwks_fetcher,
        )

    def _token(self, fake: FakeCustd, case: dict[str, Any]) -> str:
        kind = case["request"].get("token")
        if kind == "none":
            return ""
        token = fake.mint_token(
            subject=GATEWAY["subject"],
            organisation_id=GATEWAY["organisationId"],
            role=case["role"],
            permissions=case.get("permissions", []),
            environment_id="01a104c3-fd1a-7f2e-9c54-5d3b4a1c9f10" if kind == "otherEnvironment" else None,
        )
        return f"{token[:-8]}AAAAAAAA" if kind == "forged" else token

    def _run(self, case: dict[str, Any]) -> None:
        fake = FakeCustd(environment_id=GATEWAY["environmentId"])
        upstream = list(case["upstream"])
        rows: list[Any] = []
        undone: list[str] = []

        def on_committed(principal: Any, import_id: str, batch: list[Any]) -> None:
            self.assertEqual((principal.organisation_id, import_id), (GATEWAY["organisationId"], GATEWAY["importId"]))
            if case.get("appFails"):
                raise RuntimeError("database password is hunter2")
            rows.extend(batch)

        gateway = AppUserGateway(
            self._client(fake, upstream).app,
            imports=AppUserGatewayImports(
                fields=GATEWAY["importFields"],
                permissions=case.get("importPermissions", ()),
                on_committed=on_committed,
                on_undone=lambda _principal, import_id: undone.append(import_id),
            ),
        )
        request = case["request"]
        body = b"x" * request["bodyBytes"] if "bodyBytes" in request else b""
        if "body" in request:
            body = json.dumps(request["body"]).encode()
        answer = gateway.handle(
            AppUserGatewayRequest(
                method=request["method"],
                path=request["path"],
                query=request.get("query", {}),
                body=body,
                bearer_token=self._token(fake, case),
            )
        )

        self.assertEqual(answer.status, case["response"]["status"], answer.body)
        got = json.loads(answer.body) if answer.body else None
        self.assertEqual(without_nulls(got), without_nulls(case["response"].get("body")))
        self.assertEqual(upstream, [])
        self.assertEqual(rows, case.get("appRows", []))
        self.assertEqual(undone, [GATEWAY["importId"]] if case.get("appUndone") else [])

    def test_fake_custd_refuses_app_user_tokens_like_custd(self) -> None:
        fake = FakeCustd()
        headers = {"Authorization": f"Bearer {fake.mint_token()}"}
        for prefix in GATEWAY["serverCredentialRoutes"]:
            answer = fake.admin_transport("GET", f"{fake.api_url}{prefix}environments/x/plans", None, headers, 5.0)
            self.assertEqual(answer["status"], 401, prefix)


class CustdSignatureContractTest(unittest.TestCase):
    def test_contract(self) -> None:
        for case in SIGNATURES["cases"]:
            with self.subTest(case["name"]):
                got = verify_custd_signature(
                    case["secret"],
                    case["header"],
                    base64.b64decode(case["bodyBase64"]),
                    tolerance_seconds=case.get("toleranceSeconds", 300),
                    now=case["nowUnix"],
                )
                self.assertEqual(got, case["valid"])

    def test_refuses_a_missing_header(self) -> None:
        self.assertFalse(verify_custd_signature("secret", None, b""))


if __name__ == "__main__":
    unittest.main()
