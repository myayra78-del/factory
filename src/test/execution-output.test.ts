import { beforeEach, describe, expect, it, vi } from "vitest";
const { stream } = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ streamResponse: stream }));
import { writeTaskResult } from "@/lib/boss/execution.server";

async function* events(items: object[]) {
  for (const item of items) yield item;
}
const run = {
  agent_name: "Orbit",
  agent_role: "Planning",
  title: "Weekly plan",
  instructions: "Write three steps.",
};
describe("written execution result handling", () => {
  beforeEach(() => {
    stream.mockReset();
  });
  it("returns only completed text and supplies no external tools", async () => {
    stream.mockResolvedValue(
      events([
        { type: "response.output_text.delta", delta: "Three steps." },
        { type: "response.completed" },
      ]),
    );
    expect(await writeTaskResult(run)).toBe("Three steps.");
    expect(stream.mock.calls[0]?.[0]).not.toHaveProperty("tools");
    expect(stream.mock.calls[0]?.[0].input).toContain(run.instructions);
  });
  it("does not save interrupted partial text as success", async () => {
    stream.mockResolvedValue(events([{ type: "response.output_text.delta", delta: "Partial" }]));
    await expect(writeTaskResult(run)).rejects.toThrow("completed deliverable");
  });
  it("rejects provider refusals even with a completion event", async () => {
    stream.mockResolvedValue(
      events([
        { type: "response.refusal.delta", delta: "Refused" },
        { type: "response.completed" },
      ]),
    );
    await expect(writeTaskResult(run)).rejects.toThrow("completed deliverable");
  });
  it("does not retry a failed Gateway call", async () => {
    stream.mockRejectedValue(new Error("Credit failure"));
    await expect(writeTaskResult(run)).rejects.toThrow("Credit failure");
    expect(stream).toHaveBeenCalledTimes(1);
  });
});
