import { describe, expect, it } from "vitest";
import { modelRunSummaryCsv } from "./app-models";
import type { AppModelRun } from "./measurement-uncertainty-model-runs";

const run: AppModelRun = {
  runUuid: "r1",
  modelUuid: "m1",
  versionNumber: 2,
  trigger: "request",
  seed: 7,
  sampleCount: 5000,
  createdAt: "2026-11-18T10:00:00Z",
  quantities: [
    {
      name: "revenue",
      summary: {
        mean: 12.5,
        stdDev: 2,
        percentiles: { p5: 9, p25: 11, p50: 12.5, p75: 14, p95: 16 },
        histogram: { min: 8, max: 17, counts: [1, 2] },
      },
    },
    { name: "late", error: { code: "model_upstream_failed", detail: 'reads "=bad", which failed' } },
  ],
  boundInputs: [],
};

describe("modelRunSummaryCsv", () => {
  it("writes one row per quantity with units, failures and formula-safe text", () => {
    const csv = modelRunSummaryCsv(run, [{ name: "revenue", unit: "k$", kind: "formula", formula: "a" }]);
    expect(csv.split("\r\n")).toEqual([
      "quantity,unit,mean,std_dev,p5,p25,p50,p75,p95,error",
      "revenue,k$,12.5,2,9,11,12.5,14,16,",
      'late,,,,,,,,,"model_upstream_failed: reads ""=bad"", which failed"',
      "",
    ]);
    expect(
      modelRunSummaryCsv({ quantities: [{ name: "x", error: { code: "c", detail: "d" } }] }, [
        { name: "x", unit: "=cmd()", kind: "formula", formula: "1" },
      ]),
    ).toContain("x,'=cmd(),");
  });
});
