import type { SiteAIUsagePeriod, SiteAIUsageRow } from "./shared-types.js";

export type SiteAIUsage = {
  period: SiteAIUsagePeriod;
  from: string;
  until: string;
  rows: SiteAIUsageRow[];
};
