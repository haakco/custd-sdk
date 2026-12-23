import type {
  ParserPreviewDefinition,
  ParserPreviewFraming,
  ParserPreviewRequest,
  ParserSaveRequest,
} from "./parsers.js";

// ParserClient owns the tenant parser routes served by the schema registry:
// the built-in preset catalog, tenant-owned parser CRUD, and the bounded
// dry-run preview. Every method returns a named DTO, never a bare array.
//
// The routes are authenticated by the caller's tenant credential, so no tenant
// slug is ever supplied. Create/update/delete require the tenant
// schema-management authority; list/presets/preview require authentication.

/** Parser framing bounds. A caller may request a lower cap; these are hard limits. */
export const DEFAULT_PARSER_FRAMING_MAX_RECORD_BYTES = 64 << 10;
export const DEFAULT_PARSER_FRAMING_MAX_LINES = 32;
export const MAX_PARSER_FRAMING_RECORD_BYTES = 1 << 20;
export const MAX_PARSER_FRAMING_LINES = 256;

/** The visible per-record result of one framing pass. */
export type ParserFramingOutcome = "complete" | "malformed" | "incomplete" | "oversize";

const parserFramingTypes: readonly string[] = ["none", "docker-json", "k8s-cri", "php-multiline"];

// These bodies name the documented fields one by one, so an extra caller property never reaches the server, which refuses
// unknown ones.

export function parserSaveBody(sent: ParserSaveRequest): ParserSaveRequest {
  return { ...definition(sent), enabled: sent.enabled, framing: sent.framing && framing(sent.framing) };
}

/** A preview takes the definition a save takes, without `enabled`. */
export function parserPreviewBody({ parser, sample, maxLines }: ParserPreviewRequest): ParserPreviewRequest {
  return { parser: { ...definition(parser), framing: parser.framing && framing(parser.framing) }, sample, maxLines };
}

function definition<T extends ParserPreviewDefinition | ParserSaveRequest>(parser: T) {
  const { code, name, parserType, pattern, timestampFormat, fieldMapping } = parser;
  return { code, name, parserType, pattern, timestampFormat, fieldMapping } as Omit<T, "enabled" | "framing">;
}

function framing<T extends ParserPreviewFraming>({ type, maxRecordBytes, maxLines }: T): T {
  if (type !== undefined && !parserFramingTypes.includes(type)) {
    throw new RangeError(`custd: parser framing type must be one of ${parserFramingTypes.join(", ")}`);
  }
  if (maxRecordBytes !== undefined && (maxRecordBytes < 0 || maxRecordBytes > MAX_PARSER_FRAMING_RECORD_BYTES)) {
    throw new RangeError(`custd: parser framing maxRecordBytes must be 0..${MAX_PARSER_FRAMING_RECORD_BYTES}`);
  }
  if (maxLines !== undefined && (maxLines < 0 || maxLines > MAX_PARSER_FRAMING_LINES)) {
    throw new RangeError(`custd: parser framing maxLines must be 0..${MAX_PARSER_FRAMING_LINES}`);
  }
  return { type, maxRecordBytes, maxLines } as T;
}
