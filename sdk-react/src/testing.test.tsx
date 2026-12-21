// @vitest-environment jsdom

import { APP_ITEM_KINDS } from "@haakco/custd-sdk/browser";
import { FakeCustd } from "@haakco/custd-sdk/testing";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useAppItem } from "./app-items.js";
import { CustdFakeHostedAppProvider } from "./testing.js";

afterEach(cleanup);

function ProjectName({ token }: { token: string }) {
  const item = useAppItem(token);
  return <p>{item.status === "fresh" ? item.data.measurementProject?.name : item.status}</p>;
}

describe("CustdFakeHostedAppProvider", () => {
  it("serves the hosted app and its item hooks from the fake", async () => {
    const fake = new FakeCustd();
    const created = await fake.appItemsClient().createItem({
      kind: APP_ITEM_KINDS.measurementProject,
      measurementProject: {
        kind: "deadline_forecast",
        name: "Launch",
        series: [{ seriesCode: "done", name: "Done", unitSlug: "count", completionDirection: "up", source: "manual" }],
        target: { targetCode: "t", name: "Ten", targetValue: 10, targetDate: "2026-01-20T00:00:00Z", state: "active" },
      },
    });

    render(
      <CustdFakeHostedAppProvider fake={fake}>
        <ProjectName token={created.shareToken} />
      </CustdFakeHostedAppProvider>,
    );

    expect(await screen.findByText("Launch")).toBeTruthy();
    expect(fake.requests.some((request) => request.path === "/.well-known/custd.json")).toBe(true);
  });
});
