import { create } from "zustand";
import { persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";

import { exampleRecords } from "./examples";
import { effectBlocker, isStale, releaseBlocker } from "./factory";
import { dayKey, nowIso, uid } from "./fmt";
import { MODULES } from "./modules";
import type {
  Access,
  Agent,
  Approval,
  Effect,
  EnvId,
  EventModule,
  Level,
  ModuleId,
  Product,
  Role,
  State,
  Task,
  TaskStatus,
} from "./types";

/**
 * The only place the Boss Panel reads or writes saved data. Everything lives in
 * this browser until a backend is connected; swap the persistence here.
 */

const agent = (
  id: string,
  name: string,
  role: string,
  skills: string[],
  scope: ModuleId[],
  dept: string,
  lead = "ayra",
): Agent => ({
  id,
  name,
  role,
  on: true,
  skills: Object.fromEntries(skills.map((s) => [s, true])),
  tools: {},
  scope,
  dept,
  lead,
  perms: { view: true, read: true },
  resources: { files: true },
});

const role = (
  id: string,
  name: string,
  base: Access,
  extra: Partial<Record<ModuleId, Access>> = {},
): Role => ({
  id,
  name,
  access: {
    ...(Object.fromEntries(MODULES.map((m) => [m.id, base])) as Record<ModuleId, Access>),
    ...extra,
  },
});

/** Stable IDs keep existing task owners, links and approvals intact. */
export const factoryAgents = (): Agent[] => [
  agent(
    "orbit",
    "Orbit",
    "01 · Idea & Requirements",
    ["Requirements", "Research"],
    ["factory"],
    "engineering",
  ),
  agent(
    "sage",
    "Sage",
    "02 · Architecture & Planning",
    ["Architecture", "Research"],
    ["factory", "workspace"],
    "engineering",
  ),
  agent(
    "nova",
    "Nova",
    "03 · UI/UX Design",
    ["UI/UX Design", "Development"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "scout",
    "Scout",
    "04 · Source Code Intelligence",
    ["Source Intelligence", "Research"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "forge",
    "Forge",
    "05 · AI Coding & Development",
    ["Development"],
    ["workspace", "manufacturing"],
    "engineering",
  ),
  agent(
    "ledger",
    "Ledger",
    "06 · Integration & Database",
    ["Integration & Database", "Development"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "probe",
    "Probe",
    "07 · Testing & Security",
    ["Testing & Security", "Development"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "patch",
    "Patch",
    "08 · Debugging & Self-Healing",
    ["Debugging", "Development"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "flux",
    "Flux",
    "09 · Performance Optimization",
    ["Performance", "Development"],
    ["workspace"],
    "engineering",
  ),
  agent(
    "atlas",
    "Atlas",
    "10 · Build & Packaging",
    ["Build & Packaging", "Development"],
    ["manufacturing"],
    "release",
  ),
  agent(
    "quill",
    "Quill",
    "11 · Documentation",
    ["Documentation", "Communication"],
    ["workspace", "manufacturing"],
    "engineering",
  ),
  agent(
    "relay",
    "Relay",
    "12 · Final Software Handover",
    ["Software Handover", "Communication"],
    ["manufacturing", "approvals"],
    "release",
  ),
];

const legacyAgentRoles: Record<string, string> = {
  orbit: "Planning",
  scout: "Scanner",
  sage: "Research",
  forge: "Developer",
  probe: "Testing",
  atlas: "Build & Deployment",
  nova: "Sales",
  ledger: "Finance",
};

/** One-time upgrade of the example roster, never a reset of the user's work. */
export function upgradeFactoryAgents(s: State): State {
  const roster = factoryAgents();
  const agents = roster.map((specialist) => {
    const saved = s.agents.find((a) => a.id === specialist.id);
    if (!saved) return specialist;
    if (saved.name !== specialist.name || saved.role !== legacyAgentRoles[saved.id]) return saved;
    return {
      ...saved,
      role: specialist.role,
      ...(specialist.dept ? { dept: specialist.dept } : {}),
      skills: {
        ...Object.fromEntries(
          Object.entries(saved.skills).filter(
            ([key, enabled]) =>
              !enabled ||
              !(
                saved.id === "nova"
                  ? ["Sales", "Leads", "CRM"]
                  : saved.id === "ledger"
                    ? ["Finance"]
                    : []
              ).includes(key),
          ),
        ),
        ...Object.fromEntries(
          Object.entries(specialist.skills).map(([key, value]) => [
            key,
            saved.skills[key] ?? value,
          ]),
        ),
      },
    };
  });
  agents.push(...s.agents.filter((a) => !roster.some((r) => r.id === a.id)));
  const updated = { ...s, agents, events: [...s.events] };
  log(
    updated,
    "agents",
    "Updated the example roster to 12 software pipeline specialists; kept existing work and controls.",
  );
  return updated;
}

export const initialState = (): State => ({
  bossName: "Boss",
  talkTo: "ayra",
  browser: {
    on: true,
    projects: [],
    projectId: "",
    tabs: [],
    active: { main: "", split: "" },
    focus: "main",
    tool: null,
    dock: null,
    saved: [],
    ext: { lines: true, wrap: true, complete: true, check: true, tidy: false },
    jobs: [],
  },
  currency: "INR",
  agents: factoryAgents(),
  links: [],
  people: [],
  roles: [
    role("super", "Super Admin", "manage"),
    role("manager", "Manager", "view", { factory: "manage", workspace: "manage" }),
    role("finance", "Finance", "none", { approvals: "view" }),
    role("viewer", "Viewer", "none", { factory: "view" }),
  ],
  departments: [
    { id: "management", name: "Management", modules: MODULES.map((m) => m.id) },
    { id: "engineering", name: "Engineering", modules: ["factory", "workspace"] },
    { id: "release", name: "Release", modules: ["manufacturing", "approvals"] },
    { id: "business", name: "Business", modules: ["approvals"] },
  ],
  power: {
    system: true,
    emergency: false,
    modules: Object.fromEntries(MODULES.map((m) => [m.id, true])) as Record<ModuleId, boolean>,
    paused: [],
  },
  rules: { agentStart: true, meetings: false, tasks: false },
  workflows: { rejected: true, overdue: true, actions: true, retry: false },
  approvals: [],
  transactions: [],
  invoices: [],
  subscriptions: [],
  meetings: [],
  tasks: [],
  projects: [],
  products: [],
  findings: [],
  assist: {},
  connected: [],
  keyOn: true,
  brainOn: true,
  keys: [],
  memories: [],
  events: [],
  errors: [],
  chat: [],
  seenAt: "",
  examples: false,
  tabs: ["home"],
  prefs: { side: "left", ayraOpen: true, sound: false, volume: 40, voice: true, motion: true },
});

function log(s: State, module: EventModule, text: string, level: Level = "info", actor?: string) {
  s.events.unshift({ id: uid(), at: nowIso(), actor: actor ?? s.bossName, module, text, level });
}

export function newTask(input: Pick<Task, "title"> & Partial<Task>): Task {
  return {
    id: uid(),
    owner: "",
    due: "",
    after: "",
    status: "queued",
    retries: 0,
    createdAt: nowIso(),
    ...input,
  };
}

export const ownerName = (s: State, id: string) =>
  s.agents.find((a) => a.id === id)?.name ??
  s.people.find((p) => p.id === id)?.name ??
  "No one yet";

/** Why a task may not move to a status, or null when it may. */
export function moveBlocker(task: Task, to: TaskStatus, tasks: Task[]): string | null {
  const before = tasks.find((t) => t.id === task.after);
  if (to === "doing" && before && before.status !== "done") {
    return `This waits for "${before.title}" to be finished first.`;
  }
  if (to === "done" && task.status !== "review") return "Check the result before you mark it done.";
  return null;
}

function applyEffect(s: State, effect: Effect, from: string) {
  switch (effect.type) {
    case "refund": {
      const inv = s.invoices.find((i) => i.id === effect.invoiceId);
      if (!inv || inv.status !== "paid") return;
      inv.status = "refunded";
      s.transactions.unshift({
        id: uid(),
        type: "out",
        label: `Refund ${inv.number}, ${inv.client}`,
        category: "Refund",
        amount: inv.amount,
        date: dayKey(new Date()),
        ...(inv.example ? { example: true } : {}),
      });
      log(s, "finance", `Recorded refund of ${inv.number} for ${inv.client}`, "good", from);
      return;
    }
    case "pay":
      s.transactions.unshift({
        id: uid(),
        type: "out",
        label: `Payment to ${effect.to}`,
        category: "Payment",
        amount: effect.amount,
        date: dayKey(new Date()),
      });
      log(s, "finance", `Recorded payment to ${effect.to}`, "good", from);
      return;
    case "agentOn": {
      const a = s.agents.find((x) => x.id === effect.agentId);
      if (!a) return;
      a.on = true;
      log(s, "power", `Turned ${a.name} on`, "good", from);
      return;
    }
    case "restart":
      recoverSystem(s, from);
      return;
    case "task":
      s.tasks.unshift(effect.task);
      log(s, "tasks", `Added task "${effect.task.title}"`, "info", from);
      return;
    case "meeting":
      s.meetings.push(effect.meeting);
      log(s, "meetings", `Scheduled "${effect.meeting.title}"`, "info", from);
      return;
    case "fileJob":
      s.browser.jobs.push(effect.job);
      return;
    case "release": {
      const p = s.products.find((x) => x.id === effect.productId);
      if (!p || p.release !== "candidate") return;
      p.release = "approved";
      log(s, "manufacturing", `Release ${p.name} ${p.version} approved`, "good", from);
      return;
    }
    case "deploy": {
      const p = s.products.find((x) => x.id === effect.productId);
      if (!p) return;
      deployTo(s, p, effect.env, from);
      return;
    }
    case "rollback": {
      const p = s.products.find((x) => x.id === effect.productId);
      const back = p?.history
        .filter((h) => h.env === "production" && h.version !== p.env.production)
        .at(-1);
      if (!p || !back) return;
      p.env.production = back.version;
      p.history.push({
        version: back.version,
        env: "production",
        at: nowIso(),
        note: "Rolled back",
      });
      log(
        s,
        "manufacturing",
        `Rolled ${p.name} back to ${back.version} in production`,
        "warn",
        from,
      );
      return;
    }
    case "forget": {
      s.memories = s.memories.filter((m) => m.id !== effect.memoryId);
      log(s, "control", "Deleted a memory", "warn", from);
      return;
    }
    case "grant": {
      const a = s.agents.find((x) => x.id === effect.agentId);
      if (!a) return;
      a.resources = { ...a.resources, [effect.resource]: true };
      log(s, "control", `Gave ${a.name} access to ${effect.resource}`, "warn", from);
    }
  }
}

/** Puts the packaged version into an environment and keeps the record for rollback. */
export function deployTo(s: State, p: Product, env: EnvId, actor?: string) {
  p.env[env] = p.version;
  p.history.push({ version: p.version, env, at: nowIso(), note: "Deployed" });
  log(s, "manufacturing", `Deployed ${p.name} ${p.version} to ${env}`, "good", actor);
}

function recoverSystem(s: State, actor?: string) {
  s.power.emergency = false;
  s.power.system = true;
  for (const a of s.agents) if (s.power.paused.includes(a.id)) a.on = true;
  s.power.paused = [];
  log(s, "power", "System restarted and earlier agents restored", "good", actor);
}

type Actions = {
  /** Change saved data and write one line to the audit history. */
  change: (
    module: EventModule,
    text: string,
    fn: (s: State) => void,
    level?: Level,
    actor?: string,
  ) => void;
  /** Change saved data without a history line, for view settings. */
  quiet: (fn: (s: State) => void) => void;
  request: (input: Pick<Approval, "title" | "kind" | "detail"> & Partial<Approval>) => void;
  decide: (id: string, status: "approved" | "rejected" | "changes", note: string) => void;
  resend: (id: string) => void;
  moveTask: (id: string, to: TaskStatus) => string | null;
  handOff: (id: string, to: string) => string | null;
  killSwitch: () => void;
  recover: () => void;
  setExamples: (on: boolean) => void;
  /** Checks for overdue invoices and runs the matching automation. */
  sweep: () => void;
  reset: () => void;
};

export const useBoss = create<State & Actions>()(
  persist(
    immer((set, get) => ({
      ...initialState(),
      change: (module, text, fn, level, actor) =>
        set((s) => {
          fn(s);
          log(s, module, text, level, actor);
        }),
      quiet: (fn) =>
        set((s) => {
          fn(s);
        }),
      request: (input) =>
        set((s) => {
          const a: Approval = {
            id: uid(),
            from: s.bossName,
            status: "pending",
            note: "",
            createdAt: nowIso(),
            ...input,
          };
          if (a.effect?.type === "release" || a.effect?.type === "deploy") {
            const productId = a.effect.productId;
            const p = s.products.find((x) => x.id === productId);
            if (p) a.effect.version ??= p.version;
          }
          s.approvals.unshift(a);
          log(s, "approvals", `Asked for approval: ${a.title}`, "warn", a.from);
        }),
      decide: (id, status, note) =>
        set((s) => {
          const a = s.approvals.find((x) => x.id === id);
          if (!a || a.status !== "pending") return;
          if (isStale(a)) {
            a.status = "expired";
            a.decidedAt = nowIso();
            log(s, "approvals", `Expired without a decision: ${a.title}`, "warn");
            return;
          }
          if (status === "approved" && a.effect) {
            const blocker = effectBlocker(s, a.effect);
            if (blocker) {
              a.status = "changes";
              a.note = blocker;
              a.decidedAt = nowIso();
              log(s, "approvals", `Approval blocked: ${a.title}. ${blocker}`, "warn");
              return;
            }
          }
          a.status = status;
          a.note = note;
          a.decidedAt = nowIso();
          const verb = {
            approved: "Approved",
            rejected: "Rejected",
            changes: "Asked for changes on",
          }[status];
          log(s, "approvals", `${verb}: ${a.title}`, status === "approved" ? "good" : "info");
          if (status === "approved" && a.effect) applyEffect(s, a.effect, a.from);
          if (status !== "approved" && a.effect?.type === "release") {
            // A release the Boss turned down is no longer a candidate.
            const id = a.effect.productId;
            const p = s.products.find((x) => x.id === id);
            if (p && p.release === "candidate") p.release = "rejected";
          }
          if (status === "rejected" && s.workflows.rejected) {
            s.tasks.unshift(newTask({ title: `Follow up on rejected request: ${a.title}` }));
            log(s, "tasks", `Added a follow-up task for "${a.title}"`, "info", "Automation");
          }
        }),
      resend: (id) =>
        set((s) => {
          const a = s.approvals.find((x) => x.id === id);
          if (!a || a.status !== "changes") return;
          if (a.effect?.type === "release") {
            const productId = a.effect.productId;
            const p = s.products.find((x) => x.id === productId);
            if (!p || !a.effect.version || a.effect.version !== p.version) {
              a.note = "The product changed. Submit a new request for the current version.";
              log(s, "approvals", `Resubmission blocked: ${a.title}. ${a.note}`, "warn");
              return;
            }
            const blocker = releaseBlocker(p);
            if (blocker) {
              a.note = blocker;
              log(s, "approvals", `Resubmission blocked: ${a.title}. ${blocker}`, "warn");
              return;
            }
            p.release = "candidate";
          }
          a.status = "pending";
          a.createdAt = nowIso();
          delete a.decidedAt;
          log(s, "approvals", `Sent again for approval: ${a.title}`, "warn");
        }),
      moveTask: (id, to) => {
        const task = get().tasks.find((t) => t.id === id);
        if (!task) return "That task no longer exists.";
        const blocker = moveBlocker(task, to, get().tasks);
        if (blocker) return blocker;
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          t.status = to;
          const words: Record<TaskStatus, string> = {
            queued: "back in the queue",
            doing: "started",
            blocked: "blocked",
            failed: "failed",
            review: "ready to check",
            done: "checked and done",
          };
          const level: Level =
            to === "failed" || to === "blocked" ? "warn" : to === "done" ? "good" : "info";
          log(s, "tasks", `"${t.title}" is ${words[to]}`.replace("is failed", "failed"), level);
          if (to === "failed" && s.workflows.retry && t.retries === 0) {
            t.retries = 1;
            t.status = "queued";
            log(s, "tasks", `"${t.title}" went back in the queue once`, "info", "Automation");
          }
        });
        return null;
      },
      handOff: (id, to) => {
        const s0 = get();
        const task = s0.tasks.find((t) => t.id === id);
        if (!task) return "That task no longer exists.";
        const isAgent = (x: string) => s0.agents.some((a) => a.id === x);
        const target = s0.agents.find((a) => a.id === to);
        if (target && !target.on) return `${target.name} is switched off.`;
        if (
          isAgent(task.owner) &&
          target &&
          task.owner !== to &&
          !s0.links.includes(linkId(task.owner, to))
        ) {
          return `${ownerName(s0, task.owner)} and ${target.name} can't pass work yet. Link them under Agents, Communication Access.`;
        }
        set((s) => {
          const t = s.tasks.find((x) => x.id === id);
          if (!t) return;
          const from = t.owner ? ownerName(s, t.owner) : "";
          t.owner = to;
          log(
            s,
            "tasks",
            `"${t.title}" ${from ? `moved from ${from} to` : "given to"} ${ownerName(s, to)}`,
          );
        });
        return null;
      },
      killSwitch: () =>
        set((s) => {
          if (s.power.emergency) return;
          s.power.paused = s.agents.filter((a) => a.on).map((a) => a.id);
          for (const a of s.agents) a.on = false;
          s.power.emergency = true;
          s.power.system = false;
          log(s, "power", "Emergency stop used. Every agent is off", "critical");
        }),
      recover: () => set((s) => recoverSystem(s)),
      setExamples: (on) =>
        set((s) => {
          if (s.examples === on) return;
          s.examples = on;
          const ex = exampleRecords();
          for (const a of ex.approvals) {
            if (a.effect?.type !== "release" && a.effect?.type !== "deploy") continue;
            const productId = a.effect.productId;
            const p = ex.products.find((x) => x.id === productId);
            if (p) a.effect.version = p.version;
          }
          const keep = <T extends { example?: boolean }>(list: T[]) =>
            list.filter((r) => !r.example);
          s.approvals = [...(on ? ex.approvals : []), ...keep(s.approvals)];
          s.transactions = [...(on ? ex.transactions : []), ...keep(s.transactions)];
          s.invoices = [...(on ? ex.invoices : []), ...keep(s.invoices)];
          s.subscriptions = [...(on ? ex.subscriptions : []), ...keep(s.subscriptions)];
          s.meetings = [...(on ? ex.meetings : []), ...keep(s.meetings)];
          s.tasks = [...(on ? ex.tasks : []), ...keep(s.tasks)];
          s.people = [...(on ? ex.people : []), ...keep(s.people)];
          s.projects = [...(on ? ex.projects : []), ...keep(s.projects)];
          s.products = [...(on ? ex.products : []), ...keep(s.products)];
          s.findings = [...(on ? ex.findings : []), ...keep(s.findings)];
          log(s, "system", on ? "Switched example records on" : "Removed all example records");
        }),
      sweep: () => {
        const today = dayKey(new Date());
        if (get().approvals.some((a) => isStale(a)))
          set((s) => {
            for (const a of s.approvals) {
              if (!isStale(a)) continue;
              a.status = "expired";
              a.decidedAt = nowIso();
              log(s, "approvals", `Expired without a decision: ${a.title}`, "warn", "Automation");
            }
          });
        const s0 = get();
        if (!s0.workflows.overdue || !s0.power.system) return;
        if (!s0.invoices.some((i) => i.status === "sent" && i.due < today && !i.reminded)) return;
        set((s) => {
          for (const i of s.invoices) {
            if (i.status !== "sent" || i.due >= today || i.reminded) continue;
            i.reminded = true;
            s.tasks.unshift(
              newTask({
                title: `Remind ${i.client} about ${i.number}`,
                ...(i.example ? { example: true } : {}),
              }),
            );
            log(s, "tasks", `Added a reminder task for overdue ${i.number}`, "warn", "Automation");
          }
        });
      },
      reset: () => set(initialState()),
    })),
    {
      name: "software-vala-ai-factory",
      version: 2,
      skipHydration: true,
      migrate: (saved) => upgradeFactoryAgents(saved as State),
    },
  ),
);

export const linkId = (a: string, b: string) => [a, b].sort().join("|");
