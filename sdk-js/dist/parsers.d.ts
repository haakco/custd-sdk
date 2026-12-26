import { type ApiRequester, type RequestOptions } from "./request.js";
/** Framing. */
export type ParserPreviewFraming = {
    maxLines?: number;
    maxRecordBytes?: number;
    type?: ParserFramingType;
};
/** Framing type. */
export type ParserFramingType = "none" | "docker-json" | "k8s-cri" | "php-multiline";
/** Parser preview definition. */
export type ParserPreviewDefinition = {
    parserType: ParserType;
    code?: string;
    fieldMapping?: Record<string, string>;
    /** Omitted means no framing. */
    framing?: ParserPreviewFraming;
    name?: string;
    /** Required for a regex parser. */
    pattern?: string | null;
    timestampFormat?: string;
};
/** Parser preview definition parser type. */
export type ParserType = "regex" | "json" | "xml" | "csv" | "syslog";
/** Parser preview request. */
export type ParserPreviewRequest = {
    parser: ParserPreviewDefinition;
    /** Omitted means the default limit. */
    maxLines?: number;
    /** Log text of at most 256 KiB. */
    sample?: string;
};
/** Preview result. */
export type ParserPreviewResponse = {
    results: ParserPreviewRow[];
    parsed: number;
    failed: number;
};
/** Preview row. */
export type ParserPreviewRow = {
    line: number;
    ok: boolean;
    /** Context the parser read from the line. */
    context?: Record<string, unknown>;
    error?: string;
    eventTypeSlug?: string;
    framing?: ParserFramingOutcome;
    /** Payload the parser read from the line. */
    payload?: Record<string, unknown>;
    timestamp?: string;
};
/** Preview row framing. */
export type ParserFramingOutcome = "complete" | "malformed" | "incomplete" | "oversize";
/** Delete response. */
export type ParserDeleteResponse = {
    deleted: boolean;
};
/** Generated field config. */
export type ParserGeneratedFieldConfig = {
    fields: string[];
    namespace: string;
};
/** Parser framing. */
export type ParserFraming = {
    type: ParserFramingType;
    maxRecordBytes: number;
    maxLines: number;
};
/** Parser framing request. */
export type ParserFramingRequest = {
    /** Omitted means the default bound. */
    maxLines?: number;
    /** Omitted means the default bound. */
    maxRecordBytes?: number;
    /** Omitted means none. */
    type?: ParserFramingType;
};
/** Parser preset list response. */
export type ParserPresetListResponse = {
    presets: ParserPreset[];
};
/** Parser preset response. */
export type ParserPreset = {
    code: string;
    name: string;
    family: string;
    description: string;
    parserType: ParserType;
    pattern: string;
    timestampFormat: string;
    fieldMapping: Record<string, string>;
    sample: string;
    variants: string[];
};
/** Parser request. */
export type ParserSaveRequest = {
    code: string;
    name: string;
    parserType: ParserType;
    fieldMapping: Record<string, string>;
    /** Omitted means enabled. */
    enabled?: boolean | null;
    /** Transport wrapper to remove first; omitted means none. */
    framing?: ParserFramingRequest;
    /** Required when parserType is regex. */
    pattern?: string | null;
    timestampFormat?: string;
};
/** Parser response. */
export type ParserDefinition = {
    uuid: string;
    code: string;
    name: string;
    parserType: ParserType;
    pattern: string | null;
    timestampFormat: string;
    fieldMapping: Record<string, string>;
    generatedFields: Record<string, ParserGeneratedFieldConfig> | null;
    enabled: boolean;
    revision: number;
    framing: ParserFraming;
};
/** What `list` returns. */
export type ParserListResponse = {
    parsers: ParserDefinition[];
};
/** Parser definitions and previews. */
export declare class ParserClient {
    private readonly request;
    constructor(request: ApiRequester);
    /** Try a parser on sample log text. */
    preview(body: ParserPreviewRequest, options?: RequestOptions): Promise<ParserPreviewResponse>;
    /** Create a log parser. */
    create(body: ParserSaveRequest, options?: RequestOptions): Promise<ParserDefinition>;
    /** List log parsers. */
    list(options?: RequestOptions): Promise<ParserListResponse>;
    /** List built-in parser presets. */
    listPresets(options?: RequestOptions): Promise<ParserPresetListResponse>;
    /**
     * Replace a log parser.
     * @param uuid Parser UUID.
     */
    update(uuid: string, body: ParserSaveRequest, options?: RequestOptions): Promise<ParserDefinition>;
    /**
     * Delete a log parser.
     * @param uuid Parser UUID.
     */
    delete(uuid: string, options?: RequestOptions): Promise<ParserDeleteResponse>;
}
