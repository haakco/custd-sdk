import { randomUUID } from "node:crypto";
import type { CustdClient } from "@haakco/custd-sdk";
import { sendEmail } from "./email.js";
import type { TaskStore } from "./store.js";

/** Counts every organisation's tasks, and emails the totals when a recipient is given. */
export async function runDailyDigest(store: TaskStore, email?: { client: CustdClient; recipient: string }) {
  const organisations = await store.summarizeByOrganisation();
  const sum = (count: "totalCount" | "openCount" | "completedCount") =>
    organisations.reduce((total, organisation) => total + organisation[count], 0);
  const report = {
    event: "daily_digest",
    storage: store.storageName,
    organisations,
    totalTasks: sum("totalCount"),
    openTasks: sum("openCount"),
    completedTasks: sum("completedCount"),
    notified: 0,
    generatedAt: new Date().toISOString(),
  };
  if (email) {
    await sendEmail(email.client, {
      // Custd sends each source key once, so every run needs its own.
      sourceKey: `daily-digest:${randomUUID()}`,
      eventKey: "task.daily_digest",
      recipientEmail: email.recipient,
      title: `Daily task digest: ${report.openTasks} open tasks`,
      body:
        `Daily digest across ${organisations.length} organisations: ${report.openTasks} open, ` +
        `${report.completedTasks} completed (${report.totalTasks} total).`,
    });
    report.notified = 1;
  }
  return report;
}
