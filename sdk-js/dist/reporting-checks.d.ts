import type { SubjectInsightRequest, SubjectInsightResponse } from "./reporting.js";
import type { RenderedWidgetData } from "./shared-types.js";
export declare function assertSubjectInsightRequest(sent: SubjectInsightRequest): SubjectInsightRequest;
export declare function assertSubjectInsightResponse(answer: SubjectInsightResponse): SubjectInsightResponse;
/** Refuses an answer that is not the documented one, or whose trust block carries raw or personal data. */
export declare function assertRenderedWidgetData(data: RenderedWidgetData): RenderedWidgetData;
