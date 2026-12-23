import type {
  TimePlan,
  TimePlanAllocationBasis,
  TimePlanAnnotationField,
  TimePlanAnnotationType,
  TimePlanDefinition,
  TimePlanListResponse,
  TimePlanThresholdCue,
  TimePlanThresholdCueSeverity,
} from "./admin-timeplans.js";

const timePlanAnnotationTypes: readonly TimePlanAnnotationType[] = ["note", "marker", "decision", "action"];
const timePlanAnnotationFields: readonly TimePlanAnnotationField[] = [
  "text",
  "markerLabel",
  "decisionStatus",
  "assigneeRef",
  "dueDate",
  "actionStatus",
];
const timePlanAllocationBases: readonly TimePlanAllocationBasis[] = [
  "absolute",
  "horizon_fraction",
  "remainder_weight",
];
const timePlanThresholdSeverities: readonly TimePlanThresholdCueSeverity[] = ["info", "warning", "critical"];
const maxTimePlanThresholdCues = 16;

/** Fills in what a stored plan leaves out when it has the default. */
export function withPlanDefaults(plan: TimePlan): TimePlan {
  return {
    ...plan,
    description: plan.description ?? "",
    definition: {
      ...plan.definition,
      redistributionMode: plan.definition.redistributionMode || "proportional_current",
      autoAdvance: plan.definition.autoAdvance ?? false,
    },
  };
}

export function withPlanListDefaults(answer: TimePlanListResponse): TimePlanListResponse {
  return { ...answer, plans: answer.plans.map(withPlanDefaults) };
}

/** Checks the definition of a draft or a revision. */
export function validateTimePlanRequest<T extends { definition: TimePlanDefinition }>(sent: T): T {
  validateTimePlanDefinition(sent.definition);
  return sent;
}

export function validateTimePlanDefinition(definition: TimePlanDefinition): TimePlanDefinition {
  if (!Number.isSafeInteger(definition.horizonMs) || definition.horizonMs <= 0) {
    throw new Error("custd: time-plan horizonMs must be a positive integer");
  }
  if (definition.annotationSchema) {
    validateTimePlanEnumList(definition.annotationSchema.allowedTypes, timePlanAnnotationTypes, "allowedTypes", 4);
    validateTimePlanEnumList(definition.annotationSchema.fields, timePlanAnnotationFields, "fields", 6);
  }
  const thresholdCues = definition.thresholdCues ?? [];
  if (thresholdCues.length > maxTimePlanThresholdCues) {
    throw new Error("custd: time-plan thresholdCues cannot contain more than 16 values");
  }
  const seenTriggers = new Set<string>();
  for (const cue of thresholdCues) {
    validateTimePlanThresholdCue(cue);
    const trigger = cue.remainingMs !== undefined ? `ms:${cue.remainingMs}` : `bps:${cue.remainingFractionBps}`;
    if (seenTriggers.has(trigger)) {
      throw new Error("custd: time-plan thresholdCues must not contain duplicate triggers");
    }
    seenTriggers.add(trigger);
  }
  for (const block of definition.blocks) {
    if (!timePlanAllocationBases.includes(block.basis)) {
      throw new Error("custd: time-plan block basis is invalid");
    }
  }
  return definition;
}

function validateTimePlanThresholdCue(cue: TimePlanThresholdCue): void {
  const hasRemainingMs = cue.remainingMs !== undefined && cue.remainingMs !== null;
  const hasRemainingFractionBps = cue.remainingFractionBps !== undefined && cue.remainingFractionBps !== null;
  if (hasRemainingMs === hasRemainingFractionBps) {
    throw new Error("custd: time-plan threshold cue must have one remaining threshold");
  }
  if (!timePlanThresholdSeverities.includes(cue.severity)) {
    throw new Error("custd: time-plan threshold cue severity is invalid");
  }
  if (hasRemainingMs) {
    const remainingMs = cue.remainingMs;
    if (
      remainingMs === undefined ||
      remainingMs === null ||
      !Number.isSafeInteger(remainingMs) ||
      remainingMs < 0 ||
      remainingMs > 2_419_200_000
    ) {
      throw new Error("custd: time-plan remainingMs is out of range");
    }
  }
  if (hasRemainingFractionBps) {
    const remainingFractionBps = cue.remainingFractionBps;
    if (
      remainingFractionBps === undefined ||
      remainingFractionBps === null ||
      !Number.isSafeInteger(remainingFractionBps) ||
      remainingFractionBps < 0 ||
      remainingFractionBps > 10_000
    ) {
      throw new Error("custd: time-plan remainingFractionBps is out of range");
    }
  }
}

function validateTimePlanEnumList<T extends string>(
  values: T[] | undefined,
  allowed: readonly T[],
  field: string,
  maxItems: number,
): void {
  if (!values) return;
  if (values.length > maxItems || new Set(values).size !== values.length) {
    throw new Error(`custd: time-plan ${field} contains too many or duplicate values`);
  }
  if (values.some((value) => !allowed.includes(value))) {
    throw new Error(`custd: time-plan ${field} contains an unsupported value`);
  }
}
