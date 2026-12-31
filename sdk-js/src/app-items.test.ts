import { describe, expect, it } from "vitest";
import { APP_ALERT_ERROR_CODES } from "./app-alerts";
import {
  APP_ITEM_ERROR_CODES,
  AppItemError,
  type AppPlan,
  type AppPlanForecast,
  type AppPlanPart,
  type AppPlanPartForecast,
  type AppPlanUpdate,
  appItemOwnerUrl,
  appItemShareUrl,
  parseAppItemLink,
} from "./app-items";

const OWNER = "o".repeat(43);
const SHARE = "s".repeat(43);

describe("app item links", () => {
  it("builds owner and share URLs and parses them, or a bare token, back", () => {
    const parts = { host: "counter.apps.custd.com", kindPath: "c" };
    const owner = appItemOwnerUrl({ ...parts, token: OWNER });
    const share = appItemShareUrl({ ...parts, token: SHARE });

    expect(owner).toBe(`https://counter.apps.custd.com/edit/c#${OWNER}`);
    expect(share).toBe(`https://counter.apps.custd.com/c/${SHARE}`);
    expect(parseAppItemLink(` ${owner} `)).toEqual({ token: OWNER, role: "owner", kindPath: "c" });
    expect(parseAppItemLink(share)).toEqual({ token: SHARE, role: "share", kindPath: "c" });
    expect(parseAppItemLink(SHARE)).toEqual({ token: SHARE });
    expect(parseAppItemLink("https://counter.apps.custd.com/c/short")).toBeNull();
    expect(parseAppItemLink("not a link")).toBeNull();
  });
});

describe("plan contracts", () => {
  it("carries waiting-part duration bounds on AppPlanPart and AppPlanUpdate", () => {
    const waitingPart: AppPlanPart = {
      itemUuid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      required: true,
      prerequisites: ["11111111-2222-4333-8444-555555555555"],
      durationMinDays: 3,
      durationMaxDays: 5,
      durationStartedAt: "2026-12-01T00:00:00Z",
    };
    const clearedPart: AppPlanPart = {
      itemUuid: "11111111-2222-4333-8444-555555555555",
      required: false,
      prerequisites: [],
      missing: false,
      durationMinDays: null,
      durationMaxDays: null,
      durationStartedAt: null,
    };
    const plan: AppPlan = {
      name: "Launch",
      revision: 2,
      deadline: "2026-12-11T00:00:00Z",
      parts: [clearedPart, waitingPart],
    };
    const update: AppPlanUpdate = {
      expectedRevision: plan.revision,
      deadline: plan.deadline,
      parts: [
        { ...clearedPart, linkToken: SHARE },
        { ...waitingPart, durationMinDays: 2, durationMaxDays: 4, durationStartedAt: "2026-12-02T00:00:00Z" },
      ],
    };

    expect(plan.parts[1]).toMatchObject({
      durationMinDays: 3,
      durationMaxDays: 5,
      durationStartedAt: "2026-12-01T00:00:00Z",
    });
    expect(update.parts[0]).toMatchObject({
      durationMinDays: null,
      durationMaxDays: null,
      durationStartedAt: null,
      linkToken: SHARE,
    });
    expect(update.parts[1]).toMatchObject({
      durationMinDays: 2,
      durationMaxDays: 4,
      durationStartedAt: "2026-12-02T00:00:00Z",
    });

    const clearDeadline: AppPlanUpdate = {
      expectedRevision: plan.revision,
      deadline: null,
      parts: [],
    };
    expect(clearDeadline.deadline).toBeNull();
  });

  it("carries canceledParts and per-part forecast breakdown on AppPlanForecast", () => {
    const partForecast: AppPlanPartForecast = {
      itemUuid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      required: true,
      criticalPathFraction: 0.75,
      completionMedian: "2026-12-11T12:00:00Z",
      completionInterval: {
        confidence: 0.9,
        lower: "2026-12-10T00:00:00Z",
        upper: "2026-12-13T00:00:00Z",
      },
      horizonMissFraction: 0.02,
    };
    const donePartForecast: AppPlanPartForecast = {
      itemUuid: "11111111-2222-4333-8444-555555555555",
      required: true,
      criticalPathFraction: 0,
      completedAt: "2026-12-01T09:00:00Z",
    };
    const forecast: AppPlanForecast = {
      revision: 2,
      asOf: "2026-12-02T00:00:00Z",
      horizon: "2027-01-01T00:00:00Z",
      model: "plan_monte_carlo",
      requiredParts: 2,
      completedParts: 1,
      canceledParts: 1,
      missingParts: [],
      parts: [donePartForecast, partForecast],
    };

    expect(forecast.canceledParts).toBe(1);
    expect(forecast.parts).toEqual([donePartForecast, partForecast]);
  });
});

describe("AppItemError", () => {
  it("classifies terminal, sign-in and verified-email errors", () => {
    expect(new AppItemError(401, APP_ITEM_ERROR_CODES.userRefused)).toMatchObject({
      signInNeeded: true,
      verifiedEmailNeeded: false,
      terminal: true,
    });
    expect(new AppItemError(422, APP_ALERT_ERROR_CODES.noVerifiedEmail)).toMatchObject({
      signInNeeded: false,
      verifiedEmailNeeded: true,
      terminal: true,
    });
    expect(new AppItemError(429, "app_model_calculate_limited")).toMatchObject({
      signInNeeded: false,
      terminal: false,
    });
  });
});
