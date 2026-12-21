import { describe, expect, it } from "vitest";
import { APP_ALERT_ERROR_CODES } from "./app-alerts";
import { APP_ITEM_ERROR_CODES, AppItemError, appItemOwnerUrl, appItemShareUrl, parseAppItemLink } from "./app-items";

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
