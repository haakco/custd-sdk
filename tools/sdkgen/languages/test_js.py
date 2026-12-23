import unittest

from fixtures import (
    CLIENTS,
    PATH,
    STRING,
    contract,
    document,
    model,
    operation,
    spec,
    thing,
    types,
)
from generate import render

from languages import js
from languages.js import imports, list_paths, ts_type


class TypeTest(unittest.TestCase):
    def test_required_optional_and_null(self) -> None:
        self.assertEqual(types(ts_type),
                         ["string", "string", "string | null", "string | null", "number[]", "number"])


class ListPathsTest(unittest.TestCase):
    def test_finds_lists_and_maps_the_server_may_send_as_null(self) -> None:
        names = {"type": "array", "items": STRING}
        thing_model = model({"names": names, "by": {"type": "object", "additionalProperties": names}}, ("by", "names"))
        found = list_paths(js.Type("ref", thing_model.name), {thing_model.name: thing_model})
        self.assertEqual(sorted(found), ["by.{}", "by{}", "names"])


class ImportsTest(unittest.TestCase):
    def test_orders_files_and_names_as_the_linter_does(self) -> None:
        self.assertEqual(imports({"shared-types": {"type Site"}, "request": {"fillLists", "type ApiRequester"}, "x": set()}),
                         ['import { type ApiRequester, fillLists } from "./request.js";',
                          'import type { Site } from "./shared-types.js";'])


class ClientTest(unittest.TestCase):
    def client(self, description: dict, **names: object) -> str:
        files = render(contract(description), "js", js, {"clients": CLIENTS, **names}, {})
        return files["sdk-js/src/things.ts"]

    def test_a_path_value_goes_through_the_shared_path_builder(self) -> None:
        item = {"name": "thingUuid", "in": "path", "required": True, "schema": STRING}
        text = self.client(document(operation(parameters=[item]), "put", PATH + "/{thingUuid}"))
        self.assertIn("async saveThing(thingUuid: string, body: Thing, options?: RequestOptions): Promise<Thing>", text)
        self.assertIn('apiPath("/admin/things/{thingUuid}", { thingUuid })', text)

    def test_a_company_that_travels_in_a_header_comes_from_the_options(self) -> None:
        header = {"name": "X-Custd-Effective-Company", "in": "header", "schema": STRING}
        text = self.client(document(operation(parameters=[header])))
        self.assertIn("async saveThing(body: Thing, options?: CompanyRequestOptions)", text)
        self.assertIn("companyHeader(options)", text)

    def test_the_acting_company_fills_only_a_described_query(self) -> None:
        company = {"name": "companySlug", "in": "query", "schema": STRING}
        for parameters, found in (([company], True), ([], False)):
            files = render(contract(document(operation(parameters=parameters))), "js", js,
                           {"clients": {"things": {**CLIENTS["things"], "acting_company": True}}}, {})
            self.assertEqual("options?.companySlug || this.actingCompanySlug" in files["sdk-js/src/things.ts"], found)

    def test_an_optional_body_can_travel_in_the_options(self) -> None:
        body = {"required": False, "content": {"application/json": {"schema": {"$ref": "#/components/schemas/Thing"}}}}
        text = self.client(document(operation(requestBody=body)),
                           operations={"saveThing": {"args": ["options"], "options": "ThingOptions"}})
        self.assertIn("async saveThing(options?: ThingOptions)", text)
        self.assertIn("options?.name === undefined ? undefined : { name: options?.name }", text)

    def test_an_empty_body_may_be_left_out(self) -> None:
        text = self.client(spec({"name": STRING}), operations={"saveThing": {"empty_body": True}})
        self.assertIn("body: Thing = {}", text)

    def test_a_union_names_the_fields_each_case_needs(self) -> None:
        kind = {"type": "string", "enum": ["link", "note"]}
        described = document(operation(), Thing=thing({"kind": kind, "text": STRING, "url": STRING}, ("kind",)))
        union = {"tag": "kind", "cases": {"link": ["url"], "note": ["text?"]}}
        text = self.client(described, types={"admin-api:Thing": {"name": "Thing", "union": union}})
        self.assertIn('kind: "link"; url: string', text.replace("\n", " ").replace("  ", " "))
        self.assertIn("text?: string", text)


if __name__ == "__main__":
    unittest.main()
