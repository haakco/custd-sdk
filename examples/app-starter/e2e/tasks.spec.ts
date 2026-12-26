import { expect, type Page, test } from "@playwright/test";

const IS_LIVE_MODE = process.env.STARTER_E2E_MODE === "live";

function trackPageErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return {
    assertClean() {
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    },
  };
}

async function signInIfNeeded(page: Page) {
  await page.goto("/");
  const signInBtn = page.getByRole("button", { name: /^Sign in$/i });
  const taskInput = page.getByLabel("New task title");
  await expect(signInBtn.or(taskInput)).toBeVisible({ timeout: 15_000 });
  if (await signInBtn.isVisible()) {
    await signInBtn.click();
  }
  await expect(page.getByRole("heading", { name: /Shared Tasks/i })).toBeVisible({ timeout: 15_000 });
  await expect(taskInput).toBeVisible({ timeout: 15_000 });
}

/** Collects browser calls that skip the app server and reach Custd's server-only APIs. */
function trackDirectCustdCalls(page: Page) {
  const direct: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (/^\/__custd\/(api\/v1\/(admin|processing)|v1\/notifications)\//.test(pathname)) direct.push(pathname);
  });
  return direct;
}

test.describe("Custd App Starter end-to-end (real server, zero route mocks)", () => {
  test("signs in, persists tasks across reload, attaches file, sends reminder, views real Custd screens, and enforces org isolation", async ({
    page,
    browser,
    baseURL,
  }) => {
    const errors = trackPageErrors(page);
    const directCustdCalls = trackDirectCustdCalls(page);
    const uniqueSuffix = Date.now().toString(36);
    const taskTitle = `Quarterly compliance report ${uniqueSuffix}`;

    // 1. Real sign-in through OAuth PKCE redirect.
    await signInIfNeeded(page);
    await expect(page.getByTestId("org-badge")).not.toContainText("Loading organisation");
    await expect(page.getByTestId("role-badge")).toContainText("administrator");

    // 2. Create a task and reload the page to prove real server / PostgreSQL persistence.
    await page.getByLabel("New task title").fill(taskTitle);
    await page.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByText(taskTitle, { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText(taskTitle, { exact: true })).toBeVisible();

    // 3. Upload a real attachment onto the task and verify persistence across reload.
    const taskRow = page.locator("li.task-item", { hasText: taskTitle });
    const fileInput = page.getByLabel(`Attach file to ${taskTitle}`);
    await fileInput.setInputFiles({
      name: "checklist.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("item 1\nitem 2\n"),
    });
    await expect(taskRow.getByRole("button", { name: /Download checklist\.txt/i })).toBeVisible();

    await page.reload();
    await expect(taskRow.getByRole("button", { name: /Download checklist\.txt/i })).toBeVisible();

    // 4. Send a real reminder email as administrator.
    await page.getByLabel("Reminder email address").fill("ops@alpha.example");
    await taskRow.getByRole("button", { name: /Send reminder/i }).click();
    await expect(page.getByRole("status").filter({ hasText: /Reminder sent/i })).toBeVisible();

    if (!IS_LIVE_MODE) {
      const stateRes = await page.request.get("/__e2e/state");
      expect(stateRes.ok()).toBe(true);
      const state = (await stateRes.json()) as {
        reminders: Array<{ recipientEmail?: string; title?: string; templateKey?: string }>;
      };
      const reminder = state.reminders.find((sent) => sent.title === `Reminder: ${taskTitle}`);
      expect(reminder?.recipientEmail).toBe("ops@alpha.example");
      expect(reminder?.templateKey).toBeUndefined();
    }

    // 5. Toggle task completion and verify persistence across reload.
    const checkbox = page.getByRole("checkbox", { name: taskTitle });
    await checkbox.click();
    await expect(checkbox).toBeChecked();

    await page.reload();
    await expect(page.getByRole("checkbox", { name: taskTitle })).toBeChecked();

    // 6. Inspect real Notification Inbox loaded through the app's /api/custd.
    const inboxTrigger = page.getByRole("button", { name: /Notifications/i }).first();
    await inboxTrigger.click();
    if (!IS_LIVE_MODE) {
      await expect(page.getByText("Weekly compliance review ready")).toBeVisible();
    }
    await page.keyboard.press("Escape");

    // 7. Inspect real Team screen loaded through the app's /api/custd (zero hardcoded mock people).
    await page.getByRole("tab", { name: "Team" }).click();
    await expect(page.getByText("Ada Lovelace")).toHaveCount(0);
    await expect(page.getByText("Alan Turing")).toHaveCount(0);
    if (!IS_LIVE_MODE) {
      await expect(page.getByText("alpha-admin@example.test (you)")).toBeVisible();

      const invitee = `invitee-${uniqueSuffix}@example.test`;
      await page.getByLabel("Colleague email").fill(invitee);
      await page.getByRole("button", { name: "Send invite" }).click();
      const withdraw = page.getByRole("button", { name: `Withdraw invitation to ${invitee}` });
      await withdraw.click();
      await expect(withdraw).toHaveCount(0);

      const memberRole = page.getByLabel("Role for alpha-member@example.test");
      await memberRole.selectOption("administrator");
      await expect(memberRole).toBeEnabled();
      await page.getByRole("tab", { name: "Notifications" }).click();
      await page.getByRole("tab", { name: "Team" }).click();
      await expect(memberRole).toHaveValue("administrator");
      await memberRole.selectOption("member");
      await expect(memberRole).toBeEnabled();
    }

    // 8. Inspect real Notification Preferences tab loaded through the app's /api/custd.
    await page.getByRole("tab", { name: "Notifications" }).click();
    await expect(page.getByRole("heading", { name: /Notification preferences/i })).toBeVisible();

    // 9. Inspect real Plan & Billing tab loaded through the app's /api/custd.
    await page.getByRole("tab", { name: "Plan & Billing" }).click();
    await expect(page.getByRole("heading", { name: /Plan & billing/i })).toBeVisible();
    if (!IS_LIVE_MODE) {
      await expect(page.getByText("Starter Plan")).toBeVisible();

      // 10. Import tasks from CSV: the valid rows become real tasks.
      const importedTitle = `Imported task ${uniqueSuffix}`;
      await page.getByRole("tab", { name: /Import/i }).click();
      await page.getByLabel("Choose CSV file").setInputFiles({
        name: "tasks.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(`Name,Owner\n${importedTitle},Ada\n,Grace\n`),
      });
      await page.getByLabel("Task title (required)").selectOption("Name");
      await page.getByRole("button", { name: "Apply mapping" }).click();
      await page.getByRole("button", { name: "Commit import (1 valid)" }).click();
      await expect(page.getByText("Committed 1 rows (1 skipped).")).toBeVisible();
      await page.getByRole("tab", { name: "Tasks" }).click();
      await expect(page.getByText(importedTitle, { exact: true })).toBeVisible();
      await page.locator("li.task-item", { hasText: importedTitle }).getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText(importedTitle, { exact: true })).toHaveCount(0);
    }

    // 11. Clean up the test task so repeated runs stay tidy.
    await page.getByRole("tab", { name: "Tasks" }).click();
    await page.locator("li.task-item", { hasText: taskTitle }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(taskTitle, { exact: true })).toHaveCount(0);

    // 12. In harness mode, verify strict multi-tenant org isolation in a separate signed-in browser context.
    if (!IS_LIVE_MODE && baseURL) {
      const orgATaskTitle = `Org A private task ${uniqueSuffix}`;
      await page.getByLabel("New task title").fill(orgATaskTitle);
      await page.getByRole("button", { name: "Add task" }).click();
      await expect(page.getByText(orgATaskTitle, { exact: true })).toBeVisible();

      const betaContext = await browser.newContext({ baseURL });
      const parsedOrigin = new URL(baseURL);
      await betaContext.addCookies([
        {
          name: "custd_e2e_persona",
          value: "beta-member",
          domain: parsedOrigin.hostname,
          path: "/",
        },
      ]);
      const betaPage = await betaContext.newPage();
      const betaErrors = trackPageErrors(betaPage);
      try {
        await signInIfNeeded(betaPage);
        await expect(betaPage.getByTestId("org-badge")).toContainText("org-beta");
        await expect(betaPage.getByTestId("role-badge")).toContainText("member");
        await expect(betaPage.getByText(orgATaskTitle)).toHaveCount(0);
        await expect(betaPage.getByText(/No tasks yet/i)).toBeVisible();

        // Org B member sees Org B's real team members and NOT Org A's.
        await betaPage.getByRole("tab", { name: "Team" }).click();
        await expect(betaPage.getByText("beta-member@example.test (you)")).toBeVisible();
        await expect(betaPage.getByText("alpha-admin@example.test")).toHaveCount(0);

        betaErrors.assertClean();
      } finally {
        await betaContext.close();
      }

      // Remove the Org A isolation task.
      await page.locator("li.task-item", { hasText: orgATaskTitle }).getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText(orgATaskTitle, { exact: true })).toHaveCount(0);
    }

    expect(directCustdCalls).toEqual([]);
    errors.assertClean();
  });

  test("supports full keyboard navigation and small-screen mobile layout", async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.setViewportSize({ width: 375, height: 812 });

    await signInIfNeeded(page);

    // Verify no horizontal overflow on 375px mobile viewport.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    const keyboardTask = `Keyboard task ${Date.now().toString(36)}`;

    // Keyboard-only task creation: focus input, type, submit with Enter.
    const input = page.getByLabel("New task title");
    await input.focus();
    await page.keyboard.type(keyboardTask);
    await page.keyboard.press("Enter");
    await expect(page.getByText(keyboardTask, { exact: true })).toBeVisible();

    // Toggle completion with keyboard Space.
    const checkbox = page.getByRole("checkbox", { name: keyboardTask });
    await checkbox.focus();
    await page.keyboard.press("Space");
    await expect(checkbox).toBeChecked();

    // Clean up.
    await page.locator("li.task-item", { hasText: keyboardTask }).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(keyboardTask, { exact: true })).toHaveCount(0);

    errors.assertClean();
  });
});
