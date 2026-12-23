import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { type AdminAuditListResponse, CustdClient } from "./index.js";
import type { IssueUsageResult, PartnerProductTermsPage, ReferralCodeTerms, UsageSchedule } from "./storefront.js";

type PlatformBilling = {
  companySlug: string;
  buyerEmail: string;
  partnerProductTerms: PartnerProductTermsPage;
  referralTerms: ReferralCodeTerms;
  usageSchedule: UsageSchedule;
  issuedUsage: IssueUsageResult;
};

const billing = fixture<PlatformBilling>("storefront-platform-billing.json");
const buyerBody = JSON.stringify({ buyerEmail: billing.buyerEmail });

function fixture<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(`../../contract-fixtures/${name}`, import.meta.url), "utf8")) as T;
}

function clientFor(body: unknown, actingCompanySlug?: string) {
  const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(body));
  const client = new CustdClient({
    baseUrl: "https://store.example",
    getToken: () => "token",
    fetch: fetchImpl,
    actingCompanySlug,
  });
  return { client, fetchImpl };
}

describe("invoices issued for a named buyer", () => {
  it("sends the buyer address only when the caller names one", async () => {
    const { client, fetchImpl } = clientFor(fixture("storefront-purchase.json"));
    const { buyerEmail } = billing;
    await client.storefronts.checkout("shop", "quote");
    await client.storefronts.checkout("shop", "quote", { buyerEmail });
    await client.storefronts.issueStorefrontInvoice("shop", "quote", { buyerEmail });
    expect(fetchImpl.mock.calls.map(([, init]) => init?.body)).toEqual([undefined, buyerBody, buyerBody]);
  });

  it("names the machine that issued a usage invoice", async () => {
    const { client, fetchImpl } = clientFor(billing.issuedUsage);
    const result = await client.storefronts.issueUsageInvoice("shop", "enrollment", { buyerEmail: billing.buyerEmail });
    if (result.status !== "invoice_issued") throw new Error("expected an issued invoice");
    expect(result.invoice.buyerClientId).toBe("platform-operator");
    expect(result.invoice.buyerUserUuid).toBeUndefined();
    expect(fetchImpl.mock.calls[0]?.[1]?.body).toBe(buyerBody);
  });

  it("schedules issuance to the buyer address and says who consented", async () => {
    const { client, fetchImpl } = clientFor(billing.usageSchedule);
    const optIn = { invoiceOnlyAttested: true, buyerEmail: billing.buyerEmail };
    const schedule = await client.storefronts.scheduleUsageInvoice("shop", "enrollment", optIn);
    expect(fetchImpl.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(optIn));
    expect(schedule.consentBasis).toBe("platform_operator");
    expect(schedule.consentedByClientId).toBe("platform-operator");
    expect(schedule.consentedByUserUuid).toBeUndefined();
    expect(schedule.reason).toBe("support_automation_off");
  });
});

it("keeps a billing call's own query beside the acting company", async () => {
  const { client, fetchImpl } = clientFor({ invoices: [] }, billing.companySlug);
  await client.storefronts.listSellerInvoices({ storefront: "shop", before: "previous" });
  expect(fetchImpl.mock.calls[0]?.[0]).toBe(
    "https://store.example/api/v1/billing/storefronts/shop/invoices?before=previous&companySlug=acme",
  );
});

it("names the person or machine that recorded partner terms", async () => {
  const products = await clientFor(billing.partnerProductTerms).client.storefronts.listPartnerProductTerms({
    storefront: "shop",
    offerUuid: "offer",
  });
  const referrals = await clientFor(billing.referralTerms).client.storefronts.listPartnerReferralTerms("partner", {});
  for (const versions of [products.versions, referrals.versions ?? []]) {
    expect(versions.map((terms) => [terms.recordedByUserUuid, terms.recordedByClientId])).toEqual([
      [undefined, "platform-operator"],
      ["0198a3b2-0000-7000-8000-000000000011", undefined],
    ]);
  }
});

it("keeps the request an audit event describes", async () => {
  const page = fixture<AdminAuditListResponse>("audit-request-details.json");
  const { events } = await clientFor(page).client.admin.audit.listEvents();
  expect(events).toEqual(page.events);
  expect(events[0]?.outcome).toBe("viewed");
  expect(events[1]?.outcome).toBe("not_recorded");
});
