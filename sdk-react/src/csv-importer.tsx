import { type ChangeEvent, useId, useMemo, useState } from "react";
import { type AppEndpointOptions, fetchAppJson, formatComponentError } from "./app-endpoint.js";

export type CustdCsvFieldSchema = {
  name: string;
  label?: string;
  type: string;
  required?: boolean;
};

export type CustdCsvRowError = {
  field: string;
  code?: string;
  message: string;
};

export type CustdCsvImportRow = {
  rowNumber: number;
  raw: Record<string, string>;
  mapped?: Record<string, unknown>;
  valid: boolean;
  errors?: CustdCsvRowError[];
};

export type CustdCsvImportSession = {
  importId: string;
  filename: string;
  status: "uploaded" | "mapped" | "validated" | "committed" | "undone" | (string & {});
  headers: string[];
  schema: CustdCsvFieldSchema[];
  mapping: Record<string, string>;
  totalRows: number;
  validRows: number;
  errorRows: number;
  rows: CustdCsvImportRow[];
  committedAt?: string | null;
  undoneAt?: string | null;
};

export type CustdCsvRowPatch = {
  rowNumber: number;
  values: Record<string, string>;
};

export type CustdCsvCommitResult = {
  importId: string;
  batchId?: string;
  status: string;
  committedRows: number;
  skippedRows: number;
  committedAt?: string;
};

export type CustdCsvUndoResult = {
  importId: string;
  status: string;
  undoneRows: number;
  undoneAt?: string;
};

export type CustdCsvImportHandlers = {
  uploadCsv: (file: File) => Promise<CustdCsvImportSession>;
  updateMapping: (importId: string, mapping: Record<string, string>) => Promise<CustdCsvImportSession>;
  patchRows: (importId: string, patches: CustdCsvRowPatch[]) => Promise<CustdCsvImportSession>;
  commitImport: (importId: string) => Promise<CustdCsvCommitResult>;
  undoImport: (importId: string) => Promise<CustdCsvUndoResult>;
};

export function createCsvImportHandlers(
  baseEndpoint = "/api/custd/csv-imports",
  options?: AppEndpointOptions,
): CustdCsvImportHandlers {
  const base = baseEndpoint.replace(/\/$/, "");
  return {
    uploadCsv: async (file) => {
      const csvText = await file.text();
      return fetchAppJson<CustdCsvImportSession>(
        base,
        { method: "POST", body: JSON.stringify({ filename: file.name, csvContent: csvText }) },
        options,
      );
    },
    updateMapping: (importId, mapping) =>
      fetchAppJson<CustdCsvImportSession>(
        `${base}/${encodeURIComponent(importId)}/mapping`,
        { method: "PUT", body: JSON.stringify({ mapping }) },
        options,
      ),
    patchRows: (importId, patches) =>
      fetchAppJson<CustdCsvImportSession>(
        `${base}/${encodeURIComponent(importId)}/rows`,
        { method: "PATCH", body: JSON.stringify({ rows: patches }) },
        options,
      ),
    commitImport: (importId) =>
      // The commit button names only the valid rows, so rows with errors are skipped.
      fetchAppJson<CustdCsvCommitResult>(
        `${base}/${encodeURIComponent(importId)}/commit`,
        { method: "POST", body: JSON.stringify({ skipInvalid: true }) },
        options,
      ),
    undoImport: (importId) =>
      fetchAppJson<CustdCsvUndoResult>(`${base}/${encodeURIComponent(importId)}/undo`, { method: "POST" }, options),
  };
}

export type CustdCsvImporterProps = {
  initialSession?: CustdCsvImportSession | null;
  endpoint?: string;
  endpointOptions?: AppEndpointOptions;
  onUpload?: (file: File) => Promise<CustdCsvImportSession>;
  onUpdateMapping?: (importId: string, mapping: Record<string, string>) => Promise<CustdCsvImportSession>;
  onPatchRows?: (importId: string, patches: CustdCsvRowPatch[]) => Promise<CustdCsvImportSession>;
  onCommit?: (importId: string) => Promise<CustdCsvCommitResult>;
  onUndo?: (importId: string) => Promise<CustdCsvUndoResult>;
  title?: string;
  className?: string;
};

type WizardStep = "upload" | "map" | "review" | "complete";

const WIZARD_STEPS: readonly { id: WizardStep; label: string }[] = [
  { id: "upload", label: "1. Upload CSV" },
  { id: "map", label: "2. Map columns" },
  { id: "review", label: "3. Preview & fix" },
  { id: "complete", label: "4. Commit" },
];

function initialStepForSession(session: CustdCsvImportSession | null | undefined): WizardStep {
  if (!session) return "upload";
  if (session.status === "committed" || session.status === "undone") return "complete";
  if (session.status === "mapped" || session.status === "validated") return "review";
  return "map";
}

export function CustdCsvImporter({
  initialSession = null,
  endpoint = "/api/custd/csv-imports",
  endpointOptions,
  onUpload,
  onUpdateMapping,
  onPatchRows,
  onCommit,
  onUndo,
  title = "Import CSV",
  className,
}: CustdCsvImporterProps) {
  const defaultHandlers = useMemo(
    () => createCsvImportHandlers(endpoint, endpointOptions),
    [endpoint, endpointOptions],
  );
  const [session, setSession] = useState<CustdCsvImportSession | null>(initialSession);
  const [step, setStep] = useState<WizardStep>(() => initialStepForSession(initialSession));
  const [mappingDraft, setMappingDraft] = useState<Record<string, string>>(initialSession?.mapping ?? {});
  const [rowEdits, setRowEdits] = useState<Record<number, Record<string, string>>>({});
  const [errorsOnly, setErrorsOnly] = useState<boolean>(false);
  const [commitResult, setCommitResult] = useState<CustdCsvCommitResult | null>(null);
  const [undoResult, setUndoResult] = useState<CustdCsvUndoResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const fileInputId = useId();
  const errorsOnlyId = useId();

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy("upload");
    setError(null);
    setStatus(null);
    setCommitResult(null);
    setUndoResult(null);
    setRowEdits({});
    try {
      const next = await (onUpload ?? defaultHandlers.uploadCsv)(file);
      setSession(next);
      setMappingDraft(next.mapping);
      setStep("map");
      setStatus(`Uploaded ${next.filename} (${next.totalRows} rows).`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to upload CSV file."));
    } finally {
      setBusy(null);
    }
  }

  async function handleApplyMapping() {
    if (!session) return;
    setBusy("mapping");
    setError(null);
    setStatus(null);
    try {
      const updated = await (onUpdateMapping ?? defaultHandlers.updateMapping)(session.importId, mappingDraft);
      setSession(updated);
      setMappingDraft(updated.mapping);
      setRowEdits({});
      setStep("review");
      setStatus(`Mapped columns: ${updated.validRows} valid, ${updated.errorRows} with errors.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to apply column mapping."));
    } finally {
      setBusy(null);
    }
  }

  function updateCellValue(row: CustdCsvImportRow, sourceColumn: string, value: string) {
    setRowEdits((prev) => ({
      ...prev,
      [row.rowNumber]: {
        ...row.raw,
        ...prev[row.rowNumber],
        [sourceColumn]: value,
      },
    }));
  }

  async function handleSaveRowFixes() {
    if (!session) return;
    const patches: CustdCsvRowPatch[] = Object.entries(rowEdits).map(([rowNumber, values]) => ({
      rowNumber: Number(rowNumber),
      values,
    }));
    if (patches.length === 0) return;
    setBusy("patch");
    setError(null);
    setStatus(null);
    try {
      const updated = await (onPatchRows ?? defaultHandlers.patchRows)(session.importId, patches);
      setSession(updated);
      setRowEdits({});
      setStatus(`Saved row edits: ${updated.validRows} valid, ${updated.errorRows} remaining errors.`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to save row fixes."));
    } finally {
      setBusy(null);
    }
  }

  async function handleCommit() {
    if (!session) return;
    setBusy("commit");
    setError(null);
    setStatus(null);
    try {
      const result = await (onCommit ?? defaultHandlers.commitImport)(session.importId);
      setCommitResult(result);
      setSession((prev) => (prev ? { ...prev, status: "committed", committedAt: result.committedAt } : prev));
      setStep("complete");
      setStatus(`Imported ${result.committedRows} rows (${result.skippedRows} skipped).`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to commit import."));
    } finally {
      setBusy(null);
    }
  }

  async function handleUndo() {
    if (!session) return;
    setBusy("undo");
    setError(null);
    setStatus(null);
    try {
      const result = await (onUndo ?? defaultHandlers.undoImport)(session.importId);
      setUndoResult(result);
      setSession((prev) => (prev ? { ...prev, status: "undone", undoneAt: result.undoneAt } : prev));
      setStatus(`Undid import (${result.undoneRows} rows reverted).`);
    } catch (err) {
      setError(formatComponentError(err, "Unable to undo import."));
    } finally {
      setBusy(null);
    }
  }

  function handleReset() {
    setSession(null);
    setMappingDraft({});
    setRowEdits({});
    setCommitResult(null);
    setUndoResult(null);
    setError(null);
    setStatus(null);
    setStep("upload");
  }

  const visibleRows = useMemo(() => {
    if (!session) return [];
    return errorsOnly ? session.rows.filter((row) => !row.valid) : session.rows;
  }, [session, errorsOnly]);

  const hasPendingEdits = Object.keys(rowEdits).length > 0;

  return (
    <section
      className={className}
      data-custd-panel=""
      data-custd-csv-importer=""
      aria-busy={busy !== null || undefined}
    >
      <header data-custd-header="">
        <h2>{title}</h2>
      </header>

      <ol data-custd-steps="" aria-label="Import steps">
        {WIZARD_STEPS.map((item) => (
          <li
            key={item.id}
            data-custd-step=""
            data-active={step === item.id ? "true" : undefined}
            aria-current={step === item.id ? "step" : undefined}
          >
            {item.label}
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" data-custd-alert="error">
          {error}
        </p>
      )}
      {status && (
        <p role="status" data-custd-alert="status">
          {status}
        </p>
      )}

      {step === "upload" && (
        <div data-custd-stack="">
          <div data-custd-field="">
            <label htmlFor={fileInputId}>Choose CSV file</label>
            <input
              id={fileInputId}
              type="file"
              accept=".csv,text/csv"
              disabled={busy !== null}
              onChange={(event) => void handleFileChange(event)}
            />
          </div>
        </div>
      )}

      {step === "map" && session && (
        <div data-custd-stack="">
          <p data-custd-muted="">
            File: <strong>{session.filename}</strong> ({session.totalRows} rows)
          </p>
          <div data-custd-stack="">
            {session.schema.map((field) => {
              const selectId = `custd-csv-map-${field.name}`;
              return (
                <div key={field.name} data-custd-field="">
                  <label htmlFor={selectId}>
                    {field.label ?? field.name}
                    {field.required ? " (required)" : ""}
                  </label>
                  <select
                    id={selectId}
                    value={mappingDraft[field.name] ?? ""}
                    onChange={(event) =>
                      setMappingDraft((prev) => ({
                        ...prev,
                        [field.name]: event.target.value,
                      }))
                    }
                  >
                    <option value="">Not mapped</option>
                    {session.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
          <div data-custd-item-actions="">
            <button
              type="button"
              data-custd-button="primary"
              disabled={busy !== null}
              onClick={() => void handleApplyMapping()}
            >
              {busy === "mapping" ? "Validating…" : "Apply mapping"}
            </button>
            <button type="button" data-custd-button="ghost" disabled={busy !== null} onClick={handleReset}>
              Start over
            </button>
          </div>
        </div>
      )}

      {step === "review" && session && (
        <div data-custd-stack="">
          <div data-custd-metrics-row="">
            <span data-custd-badge="">Total: {session.totalRows}</span>
            <span data-custd-badge="success">Valid: {session.validRows}</span>
            <span data-custd-badge={session.errorRows > 0 ? "danger" : "muted"}>Errors: {session.errorRows}</span>
            <label htmlFor={errorsOnlyId} data-custd-checkbox="inline">
              <input
                id={errorsOnlyId}
                type="checkbox"
                checked={errorsOnly}
                onChange={(event) => setErrorsOnly(event.target.checked)}
              />
              <span>Show errors only</span>
            </label>
          </div>

          <div data-custd-table-wrap="">
            <table data-custd-table="">
              <thead>
                <tr>
                  <th scope="col">Row</th>
                  {session.schema.map((field) => (
                    <th key={field.name} scope="col">
                      {field.label ?? field.name}
                    </th>
                  ))}
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const errorsByField = new Map((row.errors ?? []).map((err) => [err.field, err]));
                  return (
                    <tr key={row.rowNumber} data-row-valid={row.valid ? "true" : "false"}>
                      <td>{row.rowNumber}</td>
                      {session.schema.map((field) => {
                        const sourceCol = session.mapping[field.name] || field.name;
                        const cellValue = rowEdits[row.rowNumber]?.[sourceCol] ?? row.raw[sourceCol] ?? "";
                        const cellError = errorsByField.get(field.name);
                        const errId = `csv-err-${row.rowNumber}-${field.name}`;
                        return (
                          <td key={field.name}>
                            {row.valid ? (
                              <span>{cellValue}</span>
                            ) : (
                              <div data-custd-cell-edit="">
                                <input
                                  type="text"
                                  aria-label={`Row ${row.rowNumber} ${field.label ?? field.name}`}
                                  aria-invalid={cellError ? true : undefined}
                                  aria-describedby={cellError ? errId : undefined}
                                  value={cellValue}
                                  onChange={(event) => updateCellValue(row, sourceCol, event.target.value)}
                                />
                                {cellError && (
                                  <small id={errId} data-custd-field-error="">
                                    {cellError.message}
                                  </small>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <span data-custd-badge={row.valid ? "success" : "danger"}>
                          {row.valid ? "Valid" : "Needs fix"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div data-custd-item-actions="">
            <button
              type="button"
              data-custd-button="secondary"
              disabled={!hasPendingEdits || busy !== null}
              onClick={() => void handleSaveRowFixes()}
            >
              {busy === "patch" ? "Saving…" : "Save row fixes"}
            </button>
            <button
              type="button"
              data-custd-button="primary"
              disabled={session.validRows === 0 || busy !== null}
              onClick={() => void handleCommit()}
            >
              {busy === "commit" ? "Importing…" : `Commit import (${session.validRows} valid)`}
            </button>
            <button type="button" data-custd-button="ghost" disabled={busy !== null} onClick={() => setStep("map")}>
              Edit mapping
            </button>
          </div>
        </div>
      )}

      {step === "complete" && session && (
        <div data-custd-stack="">
          {undoResult ? (
            <p data-custd-alert="status">Import undone — {undoResult.undoneRows} rows reverted.</p>
          ) : (
            <p data-custd-alert="status">
              Committed {commitResult?.committedRows ?? session.validRows} rows
              {commitResult && commitResult.skippedRows > 0 ? ` (${commitResult.skippedRows} skipped)` : ""}.
            </p>
          )}
          <div data-custd-item-actions="">
            {!undoResult && session.status !== "undone" && (
              <button
                type="button"
                data-custd-button="danger"
                disabled={busy !== null}
                onClick={() => void handleUndo()}
              >
                {busy === "undo" ? "Undoing…" : "Undo import"}
              </button>
            )}
            <button type="button" data-custd-button="secondary" disabled={busy !== null} onClick={handleReset}>
              Start another import
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
