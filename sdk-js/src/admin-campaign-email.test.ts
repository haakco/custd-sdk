import { describe, expect, it, vi } from "vitest";
import { CustdClient } from "./index";

describe("campaign email signup form", () => {
  it("gets and updates a company form through the API transport", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ enabled: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ enabled: true, url: "https://custd.test/campaign-signup/agency" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "campaign-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    const form = await client.admin.campaignEmail.getSignupForm("agency store/001");
    const updated = await client.admin.campaignEmail.setSignupForm("agency store/001", true);

    expect(form).toEqual({ enabled: false });
    expect(updated).toEqual({ enabled: true, url: "https://custd.test/campaign-signup/agency" });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v1/campaign-email/signup-forms/agency%20store%2F001",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ Authorization: "Bearer campaign-token" }),
      }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v1/campaign-email/signup-forms/agency%20store%2F001",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ enabled: true }) }),
    );
  });
});
