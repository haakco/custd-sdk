import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useMemo, useState } from "react";
import { fetchAppJson, formatComponentError } from "./app-endpoint.js";
export function createCsvImportHandlers(baseEndpoint = "/api/custd/csv-imports", options) {
    const base = baseEndpoint.replace(/\/$/, "");
    return {
        uploadCsv: async (file) => {
            const csvText = await file.text();
            return fetchAppJson(base, { method: "POST", body: JSON.stringify({ filename: file.name, csvContent: csvText }) }, options);
        },
        updateMapping: (importId, mapping) => fetchAppJson(`${base}/${encodeURIComponent(importId)}/mapping`, { method: "PUT", body: JSON.stringify({ mapping }) }, options),
        patchRows: (importId, patches) => fetchAppJson(`${base}/${encodeURIComponent(importId)}/rows`, { method: "PATCH", body: JSON.stringify({ rows: patches }) }, options),
        commitImport: (importId) => 
        // The commit button names only the valid rows, so rows with errors are skipped.
        fetchAppJson(`${base}/${encodeURIComponent(importId)}/commit`, { method: "POST", body: JSON.stringify({ skipInvalid: true }) }, options),
        undoImport: (importId) => fetchAppJson(`${base}/${encodeURIComponent(importId)}/undo`, { method: "POST" }, options),
    };
}
const WIZARD_STEPS = [
    { id: "upload", label: "1. Upload CSV" },
    { id: "map", label: "2. Map columns" },
    { id: "review", label: "3. Preview & fix" },
    { id: "complete", label: "4. Commit" },
];
function initialStepForSession(session) {
    if (!session)
        return "upload";
    if (session.status === "committed" || session.status === "undone")
        return "complete";
    if (session.status === "mapped" || session.status === "validated")
        return "review";
    return "map";
}
export function CustdCsvImporter({ initialSession = null, endpoint = "/api/custd/csv-imports", endpointOptions, onUpload, onUpdateMapping, onPatchRows, onCommit, onUndo, title = "Import CSV", className, }) {
    const defaultHandlers = useMemo(() => createCsvImportHandlers(endpoint, endpointOptions), [endpoint, endpointOptions]);
    const [session, setSession] = useState(initialSession);
    const [step, setStep] = useState(() => initialStepForSession(initialSession));
    const [mappingDraft, setMappingDraft] = useState(initialSession?.mapping ?? {});
    const [rowEdits, setRowEdits] = useState({});
    const [errorsOnly, setErrorsOnly] = useState(false);
    const [commitResult, setCommitResult] = useState(null);
    const [undoResult, setUndoResult] = useState(null);
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(null);
    const [status, setStatus] = useState(null);
    const fileInputId = useId();
    const errorsOnlyId = useId();
    async function handleFileChange(event) {
        const file = event.target.files?.[0];
        if (!file)
            return;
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
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to upload CSV file."));
        }
        finally {
            setBusy(null);
        }
    }
    async function handleApplyMapping() {
        if (!session)
            return;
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
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to apply column mapping."));
        }
        finally {
            setBusy(null);
        }
    }
    function updateCellValue(row, sourceColumn, value) {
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
        if (!session)
            return;
        const patches = Object.entries(rowEdits).map(([rowNumber, values]) => ({
            rowNumber: Number(rowNumber),
            values,
        }));
        if (patches.length === 0)
            return;
        setBusy("patch");
        setError(null);
        setStatus(null);
        try {
            const updated = await (onPatchRows ?? defaultHandlers.patchRows)(session.importId, patches);
            setSession(updated);
            setRowEdits({});
            setStatus(`Saved row edits: ${updated.validRows} valid, ${updated.errorRows} remaining errors.`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to save row fixes."));
        }
        finally {
            setBusy(null);
        }
    }
    async function handleCommit() {
        if (!session)
            return;
        setBusy("commit");
        setError(null);
        setStatus(null);
        try {
            const result = await (onCommit ?? defaultHandlers.commitImport)(session.importId);
            setCommitResult(result);
            setSession((prev) => (prev ? { ...prev, status: "committed", committedAt: result.committedAt } : prev));
            setStep("complete");
            setStatus(`Imported ${result.committedRows} rows (${result.skippedRows} skipped).`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to commit import."));
        }
        finally {
            setBusy(null);
        }
    }
    async function handleUndo() {
        if (!session)
            return;
        setBusy("undo");
        setError(null);
        setStatus(null);
        try {
            const result = await (onUndo ?? defaultHandlers.undoImport)(session.importId);
            setUndoResult(result);
            setSession((prev) => (prev ? { ...prev, status: "undone", undoneAt: result.undoneAt } : prev));
            setStatus(`Undid import (${result.undoneRows} rows reverted).`);
        }
        catch (err) {
            setError(formatComponentError(err, "Unable to undo import."));
        }
        finally {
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
        if (!session)
            return [];
        return errorsOnly ? session.rows.filter((row) => !row.valid) : session.rows;
    }, [session, errorsOnly]);
    const hasPendingEdits = Object.keys(rowEdits).length > 0;
    return (_jsxs("section", { className: className, "data-custd-panel": "", "data-custd-csv-importer": "", "aria-busy": busy !== null || undefined, children: [_jsx("header", { "data-custd-header": "", children: _jsx("h2", { children: title }) }), _jsx("ol", { "data-custd-steps": "", "aria-label": "Import steps", children: WIZARD_STEPS.map((item) => (_jsx("li", { "data-custd-step": "", "data-active": step === item.id ? "true" : undefined, "aria-current": step === item.id ? "step" : undefined, children: item.label }, item.id))) }), error && (_jsx("p", { role: "alert", "data-custd-alert": "error", children: error })), status && (_jsx("p", { role: "status", "data-custd-alert": "status", children: status })), step === "upload" && (_jsx("div", { "data-custd-stack": "", children: _jsxs("div", { "data-custd-field": "", children: [_jsx("label", { htmlFor: fileInputId, children: "Choose CSV file" }), _jsx("input", { id: fileInputId, type: "file", accept: ".csv,text/csv", disabled: busy !== null, onChange: (event) => void handleFileChange(event) })] }) })), step === "map" && session && (_jsxs("div", { "data-custd-stack": "", children: [_jsxs("p", { "data-custd-muted": "", children: ["File: ", _jsx("strong", { children: session.filename }), " (", session.totalRows, " rows)"] }), _jsx("div", { "data-custd-stack": "", children: session.schema.map((field) => {
                            const selectId = `custd-csv-map-${field.name}`;
                            return (_jsxs("div", { "data-custd-field": "", children: [_jsxs("label", { htmlFor: selectId, children: [field.label ?? field.name, field.required ? " (required)" : ""] }), _jsxs("select", { id: selectId, value: mappingDraft[field.name] ?? "", onChange: (event) => setMappingDraft((prev) => ({
                                            ...prev,
                                            [field.name]: event.target.value,
                                        })), children: [_jsx("option", { value: "", children: "Not mapped" }), session.headers.map((header) => (_jsx("option", { value: header, children: header }, header)))] })] }, field.name));
                        }) }), _jsxs("div", { "data-custd-item-actions": "", children: [_jsx("button", { type: "button", "data-custd-button": "primary", disabled: busy !== null, onClick: () => void handleApplyMapping(), children: busy === "mapping" ? "Validating…" : "Apply mapping" }), _jsx("button", { type: "button", "data-custd-button": "ghost", disabled: busy !== null, onClick: handleReset, children: "Start over" })] })] })), step === "review" && session && (_jsxs("div", { "data-custd-stack": "", children: [_jsxs("div", { "data-custd-metrics-row": "", children: [_jsxs("span", { "data-custd-badge": "", children: ["Total: ", session.totalRows] }), _jsxs("span", { "data-custd-badge": "success", children: ["Valid: ", session.validRows] }), _jsxs("span", { "data-custd-badge": session.errorRows > 0 ? "danger" : "muted", children: ["Errors: ", session.errorRows] }), _jsxs("label", { htmlFor: errorsOnlyId, "data-custd-checkbox": "inline", children: [_jsx("input", { id: errorsOnlyId, type: "checkbox", checked: errorsOnly, onChange: (event) => setErrorsOnly(event.target.checked) }), _jsx("span", { children: "Show errors only" })] })] }), _jsx("div", { "data-custd-table-wrap": "", children: _jsxs("table", { "data-custd-table": "", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Row" }), session.schema.map((field) => (_jsx("th", { scope: "col", children: field.label ?? field.name }, field.name))), _jsx("th", { scope: "col", children: "Status" })] }) }), _jsx("tbody", { children: visibleRows.map((row) => {
                                        const errorsByField = new Map((row.errors ?? []).map((err) => [err.field, err]));
                                        return (_jsxs("tr", { "data-row-valid": row.valid ? "true" : "false", children: [_jsx("td", { children: row.rowNumber }), session.schema.map((field) => {
                                                    const sourceCol = session.mapping[field.name] || field.name;
                                                    const cellValue = rowEdits[row.rowNumber]?.[sourceCol] ?? row.raw[sourceCol] ?? "";
                                                    const cellError = errorsByField.get(field.name);
                                                    const errId = `csv-err-${row.rowNumber}-${field.name}`;
                                                    return (_jsx("td", { children: row.valid ? (_jsx("span", { children: cellValue })) : (_jsxs("div", { "data-custd-cell-edit": "", children: [_jsx("input", { type: "text", "aria-label": `Row ${row.rowNumber} ${field.label ?? field.name}`, "aria-invalid": cellError ? true : undefined, "aria-describedby": cellError ? errId : undefined, value: cellValue, onChange: (event) => updateCellValue(row, sourceCol, event.target.value) }), cellError && (_jsx("small", { id: errId, "data-custd-field-error": "", children: cellError.message }))] })) }, field.name));
                                                }), _jsx("td", { children: _jsx("span", { "data-custd-badge": row.valid ? "success" : "danger", children: row.valid ? "Valid" : "Needs fix" }) })] }, row.rowNumber));
                                    }) })] }) }), _jsxs("div", { "data-custd-item-actions": "", children: [_jsx("button", { type: "button", "data-custd-button": "secondary", disabled: !hasPendingEdits || busy !== null, onClick: () => void handleSaveRowFixes(), children: busy === "patch" ? "Saving…" : "Save row fixes" }), _jsx("button", { type: "button", "data-custd-button": "primary", disabled: session.validRows === 0 || busy !== null, onClick: () => void handleCommit(), children: busy === "commit" ? "Importing…" : `Commit import (${session.validRows} valid)` }), _jsx("button", { type: "button", "data-custd-button": "ghost", disabled: busy !== null, onClick: () => setStep("map"), children: "Edit mapping" })] })] })), step === "complete" && session && (_jsxs("div", { "data-custd-stack": "", children: [undoResult ? (_jsxs("p", { "data-custd-alert": "status", children: ["Import undone \u2014 ", undoResult.undoneRows, " rows reverted."] })) : (_jsxs("p", { "data-custd-alert": "status", children: ["Committed ", commitResult?.committedRows ?? session.validRows, " rows", commitResult && commitResult.skippedRows > 0 ? ` (${commitResult.skippedRows} skipped)` : "", "."] })), _jsxs("div", { "data-custd-item-actions": "", children: [!undoResult && session.status !== "undone" && (_jsx("button", { type: "button", "data-custd-button": "danger", disabled: busy !== null, onClick: () => void handleUndo(), children: busy === "undo" ? "Undoing…" : "Undo import" })), _jsx("button", { type: "button", "data-custd-button": "secondary", disabled: busy !== null, onClick: handleReset, children: "Start another import" })] })] }))] }));
}
