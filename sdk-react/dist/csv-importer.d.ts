import { type AppEndpointOptions } from "./app-endpoint.js";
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
export declare function createCsvImportHandlers(baseEndpoint?: string, options?: AppEndpointOptions): CustdCsvImportHandlers;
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
export declare function CustdCsvImporter({ initialSession, endpoint, endpointOptions, onUpload, onUpdateMapping, onPatchRows, onCommit, onUndo, title, className, }: CustdCsvImporterProps): import("react").JSX.Element;
