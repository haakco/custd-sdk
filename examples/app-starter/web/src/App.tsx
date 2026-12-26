import {
  CustdBillingPlanScreen,
  CustdCsvImporter,
  CustdNotificationInbox,
  CustdNotificationPreferences,
  CustdOrgSwitcher,
  CustdTeamManager,
  useCustdHostedApp,
  useOptionalCustdSession,
} from "@haakco/custd-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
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

type WorkspaceTab = "tasks" | "team" | "preferences" | "import" | "billing";

export function App() {
  const hosted = useCustdHostedApp();
  const session = useOptionalCustdSession();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("tasks");
  const [profile, setProfile] = useState<PrincipalProfile | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [reminderEmail, setReminderEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);

  const accessToken = session?.status === "signed_in" ? session.session?.accessToken : undefined;

  const auth = useMemo(() => (accessToken ? { accessToken } : null), [accessToken]);

  // Every Custd screen below calls this app's own /api/custd, which the server answers through Custd's gateway.
  const custdEndpointOptions = useMemo(
    () => ({
      headers: (): Record<string, string> => (accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    }),
    [accessToken],
  );

  const loadWorkspace = useCallback(async () => {
    if (!auth) return;
    setErrorMessage("");
    try {
      const [me, items] = await Promise.all([fetchMe(auth), listTasks(auth)]);
      setProfile(me);
      setTasks(items);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to load tasks");
    }
  }, [auth]);

  useEffect(() => {
    if (hosted.status !== "ready") return;
    if (!auth) return;
    void loadWorkspace();
  }, [hosted.status, auth, loadWorkspace]);

  if (hosted.status === "loading") {
    return (
      <main className="shell">
        <p role="status">Connecting to Custd…</p>
      </main>
    );
  }

  if (hosted.status === "error") {
    return (
      <main className="shell">
        <h1>Shared Tasks</h1>
        <p role="alert" className="banner banner-error">
          Unable to load Custd discovery configuration ({hosted.error.message}).
        </p>
      </main>
    );
  }

  if (session?.status === "signing_in") {
    return (
      <main className="shell">
        <p role="status">Completing sign-in…</p>
      </main>
    );
  }

  if (session?.status === "error") {
    return (
      <main className="shell">
        <h1>Shared Tasks</h1>
        <p role="alert" className="banner banner-error">
          Sign-in failed: {session.error?.message ?? "unexpected error"}
        </p>
        <button type="button" className="primary-btn" onClick={() => void session.signIn()}>
          Try signing in again
        </button>
      </main>
    );
  }

  if (!auth) {
    return (
      <main className="shell">
        <h1>Shared Tasks</h1>
        <p>Sign in with your organisation account to view and manage tasks.</p>
        <button
          type="button"
          className="primary-btn"
          disabled={!session}
          onClick={() => void session?.signIn()}
        >
          Sign in
        </button>
      </main>
    );
  }

  const isAdmin = profile?.role === "administrator" || Boolean(profile?.roles.includes("administrator"));
  function openTab(tab: WorkspaceTab) {
    setActiveTab(tab);
    // An import adds or removes tasks on the server.
    if (tab === "tasks") void loadWorkspace();
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!auth) return;
    const title = newTitle.trim();
    if (!title) return;
    setBusy(true);
    setErrorMessage("");
    try {
      const created = await createTask(auth, title);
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
    if (!auth) return;
    setErrorMessage("");
    try {
      const updated = await toggleTaskComplete(auth, task.id);
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setStatusMessage(updated.completed ? `Completed "${updated.title}".` : `Reopened "${updated.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not update task");
    }
  }

  async function handleUpload(task: TaskItem, file: File | undefined) {
    if (!auth || !file) return;
    setErrorMessage("");
    try {
      const updated = await uploadTaskAttachment(auth, task.id, file);
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setStatusMessage(`Attached ${file.name} to "${updated.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Attachment upload failed");
    }
  }

  async function handleDownload(task: TaskItem) {
    if (!auth) return;
    setErrorMessage("");
    try {
      const downloadUrl = await getAttachmentDownloadUrl(auth, task.id);
      const apiBase = hosted.status === "ready" ? hosted.app.discovery.apiBaseUrl.replace(/\/+$/, "") : "";
      const resolvedUrl = downloadUrl.startsWith("/") && apiBase ? `${apiBase}${downloadUrl}` : downloadUrl;
      window.open(resolvedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not issue download link");
    }
  }

  async function handleNotify(task: TaskItem) {
    if (!auth) return;
    const recipient = reminderEmail.trim();
    if (!recipient) {
      setErrorMessage("Enter a reminder email address first.");
      return;
    }
    setErrorMessage("");
    try {
      await notifyTaskByEmail(auth, task.id, recipient);
      setStatusMessage(`Reminder sent to ${recipient} for "${task.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not send reminder email");
    }
  }

  async function handleDelete(task: TaskItem) {
    if (!auth) return;
    setErrorMessage("");
    try {
      await deleteTask(auth, task.id);
      setTasks((prev) => prev.filter((item) => item.id !== task.id));
      setStatusMessage(`Deleted "${task.title}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not delete task");
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <h1>Shared Tasks</h1>
          <div className="badges">
            <span className="badge" data-testid="org-badge">
              {profile?.organisationName || profile?.organisationId || "Loading organisation…"}
            </span>
            <span className="badge badge-role" data-testid="role-badge">
              {profile?.role ?? "member"}
            </span>
          </div>
        </div>
        <div className="topbar-actions">
          <CustdOrgSwitcher endpointOptions={custdEndpointOptions} />
          <CustdNotificationInbox endpointOptions={custdEndpointOptions} />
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
            { id: "preferences", label: "Notifications" },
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
            onClick={() => openTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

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
          endpointOptions={custdEndpointOptions}
          currentSubject={profile?.subject}
          assignableRoles={isAdmin ? ["member", "administrator"] : []}
        />
      )}

      {activeTab === "preferences" && <CustdNotificationPreferences endpointOptions={custdEndpointOptions} />}

      {activeTab === "import" && (
        <CustdCsvImporter title="Import tasks from CSV" endpointOptions={custdEndpointOptions} />
      )}

      {activeTab === "billing" && (
        <CustdBillingPlanScreen endpointOptions={custdEndpointOptions} usage={{ tasks: tasks.length }} />
      )}
    </main>
  );
}
