import { describe, expect, it } from "vitest";
import { canConfirmSummary, canSummarize, summaryDecisionInput } from "@/lib/boss/execution";

describe("task summary human confirmation", () => {
  it("only summarizes nonempty completed or reviewed results", () => {
    expect(canSummarize("completed", "Result", "none")).toBe(true);
    expect(canSummarize("reviewed", "Result", "none")).toBe(true);
    for (const status of ["pending", "approved", "rejected", "running", "failed"])
      expect(canSummarize(status, "Result", "none")).toBe(false);
    expect(canSummarize("completed", "  ", "none")).toBe(false);
  });
  it("does not regenerate existing or in-progress drafts and decisions", () => {
    for (const status of ["generating", "draft", "confirmed", "rejected"])
      expect(canSummarize("completed", "Result", status)).toBe(false);
    expect(canSummarize("completed", "Result", "failed")).toBe(true);
  });
  it("requires human confirmation rather than treating generated text as accepted", () => {
    const input = {
      id: "00000000-0000-4000-8000-000000000001",
      decision: "confirmed",
      expectedSummary: "A summary",
      humanConfirmed: false,
    };
    expect(summaryDecisionInput.safeParse(input).success).toBe(false);
    expect(summaryDecisionInput.safeParse({ ...input, humanConfirmed: true }).success).toBe(true);
    expect(summaryDecisionInput.safeParse({ ...input, decision: "rejected" }).success).toBe(true);
  });
  it("allows decisions only on a nonempty draft", () => {
    expect(canConfirmSummary("draft", "Summary")).toBe(true);
    expect(canConfirmSummary("draft", "  ")).toBe(false);
    for (const status of ["none", "generating", "confirmed", "rejected", "failed"])
      expect(canConfirmSummary(status, "Summary")).toBe(false);
  });
});
