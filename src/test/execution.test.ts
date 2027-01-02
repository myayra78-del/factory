import { describe, expect, it } from "vitest";
import { canDecide, canExecute, runInput } from "@/lib/boss/execution";

describe("agent task execution approvals", () => {
  const now = Date.parse("2027-01-02T00:00:00Z");
  const approvedAt = "2027-01-01T23:00:00Z";
  it("requires approval before executing written work", () => {
    for (const status of ["pending", "rejected", "running", "completed", "failed", "reviewed"])
      expect(canExecute(status, approvedAt, now)).toBe(false);
    expect(canExecute("approved", approvedAt, now)).toBe(true);
  });
  it("does not execute expired or missing approvals", () => {
    expect(canExecute("approved", "2026-12-31T23:00:00Z", now)).toBe(false);
    expect(canExecute("approved", null, now)).toBe(false);
  });
  it("only pending requests may be decided and completed results reviewed", () => {
    expect(canDecide("pending", "approved")).toBe(true);
    expect(canDecide("rejected", "approved")).toBe(false);
    expect(canDecide("running", "reviewed")).toBe(false);
    expect(canDecide("completed", "reviewed")).toBe(true);
  });
  it("rejects blank instructions and prevents client-selected execution status", () => {
    const input = {
      taskId: "t",
      title: "Plan",
      agentName: "Orbit",
      agentRole: "Planning",
      instructions: "  ",
    };
    expect(runInput.safeParse(input).success).toBe(false);
    expect(
      runInput.parse({ ...input, instructions: "Write a plan", status: "approved" }),
    ).not.toHaveProperty("status");
  });
});
