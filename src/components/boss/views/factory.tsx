import { useState } from "react";

import { Button } from "@/components/ui/button";
import { briefing } from "@/lib/boss/ayra";
import {
  agentState,
  bottlenecks,
  insights,
  projectProgress,
  STATE_TONE,
  type AgentState,
} from "@/lib/boss/factory";
import { day, dayKey, uid } from "@/lib/boss/fmt";
import { useGo, useTell } from "@/lib/boss/nav";
import { newTask, useBoss } from "@/lib/boss/store";
import type { Project } from "@/lib/boss/types";
import { cn } from "@/lib/utils";

import {
  Bar,
  Chips,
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
  Tabs,
  type Field,
  type Tone,
} from "../kit";
import { MeetingsView } from "./meetings";
import { MonitorView } from "./monitor";
import { EventList } from "./reports";
import { RolesView } from "./roles";
import { TasksView } from "./tasks";

export function FactoryView({ sub, tab }: { sub: string; tab: string }) {
  switch (sub) {
    case "organization":
      return (
        <Tabs
          base="factory/organization"
          tab={tab}
          label="Organization pages"
          tabs={[
            { id: "structure", name: "Hierarchy", node: <Organization /> },
            { id: "departments", name: "Departments", node: <RolesView sub="departments" /> },
          ]}
        />
      );
    case "projects":
      return <Projects />;
    case "planning":
      return <Planning />;
    case "meetings":
      return (
        <Tabs
          base="factory/meetings"
          tab={tab}
          label="Meeting pages"
          tabs={[
            { id: "calendar", name: "Calendar", node: <MeetingsView sub="calendar" /> },
            { id: "list", name: "Meeting records", node: <MeetingsView sub="list" /> },
            {
              id: "followups",
              name: "Decisions & follow-ups",
              node: <MeetingsView sub="followups" />,
            },
          ]}
        />
      );
    case "tasks":
      return (
        <Tabs
          base="factory/tasks"
          tab={tab}
          label="Task pages"
          tabs={[
            { id: "board", name: "Board", node: <TasksView sub="board" /> },
            { id: "recovery", name: "Failed & blocked", node: <TasksView sub="recovery" /> },
            {
              id: "workflows",
              name: "Automatic distribution",
              node: <TasksView sub="workflows" />,
            },
          ]}
        />
      );
    case "monitor":
      return (
        <Tabs
          base="factory/monitor"
          tab={tab}
          label="Monitoring pages"
          tabs={[
            { id: "agents", name: "Who is doing what", node: <MonitorView sub="agents" /> },
            { id: "bottlenecks", name: "Bottlenecks & risks", node: <Bottlenecks /> },
            { id: "activity", name: "Activity log", node: <Activity /> },
            { id: "live", name: "Live health", node: <MonitorView sub="live" /> },
            { id: "services", name: "Services", node: <MonitorView sub="services" /> },
            { id: "errors", name: "Errors", node: <MonitorView sub="errors" /> },
          ]}
        />
      );
    case "intelligence":
      return <Intelligence />;
    default:
      return <Dashboard />;
  }
}

const P_STATUS: Record<Project["status"], { name: string; tone: Tone }> = {
  planning: { name: "Planning", tone: "iris" },
  active: { name: "Active", tone: "mint" },
  paused: { name: "Paused", tone: "plain" },
  done: { name: "Completed", tone: "lime" },
};

function Dashboard() {
  const s = useBoss();
  const go = useGo();
  const states = s.agents.map((a) => agentState(s, a));
  const count = (st: AgentState) => states.filter((x) => x === st).length;
  const open = s.tasks.filter((t) => t.status !== "done");
  const stuck = open.filter((t) => t.status === "failed" || t.status === "blocked").length;
  const health = s.tasks.length
    ? Math.round(((s.tasks.length - stuck) / s.tasks.length) * 100)
    : 100;
  const order: AgentState[] = ["Active", "Idle", "Busy", "Failed", "Completed", "Off"];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 @xl:gap-4 @4xl:grid-cols-4">
        <Stat
          name="Projects"
          value={s.projects.length}
          note={`${s.projects.filter((p) => p.status === "active").length} active`}
        />
        <Stat
          name="Agents"
          value={s.agents.length}
          note={`${s.agents.filter((a) => a.on).length} switched on`}
        />
        <Stat
          name="Open tasks"
          value={open.length}
          note={stuck ? `${stuck} stuck` : "None stuck"}
        />
        <Stat
          name="Factory health"
          value={`${health}%`}
          note="Share of tasks not failed or blocked"
        />
      </div>
      <Glass title="Agent status" note="Counted from each agent's tasks right now.">
        <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-6">
          {order.map((st) => (
            <li key={st} className="well rounded-xl p-4">
              <Pill tone={STATE_TONE[st]}>{st}</Pill>
              <p className="numeral mt-3 text-5xl">{count(st)}</p>
            </li>
          ))}
        </ul>
      </Glass>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass
          title="Projects"
          action={
            <Button size="sm" variant="ghost" onClick={() => go("factory/projects")}>
              Manage
            </Button>
          }
        >
          {s.projects.length === 0 ? (
            <Empty>No projects yet. Start one in Project Management.</Empty>
          ) : (
            <ul>
              {s.projects.map((p) => {
                const pr = projectProgress(s, p.id);
                return (
                  <Row
                    key={p.id}
                    title={p.name}
                    tag={<Pill tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].name}</Pill>}
                    detail={
                      <>
                        {pr.done} of {pr.total} tasks done. {p.deadline && `Due ${day(p.deadline)}`}
                        <span className="mt-2 block">
                          <Bar percent={pr.percent} />
                        </span>
                      </>
                    }
                  />
                );
              })}
            </ul>
          )}
        </Glass>
        <Glass
          title="Agents right now"
          action={
            <Button size="sm" variant="ghost" onClick={() => go("factory/monitor")}>
              Live monitor
            </Button>
          }
        >
          <ul>
            {s.agents.map((a) => {
              const st = agentState(s, a);
              const doing = s.tasks.find((t) => t.owner === a.id && t.status === "doing");
              return (
                <Row
                  key={a.id}
                  lead={<Monogram name={a.name} on={a.on} />}
                  title={a.name}
                  tag={<Pill tone={STATE_TONE[st]}>{st}</Pill>}
                  detail={doing ? doing.title : a.role}
                />
              );
            })}
          </ul>
        </Glass>
      </div>
    </div>
  );
}

function Organization() {
  const { agents, departments, change } = useBoss();
  const nameOf = (id?: string) =>
    id === "ayra" || !id ? "AYRA" : (agents.find((a) => a.id === id)?.name ?? "AYRA");
  const groups = [
    ...departments.map((d) => ({ ...d, members: agents.filter((a) => a.dept === d.id) })),
    {
      id: "",
      name: "No department",
      members: agents.filter((a) => !departments.some((d) => d.id === a.dept)),
    },
  ].filter((g) => g.members.length || g.id);
  return (
    <div className="space-y-4">
      <Glass>
        <div className="flex flex-wrap items-center gap-4">
          <Monogram name="Boss" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Boss</p>
            <p className="text-sm text-muted-foreground">Final authority over the whole factory.</p>
          </div>
          <span aria-hidden className="text-muted-foreground">
            ↓
          </span>
          <Monogram name="AYRA" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">AYRA, AI CEO</p>
            <p className="text-sm text-muted-foreground">
              Runs the factory and leads every department head.
            </p>
          </div>
        </div>
      </Glass>
      <div className="grid gap-4 @3xl:grid-cols-2">
        {groups.map((g) => (
          <Glass
            key={g.id || "none"}
            title={g.name}
            note={g.members.length === 1 ? "1 agent" : `${g.members.length} agents`}
          >
            {g.members.length === 0 ? (
              <Empty>No agent is in this department yet.</Empty>
            ) : (
              <ul>
                {g.members.map((a) => (
                  <Row
                    key={a.id}
                    lead={<Monogram name={a.name} on={a.on} />}
                    title={a.name}
                    detail={`${a.role}. Reports to ${nameOf(a.lead)}`}
                  >
                    <FormDialog
                      title={`Assign ${a.name}`}
                      submit="Save"
                      trigger={
                        <Button size="sm" variant="ghost">
                          Assign
                        </Button>
                      }
                      fields={[
                        {
                          name: "dept",
                          label: "Department",
                          type: "select",
                          value: a.dept ?? departments[0]?.id ?? "",
                          options: departments.map((d) => ({ value: d.id, label: d.name })),
                        },
                        {
                          name: "lead",
                          label: "Works under",
                          type: "select",
                          value: a.lead ?? "ayra",
                          options: [
                            { value: "ayra", label: "AYRA" },
                            ...agents
                              .filter((x) => x.id !== a.id)
                              .map((x) => ({ value: x.id, label: x.name })),
                          ],
                        },
                      ]}
                      onSubmit={(v) =>
                        change("agents", `Assigned ${a.name} under ${nameOf(v["lead"])}`, (s) => {
                          const x = s.agents.find((y) => y.id === a.id);
                          if (!x) return;
                          x.dept = v["dept"] ?? "";
                          x.lead = v["lead"] || "ayra";
                        })
                      }
                    />
                  </Row>
                ))}
              </ul>
            )}
          </Glass>
        ))}
      </div>
    </div>
  );
}

function Projects() {
  const s = useBoss();
  const { change } = s;
  const fields = (p?: Project): Field[] => [
    { name: "name", label: "Project name", required: true, value: p?.name ?? "" },
    { name: "goal", label: "Goal", value: p?.goal ?? "" },
    {
      name: "requirements",
      label: "Requirements, one per line",
      type: "textarea",
      value: p?.requirements ?? "",
    },
    { name: "deadline", label: "Deadline", type: "date", value: p?.deadline ?? "" },
  ];
  const patch = (id: string, text: string, fn: (p: Project) => void) =>
    change("factory", text, (d) => {
      const x = d.projects.find((y) => y.id === id);
      if (x) fn(x);
    });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-sm text-muted-foreground">
          Several agents can work on one project at the same time. Pick the team on each project.
        </p>
        <FormDialog
          title="New project"
          submit="Create project"
          trigger={<Button size="sm">New project</Button>}
          fields={fields()}
          onSubmit={(v) =>
            change(
              "factory",
              `Created the project ${v["name"]}`,
              (d) =>
                void d.projects.unshift({
                  id: uid(),
                  name: v["name"] ?? "",
                  goal: v["goal"] ?? "",
                  requirements: v["requirements"] ?? "",
                  research: "",
                  plan: [],
                  deadline: v["deadline"] ?? "",
                  status: "planning",
                  team: [],
                }),
            )
          }
        />
      </div>
      {s.projects.length === 0 && (
        <Empty>No projects yet. Create one, or tell AYRA what you want built.</Empty>
      )}
      {s.projects.map((p) => {
        const pr = projectProgress(s, p.id);
        const late = p.status !== "done" && p.deadline && p.deadline < dayKey(new Date());
        return (
          <article key={p.id} className="glass rounded-2xl p-5">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0 flex-1 basis-60">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].name}</Pill>
                  {late && <Pill tone="red">Past deadline</Pill>}
                  <ExampleTag show={p.example} />
                </div>
                <h3 className="mt-3 text-xl font-semibold break-words">{p.name}</h3>
                {p.goal && <p className="mt-1 max-w-[60ch] text-muted-foreground">{p.goal}</p>}
                <p className="mt-2 text-sm text-muted-foreground">
                  {p.deadline ? `Deadline ${day(p.deadline)}` : "No deadline"}. {pr.done} of{" "}
                  {pr.total} tasks done.
                </p>
              </div>
              <Choice
                small
                label={`Status of ${p.name}`}
                value={p.status}
                onChange={(st) =>
                  patch(p.id, `${p.name} is now ${P_STATUS[st].name.toLowerCase()}`, (x) => {
                    x.status = st;
                  })
                }
                options={(Object.keys(P_STATUS) as Project["status"][]).map((id) => ({
                  id,
                  name: P_STATUS[id].name,
                }))}
              />
            </div>
            <div className="mt-4">
              <Bar percent={pr.percent} />
            </div>
            <p className="mt-5 mb-2 text-sm font-semibold">Team</p>
            <Chips
              label={`Team of ${p.name}`}
              options={s.agents.map((a) => ({ id: a.id, name: a.name }))}
              picked={p.team}
              onToggle={(id) => {
                const a = s.agents.find((x) => x.id === id);
                const inTeam = p.team.includes(id);
                patch(
                  p.id,
                  `${inTeam ? "Took" : "Put"} ${a?.name ?? "an agent"} ${inTeam ? "off" : "on"} ${p.name}`,
                  (x) => {
                    x.team = inTeam ? x.team.filter((t) => t !== id) : [...x.team, id];
                  },
                );
              }}
            />
            <div className="mt-5 flex flex-wrap gap-2">
              <FormDialog
                title={`Edit ${p.name}`}
                submit="Save"
                trigger={
                  <Button size="sm" variant="secondary">
                    Edit
                  </Button>
                }
                fields={fields(p)}
                onSubmit={(v) =>
                  patch(p.id, `Updated the project ${v["name"]}`, (x) => {
                    x.name = v["name"] ?? x.name;
                    x.goal = v["goal"] ?? "";
                    x.requirements = v["requirements"] ?? "";
                    x.deadline = v["deadline"] ?? "";
                  })
                }
              />
              <SureButton
                onSure={() =>
                  change(
                    "factory",
                    `Removed the project ${p.name}`,
                    (d) => void (d.projects = d.projects.filter((x) => x.id !== p.id)),
                    "warn",
                  )
                }
              >
                Remove
              </SureButton>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Lets a page work on one project at a time. */
export function useProject() {
  const projects = useBoss((s) => s.projects);
  const [id, setId] = useState("");
  const project = projects.find((p) => p.id === id) ?? projects[0];
  const picker = project && (
    <Choice
      label="Project"
      value={project.id}
      onChange={setId}
      options={projects.map((p) => ({ id: p.id, name: p.name }))}
    />
  );
  return { project, picker };
}

function Planning() {
  const s = useBoss();
  const { change } = s;
  const go = useGo();
  const { project: p, picker } = useProject();
  if (!p)
    return (
      <Empty
        action={<Button onClick={() => go("factory/projects")}>Open Project Management</Button>}
      >
        Planning starts from a project. Create one first.
      </Empty>
    );
  const patch = (text: string, fn: (x: Project) => void) =>
    change("factory", text, (d) => {
      const x = d.projects.find((y) => y.id === p.id);
      if (x) fn(x);
    });
  const reqs = p.requirements.split("\n").filter(Boolean);
  const hasTask = (step: string) => s.tasks.some((t) => t.projectId === p.id && t.title === step);
  return (
    <div className="space-y-4">
      {picker}
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Glass
          title="Requirements analysis"
          action={
            <FormDialog
              title="Requirements"
              submit="Save"
              trigger={
                <Button size="sm" variant="ghost">
                  Edit
                </Button>
              }
              fields={[
                {
                  name: "requirements",
                  label: "One requirement per line",
                  type: "textarea",
                  value: p.requirements,
                },
              ]}
              onSubmit={(v) =>
                patch(`Updated the requirements of ${p.name}`, (x) => {
                  x.requirements = v["requirements"] ?? "";
                })
              }
            />
          }
        >
          {reqs.length ? (
            <ol className="space-y-2.5">
              {reqs.map((r, i) => (
                <li key={r} className="flex gap-3">
                  <span className="numeral text-xl text-muted-foreground">{i + 1}</span>
                  <span className="pt-0.5 break-words">{r}</span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No requirements written yet.</Empty>
          )}
        </Glass>
        <Glass
          title="Research & feasibility"
          action={
            <FormDialog
              title="Research notes"
              submit="Save"
              trigger={
                <Button size="sm" variant="ghost">
                  Edit
                </Button>
              }
              fields={[
                {
                  name: "research",
                  label: "What was found, and whether it can be built",
                  type: "textarea",
                  value: p.research,
                },
              ]}
              onSubmit={(v) =>
                patch(`Updated the research on ${p.name}`, (x) => {
                  x.research = v["research"] ?? "";
                })
              }
            />
          }
        >
          {p.research ? (
            <p className="leading-relaxed break-words whitespace-pre-line">{p.research}</p>
          ) : (
            <Empty>The Research Agent's findings and the feasibility study go here.</Empty>
          )}
        </Glass>
      </div>
      <Glass
        title="Architecture plan & task breakdown"
        note="The project split into steps, in order. Turn a step into a task to hand it to an agent."
        action={
          <FormDialog
            title="Add a step"
            submit="Add step"
            trigger={<Button size="sm">Add step</Button>}
            fields={[{ name: "step", label: "What has to be done", required: true }]}
            onSubmit={(v) =>
              patch(`Added a plan step to ${p.name}`, (x) => void x.plan.push(v["step"] ?? ""))
            }
          />
        }
      >
        {p.plan.length === 0 ? (
          <Empty>No steps yet. Add the first one.</Empty>
        ) : (
          <ol>
            {p.plan.map((step, i) => (
              <Row
                key={`${step}-${i}`}
                lead={<span className="numeral w-8 text-2xl text-muted-foreground">{i + 1}</span>}
                title={step}
                tag={hasTask(step) ? <Pill tone="mint">Task created</Pill> : undefined}
              >
                {!hasTask(step) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      change(
                        "tasks",
                        `Added task "${step}" for ${p.name}`,
                        (d) => void d.tasks.unshift(newTask({ title: step, projectId: p.id })),
                      )
                    }
                  >
                    Turn into task
                  </Button>
                )}
                <SureButton
                  onSure={() =>
                    patch(`Removed a plan step from ${p.name}`, (x) => void x.plan.splice(i, 1))
                  }
                >
                  Remove
                </SureButton>
              </Row>
            ))}
          </ol>
        )}
      </Glass>
    </div>
  );
}

function Activity() {
  const events = useBoss((s) => s.events);
  return (
    <Glass title="Activity log" note="The latest 40 things done in the factory, newest first.">
      {events.length ? (
        <EventList events={events.slice(0, 40)} />
      ) : (
        <Empty>What the Boss, AYRA and the agents do appears here as it happens.</Empty>
      )}
    </Glass>
  );
}

function Bottlenecks() {
  const s = useBoss();
  const go = useGo();
  const today = dayKey(new Date());
  const stuck = bottlenecks(s, today);
  const risks = insights(s, today).filter(
    (i) => (i.level === "warn" || i.level === "critical") && i.view.startsWith("factory/"),
  );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Bottlenecks" note="Where work is held up right now.">
        {stuck.length === 0 ? (
          <Empty>Nothing is held up. No task is stuck, late or waiting on a stuck one.</Empty>
        ) : (
          <ul>
            {stuck.map((b) => (
              <Row
                key={b.id}
                title={b.title}
                detail={b.detail}
                tag={
                  <Pill tone={b.level === "critical" ? "red" : "lime"}>
                    {b.level === "critical" ? "Failed" : "Slowing"}
                  </Pill>
                }
              />
            ))}
          </ul>
        )}
        {stuck.length > 0 && (
          <Button
            className="mt-4"
            size="sm"
            variant="secondary"
            onClick={() => go("factory/tasks")}
          >
            Open the task board
          </Button>
        )}
      </Glass>
      <Glass title="Project risks" note="Projects that may miss their goal as things stand.">
        {risks.length === 0 ? (
          <Empty>No project is at risk.</Empty>
        ) : (
          <ul>
            {risks.map((i) => (
              <Row
                key={i.id}
                title={i.title}
                detail={i.detail}
                tag={<Pill tone={LEVEL[i.level].tone}>{LEVEL[i.level].name}</Pill>}
              >
                <Button size="sm" variant="secondary" onClick={() => go(i.view)}>
                  Open
                </Button>
              </Row>
            ))}
          </ul>
        )}
      </Glass>
    </div>
  );
}

const LEVEL = {
  critical: { name: "Emergency", tone: "red" },
  warn: { name: "Risk", tone: "lime" },
  good: { name: "Ready", tone: "mint" },
  info: { name: "Suggestion", tone: "plain" },
} as const;

function Intelligence() {
  const s = useBoss();
  const go = useGo();
  const tell = useTell();
  const list = insights(s, dayKey(new Date()));
  return (
    <div className="space-y-4">
      <Glass>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <h3 className="text-xl font-semibold">AYRA's reading of the factory</h3>
            <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{briefing(s)}</p>
          </div>
          <Button variant="lime" onClick={() => tell("Brief me")}>
            Hear it from AYRA
          </Button>
        </div>
      </Glass>
      <Glass
        title="Recommendations, risks and alerts"
        note="Worked out from the projects, tasks, approvals and builds as they stand now."
      >
        {list.length === 0 ? (
          <Empty>Nothing to flag. Every project, task and build looks healthy.</Empty>
        ) : (
          <ul>
            {list.map((i) => (
              <Row
                key={i.id}
                title={i.title}
                detail={i.detail}
                tag={<Pill tone={LEVEL[i.level].tone}>{LEVEL[i.level].name}</Pill>}
                lead={
                  <span
                    aria-hidden
                    className={cn(
                      "size-2.5 shrink-0 rounded-full",
                      i.level === "critical"
                        ? "bg-destructive"
                        : i.level === "warn"
                          ? "bg-lime"
                          : i.level === "good"
                            ? "bg-mint"
                            : "bg-muted-foreground",
                    )}
                  />
                }
              >
                <Button size="sm" variant="secondary" onClick={() => go(i.view)}>
                  Open
                </Button>
              </Row>
            ))}
          </ul>
        )}
      </Glass>
    </div>
  );
}
