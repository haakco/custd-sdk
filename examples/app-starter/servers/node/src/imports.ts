import { AppUserGateway, type ApplicationTokenVerifier, type CustdClient } from "@haakco/custd-sdk";
import { importedTaskPrefix, type TaskStore } from "./store.js";

/** Serves Custd's ready-made screens (team, inbox, CSV import) to the web app. */
export function createGateway(client: CustdClient, verifier: ApplicationTokenVerifier, store: TaskStore) {
  return new AppUserGateway(client.app, {
    verifier,
    imports: {
      fields: [{ name: "title", type: "string", required: true, label: "Task title" }],
      onCommitted: (principal, importId, rows) => {
        const now = new Date().toISOString();
        const tasks = rows.map((row) => ({
          id: `${importedTaskPrefix(importId)}${row.rowNumber}`,
          organisationId: principal.organisationId,
          title: String(row.values.title ?? "").trim(),
          completed: false,
          createdBy: principal.subject,
          createdAt: now,
          updatedAt: now,
        }));
        return store.createMissing(tasks).catch((error) => logImportFailure(importId, error));
      },
      onUndone: (principal, importId) =>
        store.deleteImported(principal.organisationId, importId).catch((error) => logImportFailure(importId, error)),
    },
  });
}

/** Keeps the reason: the gateway tells the browser only that the import did not finish. */
function logImportFailure(importId: string, error: unknown): never {
  console.error(`import ${importId}:`, error);
  throw error;
}
