import { nowIso } from "./fmt";
import type {
  Agent,
  Approval,
  Area,
  Check,
  Effect,
  EnvId,
  GateId,
  Level,
  Product,
  State,
  Task,
} from "./types";

/** Rules of the factory that the screens, AYRA and the store all share. */

export const GATES: { id: GateId; name: string; detail: string }[] = [
  { id: "tests", name: "Automated tests", detail: "Unit, integration and end-to-end results." },
  { id: "security", name: "Security checks", detail: "Known weaknesses and unsafe settings." },
  { id: "quality", name: "Code quality", detail: "Duplicates, dead code and standards." },
  {
    id: "requirements",
    name: "Release requirements",
    detail: "Everything in the blueprint is there.",
  },
];

export const ENVS: { id: EnvId; name: string }[] = [
  { id: "development", name: "Development" },
  { id: "staging", name: "Staging" },
  { id: "production", name: "Production" },
];

export const emptyGates = (): Record<GateId, Check> => ({
  tests: "wait",
  security: "wait",
  quality: "wait",
  requirements: "wait",
});

/** Why a product may not be built, or null when it may. */
export function buildBlocker(p: Product): string | null {
  if (!p.assembled) return "Assemble the verified source first.";
  const bad = p.deps.filter((d) => !d.ok);
  if (bad.length) return `Resolve the dependency conflict in ${bad.map((d) => d.name).join(", ")}.`;
  return null;
}

/** Why a product may not become a release candidate, or null when it may. A failed check stops the release. */
export function releaseBlocker(p: Product): string | null {
  if (p.build !== "pass") return "The build has not passed.";
  const failed = GATES.filter((g) => p.gates[g.id] === "fail");
  if (failed.length) return `Failed quality gate: ${failed.map((g) => g.name).join(", ")}.`;
  const waiting = GATES.filter((g) => p.gates[g.id] === "wait");
  if (waiting.length) return `Still to check: ${waiting.map((g) => g.name).join(", ")}.`;
  if (!p.packaged) return "Package this version first.";
  return null;
}

/** Why a product may not go to an environment, or null when it may. */
export function deployBlocker(p: Product, env: EnvId): string | null {
  if (!p.packaged) return "There is no package of this version yet.";
  if (env === "production" && p.release !== "approved")
    return "Production only takes an approved release.";
  if (env === "production") {
    const why = releaseBlocker(p);
    if (why) return why;
  }
  if (p.env[env] === p.version) return `Version ${p.version} is already there.`;
  return null;
}

/** Recheck the current product, not just the state when approval was requested. */
export function effectBlocker(s: State, effect: Effect): string | null {
  if (effect.type !== "release" && effect.type !== "deploy") return null;
  const p = s.products.find((x) => x.id === effect.productId);
  if (!p) return "This product no longer exists.";
  if (!effect.version)
    return "This older request does not identify a version. Submit a new request for the current version.";
  if (effect.version && effect.version !== p.version)
    return "The product version changed. Submit a new request for the current version.";
  if (effect.type === "deploy") return deployBlocker(p, effect.env);
  if (p.release !== "candidate") return "This version is no longer a release candidate.";
  return releaseBlocker(p);
}

/** The version production ran before the current one, or "" when there is none. */
export function previousStable(p: Product) {
  const past = p.history.filter((h) => h.env === "production").map((h) => h.version);
  return past.filter((v) => v !== p.env.production).at(-1) ?? "";
}

export function bump(version: string, part: "major" | "minor" | "patch") {
  const [a = 0, b = 0, c = 0] = version.split(".").map((n) => Number.parseInt(n, 10) || 0);
  if (part === "major") return `${a + 1}.0.0`;
  if (part === "minor") return `${a}.${b + 1}.0`;
  return `${a}.${b}.${c + 1}`;
}

/** Starts a new version: everything about the old build no longer applies. */
export function startVersion(p: Product, version: string) {
  p.version = version;
  p.assembled = false;
  p.build = "wait";
  p.gates = emptyGates();
  p.packaged = false;
  p.release = "none";
}

/** Reassembly collects source again and invalidates every old verification. */
export function assembleSource(p: Product) {
  startVersion(p, p.version);
  p.assembled = true;
}

export const areaOf = (a: Approval): Area =>
  a.area ??
  (a.kind === "financial"
    ? "financial"
    : a.kind === "agent"
      ? "permission"
      : a.effect?.type === "fileJob"
        ? "development"
        : "deployment");

/** AYRA may decide permission and development requests; money, memory and deployment go to the Boss. */
export const deciderOf = (a: Approval): "ayra" | "boss" =>
  a.to ?? (["permission", "development"].includes(areaOf(a)) ? "ayra" : "boss");

/** Requests left unanswered this many days expire, and nothing they asked for happens. */
export const EXPIRY_DAYS = 7;
export const isStale = (a: Approval, now = nowIso()) =>
  a.status === "pending" &&
  new Date(now).getTime() - new Date(a.createdAt).getTime() > EXPIRY_DAYS * 86_400_000;

export type AgentState = "Off" | "Failed" | "Busy" | "Active" | "Completed" | "Idle";
export const STATE_TONE: Record<AgentState, "plain" | "red" | "lime" | "mint" | "iris"> = {
  Off: "plain",
  Failed: "red",
  Busy: "lime",
  Active: "mint",
  Completed: "iris",
  Idle: "plain",
};

export function agentState(s: Pick<State, "tasks">, a: Agent): AgentState {
  if (!a.on) return "Off";
  const mine = s.tasks.filter((t) => t.owner === a.id);
  if (mine.some((t) => t.status === "failed" || t.status === "blocked")) return "Failed";
  if (mine.some((t) => t.status === "doing" || t.status === "review")) return "Busy";
  if (mine.some((t) => t.status === "queued")) return "Active";
  return mine.length ? "Completed" : "Idle";
}

export function projectProgress(s: Pick<State, "tasks">, projectId: string) {
  const mine = s.tasks.filter((t) => t.projectId === projectId);
  const done = mine.filter((t) => t.status === "done").length;
  return {
    total: mine.length,
    done,
    percent: mine.length ? Math.round((done / mine.length) * 100) : 0,
  };
}

export type Insight = { id: string; level: Level; title: string; detail: string; view: string };

/** What AYRA would point out right now, worked out from the records. */
export function insights(s: State, today: string): Insight[] {
  const out: Insight[] = [];
  const stuck = s.tasks.filter((t) => t.status === "failed" || t.status === "blocked");
  if (stuck.length)
    out.push({
      id: "stuck",
      level: "critical",
      title: `${stuck.length === 1 ? "1 task is" : `${stuck.length} tasks are`} stuck`,
      detail: stuck
        .map((t) => t.title)
        .slice(0, 3)
        .join(", "),
      view: "factory/tasks/recovery",
    });
  for (const p of s.projects) {
    if (p.status !== "done" && p.deadline && p.deadline < today)
      out.push({
        id: `late-${p.id}`,
        level: "critical",
        title: `${p.name} is past its deadline`,
        detail: "Move the date, add agents to the team or cut the scope.",
        view: "factory/projects",
      });
    if (p.status === "active" && p.team.length === 0)
      out.push({
        id: `team-${p.id}`,
        level: "warn",
        title: `${p.name} has no agents`,
        detail: "An active project needs at least one agent on its team.",
        view: "factory/projects",
      });
    if (p.status === "planning" && p.plan.length === 0)
      out.push({
        id: `plan-${p.id}`,
        level: "info",
        title: `${p.name} has no plan yet`,
        detail: "Break the requirements into steps so work can be handed out.",
        view: "factory/planning",
      });
  }
  for (const a of s.agents) {
    const open = s.tasks.filter((t) => t.owner === a.id && t.status !== "done").length;
    if (!a.on && open)
      out.push({
        id: `off-${a.id}`,
        level: "warn",
        title: `${a.name} is off with ${open === 1 ? "1 open task" : `${open} open tasks`}`,
        detail: "Turn the agent on or give the work to someone else.",
        view: "control/agents",
      });
  }
  const waiting = s.approvals.filter((a) => a.status === "pending" && deciderOf(a) === "boss");
  if (waiting.length)
    out.push({
      id: "boss",
      level: "warn",
      title: `${waiting.length === 1 ? "1 request waits" : `${waiting.length} requests wait`} for the Boss`,
      detail: waiting
        .map((a) => a.title)
        .slice(0, 2)
        .join(", "),
      view: "approvals/boss",
    });
  for (const p of s.products) {
    const failed = GATES.filter((g) => p.gates[g.id] === "fail");
    if (p.build === "fail" || failed.length)
      out.push({
        id: `gate-${p.id}`,
        level: "critical",
        title: `${p.name} ${p.version} cannot be released`,
        detail:
          p.build === "fail"
            ? "The build failed."
            : `Failed: ${failed.map((g) => g.name).join(", ")}.`,
        view: p.build === "fail" ? "manufacturing/build" : "manufacturing/gates",
      });
    else if (p.release === "approved" && p.env.production !== p.version)
      out.push({
        id: `ship-${p.id}`,
        level: "good",
        title: `${p.name} ${p.version} is approved and ready to deploy`,
        detail: "Send it to production from Deployment Management.",
        view: "manufacturing/deploy",
      });
  }
  return out;
}

const RANK = { high: 0, normal: 1, low: 2 };
/** High priority first; tasks of the same priority keep their order. */
export const byPriority = <T extends Pick<Task, "priority">>(tasks: T[]) =>
  [...tasks].sort((a, b) => RANK[a.priority ?? "normal"] - RANK[b.priority ?? "normal"]);

/** An agent with this many open tasks is holding work up. */
export const OVERLOAD = 4;

export type Bottleneck = { id: string; level: "warn" | "critical"; title: string; detail: string };

/** Where work is stuck right now: stuck tasks, tasks waiting on them, late tasks, overloaded agents. */
export function bottlenecks(s: State, today: string): Bottleneck[] {
  const out: Bottleneck[] = [];
  const who = (id: string) =>
    s.agents.find((a) => a.id === id)?.name ?? s.people.find((p) => p.id === id)?.name ?? "No one";
  for (const t of s.tasks) {
    if (t.status === "done") continue;
    const before = s.tasks.find((x) => x.id === t.after);
    if (t.status === "failed" || t.status === "blocked")
      out.push({
        id: `stuck-${t.id}`,
        level: t.status === "failed" ? "critical" : "warn",
        title: `"${t.title}" ${t.status === "failed" ? "failed" : "is blocked"}`,
        detail: `${who(t.owner)} has it. Try again or hand it to someone else.`,
      });
    else if (before && (before.status === "failed" || before.status === "blocked"))
      out.push({
        id: `wait-${t.id}`,
        level: "warn",
        title: `"${t.title}" cannot start`,
        detail: `It waits for "${before.title}", which is stuck.`,
      });
    else if (t.due && t.due < today)
      out.push({
        id: `late-${t.id}`,
        level: "warn",
        title: `"${t.title}" is late`,
        detail: `${who(t.owner)} has it. It was due ${t.due}.`,
      });
  }
  for (const a of s.agents) {
    const open = s.tasks.filter((t) => t.owner === a.id && t.status !== "done").length;
    if (open >= OVERLOAD)
      out.push({
        id: `load-${a.id}`,
        level: "warn",
        title: `${a.name} has ${open} open tasks`,
        detail: "Spread the work across more agents so it does not queue up.",
      });
  }
  return out;
}
