export type ModuleId = "factory" | "workspace" | "control" | "approvals" | "manufacturing";

/**
 * Where a history line belongs: a Factory module, the panel itself, the Agent Browser,
 * or the finer area inside a module (power, tasks, finance and so on).
 */
export type EventModule =
  | ModuleId
  | "roles"
  | "power"
  | "agents"
  | "finance"
  | "meetings"
  | "tasks"
  | "monitor"
  | "reports"
  | "system"
  | "browser";

export type Level = "info" | "good" | "warn" | "critical";

export type BossEvent = {
  id: string;
  at: string;
  actor: string;
  module: EventModule;
  text: string;
  level: Level;
};

export type Agent = {
  id: string;
  name: string;
  role: string;
  on: boolean;
  skills: Record<string, boolean>;
  tools: Record<string, boolean>;
  scope: ModuleId[];
  /** Department id and the id of the agent (or "ayra") this one reports to. */
  dept?: string;
  lead?: string;
  perms?: Record<string, boolean>;
  resources?: Record<string, boolean>;
};

/** What happens when the Boss approves a request. Nothing here runs before that. */
export type Effect =
  | { type: "refund"; invoiceId: string }
  | { type: "pay"; to: string; amount: number }
  | { type: "agentOn"; agentId: string }
  | { type: "restart" }
  | { type: "task"; task: Task }
  | { type: "meeting"; meeting: Meeting }
  | { type: "fileJob"; job: FileJob }
  | { type: "release"; productId: string; version?: string }
  | { type: "deploy"; productId: string; env: EnvId; version?: string }
  | { type: "rollback"; productId: string }
  | { type: "forget"; memoryId: string }
  | { type: "grant"; agentId: string; resource: string };

/** Which desk of the Approval Center a request belongs to. */
export type Area = "permission" | "memory" | "development" | "financial" | "deployment";

/** A file change the Boss approved. The Agent Browser carries it out, then removes it here. */
export type FileJob =
  | { id: string; type: "deleteFile"; projectId: string; path: string }
  | { id: string; type: "deleteProject"; projectId: string; name: string };

export type Approval = {
  id: string;
  title: string;
  kind: "agent" | "critical" | "financial";
  from: string;
  detail: string;
  amount?: number;
  status: "pending" | "approved" | "rejected" | "changes" | "expired";
  /** Set when the request names its desk; otherwise it is worked out from kind and effect. */
  area?: Area;
  /** Missing means normal. High is shown first in every inbox. */
  priority?: Priority;
  /** Who must decide. AYRA decides only inside the authority the Boss gave her. */
  to?: "ayra" | "boss";
  note: string;
  createdAt: string;
  decidedAt?: string;
  effect?: Effect;
  example?: boolean;
};

export type Transaction = {
  id: string;
  type: "in" | "out";
  label: string;
  category: string;
  amount: number;
  date: string;
  example?: boolean;
};

export type Invoice = {
  id: string;
  number: string;
  client: string;
  item: string;
  amount: number;
  due: string;
  status: "draft" | "sent" | "paid" | "refunded";
  reminded?: boolean;
  example?: boolean;
};

export type Subscription = {
  id: string;
  client: string;
  plan: string;
  amount: number;
  cycle: "month" | "year";
  next: string;
  active: boolean;
  example?: boolean;
};

export type ActionItem = { id: string; text: string; owner: string; done: boolean };
/** One thing said in a meeting, written down with who said it. */
export type Remark = { id: string; who: string; text: string; at: string };

export type Meeting = {
  id: string;
  title: string;
  at: string;
  minutes: number;
  guests: string[];
  agenda: string;
  notes: string;
  decisions: string[];
  actions: ActionItem[];
  /** The discussion, oldest first. Missing means nothing was written down. */
  thread?: Remark[];
  held: boolean;
  example?: boolean;
};

export type TaskStatus = "queued" | "doing" | "blocked" | "failed" | "review" | "done";

export type Task = {
  id: string;
  title: string;
  owner: string;
  due: string;
  after: string;
  status: TaskStatus;
  retries: number;
  createdAt: string;
  projectId?: string;
  /** Missing means normal. High goes first in every list. */
  priority?: Priority;
  /** Set from an agent's side bar: how often it comes back, at what time, and whether it is on hold. */
  repeat?: Repeat;
  time?: string;
  paused?: boolean;
  example?: boolean;
};

export type Priority = "high" | "normal" | "low";
export type Repeat = "daily" | "weekly" | "monthly";
export type EngineId = "copilot" | "local" | "claude" | "codex" | "cloud";
/** How one agent works: on its own or asking first, whether it is running, and which AI it thinks with. */
export type Assist = { mode: "auto" | "manual"; running: boolean; engine: EngineId | "" };

export type Project = {
  id: string;
  name: string;
  goal: string;
  requirements: string;
  research: string;
  /** The planned steps, in order. Each can be turned into a task. */
  plan: string[];
  deadline: string;
  status: "planning" | "active" | "paused" | "done";
  team: string[];
  example?: boolean;
};

export type Check = "wait" | "pass" | "fail";
export type GateId = "tests" | "security" | "quality" | "requirements";
export type EnvId = "development" | "staging" | "production";

/** One piece of software on its way from verified source to a released package. */
export type Product = {
  id: string;
  name: string;
  projectId: string;
  version: string;
  spec: string;
  modules: string[];
  deps: { name: string; version: string; ok: boolean }[];
  assembled: boolean;
  build: Check;
  gates: Record<GateId, Check>;
  packaged: boolean;
  release: "none" | "candidate" | "approved" | "rejected";
  notes: string;
  /** The version running in each environment, or "" when nothing is there. */
  env: Record<EnvId, string>;
  history: { version: string; env: EnvId; at: string; note: string }[];
  /** What the server needs, written down until a real server is connected. */
  setup?: { domain: string; vars: string; migrations: string };
  backups?: { version: string; at: string }[];
  example?: boolean;
};

/** Something an agent found while inspecting, analysing or testing a project. */
export type Finding = {
  id: string;
  kind: "reverse" | "code" | "test";
  projectId: string;
  agentId: string;
  title: string;
  detail: string;
  level: Level;
  example?: boolean;
};

export type Person = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  department: string;
  active: boolean;
  example?: boolean;
};

export type Access = "none" | "view" | "manage";
export type Role = { id: string; name: string; access: Record<ModuleId, Access> };
export type Department = { id: string; name: string; modules: ModuleId[] };

export type Memory = {
  id: string;
  scope: string;
  text: string;
  at: string;
  shared: string[];
  /** Short-term is for the work in hand; missing means long-term. */
  term?: "short" | "long";
  /** What it is about; missing means the agent itself. */
  about?: "agent" | "project" | "customer";
  /** Earlier wordings, oldest first, kept every time the memory is changed. */
  versions?: { text: string; at: string }[];
};
export type VaultKey = {
  id: string;
  url: string;
  label: string;
  login: string;
  icon?: string;
  access: string[];
  at: string;
  /** The agent may use this login without asking each time. */
  auto?: boolean;
  /** Whether the website answered the last time it was tested. */
  tested?: "ok" | "fail";
};

export type ChatLine = {
  id: string;
  who: "boss" | "ayra";
  text: string;
  at: string;
  view?: string;
  /** Who the Boss was working with; missing means AYRA. */
  with?: string;
};
export type AppError = { id: string; at: string; text: string };

export type PaneId = "main" | "split";
export type ToolId =
  "files" | "search" | "projects" | "tabs" | "git" | "key" | "brain" | "extensions" | "settings";
export type DockId = "terminal" | "console" | "page" | "activity";
export type ExtensionId = "lines" | "wrap" | "complete" | "check" | "tidy";

export type WorkTab = {
  id: string;
  pane: PaneId;
  kind: "start" | "web" | "file" | "preview";
  /** Addresses visited in a web tab, and which one is showing. */
  history: string[];
  at: number;
  title: string;
  projectId: string;
  path: string;
};

export type BrowserState = {
  on: boolean;
  projects: { id: string; name: string; createdAt: string }[];
  projectId: string;
  tabs: WorkTab[];
  active: Record<PaneId, string>;
  focus: PaneId;
  tool: ToolId | null;
  dock: DockId | null;
  saved: { url: string; title: string }[];
  ext: Record<ExtensionId, boolean>;
  jobs: FileJob[];
};

export type State = {
  browser: BrowserState;
  /** Who the Boss is working with in AYRA's panel: "ayra" or an agent's id. */
  talkTo: string;
  bossName: string;
  currency: string;
  agents: Agent[];
  links: string[];
  people: Person[];
  roles: Role[];
  departments: Department[];
  power: {
    system: boolean;
    emergency: boolean;
    modules: Record<ModuleId, boolean>;
    /** Agents that were on when the kill switch was used, so recovery can restore them. */
    paused: string[];
  };
  rules: { agentStart: boolean; meetings: boolean; tasks: boolean };
  workflows: { rejected: boolean; overdue: boolean; actions: boolean; retry: boolean };
  approvals: Approval[];
  transactions: Transaction[];
  invoices: Invoice[];
  subscriptions: Subscription[];
  meetings: Meeting[];
  tasks: Task[];
  projects: Project[];
  products: Product[];
  findings: Finding[];
  /** Per agent id ("ayra" included); a missing entry means auto, stopped, no AI chosen. */
  assist: Record<string, Assist>;
  /** Ids of the login providers the Boss approved. */
  connected: string[];
  keyOn: boolean;
  brainOn: boolean;
  keys: VaultKey[];
  memories: Memory[];
  events: BossEvent[];
  errors: AppError[];
  chat: ChatLine[];
  seenAt: string;
  examples: boolean;
  tabs: string[];
  prefs: {
    side: "left" | "right";
    ayraOpen: boolean;
    sound: boolean;
    volume: number;
    voice: boolean;
    motion: boolean;
  };
};
