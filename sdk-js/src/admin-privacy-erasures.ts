import { PrivacyErasureCalls, type PrivacyErasureCreateRequest } from "./admin-privacy-erasure-calls.js";
import type { ApiRequester, RequestOptions } from "./request.js";
import type { PrivacyErasure } from "./shared-types.js";

export type PrivacyErasureWaitOptions = RequestOptions & {
  maxPolls?: number;
  pollIntervalMs?: number;
  onProgress?: (request: PrivacyErasure) => void | Promise<void>;
};

export type PrivacyErasureRetryClassification = "retryable" | "non_retryable";

export class PrivacyErasureError extends Error {
  readonly retryable: boolean;

  constructor(
    readonly code: string,
    readonly retryClassification: PrivacyErasureRetryClassification,
    message: string,
  ) {
    super(message);
    this.name = "PrivacyErasureError";
    this.retryable = retryClassification === "retryable";
  }
}

/**
 * PrivacyErasureClient owns per-tenant subject erasure requests. Erasures
 * are forward-only. This client owns bounded polling and the single supported
 * force-recovery attempt so product integrations do not recreate that workflow.
 */
export class PrivacyErasureClient extends PrivacyErasureCalls {
  constructor(request: ApiRequester) {
    super((method, path, ...rest) =>
      classifiedRequest(() => request(method, path, ...rest), `${attempted(method, path)}_request_failed`),
    );
  }

  async createAndWait(
    body: PrivacyErasureCreateRequest,
    options: PrivacyErasureWaitOptions = {},
  ): Promise<PrivacyErasure> {
    const created = await this.create(body, options);
    await options.onProgress?.(created);
    return this.waitForCompletion(body.companySlug, created.requestUuid, { ...options, initialRequest: created });
  }

  async waitForCompletion(
    companySlug: string,
    requestUuid: string,
    options: PrivacyErasureWaitOptions & { initialRequest?: PrivacyErasure } = {},
  ): Promise<PrivacyErasure> {
    const maxPolls = options.maxPolls ?? 60;
    const pollIntervalMs = options.pollIntervalMs ?? 1_000;
    let current: PrivacyErasure | null | undefined = options.initialRequest;
    let forced = false;
    for (let poll = 0; poll < maxPolls; poll += 1) {
      if (!current || poll > 0 || options.initialRequest) {
        if (pollIntervalMs > 0) await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
        current = await this.get(companySlug, requestUuid, options);
        await options.onProgress?.(current);
      }
      if (current.status === "s3_reflected") return current;
      if (current.status === "failed" && !forced) {
        const recovery = await this.force(companySlug, requestUuid, options);
        forced = true;
        if (recovery.safe_next_action) {
          const retryable = recovery.safe_next_action === "retry";
          throw new PrivacyErasureError(
            retryable ? "force_recovery_retry" : "force_recovery_blocked",
            retryable ? "retryable" : "non_retryable",
            `Custd privacy erasure recovery blocked (${recovery.safe_next_action_code || "unknown"})`,
          );
        }
        current = recovery.request;
      }
    }
    throw new PrivacyErasureError(
      "poll_timeout",
      "retryable",
      "Custd privacy erasure did not complete within the polling limit",
    );
  }
}

function attempted(method: string, path: string): string {
  if (method === "POST") return path.includes("/force?") ? "force" : "create";
  return path.includes("/erasures/") ? "get" : "list";
}

async function classifiedRequest<T>(request: () => Promise<T>, code: string): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof PrivacyErasureError) throw error;
    const status = (error as { problem?: { status?: unknown } })?.problem?.status;
    const retryable = typeof status !== "number" || status === 429 || status >= 500;
    throw new PrivacyErasureError(
      code,
      retryable ? "retryable" : "non_retryable",
      `Custd privacy erasure request failed${typeof status === "number" ? ` (HTTP ${status})` : ""}`,
    );
  }
}
