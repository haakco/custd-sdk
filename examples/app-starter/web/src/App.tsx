import { useCustdHostedApp, useOptionalCustdSession } from "@haakco/custd-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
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

const DEMO_ORGS = [
  { id: "org-alpha", label: "Alpha Clinic (administrator)" },
  { id: "org-beta", label: "Beta Clinic (member)" },
];

export function App() {
  const hosted = useCustdHostedApp();
  const session = useOptionalCustdSession();
  const [selectedOrg, setSelectedOrg] = useState<string>("org-alpha");
  const [profile, setProfile] = useState<PrincipalProfile | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [reminderEmail, setReminderEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);

  const accessToken = session?.status === "signed_in" ? session.session.accessToken : undefined;
  const apiCtx = { accessToken, demoOrg: selectedOrg };

  const loadWorkspace = useCallback(async () => {
    setErrorMessage("");
    try {
      const [me, items] = await Promise.all([fetchMe(apiCtx), listTasks(apiCtx)]);
      setProfile(me);
      setTasks(items);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to load tasks");
    }
  }, [accessToken, selectedOrg]);

  useEffect(() => {
    if (hosted.status === "loading") return;
    if (session && session.status === "signed_out") return;
    void loadWorkspace();
  }, [hosted.status, session?.status, loadWorkspace]);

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
        <div className="controls">
          <label htmlFor="org-switcher" className="field-label">
            Active organisation
          </label>
          <select
            id="org-switcher"
            value={selectedOrg}
            onChange={(e) => setSelectedOrg(e.target.value)}
            className="select"
          >
            {DEMO_ORGS.map((org) => (
              <option key={org.id} value={org.id}>
                {org.label}
              </option>
            ))}
          </select>
          {session?.status === "signed_in" && (
            <button type="button" className="secondary-btn" onClick={() => void session.signOut()}>
              Sign out
            </button>
          )}
        </div>
      </header>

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
    </main>
  );
}
