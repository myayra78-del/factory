import { Code2, FolderTree, Globe, SquareTerminal, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { agentState, STATE_TONE } from "@/lib/boss/factory";
import { uid } from "@/lib/boss/fmt";
import { memoriesFor } from "@/lib/boss/memory";
import { RESOURCES, TOOLS } from "@/lib/boss/modules";
import { useGo } from "@/lib/boss/nav";
import { useBoss } from "@/lib/boss/store";
import type { Finding, TaskStatus } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Monogram,
  Pill,
  Row,
  Stat,
  SureButton,
  SwitchRow,
} from "../kit";
import { AgentsView } from "./agents";
import { EventList } from "./reports";

export function WorkspaceView({ sub }: { sub: string; tab: string }) {
  if (sub in TOOL_PAGES) return <ToolPage id={sub as keyof typeof TOOL_PAGES} />;
  if (sub in FINDING_PAGES) return <Findings kind={sub as keyof typeof FINDING_PAGES} />;
  if (sub === "tools") return <ToolAccess />;
  return <AgentWorkspace />;
}

export function useAgent() {
  const agents = useBoss((s) => s.agents);
  const [id, setId] = useState("");
  const agent = agents.find((a) => a.id === id) ?? agents[0];
  const picker = agent && (
    <Choice
      label="Agent"
      value={agent.id}
      onChange={setId}
      options={agents.map((a) => ({ id: a.id, name: a.name }))}
    />
  );
  return { agents, agent, picker };
}

const TASK_WORDS: Record<TaskStatus, string> = {
  queued: "In the queue",
  doing: "In progress",
  review: "To check",
  blocked: "Blocked",
  failed: "Failed",
  done: "Done",
};

function AgentWorkspace() {
  const s = useBoss();
  const go = useGo();
  const { agent: a, picker } = useAgent();
  if (!a) return <Empty>Add an agent first, in Agent Management.</Empty>;
  const st = agentState(s, a);
  const projects = s.projects.filter((p) => p.team.includes(a.id));
  const tasks = s.tasks.filter((t) => t.owner === a.id && t.status !== "done");
  const tools = TOOLS.filter((t) => a.tools[t]);
  const history = s.events.filter((e) => e.actor === a.name || e.text.includes(a.name)).slice(0, 8);
  return (
    <div className="space-y-4">
      {picker}
      <Glass>
        <div className="flex flex-wrap items-center gap-4">
          <Monogram name={a.name} on={a.on} />
          <div className="min-w-0 flex-1 basis-56">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-2xl font-semibold">{a.name}'s workspace</h3>
              <Pill tone={STATE_TONE[st]}>{st}</Pill>
            </div>
            <p className="mt-1 max-w-[60ch] text-muted-foreground">
              {a.role} Agent. Its files, tools and history are kept apart from every other agent's.
            </p>
          </div>
          <Button onClick={() => go("browser")}>Open the workspace</Button>
        </div>
      </Glass>
      <div className="grid grid-cols-2 gap-3 @xl:gap-4 @4xl:grid-cols-4">
        <Stat name="Projects" value={projects.length} />
        <Stat name="Open tasks" value={tasks.length} />
        <Stat name="Tools allowed" value={tools.length} note={`of ${TOOLS.length}`} />
        <Stat
          name="Memories"
          value={memoriesFor(s.memories, a.id).length}
          note="Its own and shared with it"
        />
      </div>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass title="Assigned work">
          {projects.length + tasks.length === 0 ? (
            <Empty>Nothing assigned. Put {a.name} on a project team or give it a task.</Empty>
          ) : (
            <ul>
              {projects.map((p) => (
                <Row
                  key={p.id}
                  title={p.name}
                  detail={p.goal}
                  tag={<Pill tone="iris">Project</Pill>}
                />
              ))}
              {tasks.map((t) => (
                <Row key={t.id} title={t.title} tag={<Pill>{TASK_WORDS[t.status]}</Pill>} />
              ))}
            </ul>
          )}
        </Glass>
        <Glass title="Execution history">
          {history.length ? (
            <EventList events={history} />
          ) : (
            <Empty>What {a.name} does will be recorded here.</Empty>
          )}
        </Glass>
      </div>
      <Glass title="Tools in this workspace" note="Change them under Agent Tool Access.">
        <div className="flex flex-wrap gap-2">
          {tools.length ? (
            tools.map((t) => (
              <Pill key={t} tone="mint">
                {t}
              </Pill>
            ))
          ) : (
            <p className="text-sm text-muted-foreground">No tools allowed yet.</p>
          )}
        </div>
      </Glass>
    </div>
  );
}

const TOOL_PAGES: Record<
  "browser" | "terminal" | "files" | "editor",
  { tool: string; Icon: LucideIcon; title: string; line: string; can: string[] }
> = {
  browser: {
    tool: "Browser",
    Icon: Globe,
    title: "AI Browser",
    line: "Agents open websites, read documentation and inspect web applications.",
    can: [
      "Open websites in tabs",
      "Documentation and online research",
      "Inspect and test web applications",
      "Browsing controlled by the agent",
    ],
  },
  terminal: {
    tool: "Terminal",
    Icon: SquareTerminal,
    title: "Terminal & Command Center",
    line: "Agents run commands and read the output and errors.",
    can: [
      "Run commands",
      "Inspect the runtime and environment",
      "Build, test and debugging commands",
      "Output and error tracking",
    ],
  },
  files: {
    tool: "Files",
    Icon: FolderTree,
    title: "File Explorer",
    line: "The repository and folders of each project.",
    can: [
      "Repository and folder structure",
      "Inspect and search files",
      "File relationships",
      "Project organization",
    ],
  },
  editor: {
    tool: "Code",
    Icon: Code2,
    title: "Code Editor",
    line: "Agents read, write and reshape source code.",
    can: [
      "Read and edit source code",
      "Generate and refactor code",
      "Syntax checking",
      "Move around the code",
    ],
  },
};

function ToolPage({ id }: { id: keyof typeof TOOL_PAGES }) {
  const { agents, browser, change } = useBoss();
  const go = useGo();
  const page = TOOL_PAGES[id];
  return (
    <div className="space-y-4">
      <Glass>
        <div className="flex flex-wrap items-center gap-5">
          <span className="well grid size-20 shrink-0 place-items-center rounded-2xl">
            <page.Icon aria-hidden className="size-9 text-mint" strokeWidth={1.6} />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <h3 className="text-2xl font-semibold">{page.title}</h3>
            <p className="mt-1 max-w-[56ch] text-muted-foreground">{page.line}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {browser.projects.length === 1 ? "1 project" : `${browser.projects.length} projects`}{" "}
              and {browser.tabs.length === 1 ? "1 open tab" : `${browser.tabs.length} open tabs`} on
              this device.
            </p>
          </div>
          <Button
            variant="lime"
            className="h-11 px-5"
            onClick={() => {
              useBoss.getState().quiet((s) => {
                s.browser.dock = id === "terminal" ? "terminal" : null;
                s.browser.tool = id === "files" || id === "editor" ? "files" : null;
              });
              go("browser");
            }}
          >
            Open {page.title}
          </Button>
        </div>
      </Glass>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass title="What it does">
          <ul>
            {page.can.map((c) => (
              <Row key={c} title={c} />
            ))}
          </ul>
        </Glass>
        <Glass title="Which agents may use it">
          <ul>
            {agents.map((a) => (
              <SwitchRow
                key={a.id}
                lead={<Monogram name={a.name} on={a.on} />}
                title={a.name}
                detail={a.role}
                on={!!a.tools[page.tool]}
                onChange={(on) =>
                  change("agents", `${a.name}: ${page.tool} ${on ? "on" : "off"}`, (s) => {
                    const x = s.agents.find((y) => y.id === a.id);
                    if (x) x.tools[page.tool] = on;
                  })
                }
              />
            ))}
          </ul>
        </Glass>
      </div>
    </div>
  );
}

const FINDING_PAGES: Record<
  "reverse" | "code" | "testing",
  { kind: Finding["kind"]; title: string; note: string; covers: string[]; empty: string }
> = {
  reverse: {
    kind: "reverse",
    title: "What the Scanner Agent found",
    note: "A full inspection of existing software: its features, modules and structure.",
    covers: [
      "Existing features and modules",
      "Application architecture",
      "Frontend, backend, APIs and database",
      "Missing features and compatibility gaps",
    ],
    empty: "No inspection yet. Findings appear here once an agent has scanned an existing project.",
  },
  code: {
    kind: "code",
    title: "Code findings",
    note: "Quality, duplicates, dead code, dependencies and history.",
    covers: [
      "Code quality analysis",
      "Duplicate and dead code",
      "Dependency mapping",
      "Call graphs and Git history",
    ],
    empty: "No analysis yet. Findings appear here once an agent has read the code.",
  },
  testing: {
    kind: "test",
    title: "Bugs and test results",
    note: "Every kind of test an agent runs, and the bugs it finds.",
    covers: [
      "Bug detection and debugging",
      "Unit, integration and end-to-end tests",
      "API, UI and regression tests",
      "Performance and security tests",
    ],
    empty: "No test results yet. They appear here once an agent has tested a project.",
  },
};

const F_LEVEL = {
  critical: { name: "Failed", tone: "red" },
  warn: { name: "Attention", tone: "lime" },
  good: { name: "Passed", tone: "mint" },
  info: { name: "Note", tone: "plain" },
} as const;

function Findings({ kind }: { kind: keyof typeof FINDING_PAGES }) {
  const { findings, projects, agents, change } = useBoss();
  const page = FINDING_PAGES[kind];
  const [pid, setPid] = useState("all");
  const mine = findings.filter((f) => f.kind === page.kind);
  const shown = mine.filter((f) => pid === "all" || f.projectId === pid);
  const count = (l: Finding["level"]) => mine.filter((f) => f.level === l).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 @xl:gap-4 @4xl:grid-cols-4">
        <Stat name="Findings" value={mine.length} />
        <Stat name="Failed" value={count("critical")} />
        <Stat name="Need attention" value={count("warn")} />
        <Stat name="Passed" value={count("good")} />
      </div>
      <div className="grid gap-4 @4xl:grid-cols-[2fr_1fr]">
        <Glass
          title={page.title}
          note={page.note}
          action={
            <FormDialog
              title="Record a finding"
              submit="Save finding"
              trigger={<Button size="sm">Record finding</Button>}
              fields={[
                { name: "title", label: "What was found", required: true },
                { name: "detail", label: "Details", type: "textarea" },
                {
                  name: "projectId",
                  label: "Project",
                  type: "select",
                  options: projects.map((p) => ({ value: p.id, label: p.name })),
                },
                {
                  name: "agentId",
                  label: "Found by",
                  type: "select",
                  options: agents.map((a) => ({ value: a.id, label: a.name })),
                },
                {
                  name: "level",
                  label: "Result",
                  type: "select",
                  value: "info",
                  options: Object.entries(F_LEVEL).map(([value, l]) => ({ value, label: l.name })),
                },
              ]}
              onSubmit={(v) =>
                change(
                  "workspace",
                  `Recorded a finding: ${v["title"]}`,
                  (s) =>
                    void s.findings.unshift({
                      id: uid(),
                      kind: page.kind,
                      title: v["title"] ?? "",
                      detail: v["detail"] ?? "",
                      projectId: v["projectId"] ?? "",
                      agentId: v["agentId"] ?? "",
                      level: (v["level"] as Finding["level"]) || "info",
                    }),
                )
              }
            />
          }
        >
          {projects.length > 0 && (
            <div className="mb-4">
              <Choice
                small
                label="Project"
                value={pid}
                onChange={setPid}
                options={[
                  { id: "all", name: "All projects" },
                  ...projects.map((p) => ({ id: p.id, name: p.name })),
                ]}
              />
            </div>
          )}
          {shown.length === 0 ? (
            <Empty>{page.empty}</Empty>
          ) : (
            <ul>
              {shown.map((f) => (
                <Row
                  key={f.id}
                  title={f.title}
                  tag={
                    <>
                      <Pill tone={F_LEVEL[f.level].tone}>{F_LEVEL[f.level].name}</Pill>
                      <ExampleTag show={f.example} />
                    </>
                  }
                  detail={
                    <>
                      {f.detail}
                      <span className="mt-1 block">
                        {projects.find((p) => p.id === f.projectId)?.name ?? "No project"}, by{" "}
                        {agents.find((a) => a.id === f.agentId)?.name ?? "an agent"}
                      </span>
                    </>
                  }
                >
                  <SureButton
                    onSure={() =>
                      change(
                        "workspace",
                        `Removed a finding: ${f.title}`,
                        (s) => void (s.findings = s.findings.filter((x) => x.id !== f.id)),
                      )
                    }
                  >
                    Remove
                  </SureButton>
                </Row>
              ))}
            </ul>
          )}
        </Glass>
        <Glass title="What is checked">
          <ul>
            {page.covers.map((c) => (
              <Row key={c} title={c} />
            ))}
          </ul>
        </Glass>
      </div>
    </div>
  );
}

function ToolAccess() {
  const { agents, tasks } = useBoss();
  return (
    <div className="space-y-4">
      <AgentsView sub="tools" />
      <Glass
        title="Use across the team"
        note="Tools and resources each agent holds, and its work in hand."
      >
        <ul>
          {agents.map((a) => {
            const tools = TOOLS.filter((t) => a.tools[t]);
            const res = RESOURCES.filter((r) => a.resources?.[r.id]);
            return (
              <Row
                key={a.id}
                lead={<Monogram name={a.name} on={a.on} />}
                title={a.name}
                detail={`${tools.length ? tools.join(", ") : "No tools"}. Resources: ${res.length ? res.map((r) => r.name).join(", ") : "none"}`}
              >
                <Pill>
                  {tasks.filter((t) => t.owner === a.id && t.status !== "done").length} open tasks
                </Pill>
              </Row>
            );
          })}
        </ul>
      </Glass>
    </div>
  );
}
