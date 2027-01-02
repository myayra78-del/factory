import { beforeEach, describe, expect, it } from "vitest";

import { answer, parse } from "@/lib/boss/ayra";
import {
  assembleSource,
  bottlenecks,
  buildBlocker,
  byPriority,
  deciderOf,
  deployBlocker,
  effectBlocker,
  previousStable,
  releaseBlocker,
  startVersion,
} from "@/lib/boss/factory";
import { memoriesFor } from "@/lib/boss/memory";
import { newTask, useBoss } from "@/lib/boss/store";
import type { Approval, Product } from "@/lib/boss/types";

const s = () => useBoss.getState();
const paidInvoice = () =>
  s().quiet((d) => {
    d.invoices.push({
      id: "i1",
      number: "SV-1001",
      client: "Acme",
      item: "App",
      amount: 500,
      due: "2030-01-01",
      status: "paid",
    });
  });

beforeEach(() => s().reset());

describe("approval rules", () => {
  it("AYRA cannot refund until the Boss approves", () => {
    paidInvoice();
    answer("refund SV-1001");
    expect(s().invoices[0]?.status).toBe("paid");
    expect(s().transactions).toHaveLength(0);
    s().decide(s().approvals[0]?.id ?? "", "approved", "");
    expect(s().invoices[0]?.status).toBe("refunded");
    expect(s().transactions[0]?.amount).toBe(500);
  });

  it("a rejected payment is never recorded", () => {
    answer("pay 5000 to Anita");
    s().decide(s().approvals[0]?.id ?? "", "rejected", "Not now");
    expect(s().transactions).toHaveLength(0);
    expect(s().approvals[0]?.status).toBe("rejected");
  });
});

describe("power", () => {
  it("the kill switch stops every agent and recovery restores only those that were on", () => {
    s().quiet((d) => {
      const a = d.agents[0];
      if (a) a.on = false;
    });
    s().killSwitch();
    expect(s().agents.some((a) => a.on)).toBe(false);
    answer("ask Nova to call leads");
    expect(s().tasks).toHaveLength(0);
    s().recover();
    expect(s().agents.filter((a) => a.on)).toHaveLength(s().agents.length - 1);
  });
});

describe("tasks", () => {
  it("keeps explicit task commands with plan in the title out of the meeting calendar", () => {
    answer("Add task Prepare a weekly plan by Friday");
    answer("ask Orbit to plan the week by Friday");
    expect(s().tasks.map((t) => t.title)).toEqual(["Plan the week", "Prepare a weekly plan"]);
    expect(s().tasks[0]?.owner).toBe("orbit");
    expect(s().tasks[0]?.due).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s().meetings).toHaveLength(0);
  });

  it("opens the Factory Dashboard instead of the general overview", () => {
    expect(parse("open factory dashboard", s().agents)).toEqual({
      type: "open",
      view: "factory/dashboard",
    });
  });
  it("waits for the task before it and needs a check before done", () => {
    s().quiet((d) => {
      d.tasks.push(
        newTask({ id: "a", title: "First" }),
        newTask({ id: "b", title: "Second", after: "a" }),
      );
    });
    expect(s().moveTask("b", "doing")).toContain("First");
    expect(s().moveTask("a", "done")).not.toBeNull();
    s().moveTask("a", "review");
    expect(s().moveTask("a", "done")).toBeNull();
    expect(s().moveTask("b", "doing")).toBeNull();
  });

  it("agents pass work only when they are linked", () => {
    s().quiet((d) => void d.tasks.push(newTask({ id: "a", title: "Job", owner: "nova" })));
    expect(s().handOff("a", "forge")).not.toBeNull();
    s().quiet((d) => void d.links.push("forge|nova"));
    expect(s().handOff("a", "forge")).toBeNull();
    expect(s().tasks[0]?.owner).toBe("forge");
  });
});

describe("real data only", () => {
  it("starts empty, and removing examples leaves the Boss's own records", () => {
    expect(
      [s().approvals, s().transactions, s().tasks, s().meetings, s().events].flat(),
    ).toHaveLength(0);
    answer("add task Call the bank");
    s().setExamples(true);
    expect(s().tasks.length).toBeGreaterThan(1);
    s().setExamples(false);
    expect(s().tasks.map((t) => t.title)).toEqual(["Call the bank"]);
  });
});

describe("AYRA's commands", () => {
  const agents = [{ id: "nova", name: "Nova" }];
  const now = new Date(2026, 11, 23, 9, 0);
  it("reads who, what and when", () => {
    expect(parse("AYRA, ask Nova to call new leads by tomorrow", agents, now)).toEqual({
      type: "task",
      title: "Call new leads",
      agentId: "nova",
      due: "2026-12-24",
    });
    const m = parse("schedule a meeting with Kaveri tomorrow at 4pm", agents, now);
    expect(m).toMatchObject({
      type: "meeting",
      title: "Kaveri",
      at: new Date(2026, 11, 24, 16, 0).toISOString(),
    });
    expect(parse("turn off Nova", agents, now)).toEqual({
      type: "agentPower",
      agentId: "nova",
      on: false,
    });
    expect(parse("open finance", agents, now)).toEqual({
      type: "open",
      view: "approvals/financial/overview",
    });
    expect(parse("open manufacturing", agents, now)).toEqual({
      type: "open",
      view: "manufacturing",
    });
    expect(parse("invoice for Acme 25,000", agents, now)).toEqual({
      type: "invoice",
      client: "Acme",
      amount: 25000,
    });
    expect(parse("why is the sky blue today my friend", agents, now)).toEqual({ type: "unknown" });
  });
});

describe("BRAIN", () => {
  it("keeps an agent's memory to itself until the Boss shares it", () => {
    s().quiet((d) => {
      d.memories.push({
        id: "m1",
        scope: "nova",
        text: "Acme prefers calls",
        at: "2030-01-01",
        shared: [],
      });
    });
    expect(memoriesFor(s().memories, "nova")).toHaveLength(1);
    expect(memoriesFor(s().memories, "ledger")).toHaveLength(0);
    expect(answer("what do you remember about Acme").reply).not.toContain("prefers calls");
    s().quiet((d) => void d.memories[0]?.shared.push("ayra"));
    expect(answer("what do you remember about Acme").reply).toContain("prefers calls");
  });
});

describe("factory rules", () => {
  const product = () => {
    s().setExamples(true);
    return s().products.find((p) => p.id === "ex-pr1")?.id ?? "";
  };
  const edit = (id: string, fn: (p: Product) => void) =>
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === id);
      if (p) fn(p);
    });
  const get = (id: string) => s().products.find((p) => p.id === id) as Product;

  it("a dependency conflict stops the build", () => {
    const id = product();
    expect(buildBlocker(get(id))).toContain("tax-tables");
    edit(id, (p) => p.deps.forEach((d) => void (d.ok = true)));
    expect(buildBlocker(get(id))).toBeNull();
  });

  it("one failed quality gate stops the release", () => {
    const id = product();
    edit(id, (p) => {
      p.build = "pass";
      p.packaged = true;
      p.gates = { tests: "pass", security: "fail", quality: "pass", requirements: "pass" };
    });
    expect(releaseBlocker(get(id))).toContain("Security checks");
    edit(id, (p) => void (p.gates.security = "pass"));
    expect(releaseBlocker(get(id))).toBeNull();
  });

  it("production takes only an approved release, and only after the Boss approves", () => {
    s().setExamples(true);
    const id = "ex-pr2";
    expect(deployBlocker(get(id), "production")).toContain("approved release");
    const ask = s().approvals.find((a) => a.effect?.type === "release");
    s().decide(ask?.id ?? "", "approved", "");
    expect(get(id).release).toBe("approved");
    expect(deployBlocker(get(id), "production")).toBeNull();
    s().request({
      title: "Deploy",
      kind: "critical",
      detail: "",
      effect: { type: "deploy", productId: id, env: "production" },
    });
    expect(get(id).env.production).toBe("1.3.2");
    s().decide(s().approvals[0]?.id ?? "", "approved", "");
    expect(get(id).env.production).toBe("1.4.0");
    expect(previousStable(get(id))).toBe("1.3.2");
  });

  it("guarded access and memory deletion wait for approval", () => {
    s().quiet((d) => {
      d.memories.push({ id: "m9", scope: "forge", text: "x", at: "2030-01-01", shared: [] });
    });
    s().request({
      title: "Delete",
      kind: "critical",
      detail: "",
      effect: { type: "forget", memoryId: "m9" },
    });
    s().request({
      title: "Secrets",
      kind: "agent",
      detail: "",
      effect: { type: "grant", agentId: "forge", resource: "secrets" },
    });
    expect(s().memories).toHaveLength(1);
    expect(s().agents.find((a) => a.id === "forge")?.resources?.["secrets"]).toBeUndefined();
    s().decide(s().approvals[0]?.id ?? "", "approved", "");
    s().decide(s().approvals[1]?.id ?? "", "rejected", "");
    expect(s().agents.find((a) => a.id === "forge")?.resources?.["secrets"]).toBe(true);
    expect(s().memories).toHaveLength(1);
  });

  it("AYRA decides permission and development requests; the rest go to the Boss", () => {
    const a = (over: Partial<Approval>): Approval => ({
      id: "x",
      title: "",
      kind: "agent",
      from: "",
      detail: "",
      status: "pending",
      note: "",
      createdAt: "2030-01-01T00:00:00.000Z",
      ...over,
    });
    expect(deciderOf(a({}))).toBe("ayra");
    expect(deciderOf(a({ area: "development" }))).toBe("ayra");
    expect(deciderOf(a({ kind: "financial" }))).toBe("boss");
    expect(deciderOf(a({ area: "memory" }))).toBe("boss");
    expect(deciderOf(a({ area: "deployment" }))).toBe("boss");
    expect(deciderOf(a({ to: "boss" }))).toBe("boss");
  });

  it("a request unanswered for 7 days expires and does nothing", () => {
    s().request({
      title: "Old",
      kind: "critical",
      detail: "",
      createdAt: "2020-01-01T00:00:00.000Z",
      effect: { type: "pay", to: "Anita", amount: 10 },
    });
    s().sweep();
    expect(s().approvals[0]?.status).toBe("expired");
    expect(s().transactions).toHaveLength(0);
  });
});

describe("approval priority and rejected releases", () => {
  it("reassembles without taking source apart and clears old build and release checks", () => {
    s().setExamples(true);
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === "ex-pr2");
      if (p) assembleSource(p);
    });
    const p = s().products.find((x) => x.id === "ex-pr2");
    expect(p?.assembled).toBe(true);
    expect(p?.build).toBe("wait");
    expect(p?.packaged).toBe(false);
    expect(p?.release).toBe("none");
    expect(p?.gates).toEqual({
      tests: "wait",
      security: "wait",
      quality: "wait",
      requirements: "wait",
    });
  });
  it("blocks legacy deployment approvals without a version snapshot", () => {
    s().setExamples(true);
    expect(
      effectBlocker(s(), { type: "deploy", productId: "ex-pr2", env: "production" }),
    ).toContain("does not identify a version");
  });

  it("blocks production when a previously approved release now has a failed quality gate", () => {
    s().setExamples(true);
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === "ex-pr2");
      if (p) {
        p.release = "approved";
        p.gates.security = "fail";
      }
    });
    const p = s().products.find((x) => x.id === "ex-pr2");
    expect(deployBlocker(p as Product, "production")).toContain("Security checks");
  });
  it("restores a valid candidate when a changes-requested release is resubmitted", () => {
    s().setExamples(true);
    const ask = s().approvals.find((a) => a.effect?.type === "release");
    s().decide(ask?.id ?? "", "changes", "Update notes");
    s().resend(ask?.id ?? "");
    expect(s().products.find((p) => p.id === "ex-pr2")?.release).toBe("candidate");
    s().decide(ask?.id ?? "", "approved", "Checked");
    expect(s().products.find((p) => p.id === "ex-pr2")?.release).toBe("approved");
  });

  it("does not deploy a newer version under an older approval", () => {
    s().setExamples(true);
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === "ex-pr2");
      if (p) p.release = "approved";
    });
    s().request({
      title: "Deploy 1.4.0",
      kind: "critical",
      detail: "",
      effect: { type: "deploy", productId: "ex-pr2", env: "production" },
    });
    const id = s().approvals[0]?.id ?? "";
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === "ex-pr2");
      if (p) startVersion(p, "9.0.0");
    });
    s().decide(id, "approved", "");
    expect(s().products.find((p) => p.id === "ex-pr2")?.env.production).toBe("1.3.2");
    expect(s().approvals.find((a) => a.id === id)?.status).toBe("changes");
  });

  it("rechecks failed quality gates when a release approval is decided", () => {
    s().setExamples(true);
    const ask = s().approvals.find((a) => a.effect?.type === "release");
    s().quiet((d) => {
      const p = d.products.find((x) => x.id === "ex-pr2");
      if (p) p.gates.tests = "fail";
    });
    s().decide(ask?.id ?? "", "approved", "");
    expect(s().products.find((p) => p.id === "ex-pr2")?.release).not.toBe("approved");
    expect(s().approvals.find((a) => a.id === ask?.id)?.note).toContain("Automated tests");
  });

  it("expires an old approval even before the scheduled sweep runs", () => {
    s().request({
      title: "Old payment",
      kind: "financial",
      detail: "",
      createdAt: "2020-01-01T00:00:00Z",
      effect: { type: "pay", to: "Anita", amount: 10 },
    });
    s().decide(s().approvals[0]?.id ?? "", "approved", "");
    expect(s().approvals[0]?.status).toBe("expired");
    expect(s().transactions).toHaveLength(0);
  });
  it("lists a high priority request before older normal ones", () => {
    s().request({ title: "Normal", kind: "agent", detail: "" });
    s().request({ title: "Low", kind: "agent", detail: "", priority: "low" });
    s().request({ title: "High", kind: "agent", detail: "", priority: "high" });
    expect(byPriority(s().approvals).map((a) => a.title)).toEqual(["High", "Normal", "Low"]);
  });

  it("a release the Boss rejects stops being a candidate and is never approved", () => {
    s().setExamples(true);
    const ask = s().approvals.find((a) => a.effect?.type === "release");
    s().decide(ask?.id ?? "", "rejected", "Not yet");
    const p = s().products.find((x) => x.id === "ex-pr2");
    expect(p?.release).toBe("rejected");
    expect(deployBlocker(p as Product, "production")).toContain("approved release");
  });
});

describe("task priority and bottlenecks", () => {
  it("puts high priority first and low last", () => {
    const list = byPriority([
      newTask({ title: "low", priority: "low" }),
      newTask({ title: "plain" }),
      newTask({ title: "high", priority: "high" }),
    ]);
    expect(list.map((t) => t.title)).toEqual(["high", "plain", "low"]);
  });

  it("flags stuck tasks, tasks waiting on them and late tasks", () => {
    s().quiet((d) => {
      d.tasks = [
        newTask({ id: "a", title: "A", status: "failed" }),
        newTask({ id: "b", title: "B", after: "a" }),
        newTask({ id: "c", title: "C", due: "2026-01-01" }),
        newTask({ id: "d", title: "D", due: "2026-01-01", status: "done" }),
      ];
    });
    expect(bottlenecks(s(), "2026-06-01").map((b) => b.id)).toEqual([
      "stuck-a",
      "wait-b",
      "late-c",
    ]);
  });
});
