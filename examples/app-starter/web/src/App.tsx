import {
  type CustdBillingPlanData,
  CustdBillingPlanScreen,
  type CustdCsvCommitResult,
  CustdCsvImporter,
  type CustdCsvImportRow,
  type CustdCsvImportSession,
  type CustdCsvRowPatch,
  type CustdCsvUndoResult,
  type CustdInboxNotification,
  CustdNotificationInbox,
  type CustdOrganisationMembership,
  CustdOrgSwitcher,
  CustdTeamManager,
  type CustdTeamMember,
  useCustdHostedApp,
  useOptionalCustdSession,
} from "@haakco/custd-react";
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createTask,
  deleteTask,
  fetchMe,
  getAttachmentDownloadUrl,
  listTasks,
  notifyTaskByEmail,
  type PrincipalProfile,
  type TaskItem,
  toggleTaskComplete,
  uploadTaskAttachment,
} from "./api.js";

const DEMO_ORGS: CustdOrganisationMembership[] = [
  { organisationId: "org-alpha", name: "Alpha Clinic", role: "administrator" },
  { organisationId: "org-beta", name: "Beta Clinic", role: "member" },
];

const INITIAL_MEMBERS: Record<string, CustdTeamMember[]> = {
  "org-alpha": [
    {
      membershipId: "mem-alpha-1",
      subject: "user-org-alpha",
      displayName: "Ada Lovelace",
      email: "ada@alpha.example",
      role: "administrator",
    },
    {
      membershipId: "mem-alpha-2",
      subject: "user-grace",
      displayName: "Grace Hopper",
      email: "grace@alpha.example",
      role: "member",
    },
  ],
  "org-beta": [
    {
      membershipId: "mem-beta-1",
      subject: "user-beta-admin",
      displayName: "Alan Turing",
      email: "alan@beta.example",
      role: "administrator",
    },
    {
      membershipId: "mem-beta-2",
      subject: "user-org-beta",
      displayName: "Katherine Johnson",
      email: "katherine@beta.example",
      role: "member",
    },
  ],
};

const INITIAL_NOTIFICATIONS: Record<string, CustdInboxNotification[]> = {
  "org-alpha": [
    {
      id: "notif-alpha-1",
      title: "Weekly compliance digest",
      body: "Alpha Clinic has tasks waiting for review this week.",
      createdAt: "2026-12-25T09:00:00Z",
    },
  ],
  "org-beta": [
    {
      id: "notif-beta-1",
      title: "Welcome to Beta Clinic",
      body: "You have member access to shared organisation tasks.",
      createdAt: "2026-12-25T08:30:00Z",
    },
  ],
};

type WorkspaceTab = "tasks" | "team" | "import" | "billing";

function parseCsvRows(content: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].split(",").map((cell) => cell.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split(",").map((cell) => cell.trim());
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = cells[index] ?? "";
    });
    return record;
  });
  return { headers, rows };
}

function validateTaskImportRows(
  rawRows: Array<{ rowNumber: number; raw: Record<string, string> }>,
  mapping: Record<string, string>,
): CustdCsvImportRow[] {
  const titleColumn = mapping.title || "title";
  return rawRows.map(({ rowNumber, raw }) => {
    const title = (raw[titleColumn] ?? "").trim();
    if (!title) {
      return {
        rowNumber,
        raw,
        valid: false,
        errors: [{ field: "title", code: "required", message: "Task title is required" }],
      };
    }
    return { rowNumber, raw, mapped: { title }, valid: true };
  });
}

export function App() {
  const hosted = useCustdHostedApp();
  const session = useOptionalCustdSession();
  const [selectedOrg, setSelectedOrg] = useState<string>("org-alpha");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("tasks");
  const [profile, setProfile] = useState<PrincipalProfile | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [reminderEmail, setReminderEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);

  const [membersByOrg, setMembersByOrg] = useState<Record<string, CustdTeamMember[]>>(INITIAL_MEMBERS);
  const [notificationsByOrg, setNotificationsByOrg] =
    useState<Record<string, CustdInboxNotification[]>>(INITIAL_NOTIFICATIONS);
  const [planKeyByOrg, setPlanKeyByOrg] = useState<Record<string, string>>({
    "org-alpha": "starter",
    "org-beta": "growth",
  });
  const csvSessionRef = useRef<CustdCsvImportSession | null>(null);
  const importedTaskIdsRef = useRef<Record<string, string[]>>({});

  const accessToken = session?.status === "signed_in" ? session.session?.accessToken : undefined;
  const apiCtx = useMemo(() => ({ accessToken, demoOrg: selectedOrg }), [accessToken, selectedOrg]);

  const loadWorkspace = useCallback(async () => {
    setErrorMessage("");
    try {
      const [me, items] = await Promise.all([fetchMe(apiCtx), listTasks(apiCtx)]);
      setProfile(me);
      setTasks(items);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to load tasks");
    }
  }, [apiCtx]);

  useEffect(() => {
    if (hosted.status === "loading") return;
    if (session && session.status === "signed_out") return;
    void loadWorkspace();
  }, [hosted.status, session?.status, loadWorkspace]);

  const activeNotifications = notificationsByOrg[selectedOrg] ?? [];
  const activeMembers = membersByOrg[selectedOrg] ?? [];
  const activePlanKey = planKeyByOrg[selectedOrg] ?? "starter";

  const billingData = useMemo<CustdBillingPlanData>(() => {
    const isGrowth = activePlanKey === "growth";
    return {
      plan: isGrowth
        ? {
            planKey: "growth",
            name: "Growth Plan",
            monthlyPriceCents: 4900,
            currency: "USD",
            features: ["Up to 25 team members", "500 active tasks", "CSV bulk import & undo", "Custom webhooks"],
            limits: { seats: 25, tasks: 500 },
          }
        : {
            planKey: "starter",
            name: "Starter Plan",
            monthlyPriceCents: 1900,
            currency: "USD",
            features: ["Up to 5 team members", "50 active tasks", "File attachments & email reminders"],
            limits: { seats: 5, tasks: 50 },
          },
      subscription: {
        organisationId: selectedOrg,
        planKey: activePlanKey,
        status: isGrowth ? "active" : "trialing",
        trialEndsAt: isGrowth ? null : "2027-01-15",
        currentPeriodEnd: "2027-01-31",
      },
      usage: {
        seats: activeMembers.length,
        tasks: tasks.length,
      },
    };
  }, [activePlanKey, selectedOrg, activeMembers.length, tasks.length]);

  if (hosted.status === "loading") {
    return (
      <main className="shell">
        <p role="status">Connecting to Custd…</p>
      </main>
    );
  }

  if (session && session.status === "signed_out") {
    return (
      <main className="shell">
        <h1>Shared Tasks</h1>
        <p>Sign in with your organisation account to view and manage tasks.</p>
        <button type="button" className="primary-btn" onClick={() => void session.signIn()}>
          Sign in
        </button>
      </main>
    );
  }

  const isAdmin = profile?.role === "administrator" || Boolean(profile?.roles.includes("administrator"));

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const created = await createTask(apiCtx, title);
      setTasks((prev) => [created, ...prev]);
      setNewTitle("");
      setStatusMessage(`Added task "${created.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not create task");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(task: TaskItem) {
    setErrorMessage("");
    try {
      const updated = await toggleTaskComplete(apiCtx, task.id);
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setStatusMessage(updated.completed ? `Completed "${updated.title}".` : `Reopened "${updated.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not update task");
    }
  }

  async function handleUpload(task: TaskItem, file: File | undefined) {
    if (!file) return;
    setErrorMessage("");
    try {
      const updated = await uploadTaskAttachment(apiCtx, task.id, file);
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setStatusMessage(`Attached ${file.name} to "${updated.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Attachment upload failed");
    }
  }

  async function handleDownload(task: TaskItem) {
    setErrorMessage("");
    try {
      const downloadUrl = await getAttachmentDownloadUrl(apiCtx, task.id);
      window.open(downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not issue download link");
    }
  }

  async function handleNotify(task: TaskItem) {
    const recipient = reminderEmail.trim();
    if (!recipient) {
      setErrorMessage("Enter a reminder email address first.");
      return;
    }
    setErrorMessage("");
    try {
      await notifyTaskByEmail(apiCtx, task.id, recipient);
      setStatusMessage(`Reminder sent to ${recipient} for "${task.title}".`);
      setNotificationsByOrg((prev) => ({
        ...prev,
        [selectedOrg]: [
          {
            id: `notif-${Date.now()}`,
            title: `Reminder sent: ${task.title}`,
            body: `Delivered task reminder to ${recipient}.`,
            createdAt: new Date().toISOString(),
          },
          ...(prev[selectedOrg] ?? []),
        ],
      }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not send reminder email");
    }
  }

  async function handleDelete(task: TaskItem) {
    setErrorMessage("");
    try {
      await deleteTask(apiCtx, task.id);
      setTasks((prev) => prev.filter((item) => item.id !== task.id));
      setStatusMessage(`Deleted "${task.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not delete task");
    }
  }

  async function handleCsvUpload(file: File): Promise<CustdCsvImportSession> {
    const text = await file.text();
    const { headers, rows } = parseCsvRows(text);
    const defaultTitleCol = headers.find((header) => /title|task|name/i.test(header)) ?? headers[0] ?? "";
    const mapping = { title: defaultTitleCol };
    const validated = validateTaskImportRows(
      rows.map((raw, index) => ({ rowNumber: index + 1, raw })),
      mapping,
    );
    const sessionData: CustdCsvImportSession = {
      importId: `imp-${Date.now()}`,
      filename: file.name,
      status: "uploaded",
      headers,
      schema: [{ name: "title", label: "Task title", type: "string", required: true }],
      mapping,
      totalRows: validated.length,
      validRows: validated.filter((row) => row.valid).length,
      errorRows: validated.filter((row) => !row.valid).length,
      rows: validated,
    };
    csvSessionRef.current = sessionData;
    return sessionData;
  }

  async function handleCsvMapping(
    _importId: string,
    mapping: Record<string, string>,
  ): Promise<CustdCsvImportSession> {
    const current = csvSessionRef.current;
    if (!current) throw new Error("No active CSV import session");
    const validated = validateTaskImportRows(
      current.rows.map((row) => ({ rowNumber: row.rowNumber, raw: row.raw })),
      mapping,
    );
    const next: CustdCsvImportSession = {
      ...current,
      status: "validated",
      mapping,
      validRows: validated.filter((row) => row.valid).length,
      errorRows: validated.filter((row) => !row.valid).length,
      rows: validated,
    };
    csvSessionRef.current = next;
    return next;
  }

  async function handleCsvPatchRows(
    _importId: string,
    patches: CustdCsvRowPatch[],
  ): Promise<CustdCsvImportSession> {
    const current = csvSessionRef.current;
    if (!current) throw new Error("No active CSV import session");
    const patchMap = new Map(patches.map((patch) => [patch.rowNumber, patch.values]));
    const updatedRaw = current.rows.map((row) => ({
      rowNumber: row.rowNumber,
      raw: patchMap.get(row.rowNumber) ?? row.raw,
    }));
    const validated = validateTaskImportRows(updatedRaw, current.mapping);
    const next: CustdCsvImportSession = {
      ...current,
      validRows: validated.filter((row) => row.valid).length,
      errorRows: validated.filter((row) => !row.valid).length,
      rows: validated,
    };
    csvSessionRef.current = next;
    return next;
  }

  async function handleCsvCommit(importId: string): Promise<CustdCsvCommitResult> {
    const current = csvSessionRef.current;
    if (!current) throw new Error("No active CSV import session");
    const validRows = current.rows.filter((row) => row.valid);
    const createdIds: string[] = [];
    for (const row of validRows) {
      const title = String(row.mapped?.title ?? "").trim();
      if (!title) continue;
      const created = await createTask(apiCtx, title);
      createdIds.push(created.id);
      setTasks((prev) => [created, ...prev]);
    }
    importedTaskIdsRef.current[importId] = createdIds;
    return {
      importId,
      batchId: `batch-${importId}`,
      status: "committed",
      committedRows: createdIds.length,
      skippedRows: current.rows.length - createdIds.length,
      committedAt: new Date().toISOString(),
    };
  }

  async function handleCsvUndo(importId: string): Promise<CustdCsvUndoResult> {
    const ids = importedTaskIdsRef.current[importId] ?? [];
    for (const taskId of ids) {
      try {
        await deleteTask(apiCtx, taskId);
      } catch {
        // Non-admin starter demo users cannot delete on the server; remove locally if needed.
      }
    }
    setTasks((prev) => prev.filter((item) => !ids.includes(item.id)));
    delete importedTaskIdsRef.current[importId];
    return {
      importId,
      status: "undone",
      undoneRows: ids.length,
      undoneAt: new Date().toISOString(),
    };
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <h1>Shared Tasks</h1>
          <div className="badges">
            <span className="badge" data-testid="org-badge">
              {profile?.organisationName ?? profile?.organisationId ?? "Loading organisation…"}
            </span>
            <span className="badge badge-role" data-testid="role-badge">
              {profile?.role ?? "member"}
            </span>
          </div>
        </div>
        <div className="topbar-actions">
          <CustdOrgSwitcher
            organisations={DEMO_ORGS}
            currentOrganisationId={selectedOrg}
            onSwitch={(organisationId) => setSelectedOrg(organisationId)}
            label="Active organisation"
          />
          <CustdNotificationInbox
            items={activeNotifications}
            onMarkRead={async (notificationId) => {
              const now = new Date().toISOString();
              setNotificationsByOrg((prev) => ({
                ...prev,
                [selectedOrg]: (prev[selectedOrg] ?? []).map((item) =>
                  item.id === notificationId ? { ...item, readAt: now } : item,
                ),
              }));
            }}
            onMarkAllRead={async () => {
              const now = new Date().toISOString();
              setNotificationsByOrg((prev) => ({
                ...prev,
                [selectedOrg]: (prev[selectedOrg] ?? []).map((item) => ({ ...item, readAt: item.readAt ?? now })),
              }));
            }}
          />
          {session?.status === "signed_in" && (
            <button type="button" className="secondary-btn" onClick={() => void session.signOut()}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <nav className="tabs" role="tablist" aria-label="Workspace sections">
        {(
          [
            { id: "tasks", label: "Tasks" },
            { id: "team", label: "Team" },
            { id: "import", label: "Import CSV" },
            { id: "billing", label: "Plan & Billing" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? "tab-btn tab-btn-active" : "tab-btn"}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === "tasks" && (
        <>
          <section aria-label="Create a task" className="card">
            <form onSubmit={(e) => void handleCreate(e)} className="row-form">
              <div className="field-grow">
                <label htmlFor="new-task-title" className="field-label">
                  New task title
                </label>
                <input
                  id="new-task-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Review monthly compliance checklist"
                  required
                />
              </div>
              <button type="submit" className="primary-btn" disabled={busy}>
                Add task
              </button>
            </form>
          </section>

          {isAdmin && (
            <section aria-label="Email reminder recipient" className="card">
              <label htmlFor="reminder-email" className="field-label">
                Reminder email address
              </label>
              <input
                id="reminder-email"
                type="email"
                value={reminderEmail}
                onChange={(e) => setReminderEmail(e.target.value)}
                placeholder="team@organisation.example"
              />
            </section>
          )}

          {statusMessage && (
            <p role="status" className="banner banner-status">
              {statusMessage}
            </p>
          )}
          {errorMessage && (
            <p role="alert" className="banner banner-error">
              {errorMessage}
            </p>
          )}

          <section aria-label="Organisation tasks" className="card">
            {tasks.length === 0 ? (
              <p className="empty">No tasks yet for this organisation.</p>
            ) : (
              <ul className="task-list">
                {tasks.map((task) => (
                  <li key={task.id} className="task-item">
                    <div className="task-main">
                      <input
                        id={`task-${task.id}`}
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => void handleToggle(task)}
                      />
                      <label htmlFor={`task-${task.id}`} className={task.completed ? "task-done" : ""}>
                        {task.title}
                      </label>
                    </div>

                    <div className="task-actions">
                      {task.attachmentFilename ? (
                        <button type="button" className="secondary-btn" onClick={() => void handleDownload(task)}>
                          Download {task.attachmentFilename}
                        </button>
                      ) : (
                        <label className="file-btn">
                          <span>Attach file to {task.title}</span>
                          <input
                            type="file"
                            className="sr-only"
                            onChange={(e) => void handleUpload(task, e.target.files?.[0])}
                          />
                        </label>
                      )}

                      {isAdmin && (
                        <>
                          <button type="button" className="secondary-btn" onClick={() => void handleNotify(task)}>
                            Send reminder
                          </button>
                          <button type="button" className="danger-btn" onClick={() => void handleDelete(task)}>
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {activeTab === "team" && (
        <CustdTeamManager
          members={activeMembers}
          currentSubject={profile?.subject}
          assignableRoles={isAdmin ? ["member", "administrator"] : []}
          onInvite={async (input) => ({
            invitation: {
              invitationId: `inv-${Date.now()}`,
              email: input.email,
              role: input.role,
              state: "pending",
            },
          })}
          onChangeRole={async (membershipId, role) => {
            setMembersByOrg((prev) => ({
              ...prev,
              [selectedOrg]: (prev[selectedOrg] ?? []).map((member) =>
                member.membershipId === membershipId ? { ...member, role, roles: [role] } : member,
              ),
            }));
          }}
          onRemoveMember={async (membershipId) => {
            setMembersByOrg((prev) => ({
              ...prev,
              [selectedOrg]: (prev[selectedOrg] ?? []).filter((member) => member.membershipId !== membershipId),
            }));
          }}
        />
      )}

      {activeTab === "import" && (
        <CustdCsvImporter
          title="Import tasks from CSV"
          onUpload={handleCsvUpload}
          onUpdateMapping={handleCsvMapping}
          onPatchRows={handleCsvPatchRows}
          onCommit={handleCsvCommit}
          onUndo={handleCsvUndo}
        />
      )}

      {activeTab === "billing" && (
        <CustdBillingPlanScreen
          data={billingData}
          upgradeLabel={activePlanKey === "growth" ? "On Growth Plan" : "Upgrade to Growth"}
          onUpgrade={
            activePlanKey === "growth"
              ? undefined
              : () => {
                  setPlanKeyByOrg((prev) => ({ ...prev, [selectedOrg]: "growth" }));
                  setStatusMessage("Upgraded organisation to Growth Plan.");
                }
          }
        />
      )}
    </main>
  );
}
