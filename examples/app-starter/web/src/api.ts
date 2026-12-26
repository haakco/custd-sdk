import type {
  CustdCsvCommitResult,
  CustdCsvImportSession,
  CustdCsvRowPatch,
  CustdCsvUndoResult,
} from "@haakco/custd-react";

export type AppRole = "administrator" | "member";

export type PrincipalProfile = {
  subject: string;
  organisationId: string;
  organisationName?: string;
  environmentId?: string;
  role: AppRole;
  roles: AppRole[];
};

export type TaskItem = {
  id: string;
  organisationId: string;
  title: string;
  completed: boolean;
  attachmentFileId?: string;
  attachmentFilename?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
};

export type TaskListResponse = {
  tasks: TaskItem[];
};

export type AttachmentDownloadResponse = {
  downloadUrl: string;
};

export type NotifyTaskResponse = {
  status: string;
  sourceKey: string;
  notificationId?: string;
};

export type ApiAuth = {
  accessToken: string;
};

export type CustdOrgContext = {
  apiBaseUrl: string;
  environmentId: string;
  organisationId: string;
  accessToken: string;
};

type TokenClaimsHint = {
  environmentId?: string;
  organisationId?: string;
  subject?: string;
};

function authHeaders(accessToken: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `Bearer ${accessToken}`,
    ...extra,
  };
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = (await response.text()).trim();
    throw new Error(text || `Request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

/**
 * Extracts non-security routing hints (environmentId, organisationId, subject) from the signed-in
 * access token payload so the browser can address `/__custd` environment/org endpoints.
 */
export function decodeTokenClaimsHint(accessToken: string | undefined): TokenClaimsHint {
  if (!accessToken) return {};
  const payloadSegment = accessToken.split(".")[1];
  if (!payloadSegment) return {};
  try {
    const normalized = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const claims = JSON.parse(atob(padded)) as {
      sub?: unknown;
      ext?: { environment_id?: unknown; organisation_id?: unknown };
    };
    return {
      subject: typeof claims.sub === "string" && claims.sub ? claims.sub : undefined,
      environmentId:
        typeof claims.ext?.environment_id === "string" && claims.ext.environment_id
          ? claims.ext.environment_id
          : undefined,
      organisationId:
        typeof claims.ext?.organisation_id === "string" && claims.ext.organisation_id
          ? claims.ext.organisation_id
          : undefined,
    };
  } catch {
    return {};
  }
}

export async function fetchMe(auth: ApiAuth): Promise<PrincipalProfile> {
  return readJson<PrincipalProfile>(await fetch("/api/me", { headers: authHeaders(auth.accessToken) }));
}

export async function listTasks(auth: ApiAuth): Promise<TaskItem[]> {
  const res = await readJson<TaskListResponse>(await fetch("/api/tasks", { headers: authHeaders(auth.accessToken) }));
  return res.tasks;
}

type TaskEnvelope = { task: TaskItem };

export async function createTask(auth: ApiAuth, title: string): Promise<TaskItem> {
  const res = await readJson<TaskEnvelope>(
    await fetch("/api/tasks", {
      method: "POST",
      headers: authHeaders(auth.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title }),
    }),
  );
  return res.task;
}

export async function toggleTaskComplete(auth: ApiAuth, taskId: string): Promise<TaskItem> {
  const res = await readJson<TaskEnvelope>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: "POST",
      headers: authHeaders(auth.accessToken),
    }),
  );
  return res.task;
}

export async function deleteTask(auth: ApiAuth, taskId: string): Promise<void> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
    method: "DELETE",
    headers: authHeaders(auth.accessToken),
  });
  if (!res.ok) {
    throw new Error((await res.text()).trim() || `Delete failed (${res.status})`);
  }
}

export async function uploadTaskAttachment(auth: ApiAuth, taskId: string, file: File): Promise<TaskItem> {
  const res = await readJson<TaskEnvelope>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/attachment`, {
      method: "POST",
      headers: authHeaders(auth.accessToken, {
        "Content-Type": file.type || "application/octet-stream",
        "X-Filename": file.name,
      }),
      body: file,
    }),
  );
  return res.task;
}

export async function getAttachmentDownloadUrl(auth: ApiAuth, taskId: string): Promise<string> {
  const res = await readJson<AttachmentDownloadResponse>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/attachment`, {
      headers: authHeaders(auth.accessToken),
    }),
  );
  return res.downloadUrl;
}

export async function notifyTaskByEmail(
  auth: ApiAuth,
  taskId: string,
  recipientEmail: string,
): Promise<NotifyTaskResponse> {
  return readJson<NotifyTaskResponse>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/notify`, {
      method: "POST",
      headers: authHeaders(auth.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ recipientEmail }),
    }),
  );
}

function csvImportsBase(ctx: CustdOrgContext): string {
  const base = ctx.apiBaseUrl.replace(/\/+$/, "");
  return `${base}/api/v1/processing/environments/${encodeURIComponent(ctx.environmentId)}/organisations/${encodeURIComponent(ctx.organisationId)}/imports`;
}

export async function uploadCustdCsvImport(ctx: CustdOrgContext, file: File): Promise<CustdCsvImportSession> {
  const csvContent = await file.text();
  return readJson<CustdCsvImportSession>(
    await fetch(csvImportsBase(ctx), {
      method: "POST",
      headers: authHeaders(ctx.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        filename: file.name,
        csvContent,
        schema: [{ name: "title", label: "Task title", type: "string", required: true }],
      }),
    }),
  );
}

export async function updateCustdCsvMapping(
  ctx: CustdOrgContext,
  importId: string,
  mapping: Record<string, string>,
): Promise<CustdCsvImportSession> {
  return readJson<CustdCsvImportSession>(
    await fetch(`${csvImportsBase(ctx)}/${encodeURIComponent(importId)}/mapping`, {
      method: "PUT",
      headers: authHeaders(ctx.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ mapping }),
    }),
  );
}

export async function patchCustdCsvRows(
  ctx: CustdOrgContext,
  importId: string,
  patches: CustdCsvRowPatch[],
): Promise<CustdCsvImportSession> {
  return readJson<CustdCsvImportSession>(
    await fetch(`${csvImportsBase(ctx)}/${encodeURIComponent(importId)}/rows`, {
      method: "PATCH",
      headers: authHeaders(ctx.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ rows: patches }),
    }),
  );
}

export async function commitCustdCsvImport(ctx: CustdOrgContext, importId: string): Promise<CustdCsvCommitResult> {
  return readJson<CustdCsvCommitResult>(
    await fetch(`${csvImportsBase(ctx)}/${encodeURIComponent(importId)}/commit`, {
      method: "POST",
      headers: authHeaders(ctx.accessToken),
    }),
  );
}

export async function undoCustdCsvImport(ctx: CustdOrgContext, importId: string): Promise<CustdCsvUndoResult> {
  return readJson<CustdCsvUndoResult>(
    await fetch(`${csvImportsBase(ctx)}/${encodeURIComponent(importId)}/undo`, {
      method: "POST",
      headers: authHeaders(ctx.accessToken),
    }),
  );
}

export async function upgradeCustdOrganisationPlan(
  ctx: CustdOrgContext,
  currentPlanKey: string,
): Promise<string> {
  const base = ctx.apiBaseUrl.replace(/\/+$/, "");
  const envPath = `${base}/api/v1/admin/environments/${encodeURIComponent(ctx.environmentId)}`;
  const plansRes = await readJson<{ plans?: Array<{ planKey: string; monthlyPriceCents?: number }> }>(
    await fetch(`${envPath}/plans`, { headers: authHeaders(ctx.accessToken) }),
  );
  const plans = plansRes.plans ?? [];
  const nextPlan =
    plans.find((plan) => plan.planKey !== currentPlanKey) ??
    ({ planKey: currentPlanKey === "growth" ? "growth" : "growth" } as const);

  await readJson<unknown>(
    await fetch(`${envPath}/organisations/${encodeURIComponent(ctx.organisationId)}/plan`, {
      method: "PUT",
      headers: authHeaders(ctx.accessToken, { "Content-Type": "application/json" }),
      body: JSON.stringify({ planKey: nextPlan.planKey, status: "active" }),
    }),
  );
  return nextPlan.planKey;
}
