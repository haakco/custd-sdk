import { describe, expect, it } from "vitest";
import { CustdClient } from "./index.js";

const ref = { messageUuid: "0195f0a0-0000-4000-8000-000000000001", mediaUuid: "0195f0a0-0000-4000-8000-000000000002" };
const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

function clientServing(contentType: string): CustdClient {
  const fetch = async () => new Response(pdf, { headers: { "content-type": contentType } });
  return new CustdClient({ baseUrl: "http://localhost:8080", getToken: () => "token", fetch });
}

describe("archive attachment downloads", () => {
  it("returns a PDF original with the server's content type", async () => {
    const media = await clientServing("application/pdf").appMessages.downloadMedia(ref);
    expect(media).toEqual({ contentType: "application/pdf", image: pdf });
  });

  it("refuses a PDF thumbnail and an unknown original type", async () => {
    await expect(clientServing("application/pdf").appMessages.downloadThumbnail(ref)).rejects.toThrow(
      "archive thumbnail must be image/jpeg, image/png",
    );
    await expect(clientServing("text/html").appMessages.downloadMedia(ref)).rejects.toThrow(
      "archive attachment must be",
    );
  });
});

describe("archive people and chats lookups", () => {
  it("refuses an out-of-range limit before sending", async () => {
    let sent = 0;
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "token",
      fetch: async () => {
        sent++;
        return Response.json({ people: [] });
      },
    });
    await expect(client.appMessages.people({ limit: 51 })).rejects.toThrow("1 to 50");
    await expect(client.appMessages.chats({ limit: 0 })).rejects.toThrow("1 to 50");
    expect(sent).toBe(0);
  });
});
