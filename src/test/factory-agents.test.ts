import { describe, expect, it } from "vitest";
import { factoryAgents, initialState, newTask, upgradeFactoryAgents } from "@/lib/boss/store";

describe("software pipeline specialist roster", () => {
  it("provides one specialist for each of the twelve stages", () => {
    const agents = factoryAgents();
    expect(agents).toHaveLength(12);
    expect(new Set(agents.map((a) => a.id)).size).toBe(12);
    expect(agents.map((a) => a.role)).toEqual([
      "01 · Idea & Requirements",
      "02 · Architecture & Planning",
      "03 · UI/UX Design",
      "04 · Source Code Intelligence",
      "05 · AI Coding & Development",
      "06 · Integration & Database",
      "07 · Testing & Security",
      "08 · Debugging & Self-Healing",
      "09 · Performance Optimization",
      "10 · Build & Packaging",
      "11 · Documentation",
      "12 · Final Software Handover",
    ]);
    expect(agents.every((a) => Object.keys(a.tools).length === 0)).toBe(true);
    expect(agents.some((a) => a.role === "Sales" || a.role === "Finance")).toBe(false);
  });

  it("upgrades legacy roles without changing task owners or granting access", () => {
    const s = initialState();
    s.agents = s.agents.filter((a) => !["patch", "flux", "quill", "relay"].includes(a.id));
    const nova = s.agents.find((a) => a.id === "nova")!;
    nova.role = "Sales";
    nova.on = false;
    nova.tools = { Terminal: false };
    nova.perms = { read: false };
    nova.skills = { Development: false, Communication: true, Sales: true };
    s.tasks = [newTask({ title: "Existing work", owner: "nova" })];
    const updated = upgradeFactoryAgents(s);
    expect(updated.agents).toHaveLength(12);
    expect(updated.agents.find((a) => a.id === "nova")).toMatchObject({
      role: "03 · UI/UX Design",
      on: false,
      tools: { Terminal: false },
      perms: { read: false },
      skills: { Development: false, Communication: true },
    });
    expect(updated.tasks).toBe(s.tasks);
    expect(updated.agents.find((a) => a.id === "nova")?.skills).not.toHaveProperty("Sales");
    expect(updated.tasks[0]?.owner).toBe("nova");
    expect(updated.approvals).toBe(s.approvals);
    expect(updated.events[0]?.module).toBe("agents");
  });

  it("preserves customized agents and does not duplicate stages on repeated upgrades", () => {
    const s = initialState();
    s.agents[0]!.role = "Custom architect";
    s.agents.push({ ...s.agents[0]!, id: "custom", name: "My specialist" });
    const updated = upgradeFactoryAgents(upgradeFactoryAgents(s));
    expect(updated.agents).toHaveLength(13);
    expect(updated.agents[0]?.role).toBe("Custom architect");
    expect(updated.agents.find((a) => a.id === "custom")?.name).toBe("My specialist");
  });
});
