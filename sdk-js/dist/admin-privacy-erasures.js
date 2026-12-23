import { PrivacyErasureCalls, } from "./admin-privacy-erasure-calls.js";
export class PrivacyErasureError extends Error {
    constructor(code, retryClassification, message) {
        super(message);
        this.code = code;
        this.retryClassification = retryClassification;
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
    constructor(request) {
        super((method, path, ...rest) => classifiedRequest(() => request(method, path, ...rest), `${attempted(method, path)}_request_failed`));
    }
    async createAndWait(body, options = {}) {
        const created = await this.create(body, options);
        await options.onProgress?.(created);
        return this.waitForCompletion(body.companySlug, created.requestUuid, { ...options, initialRequest: created });
    }
    async waitForCompletion(companySlug, requestUuid, options = {}) {
        const maxPolls = options.maxPolls ?? 60;
        const pollIntervalMs = options.pollIntervalMs ?? 1000;
        let current = options.initialRequest;
        let forced = false;
        for (let poll = 0; poll < maxPolls; poll += 1) {
            if (!current || poll > 0 || options.initialRequest) {
                if (pollIntervalMs > 0)
                    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
                current = await this.get(companySlug, requestUuid, options);
                await options.onProgress?.(current);
            }
            if (current.status === "s3_reflected")
                return current;
            if (current.status === "failed" && !forced) {
                const recovery = await this.force(companySlug, requestUuid, options);
                forced = true;
                if (recovery.safe_next_action) {
                    const retryable = recovery.safe_next_action === "retry";
                    throw new PrivacyErasureError(retryable ? "force_recovery_retry" : "force_recovery_blocked", retryable ? "retryable" : "non_retryable", `Custd privacy erasure recovery blocked (${recovery.safe_next_action_code || "unknown"})`);
                }
                current = recovery.request;
            }
        }
        throw new PrivacyErasureError("poll_timeout", "retryable", "Custd privacy erasure did not complete within the polling limit");
    }
}
function attempted(method, path) {
    if (method === "POST")
        return path.includes("/force?") ? "force" : "create";
    return path.includes("/erasures/") ? "get" : "list";
}
async function classifiedRequest(request, code) {
    try {
        return await request();
    }
    catch (error) {
        if (error instanceof PrivacyErasureError)
            throw error;
        const status = error?.problem?.status;
        const retryable = typeof status !== "number" || status === 429 || status >= 500;
        throw new PrivacyErasureError(code, retryable ? "retryable" : "non_retryable", `Custd privacy erasure request failed${typeof status === "number" ? ` (HTTP ${status})` : ""}`);
    }
}
