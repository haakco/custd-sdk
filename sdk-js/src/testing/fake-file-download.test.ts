import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CustdClient } from "../index.js";
import { FakeCustd } from "./fake-custd.js";

const { cases }: { cases: { filename: string; header: string }[] } = JSON.parse(
  readFileSync(new URL("../../../contract-fixtures/file-download-disposition.json", import.meta.url), "utf8"),
);

it.each(cases)("names the downloaded file $filename as Custd does", async ({ filename, header }) => {
  const fake = new FakeCustd();
  const { files } = new CustdClient({
    baseUrl: fake.apiBaseUrl,
    getToken: () => "fake-token",
    fetch: fake.fetch,
    environmentId: fake.environmentId,
  }).app;
  const { fileId } = await files.uploadFile("org-1", new Uint8Array([1]), { filename });
  const { grantToken } = await files.createDownloadGrant("org-1", fileId, {
    disposition: "attachment",
    ttlSeconds: 300,
  });

  const answer = fake.handle({
    method: "GET",
    url: `${fake.origin}/api/v1/files/downloads/${grantToken}`,
    headers: {},
    body: null,
  });

  expect(answer.headers["content-disposition"]).toBe(header);
});
