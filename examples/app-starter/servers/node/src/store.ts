export type Task = {
  id: string;
  organisationId: string;
  title: string;
  completed: boolean;
  attachmentFileId?: string;
  attachmentFilename?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

/** The changes to one task. A field left out stays as it is. */
export type TaskPatch = {
  title?: string;
  completed?: boolean;
};

export type OrgDigest = {
  organisationId: string;
  openCount: number;
  completedCount: number;
  totalCount: number;
};

/** Every call names the organisation, so one organisation never sees another's tasks. */
export interface TaskStore {
  readonly storageName: "postgres" | "memory";
  list(orgId: string): Promise<Task[]>;
  summarizeByOrganisation(): Promise<OrgDigest[]>;
  create(task: Task): Promise<Task>;
  /** Stores the tasks whose ID is not stored yet, so a repeated import changes nothing. */
  createMissing(tasks: Task[]): Promise<void>;
  deleteImported(orgId: string, importId: string): Promise<void>;
  update(orgId: string, taskId: string, patch: TaskPatch): Promise<Task | null>;
  toggleComplete(orgId: string, taskId: string): Promise<Task | null>;
  setAttachment(orgId: string, taskId: string, fileId: string, filename: string): Promise<Task | null>;
  get(orgId: string, taskId: string): Promise<Task | null>;
  delete(orgId: string, taskId: string): Promise<boolean>;
  close(): Promise<void>;
}

/**
 * Starts the ID of every task from one import. The row number completes it, so each row becomes at most one task
 * however often the import is handed over.
 */
export const importedTaskPrefix = (importId: string) => `task-import-${importId}-`;
