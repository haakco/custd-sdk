import type { IncomingMessage, ServerResponse } from "node:http";

/** An error the web app should see. Its cause is only logged. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    cause?: unknown,
  ) {
    super(code, { cause });
  }
}

export const notFound = () => new Refusal(404, "not_found");

export function writeJson(res: ServerResponse, status: number, body?: unknown): void {
  if (body === undefined) {
    res.writeHead(status).end();
    return;
  }
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

export async function readBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  if (Number(req.headers["content-length"] ?? 0) > maxBytes) throw new Refusal(413, "payload_too_large");
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    // Keep the connection after a refusal, so the client can read the answer.
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > maxBytes) break;
      chunks.push(chunk);
    }
  } catch (error) {
    throw new Refusal(400, "incomplete_body", error);
  }
  if (size > maxBytes) throw new Refusal(413, "payload_too_large");
  return Buffer.concat(chunks);
}

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const raw = await readBody(req, 1024 * 1024);
  try {
    const body: unknown = JSON.parse(raw.toString("utf8"));
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Not JSON: the same answer as JSON that is not an object.
  }
  throw new Refusal(400, "invalid_json");
}
