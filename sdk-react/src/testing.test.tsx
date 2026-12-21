// @vitest-environment jsdom

import { FakeCustd } from "@haakco/custd-sdk/testing";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useCustdHostedApp } from "./hosted-app.js";
import { CustdFakeHostedAppProvider } from "./testing.js";

afterEach(cleanup);

function HostName() {
  const hosted = useCustdHostedApp();
  return <p>{hosted.status === "ready" ? hosted.app.discovery.host : hosted.status}</p>;
}

describe("CustdFakeHostedAppProvider", () => {
  it("serves the hosted app discovery from the fake", async () => {
    const fake = new FakeCustd();

    render(
      <CustdFakeHostedAppProvider fake={fake}>
        <HostName />
      </CustdFakeHostedAppProvider>,
    );

    expect(await screen.findByText("app.custd.test")).toBeTruthy();
    expect(fake.requests.some((request) => request.path === "/.well-known/custd.json")).toBe(true);
  });
});
