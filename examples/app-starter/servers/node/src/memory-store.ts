import { importedTaskPrefix, type OrgDigest, type Task, type TaskPatch, type TaskStore } from "./store.js";

/** For tests and a first look without PostgreSQL. It forgets everything on exit. */
export class MemoryTaskStore implements TaskStore {
  readonly storageName = "memory" as const;
  private readonly rows = new Map<string, Task>();

  async close(): Promise<void> {}
  async list(orgId: string): Promise<Task[]> {
    return [...this.rows.values()]
      .filter((t) => t.organisationId === orgId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async summarizeByOrganisation(): Promise<OrgDigest[]> {
    const byOrg = new Map<string, OrgDigest>();
    for (const task of this.rows.values()) {
      const entry = byOrg.get(task.organisationId) ?? {
        organisationId: task.organisationId,
        openCount: 0,
        completedCount: 0,
        totalCount: 0,
      };
      if (task.completed) entry.completedCount += 1;
      else entry.openCount += 1;
      entry.totalCount += 1;
      byOrg.set(task.organisationId, entry);
    }
    return [...byOrg.values()].sort((a, b) => a.organisationId.localeCompare(b.organisationId));
  }
  async create(task: Task): Promise<Task> {
    this.rows.set(task.id, task);
    return task;
  }
  async createMissing(tasks: Task[]): Promise<void> {
    for (const task of tasks) if (!this.rows.has(task.id)) this.rows.set(task.id, task);
  }
  async deleteImported(orgId: string, importId: string): Promise<void> {
    const prefix = importedTaskPrefix(importId);
    for (const task of this.rows.values()) {
      if (task.organisationId === orgId && task.id.startsWith(prefix)) this.rows.delete(task.id);
    }
  }
  async update(orgId: string, taskId: string, patch: TaskPatch): Promise<Task | null> {
    return this.change(orgId, taskId, () => patch);
  }
  async toggleComplete(orgId: string, taskId: string): Promise<Task | null> {
    return this.change(orgId, taskId, (task) => ({ completed: !task.completed }));
  }
  async setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null> {
    return this.change(orgId, taskId, () => ({ attachmentFileId: fileId, attachmentFilename: filename }));
  }
  private change(orgId: string, taskId: string, changes: (task: Task) => Partial<Task>): Task | null {
    const task = this.rows.get(taskId);
    if (task?.organisationId !== orgId) return null;
    const updated = { ...task, ...changes(task), updatedAt: new Date().toISOString() };
    this.rows.set(taskId, updated);
    return updated;
  }
  async get(orgId: string, taskId: string): Promise<Task | null> {
    const task = this.rows.get(taskId);
    return task && task.organisationId === orgId ? task : null;
  }
  async delete(orgId: string, taskId: string): Promise<boolean> {
    const task = this.rows.get(taskId);
    if (!task || task.organisationId !== orgId) return false;
    return this.rows.delete(taskId);
  }
}
