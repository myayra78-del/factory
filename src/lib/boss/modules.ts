import agentsIcon from "@/assets/icon-agents.webp.asset.json";
import approvalsIcon from "@/assets/icon-approvals.webp.asset.json";
import controlIcon from "@/assets/icon-control.webp.asset.json";
import factoryIcon from "@/assets/icon-factory.webp.asset.json";
import financeIcon from "@/assets/icon-finance.webp.asset.json";
import manufacturingIcon from "@/assets/icon-manufacturing.webp.asset.json";
import meetingsIcon from "@/assets/icon-meetings.webp.asset.json";
import monitorIcon from "@/assets/icon-monitor.webp.asset.json";
import powerIcon from "@/assets/icon-power.webp.asset.json";
import reportsIcon from "@/assets/icon-reports.webp.asset.json";
import rolesIcon from "@/assets/icon-roles.webp.asset.json";
import tasksIcon from "@/assets/icon-tasks.webp.asset.json";
import workspaceIcon from "@/assets/icon-workspace.webp.asset.json";

import type { ModuleId } from "./types";

export type BossModule = {
  id: ModuleId;
  n: string;
  name: string;
  short: string;
  icon: string;
  /** Words AYRA and search match on, besides the name. */
  words: string[];
  subs: { id: string; name: string }[];
};

/** Small icons for the areas inside a module: records in search, report rows. */
export const AREA_ICONS = {
  agents: agentsIcon.url,
  approvals: approvalsIcon.url,
  finance: financeIcon.url,
  meetings: meetingsIcon.url,
  monitor: monitorIcon.url,
  power: powerIcon.url,
  reports: reportsIcon.url,
  roles: rolesIcon.url,
  tasks: tasksIcon.url,
};

export const MODULES: BossModule[] = [
  {
    id: "factory",
    n: "01",
    name: "Factory Control Center",
    short: "Factory",
    icon: factoryIcon.url,
    words: ["factory", "control center", "project", "plan"],
    subs: [
      { id: "dashboard", name: "Factory Dashboard" },
      { id: "organization", name: "Agent Organization" },
      { id: "projects", name: "Project Management" },
      { id: "planning", name: "Planning & Research" },
      { id: "meetings", name: "Agent Meetings" },
      { id: "tasks", name: "Tasks & Workflow" },
      { id: "monitor", name: "Live Monitoring" },
      { id: "intelligence", name: "Factory Intelligence" },
    ],
  },
  {
    id: "workspace",
    n: "02",
    name: "Live Agent Workspace",
    short: "Workspace",
    icon: workspaceIcon.url,
    words: ["workspace", "terminal", "editor", "debug", "test"],
    subs: [
      { id: "agent", name: "Agent Workspace" },
      { id: "browser", name: "AI Browser" },
      { id: "terminal", name: "Terminal & Commands" },
      { id: "files", name: "File Explorer" },
      { id: "editor", name: "Code Editor" },
      { id: "reverse", name: "Reverse Engineering" },
      { id: "code", name: "Code Intelligence" },
      { id: "testing", name: "Debugging & Testing" },
      { id: "tools", name: "Agent Tool Access" },
    ],
  },
  {
    id: "control",
    n: "03",
    name: "Agent Control & Permissions",
    short: "Agents",
    icon: controlIcon.url,
    words: ["agent", "permission", "profile", "memory", "audit"],
    subs: [
      { id: "agents", name: "Agent Management" },
      { id: "profiles", name: "Agent Profiles" },
      { id: "powers", name: "Agent Powers" },
      { id: "permissions", name: "Permission Management" },
      { id: "memory", name: "Agent Memory" },
      { id: "resources", name: "Tool & Resource Access" },
      { id: "communication", name: "Communication Access" },
      { id: "audit", name: "Audit & Performance" },
    ],
  },
  {
    id: "approvals",
    n: "04",
    name: "Approval & Boss Escalation",
    short: "Approvals",
    icon: approvalsIcon.url,
    words: ["approval", "approve", "decision", "escalat"],
    subs: [
      { id: "inbox", name: "Approval Inbox" },
      { id: "permission", name: "Permission Approval" },
      { id: "memory", name: "Memory Approval" },
      { id: "development", name: "Development Approval" },
      { id: "financial", name: "Financial & Business" },
      { id: "deployment", name: "Manufacturing & Deployment" },
      { id: "ayra", name: "AYRA Authority" },
      { id: "boss", name: "Send to Boss" },
      { id: "history", name: "Approval History" },
    ],
  },
  {
    id: "manufacturing",
    n: "05",
    name: "Software Manufacturing & Deployment",
    short: "Manufacturing",
    icon: manufacturingIcon.url,
    words: ["manufactur", "build", "release", "deploy", "package", "rollback"],
    subs: [
      { id: "blueprint", name: "Product Blueprint" },
      { id: "assembly", name: "Source Assembly" },
      { id: "dependencies", name: "Dependency Management" },
      { id: "build", name: "Build & Compilation" },
      { id: "gates", name: "Quality Gates" },
      { id: "packaging", name: "Packaging & Versioning" },
      { id: "releases", name: "Release Management" },
      { id: "deploy", name: "Deployment Management" },
      { id: "health", name: "Health Monitoring" },
      { id: "rollback", name: "Rollback & Recovery" },
      { id: "maintenance", name: "Maintenance & Updates" },
    ],
  },
];

/** Everyday words that mean a page inside a module. Checked before the module's own words. */
export const SHORTCUTS: [string[], string][] = [
  [
    ["finance", "billing", "money", "invoice", "revenue", "payment", "subscription"],
    "approvals/financial/overview",
  ],
  [["meeting", "calendar", "minutes", "agenda"], "factory/meetings"],
  [["task", "workflow", "automation", "queue"], "factory/tasks"],
  [["monitor", "health", "error", "log"], "factory/monitor"],
  [["power", "switch", "kill", "emergency"], "control/agents/power"],
  [["role", "people", "staff", "team"], "control/permissions/people"],
  [["report", "history", "activity"], "control/audit"],
  [["department", "hierarchy"], "factory/organization"],
];

export const moduleById = (id: string) => MODULES.find((m) => m.id === id);

type ViewInfo = {
  /** The whole address, with the tab inside the page when there is one. */
  view: string;
  /** "<module>/<page>", without the tab. */
  page: string;
  tab: string;
  module: BossModule | undefined;
  sub: { id: string; name: string } | undefined;
};

/** A view is "home", "preferences" or "<module>/<page>", optionally "/<tab>". */
export function readView(view: string): ViewInfo {
  const [id = "", subId, tab = ""] = view.split("/");
  const module = moduleById(id);
  if (!module) {
    const v = view === "preferences" ? view : "home";
    return { view: v, page: v, tab: "", module: undefined, sub: undefined };
  }
  const sub = module.subs.find((s) => s.id === subId) ?? module.subs[0];
  const page = `${module.id}/${sub?.id ?? ""}`;
  return { view: tab ? `${page}/${tab}` : page, page, tab, module, sub };
}

export function viewTitle(view: string) {
  if (view === "browser") return "Agent Browser";
  const v = readView(view);
  if (!v.module) return v.view === "home" ? "Overview" : "Preferences";
  return `${v.module.short}: ${v.sub?.name ?? ""}`;
}

/** The powers an agent can be given: what kind of work it may be asked to do. */
export const SKILLS = [
  "Requirements",
  "Architecture",
  "UI/UX Design",
  "Source Intelligence",
  "Integration & Database",
  "Testing & Security",
  "Debugging",
  "Performance",
  "Build & Packaging",
  "Documentation",
  "Software Handover",
  "SEO",
  "Leads",
  "HR",
  "Finance",
  "Sales",
  "Development",
  "Marketing",
  "Operations",
  "CRM",
  "Communication",
  "Research",
];

export const TOOLS = [
  "Browser",
  "Terminal",
  "Code",
  "Files",
  "Database",
  "Deployment",
  "Email",
  "Calendar",
  "Payments",
];

export const PERMISSIONS = [
  { id: "view", name: "View", detail: "See that a record exists." },
  { id: "read", name: "Read", detail: "Open and read its contents." },
  { id: "create", name: "Create", detail: "Make new records and files." },
  { id: "edit", name: "Edit", detail: "Change what already exists." },
  { id: "execute", name: "Execute", detail: "Run commands, builds and tests." },
  { id: "approve", name: "Approve", detail: "Decide requests from other agents." },
  { id: "delete", name: "Delete", detail: "Remove records and files." },
  { id: "administer", name: "Administer", detail: "Change settings and other agents' access." },
];

/** Resources marked `guarded` are only granted through the Approval Center. */
export const RESOURCES = [
  { id: "api", name: "API access", detail: "Call outside services.", guarded: false },
  { id: "database", name: "Database", detail: "Read and write stored data.", guarded: true },
  { id: "files", name: "Files", detail: "Project files in its own workspace.", guarded: false },
  { id: "repository", name: "Repository", detail: "Source code and its history.", guarded: false },
  { id: "browser", name: "Browser", detail: "Open websites and documentation.", guarded: false },
  { id: "terminal", name: "Terminal", detail: "Run commands.", guarded: false },
  {
    id: "secrets",
    name: "Secrets",
    detail: "Passwords and private keys kept in KEY.",
    guarded: true,
  },
  { id: "production", name: "Production servers", detail: "The live environment.", guarded: true },
];
