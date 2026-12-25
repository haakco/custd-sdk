import { describe, expectTypeOf, it } from "vitest";
import type {
  AdminSiteCreate,
  AdminSiteUpdate,
  AnalyticsEventQueryRequest,
  EnvironmentPolicyUpdateRequest,
  OrganisationPolicyUpdateRequest,
  PredictionDefinitionCreateRequest,
  PredictionDefinitionUpdateRequest,
  PredictionSignalSourceCreateRequest,
  PredictionSignalSourceCreateRequestSourceMode,
  PredictionVersionPublishRequest,
  ProducerReservationCreateRequest,
} from "./index";

// The type check proves these: the server refuses each request without the field.
describe("fields the server refuses to go without", () => {
  it("are required by the request types", () => {
    expectTypeOf<ProducerReservationCreateRequest["ttlSeconds"]>().toEqualTypeOf<number>();
    expectTypeOf<PredictionDefinitionUpdateRequest["definition_key"]>().toEqualTypeOf<string>();
    expectTypeOf<{ created_by: string }>().not.toExtend<PredictionVersionPublishRequest>();
    expectTypeOf<
      Omit<PredictionSignalSourceCreateRequest, "configuration">
    >().not.toExtend<PredictionSignalSourceCreateRequest>();
    expectTypeOf<AdminSiteCreate["environment"]>().toEqualTypeOf<string>();
    expectTypeOf<AdminSiteUpdate["allowedEnvironments"]>().toEqualTypeOf<string[]>();
    expectTypeOf<EnvironmentPolicyUpdateRequest["autoCreateEnvironments"]>().toEqualTypeOf<boolean>();
    expectTypeOf<OrganisationPolicyUpdateRequest["mfaRequired"]>().toEqualTypeOf<boolean>();
    expectTypeOf<PredictionDefinitionCreateRequest["definition_key"]>().toEqualTypeOf<string>();
    expectTypeOf<PredictionDefinitionCreateRequest["display_name"]>().toEqualTypeOf<string>();
    expectTypeOf<PredictionDefinitionUpdateRequest["revision"]>().toEqualTypeOf<number>();
    expectTypeOf<PredictionSignalSourceCreateRequest["source_key"]>().toEqualTypeOf<string>();
    expectTypeOf<
      PredictionSignalSourceCreateRequest["source_mode"]
    >().toEqualTypeOf<PredictionSignalSourceCreateRequestSourceMode>();
  });

  it("offers only the event query sources the server accepts", () => {
    expectTypeOf<AnalyticsEventQueryRequest["source"]>().toEqualTypeOf<"auto" | "duckdb" | undefined>();
  });
});
