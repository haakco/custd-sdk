import type { ParserPreviewRequest, ParserSaveRequest } from "./parsers.js";
/** Parser framing bounds. A caller may request a lower cap; these are hard limits. */
export declare const DEFAULT_PARSER_FRAMING_MAX_RECORD_BYTES: number;
export declare const DEFAULT_PARSER_FRAMING_MAX_LINES = 32;
export declare const MAX_PARSER_FRAMING_RECORD_BYTES: number;
export declare const MAX_PARSER_FRAMING_LINES = 256;
export declare function parserSaveBody(sent: ParserSaveRequest): ParserSaveRequest;
/** A preview takes the definition a save takes, without `enabled`. */
export declare function parserPreviewBody({ parser, sample, maxLines }: ParserPreviewRequest): ParserPreviewRequest;
