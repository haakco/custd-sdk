// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CustdCsvCommitResult,
  CustdCsvImporter,
  type CustdCsvImportSession,
  type CustdCsvRowPatch,
  type CustdCsvUndoResult,
} from "./csv-importer.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const UPLOADED_SESSION: CustdCsvImportSession = {
  importId: "imp-1",
  filename: "tasks.csv",
  status: "uploaded",
  headers: ["Task Name", "Owner Email"],
  schema: [
    { name: "title", label: "Title", type: "string", required: true },
    { name: "assignee", label: "Assignee email", type: "email", required: true },
  ],
  mapping: { title: "Task Name", assignee: "" },
  totalRows: 2,
  validRows: 0,
  errorRows: 2,
  rows: [
    { rowNumber: 1, raw: { "Task Name": "Review budget", "Owner Email": "ada@clinic.test" }, valid: false },
    { rowNumber: 2, raw: { "Task Name": "Audit access", "Owner Email": "not-an-email" }, valid: false },
  ],
};

const MAPPED_SESSION: CustdCsvImportSession = {
  ...UPLOADED_SESSION,
  status: "validated",
  mapping: { title: "Task Name", assignee: "Owner Email" },
  validRows: 1,
  errorRows: 1,
  rows: [
    { rowNumber: 1, raw: { "Task Name": "Review budget", "Owner Email": "ada@clinic.test" }, valid: true },
    {
      rowNumber: 2,
      raw: { "Task Name": "Audit access", "Owner Email": "not-an-email" },
      valid: false,
      errors: [{ field: "assignee", code: "invalid_email", message: "Enter a valid email address" }],
    },
  ],
};

const FIXED_SESSION: CustdCsvImportSession = {
  ...MAPPED_SESSION,
  validRows: 2,
  errorRows: 0,
  rows: [
    MAPPED_SESSION.rows[0],
    { rowNumber: 2, raw: { "Task Name": "Audit access", "Owner Email": "grace@clinic.test" }, valid: true },
  ],
};

describe("CustdCsvImporter", () => {
  it("walks through upload, column mapping, fixing bad rows inline, commit, and undo", async () => {
    const onUpload = vi.fn(async () => UPLOADED_SESSION);
    const onUpdateMapping = vi.fn(async () => MAPPED_SESSION);
    const onPatchRows = vi.fn(async (_importId: string, _patches: CustdCsvRowPatch[]) => FIXED_SESSION);
    const onCommit = vi.fn(
      async (): Promise<CustdCsvCommitResult> => ({
        importId: "imp-1",
        batchId: "batch-9",
        status: "committed",
        committedRows: 2,
        skippedRows: 0,
        committedAt: "2026-12-25T12:00:00Z",
      }),
    );
    const onUndo = vi.fn(
      async (): Promise<CustdCsvUndoResult> => ({
        importId: "imp-1",
        status: "undone",
        undoneRows: 2,
        undoneAt: "2026-12-25T12:01:00Z",
      }),
    );

    render(
      <CustdCsvImporter
        onUpload={onUpload}
        onUpdateMapping={onUpdateMapping}
        onPatchRows={onPatchRows}
        onCommit={onCommit}
        onUndo={onUndo}
      />,
    );

    // 1. Upload CSV file.
    const file = new File(["Task Name,Owner Email\nReview budget,ada@clinic.test\n"], "tasks.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText("Choose CSV file"), { target: { files: [file] } });
    await waitFor(() => expect(onUpload).toHaveBeenCalledWith(file));

    // 2. Map source columns to target schema.
    fireEvent.change(screen.getByLabelText("Assignee email (required)"), {
      target: { value: "Owner Email" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply mapping" }));
    await waitFor(() =>
      expect(onUpdateMapping).toHaveBeenCalledWith("imp-1", {
        title: "Task Name",
        assignee: "Owner Email",
      }),
    );

    // 3. Preview shows counts and inline editable invalid row with accessible error binding.
    expect(screen.getByText("Valid: 1")).toBeTruthy();
    expect(screen.getByText("Errors: 1")).toBeTruthy();
    const badInput = screen.getByLabelText("Row 2 Assignee email") as HTMLInputElement;
    expect(badInput.getAttribute("aria-invalid")).toBe("true");
    const errId = badInput.getAttribute("aria-describedby");
    expect(document.getElementById(errId ?? "")?.textContent).toBe("Enter a valid email address");

    fireEvent.change(badInput, { target: { value: "grace@clinic.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save row fixes" }));
    await waitFor(() =>
      expect(onPatchRows).toHaveBeenCalledWith("imp-1", [
        {
          rowNumber: 2,
          values: { "Task Name": "Audit access", "Owner Email": "grace@clinic.test" },
        },
      ]),
    );
    expect(screen.getByText("Valid: 2")).toBeTruthy();
    expect(screen.getByText("Errors: 0")).toBeTruthy();

    // 4. Commit import.
    fireEvent.click(screen.getByRole("button", { name: "Commit import (2 valid)" }));
    await waitFor(() => expect(onCommit).toHaveBeenCalledWith("imp-1"));
    expect(screen.getByText(/Committed 2 rows/i)).toBeTruthy();

    // 5. Undo committed import.
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    await waitFor(() => expect(onUndo).toHaveBeenCalledWith("imp-1"));
    expect(screen.getByText(/Import undone — 2 rows reverted/i)).toBeTruthy();
  });
});
