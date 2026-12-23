import type { TimePlan, TimePlanDefinition, TimePlanListResponse } from "./admin-timeplans.js";
/** Fills in what a stored plan leaves out when it has the default. */
export declare function withPlanDefaults(plan: TimePlan): TimePlan;
export declare function withPlanListDefaults(answer: TimePlanListResponse): TimePlanListResponse;
/** Checks the definition of a draft or a revision. */
export declare function validateTimePlanRequest<T extends {
    definition: TimePlanDefinition;
}>(sent: T): T;
export declare function validateTimePlanDefinition(definition: TimePlanDefinition): TimePlanDefinition;
