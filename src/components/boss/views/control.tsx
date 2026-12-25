import { Button } from "@/components/ui/button";
import { agentState, STATE_TONE } from "@/lib/boss/factory";
import { ago, dayTime, nowIso, uid } from "@/lib/boss/fmt";
import { PERMISSIONS, RESOURCES, SKILLS } from "@/lib/boss/modules";
import { useBoss } from "@/lib/boss/store";
import type { Memory } from "@/lib/boss/types";

import {
  Chips,
  Empty,
  FormDialog,
  Glass,
  Monogram,
  Pill,
  Row,
  Stat,
  SwitchRow,
  Tabs,
  type Field,
} from "../kit";
import { AgentsView } from "./agents";
import { PowerView } from "./power";
import { ReportsView } from "./reports";
import { RolesView } from "./roles";
import { useAgent } from "./workspace";

export function ControlView({ sub, tab }: { sub: string; tab: string }) {
  switch (sub) {
    case "profiles":
      return <Profiles />;
    case "powers":
      return <AgentsView sub="skills" />;
    case "permissions":
      return (
        <Tabs
          base="control/permissions"
          tab={tab}
          label="Permission pages"
          tabs={[
            { id: "agents", name: "Agent permissions", node: <Permissions /> },
            { id: "scopes", name: "Module access", node: <RolesView sub="scopes" /> },
            { id: "people", name: "People", node: <RolesView sub="people" /> },
            { id: "roles", name: "People's roles", node: <RolesView sub="access" /> },
          ]}
        />
      );
    case "memory":
      return <MemoryPage />;
    case "resources":
      return <Resources />;
    case "communication":
      return <AgentsView sub="links" />;
    case "audit":
      return (
        <Tabs
          base="control/audit"
          tab={tab}
          label="Audit pages"
          tabs={[
            { id: "history", name: "Activity history", node: <ReportsView sub="audit" /> },
            { id: "performance", name: "Agent performance", node: <Performance /> },
            { id: "reports", name: "Reports", node: <ReportsView sub="summary" /> },
          ]}
        />
      );
    default:
      return (
        <Tabs
          base="control/agents"
          tab={tab}
          label="Agent management pages"
          tabs={[
            { id: "registry", name: "Agents", node: <AgentsView sub="registry" /> },
            { id: "power", name: "Power on / off", node: <PowerView sub="switches" /> },
            { id: "emergency", name: "Emergency stop", node: <PowerView sub="emergency" /> },
            { id: "history", name: "Power history", node: <PowerView sub="history" /> },
          ]}
        />
      );
  }
}

function Profiles() {
  const s = useBoss();
  const nameOf = (id?: string) =>
    !id || id === "ayra" ? "AYRA" : (s.agents.find((a) => a.id === id)?.name ?? "AYRA");
  return (
    <div className="grid gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">
      {s.agents.map((a) => {
        const st = agentState(s, a);
        const projects = s.projects.filter((p) => p.team.includes(a.id));
        const powers = SKILLS.filter((k) => a.skills[k]);
        const facts: [string, string][] = [
          ["Role", `${a.role} Agent`],
          ["Department", s.departments.find((d) => d.id === a.dept)?.name ?? "None"],
          ["Reports to", nameOf(a.lead)],
          ["Projects", projects.length ? projects.map((p) => p.name).join(", ") : "None assigned"],
        ];
        return (
          <article key={a.id} className="glass flex min-w-0 flex-col rounded-2xl p-5">
            <div className="flex items-center gap-3.5">
              <Monogram name={a.name} on={a.on} />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-xl font-semibold">{a.name}</h3>
                <p className="text-sm text-muted-foreground">Agent ID {a.id}</p>
              </div>
              <Pill tone={STATE_TONE[st]}>{st}</Pill>
            </div>
            <dl className="mt-5 space-y-3">
              {facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
                  <dt className="text-sm text-muted-foreground">{k}</dt>
                  <dd className="font-medium break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 mb-2 text-sm text-muted-foreground">Responsibilities</p>
            <div className="flex flex-wrap gap-1.5">
              {powers.length ? powers.map((p) => <Pill key={p}>{p}</Pill>) : <Pill>None yet</Pill>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Permissions() {
  const change = useBoss((s) => s.change);
  const { agent: a, picker } = useAgent();
  if (!a) return <Empty>Add an agent first.</Empty>;
  return (
    <Glass
      title="Permission scope"
      note="Each agent has its own scope. What is off here, the agent has to request in the Approval Center."
    >
      {picker}
      <ul className="mt-5 grid gap-x-10 @3xl:grid-cols-2">
        {PERMISSIONS.map((p) => (
          <SwitchRow
            key={p.id}
            title={p.name}
            detail={p.detail}
            on={!!a.perms?.[p.id]}
            onChange={(on) =>
              change(
                "roles",
                `${a.name}: ${p.name} permission ${on ? "given" : "removed"}`,
                (s) => {
                  const x = s.agents.find((y) => y.id === a.id);
                  if (x) x.perms = { ...x.perms, [p.id]: on };
                },
                "warn",
              )
            }
          />
        ))}
      </ul>
    </Glass>
  );
}

function Resources() {
  const { change, request } = useBoss();
  const { agent: a, picker } = useAgent();
  if (!a) return <Empty>Add an agent first.</Empty>;
  return (
    <Glass
      title="Tool & resource access"
      note="Databases, secrets and production servers are guarded: switching one on sends a request to the Approval Center."
    >
      {picker}
      <ul className="mt-5 grid gap-x-10 @3xl:grid-cols-2">
        {RESOURCES.map((r) => (
          <SwitchRow
            key={r.id}
            title={r.guarded ? `${r.name} (guarded)` : r.name}
            detail={r.detail}
            on={!!a.resources?.[r.id]}
            onChange={(on) => {
              if (on && r.guarded) {
                request({
                  title: `Give ${a.name} access to ${r.name}`,
                  kind: "agent",
                  area: "permission",
                  to: "boss",
                  detail: `${a.name} (${a.role}) would be able to use: ${r.detail}`,
                  effect: { type: "grant", agentId: a.id, resource: r.id },
                });
                return;
              }
              change(
                "roles",
                `${a.name}: ${r.name} access ${on ? "given" : "removed"}`,
                (s) => {
                  const x = s.agents.find((y) => y.id === a.id);
                  if (x) x.resources = { ...x.resources, [r.id]: on };
                },
                "warn",
              );
            }}
          />
        ))}
      </ul>
    </Glass>
  );
}

const MEMORY_FIELDS = (m?: Memory): Field[] => [
  {
    name: "text",
    label: "What to remember",
    type: "textarea",
    required: true,
    value: m?.text ?? "",
  },
  {
    name: "term",
    label: "How long to keep it",
    type: "select",
    value: m?.term ?? "long",
    options: [
      { value: "long", label: "Long-term, kept until deleted" },
      { value: "short", label: "Short-term, for the work in hand" },
    ],
  },
  {
    name: "about",
    label: "What it is about",
    type: "select",
    value: m?.about ?? "agent",
    options: [
      { value: "agent", label: "The agent's own work" },
      { value: "project", label: "A project" },
      { value: "customer", label: "A customer" },
    ],
  },
];
const ABOUT = { agent: "Agent", project: "Project", customer: "Customer" };

function MemoryPage() {
  const { memories, agents, approvals, change, request } = useBoss();
  const { agent: a, picker } = useAgent();
  const owners = [{ id: "ayra", name: "AYRA" }, ...agents.map((x) => ({ id: x.id, name: x.name }))];
  const nameOf = (id: string) => owners.find((o) => o.id === id)?.name ?? id;
  if (!a) return <Empty>Add an agent first.</Empty>;
  const own = memories.filter((m) => m.scope === a.id);
  const shared = memories.filter((m) => m.scope !== a.id && m.shared.includes(a.id));
  const asked = (id: string) =>
    approvals.some(
      (x) => x.status === "pending" && x.effect?.type === "forget" && x.effect.memoryId === id,
    );
  return (
    <div className="space-y-4">
      {picker}
      <div className="grid grid-cols-2 gap-3 @xl:gap-4 @4xl:grid-cols-4">
        <Stat name="Private memories" value={own.filter((m) => !m.shared.length).length} />
        <Stat name="Shared by it" value={own.filter((m) => m.shared.length).length} />
        <Stat name="Shared with it" value={shared.length} />
        <Stat
          name="Short-term"
          value={own.filter((m) => m.term === "short").length}
          note={`${own.filter((m) => m.term !== "short").length} long-term`}
        />
      </div>
      <Glass
        title={`${a.name}'s memory`}
        note="Kept apart from every other agent. Private until you share it; changing one keeps its earlier versions."
        action={
          <FormDialog
            title="Add a memory"
            submit="Save memory"
            trigger={<Button size="sm">Add memory</Button>}
            fields={MEMORY_FIELDS()}
            onSubmit={(v) =>
              change(
                "system",
                `Added a memory for ${a.name}`,
                (s) =>
                  void s.memories.unshift({
                    id: uid(),
                    scope: a.id,
                    text: v["text"] ?? "",
                    at: nowIso(),
                    shared: [],
                    term: v["term"] === "short" ? "short" : "long",
                    about: (v["about"] || "agent") as NonNullable<Memory["about"]>,
                  }),
              )
            }
          />
        }
      >
        {own.length === 0 ? (
          <Empty>{a.name} has no memories yet.</Empty>
        ) : (
          <ul>
            {own.map((m) => (
              <li key={m.id} className="border-b py-4 first:pt-0 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="leading-snug break-words">{m.text}</p>
                    <p className="mt-1 text-sm text-muted-foreground">Saved {ago(m.at)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Pill tone={m.term === "short" ? "lime" : "plain"}>
                      {m.term === "short" ? "Short-term" : "Long-term"}
                    </Pill>
                    <Pill>{ABOUT[m.about ?? "agent"]}</Pill>
                    <Pill tone={m.shared.length ? "mint" : "plain"}>
                      {m.shared.length ? "Shared" : "Private"}
                    </Pill>
                  </div>
                  <FormDialog
                    title="Change this memory"
                    description="The wording it has now is kept as an earlier version."
                    submit="Save changes"
                    trigger={
                      <Button size="sm" variant="secondary">
                        Change
                      </Button>
                    }
                    fields={MEMORY_FIELDS(m)}
                    onSubmit={(v) =>
                      change("system", `Changed a memory of ${a.name}`, (s) => {
                        const x = s.memories.find((y) => y.id === m.id);
                        if (!x) return;
                        const text = v["text"] ?? "";
                        if (text && text !== x.text) {
                          x.versions = [...(x.versions ?? []), { text: x.text, at: x.at }];
                          x.text = text;
                          x.at = nowIso();
                        }
                        x.term = v["term"] === "short" ? "short" : "long";
                        x.about = (v["about"] || "agent") as NonNullable<Memory["about"]>;
                      })
                    }
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={asked(m.id)}
                    onClick={() =>
                      request({
                        title: `Delete a memory of ${a.name}`,
                        kind: "critical",
                        area: "memory",
                        detail: m.text,
                        effect: { type: "forget", memoryId: m.id },
                      })
                    }
                  >
                    {asked(m.id) ? "Deletion requested" : "Request deletion"}
                  </Button>
                </div>
                {!!m.versions?.length && (
                  <div className="mt-3">
                    <p className="mb-1 text-sm text-muted-foreground">
                      Earlier versions ({m.versions.length})
                    </p>
                    <ol className="space-y-1 text-sm">
                      {[...m.versions].reverse().map((v) => (
                        <li key={v.at} className="break-words text-muted-foreground">
                          {dayTime(v.at)}: {v.text}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <p className="mt-3 mb-2 text-sm text-muted-foreground">Shared with</p>
                <Chips
                  label="Shared with"
                  options={owners.filter((o) => o.id !== a.id)}
                  picked={m.shared}
                  onToggle={(id) =>
                    change(
                      "system",
                      `${m.shared.includes(id) ? "Stopped sharing" : "Shared"} a memory of ${a.name} with ${nameOf(id)}`,
                      (s) => {
                        const x = s.memories.find((y) => y.id === m.id);
                        if (!x) return;
                        x.shared = x.shared.includes(id)
                          ? x.shared.filter((y) => y !== id)
                          : [...x.shared, id];
                      },
                      "warn",
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Glass>
      <Glass title={`Shared with ${a.name}`}>
        {shared.length === 0 ? (
          <Empty>No other agent's memory is shared with {a.name}.</Empty>
        ) : (
          <ul>
            {shared.map((m) => (
              <Row key={m.id} title={m.text} detail={`From ${nameOf(m.scope)}, ${ago(m.at)}`} />
            ))}
          </ul>
        )}
      </Glass>
    </div>
  );
}

function Performance() {
  const s = useBoss();
  return (
    <div className="space-y-4">
      <Glass
        title="Resource use"
        note="What each agent holds right now. Computing time and cost appear when the AI brain is connected."
      >
        <ul>
          {s.agents.map((a) => {
            const tools = Object.values(a.tools).filter(Boolean).length;
            const res = RESOURCES.filter((r) => a.resources?.[r.id]);
            const open = s.tasks.filter((t) => t.owner === a.id && t.status !== "done").length;
            const mem = s.memories.filter((m) => m.scope === a.id).length;
            const logins = s.keys.filter((k) => k.access.includes(a.id)).length;
            return (
              <Row
                key={a.id}
                lead={<Monogram name={a.name} on={a.on} />}
                title={a.name}
                detail={
                  res.length ? `Resources: ${res.map((r) => r.name).join(", ")}` : "No resources"
                }
              >
                <Pill>{tools} tools</Pill>
                <Pill>{open} open tasks</Pill>
                <Pill>{mem} memories</Pill>
                <Pill>{logins} logins</Pill>
              </Row>
            );
          })}
        </ul>
      </Glass>
      <Glass title="Agent performance" note="Counted from tasks, access and the activity history.">
        <ul>
          {s.agents.map((a) => {
            const mine = s.tasks.filter((t) => t.owner === a.id);
            const done = mine.filter((t) => t.status === "done").length;
            const stuck = mine.filter(
              (t) => t.status === "failed" || t.status === "blocked",
            ).length;
            const acts = s.events.filter((e) => e.actor === a.name || e.text.includes(a.name));
            const perms = PERMISSIONS.filter((p) => a.perms?.[p.id]).length;
            const res = RESOURCES.filter((r) => a.resources?.[r.id]).length;
            return (
              <Row
                key={a.id}
                lead={<Monogram name={a.name} on={a.on} />}
                title={a.name}
                tag={<Pill tone={STATE_TONE[agentState(s, a)]}>{agentState(s, a)}</Pill>}
                detail={`${done} of ${mine.length} tasks done, ${stuck} stuck. ${perms} permissions, ${res} resources. ${acts[0] ? `Last activity ${ago(acts[0].at)}` : "No activity yet"}`}
              >
                <Pill>{acts.length} actions</Pill>
              </Row>
            );
          })}
        </ul>
      </Glass>
    </div>
  );
}
