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
  notificationId?: string;
};

export type ApiAuth = {
  accessToken: string;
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
      method: "PUT",
      headers: authHeaders(auth.accessToken, {
        "Content-Type": file.type || "application/octet-stream",
        // A header cannot carry every letter, so the server decodes this.
        "X-Filename": encodeURIComponent(file.name),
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
