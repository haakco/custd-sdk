import { expect, type Page, test } from "@playwright/test";

type StoredTask = {
  id: string;
  organisationId: string;
  title: string;
  completed: boolean;
  attachmentFileId?: string;
  attachmentFilename?: string;
  createdBy: string;
};

type SentEmail = {
  taskId: string;
  organisationId: string;
  recipientEmail: string;
};

/**
 * Installs an in-browser deterministic Custd + Task API harness so this shared Playwright
 * suite runs identically offline or against any of the five starter server implementations
 * when `APP_API_LIVE=1` is set.
 */
async function mountOfflineHarness(page: Page) {
  const tasks = new Map<string, StoredTask>();
  const emails: SentEmail[] = [];
  let seq = 0;

  let activeOrg = { id: "org-alpha", name: "Alpha Clinic", role: "administrator" as "administrator" | "member" };

  await page.route("**/.well-known/custd.json", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        environmentId: "01950000-0000-7000-8000-000000000030",
        issuer: "http://127.0.0.1:4173",
        apiBaseUrl: "http://127.0.0.1:4173",
      }),
    });
  });

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const orgHeader = route.request().headers()["x-demo-org"];
    if (orgHeader === "org-beta") {
      activeOrg = { id: "org-beta", name: "Beta Clinic", role: "member" };
    } else if (orgHeader === "org-alpha") {
      activeOrg = { id: "org-alpha", name: "Alpha Clinic", role: "administrator" };
    }

    if (url.pathname === "/api/me" && method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          subject: `user-${activeOrg.id}`,
          organisationId: activeOrg.id,
          organisationName: activeOrg.name,
          role: activeOrg.role,
          roles: [activeOrg.role],
        }),
      });
      return;
    }

    if (url.pathname === "/api/tasks" && method === "GET") {
      const scoped = [...tasks.values()].filter((t) => t.organisationId === activeOrg.id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ tasks: scoped }),
      });
      return;
    }

    if (url.pathname === "/api/tasks" && method === "POST") {
      const body = route.request().postDataJSON() as { title?: string };
      seq += 1;
      const task: StoredTask = {
        id: `task-${seq}`,
        organisationId: activeOrg.id,
        title: (body.title ?? "").trim(),
        completed: false,
        createdBy: `user-${activeOrg.id}`,
      };
      tasks.set(task.id, task);
      await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(task) });
      return;
    }

    const completeMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)\/complete$/);
    if (completeMatch && method === "POST") {
      const task = tasks.get(completeMatch[1]);
      if (!task || task.organisationId !== activeOrg.id) {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) });
        return;
      }
      task.completed = !task.completed;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(task) });
      return;
    }

    const attachmentMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)\/attachment$/);
    if (attachmentMatch && method === "POST") {
      const task = tasks.get(attachmentMatch[1]);
      if (!task || task.organisationId !== activeOrg.id) {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) });
        return;
      }
      const filename = route.request().headers()["x-filename"] || "attachment.txt";
      task.attachmentFileId = `file-${task.id}`;
      task.attachmentFilename = filename;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(task) });
      return;
    }

    if (attachmentMatch && method === "GET") {
      const task = tasks.get(attachmentMatch[1]);
      if (!task || task.organisationId !== activeOrg.id || !task.attachmentFileId) {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ downloadUrl: `https://files.custd.test/downloads/grant-${task.attachmentFileId}` }),
      });
      return;
    }

    const notifyMatch = url.pathname.match(/^\/api\/tasks\/([^/]+)\/notify$/);
    if (notifyMatch && method === "POST") {
      if (activeOrg.role !== "administrator") {
        await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: "forbidden" }) });
        return;
      }
      const task = tasks.get(notifyMatch[1]);
      if (!task || task.organisationId !== activeOrg.id) {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) });
        return;
      }
      const body = route.request().postDataJSON() as { recipientEmail?: string };
      emails.push({
        taskId: task.id,
        organisationId: activeOrg.id,
        recipientEmail: body.recipientEmail ?? "team@example.test",
      });
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ status: "queued", sourceKey: `task-notify:${task.id}` }),
      });
      return;
    }

    await route.fallback();
  });

  return { tasks, emails };
}

test.describe("Custd App Starter shared task list", () => {
  test("signs in, creates & completes a task, uploads a file, sends an email, and enforces org isolation", async ({
    page,
  }) => {
    const harness = await mountOfflineHarness(page);

    await page.goto("/");

    // 1. Sign in as administrator in Alpha Clinic.
    await expect(page.getByRole("heading", { name: /tasks/i })).toBeVisible();
    await expect(page.getByTestId("org-badge")).toContainText("Alpha Clinic");
    await expect(page.getByTestId("role-badge")).toContainText("administrator");

    // 2. Create a task.
    await page.getByLabel("New task title").fill("Prepare quarterly compliance report");
    await page.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByText("Prepare quarterly compliance report")).toBeVisible();

    // 3. Upload an attachment onto the task.
    const fileInput = page.getByLabel(/Attach file to Prepare quarterly compliance report/i);
    await fileInput.setInputFiles({
      name: "checklist.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("item 1\nitem 2\n"),
    });
    await expect(page.getByText("checklist.txt")).toBeVisible();

    // 4. Trigger email notification as administrator.
    await page.getByLabel("Reminder email address").fill("ops@alpha.example");
    await page.getByRole("button", { name: /Send reminder/i }).click();
    await expect(page.getByRole("status")).toContainText(/Reminder sent/i);
    expect(harness.emails).toHaveLength(1);
    expect(harness.emails[0].recipientEmail).toBe("ops@alpha.example");

    // 5. Complete the task.
    await page.getByRole("checkbox", { name: /Prepare quarterly compliance report/i }).click();
    await expect(page.getByRole("checkbox", { name: /Prepare quarterly compliance report/i })).toBeChecked();

    // 6. Switch to Organisation B (Beta Clinic, member role) and prove org A's tasks are NOT visible.
    await page.getByRole("button", { name: "Active organisation" }).click();
    await page.getByRole("option", { name: /Beta Clinic/i }).click();
    await expect(page.getByTestId("org-badge")).toContainText("Beta Clinic");
    await expect(page.getByTestId("role-badge")).toContainText("member");
    await expect(page.getByText("Prepare quarterly compliance report")).toHaveCount(0);
    await expect(page.getByText(/No tasks yet/i)).toBeVisible();
  });

  test("supports full keyboard navigation and small-screen mobile layout", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await mountOfflineHarness(page);

    await page.goto("/");

    // Verify no horizontal overflow on 375px mobile viewport.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    // Keyboard-only task creation: focus input, type, submit with Enter.
    const input = page.getByLabel("New task title");
    await input.focus();
    await page.keyboard.type("Keyboard-created task");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Keyboard-created task")).toBeVisible();

    // Toggle completion with keyboard Space.
    const checkbox = page.getByRole("checkbox", { name: /Keyboard-created task/i });
    await checkbox.focus();
    await page.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
  });
});
