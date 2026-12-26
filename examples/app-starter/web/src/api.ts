export type AppRole = "administrator" | "member";

export type PrincipalProfile = {
  subject: string;
  organisationId: string;
  organisationName?: string;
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
};

type ApiContext = {
  accessToken?: string;
  demoOrg?: string;
};

function buildHeaders(ctx: ApiContext, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (ctx.accessToken) {
    headers.Authorization = `Bearer ${ctx.accessToken}`;
  }
  if (ctx.demoOrg) {
    headers["X-Demo-Org"] = ctx.demoOrg;
  }
  return headers;
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Request failed (${response.status})`);
  }
  return (await response.json()) as T;
}

export async function fetchMe(ctx: ApiContext): Promise<PrincipalProfile> {
  return readJson<PrincipalProfile>(await fetch("/api/me", { headers: buildHeaders(ctx) }));
}

export async function listTasks(ctx: ApiContext): Promise<TaskItem[]> {
  const res = await readJson<TaskListResponse>(await fetch("/api/tasks", { headers: buildHeaders(ctx) }));
  return res.tasks;
}

export async function createTask(ctx: ApiContext, title: string): Promise<TaskItem> {
  return readJson<TaskItem>(
    await fetch("/api/tasks", {
      method: "POST",
      headers: buildHeaders(ctx, { "Content-Type": "application/json" }),
      body: JSON.stringify({ title }),
    }),
  );
}

export async function toggleTaskComplete(ctx: ApiContext, taskId: string): Promise<TaskItem> {
  return readJson<TaskItem>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: "POST",
      headers: buildHeaders(ctx),
    }),
  );
}

export async function deleteTask(ctx: ApiContext, taskId: string): Promise<void> {
  const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
    method: "DELETE",
    headers: buildHeaders(ctx),
  });
  if (!res.ok) {
    throw new Error((await res.text()) || `Delete failed (${res.status})`);
  }
}

export async function uploadTaskAttachment(ctx: ApiContext, taskId: string, file: File): Promise<TaskItem> {
  return readJson<TaskItem>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/attachment`, {
      method: "POST",
      headers: buildHeaders(ctx, {
        "Content-Type": file.type || "application/octet-stream",
        "X-Filename": file.name,
      }),
      body: file,
    }),
  );
}

export async function getAttachmentDownloadUrl(ctx: ApiContext, taskId: string): Promise<string> {
  const res = await readJson<AttachmentDownloadResponse>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/attachment`, {
      headers: buildHeaders(ctx),
    }),
  );
  return res.downloadUrl;
}

export async function notifyTaskByEmail(
  ctx: ApiContext,
  taskId: string,
  recipientEmail: string,
): Promise<NotifyTaskResponse> {
  return readJson<NotifyTaskResponse>(
    await fetch(`/api/tasks/${encodeURIComponent(taskId)}/notify`, {
      method: "POST",
      headers: buildHeaders(ctx, { "Content-Type": "application/json" }),
      body: JSON.stringify({ recipientEmail }),
    }),
  );
}
