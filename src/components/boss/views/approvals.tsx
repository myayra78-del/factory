import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { areaOf, byPriority, deciderOf, EXPIRY_DAYS, releaseBlocker } from "@/lib/boss/factory";
import { ago, dayTime, money } from "@/lib/boss/fmt";
import { useBoss } from "@/lib/boss/store";
import type { Approval, Area, Priority, State } from "@/lib/boss/types";

import {
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Pill,
  Row,
  SwitchRow,
  Tabs,
  type Tone,
} from "../kit";
import { FinanceView } from "./finance";

export const AREAS: Record<Area, { name: string; tone: Tone; covers: string }> = {
  permission: {
    name: "Permission",
    tone: "mint",
    covers: "New agent powers, and access to tools, APIs, databases, files and repositories.",
  },
  memory: {
    name: "Memory",
    tone: "iris",
    covers: "Sharing a memory, reading a private memory, deleting or changing a sensitive one.",
  },
  development: {
    name: "Development",
    tone: "plain",
    covers: "Architecture and major code changes, repository changes, critical dependencies.",
  },
  financial: {
    name: "Financial & Business",
    tone: "lime",
    covers:
      "Money, project budgets, resource requests, outside commitments and sensitive messages.",
  },
  deployment: {
    name: "Manufacturing & Deployment",
    tone: "red",
    covers: "Release candidates, production deployment, rollback and critical infrastructure.",
  },
};
const STATUS: Record<Approval["status"], { name: string; tone: Tone }> = {
  pending: { name: "Pending", tone: "lime" },
  approved: { name: "Approved", tone: "mint" },
  rejected: { name: "Rejected", tone: "red" },
  changes: { name: "Changes asked", tone: "iris" },
  expired: { name: "Expired", tone: "plain" },
};

export function ApprovalsView({ sub, tab }: { sub: string; tab: string }) {
  if (sub === "history") return <History />;
  if (sub === "ayra") return <AyraAuthority />;
  if (sub === "boss") return <SendToBoss />;
  if (sub === "financial")
    return (
      <Tabs
        base="approvals/financial"
        tab={tab}
        label="Financial pages"
        tabs={[
          { id: "requests", name: "Requests", node: <Desk area="financial" /> },
          { id: "overview", name: "Money overview", node: <FinanceView sub="overview" /> },
          { id: "transactions", name: "Payments", node: <FinanceView sub="transactions" /> },
          { id: "invoices", name: "Invoices", node: <FinanceView sub="invoices" /> },
          { id: "subscriptions", name: "Subscriptions", node: <FinanceView sub="subscriptions" /> },
          { id: "refunds", name: "Refunds", node: <FinanceView sub="refunds" /> },
        ]}
      />
    );
  if (sub in AREAS) return <Desk area={sub as Area} />;
  return <Inbox />;
}

function NewRequest({ area }: { area?: Area }) {
  const request = useBoss((s) => s.request);
  return (
    <FormDialog
      title="New approval request"
      submit="Send for approval"
      trigger={
        <Button size="sm" variant="secondary">
          New request
        </Button>
      }
      fields={[
        { name: "title", label: "What needs a decision", required: true },
        {
          name: "area",
          label: "Category",
          type: "select",
          value: area ?? "permission",
          options: Object.entries(AREAS).map(([value, k]) => ({ value, label: k.name })),
        },
        {
          name: "priority",
          label: "Priority",
          type: "select",
          value: "normal",
          options: [
            { value: "high", label: "High, shown first" },
            { value: "normal", label: "Normal" },
            { value: "low", label: "Low" },
          ],
        },
        { name: "amount", label: "Amount, if it involves money", type: "number" },
        { name: "detail", label: "Why, and the evidence", type: "textarea" },
      ]}
      onSubmit={(v) => {
        const picked = (v["area"] as Area) || "permission";
        request({
          title: v["title"] ?? "",
          kind:
            picked === "financial" ? "financial" : picked === "permission" ? "agent" : "critical",
          area: picked,
          detail: v["detail"] ?? "",
          priority: (v["priority"] || "normal") as Priority,
          ...(v["amount"] ? { amount: Number(v["amount"]) } : {}),
        });
      }}
    />
  );
}

/** What AYRA would advise, from the records the request points at. */
function advice(a: Approval, s: State) {
  const e = a.effect;
  if (e?.type === "release") {
    const p = s.products.find((x) => x.id === e.productId);
    const no = p ? releaseBlocker(p) : "The product no longer exists.";
    return no ? `Reject. ${no}` : "Approve. The build and all four quality gates passed.";
  }
  if (e?.type === "deploy") return "Approve if the release notes match what you expect to go live.";
  if (e?.type === "rollback")
    return "Approve. Going back to the last stable version is the safe choice.";
  if (areaOf(a) === "financial")
    return "Check the amount against the project budget before you approve.";
  if (areaOf(a) === "memory")
    return "Approve only if the other agent needs it for its assigned project.";
  return "Within your policy. The decision is yours.";
}

function Card({ a, children }: { a: Approval; children: ReactNode }) {
  const s = useBoss();
  const area = AREAS[areaOf(a)];
  const boss = deciderOf(a) === "boss";
  return (
    <article className="glass rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={area.tone}>{area.name}</Pill>
            <Pill tone={boss ? "lime" : "plain"}>
              {boss ? "Needs the Boss" : "AYRA may decide"}
            </Pill>
            {a.priority === "high" && <Pill tone="red">High priority</Pill>}
            {a.priority === "low" && <Pill>Low priority</Pill>}
            <ExampleTag show={a.example} />
          </div>
          <h3 className="mt-3 text-xl font-semibold break-words">{a.title}</h3>
          <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{a.detail}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            From {a.from}, {ago(a.createdAt)}
          </p>
          {boss && (
            <p className="well mt-3 max-w-[60ch] rounded-xl px-3.5 py-2.5 text-sm">
              <b className="font-semibold">AYRA recommends:</b> {advice(a, s)}
            </p>
          )}
        </div>
        {a.amount !== undefined && (
          <p className="text-4xl font-medium tracking-tighter">{money(a.amount, s.currency)}</p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5">{children}</div>
    </article>
  );
}

function Decide({ a, as }: { a: Approval; as?: "ayra" }) {
  const decide = useBoss((s) => s.decide);
  return (
    <>
      <Button
        onClick={() => decide(a.id, "approved", as ? "Approved by AYRA within her authority" : "")}
      >
        {as ? "Approve as AYRA" : "Approve"}
      </Button>
      <FormDialog
        title="Ask for changes"
        description={a.title}
        submit="Send back"
        trigger={<Button variant="secondary">Ask for changes</Button>}
        fields={[{ name: "note", label: "What should change", type: "textarea", required: true }]}
        onSubmit={(v) => decide(a.id, "changes", v["note"] ?? "")}
      />
      <FormDialog
        title="Reject this request"
        description={a.title}
        submit="Reject"
        trigger={<Button variant="destructive">Reject</Button>}
        fields={[{ name: "note", label: "Reason, kept in your records", type: "textarea" }]}
        onSubmit={(v) => decide(a.id, "rejected", v["note"] ?? "")}
      />
    </>
  );
}

function Counts({ list }: { list: Approval[] }) {
  const n = (st: Approval["status"]) => list.filter((a) => a.status === st).length;
  const cells: [string, number][] = [
    ["Pending", n("pending")],
    ["Approved", n("approved")],
    ["Rejected", n("rejected") + n("changes")],
    ["Expired", n("expired")],
  ];
  return (
    <dl className="glass grid grid-cols-2 gap-y-4 rounded-2xl p-5 @2xl:grid-cols-4">
      {cells.map(([k, v]) => (
        <div key={k}>
          <dt className="text-sm text-muted-foreground">{k}</dt>
          <dd className="numeral mt-1 text-5xl">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Inbox() {
  const approvals = useBoss((s) => s.approvals);
  const pending = byPriority(approvals.filter((a) => a.status === "pending"));
  return (
    <div className="space-y-4">
      <Counts list={approvals} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-sm text-muted-foreground">
          Every request from every agent, high priority first, then newest. A request left unanswered for {EXPIRY_DAYS}{" "}
          days expires and nothing it asked for happens.
        </p>
        <NewRequest />
      </div>
      {pending.length === 0 && (
        <Empty>Nothing is waiting. Restricted actions arrive here before they happen.</Empty>
      )}
      {pending.map((a) => (
        <Card key={a.id} a={a}>
          <Decide a={a} />
        </Card>
      ))}
    </div>
  );
}

function Desk({ area }: { area: Area }) {
  const approvals = useBoss((s) => s.approvals);
  const mine = approvals.filter((a) => areaOf(a) === area);
  const pending = byPriority(mine.filter((a) => a.status === "pending"));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[60ch] text-sm text-muted-foreground">{AREAS[area].covers}</p>
        <NewRequest area={area} />
      </div>
      {pending.length === 0 && (
        <Empty>No {AREAS[area].name.toLowerCase()} request is waiting.</Empty>
      )}
      {pending.map((a) => (
        <Card key={a.id} a={a}>
          <Decide a={a} />
        </Card>
      ))}
      {mine.length > pending.length && (
        <Glass title="Already decided">
          <DecisionList only={area} empty="" />
        </Glass>
      )}
    </div>
  );
}

function AyraAuthority() {
  const { approvals, change } = useBoss();
  const hers = byPriority(
    approvals.filter((a) => a.status === "pending" && deciderOf(a) === "ayra"),
  );
  return (
    <div className="space-y-4">
      <Rules />
      <h3 className="pt-2 text-lg font-semibold">Inside AYRA's authority now</h3>
      {hers.length === 0 && (
        <Empty>
          Nothing is waiting inside AYRA's authority. Anything beyond it goes to the Boss.
        </Empty>
      )}
      {hers.map((a) => (
        <Card key={a.id} a={a}>
          <Decide a={a} as="ayra" />
          <Button
            variant="lime"
            onClick={() =>
              change(
                "approvals",
                `Sent to the Boss: ${a.title}`,
                (s) => {
                  const x = s.approvals.find((y) => y.id === a.id);
                  if (x) x.to = "boss";
                },
                "warn",
                "AYRA",
              )
            }
          >
            Send to Boss
          </Button>
        </Card>
      ))}
    </div>
  );
}

function SendToBoss() {
  const approvals = useBoss((s) => s.approvals);
  const list = byPriority(
    approvals.filter((a) => a.status === "pending" && deciderOf(a) === "boss"),
  );
  return (
    <div className="space-y-4">
      <p className="max-w-[60ch] text-sm text-muted-foreground">
        Critical requests come straight here with AYRA's recommendation and the evidence. The final
        word is the Boss's.
      </p>
      {list.length === 0 && <Empty>Nothing needs the Boss right now.</Empty>}
      {list.map((a) => (
        <Card key={a.id} a={a}>
          <Decide a={a} />
        </Card>
      ))}
    </div>
  );
}

export function DecisionList({ empty, only }: { empty: string; only?: Area }) {
  const { approvals, currency, resend } = useBoss();
  const done = approvals
    .filter((a) => a.status !== "pending" && (!only || areaOf(a) === only))
    .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  if (!done.length) return <Empty>{empty}</Empty>;
  return (
    <ul>
      {done.map((a) => (
        <Row
          key={a.id}
          title={a.title}
          tag={
            <>
              <Pill tone={STATUS[a.status].tone}>{STATUS[a.status].name}</Pill>
              {!only && <Pill tone={AREAS[areaOf(a)].tone}>{AREAS[areaOf(a)].name}</Pill>}
              <ExampleTag show={a.example} />
            </>
          }
          detail={
            <>
              From {a.from}. {a.decidedAt && dayTime(a.decidedAt)}
              {a.note && <span className="mt-1 block text-foreground">{a.note}</span>}
            </>
          }
        >
          {a.amount !== undefined && (
            <span className="text-lg font-medium">{money(a.amount, currency)}</span>
          )}
          {a.status === "changes" && (
            <Button size="sm" variant="secondary" onClick={() => resend(a.id)}>
              Send again
            </Button>
          )}
        </Row>
      ))}
    </ul>
  );
}

function History() {
  return (
    <Glass
      title="Approval history"
      note="Who asked, what was decided, the reason and the time. This record cannot be edited."
    >
      <DecisionList empty="Decisions will be listed here, each with its reason and time." />
    </Glass>
  );
}

function Rules() {
  const { rules, change } = useBoss();
  const set = (key: keyof typeof rules, on: boolean, text: string) =>
    change(
      "approvals",
      `${on ? "AYRA must now ask" : "AYRA no longer has to ask"} before ${text}`,
      (s) => void (s.rules[key] = on),
      "warn",
    );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Always needs you" note="These cannot be switched off.">
        <ul>
          <Row title="Refunds" detail="No refund is recorded until you approve it." />
          <Row title="Payments AYRA prepares" detail="Every amount, large or small." />
          <Row title="Restarting the system" detail="After an emergency stop or a shutdown." />
          <Row
            title="Production release, deployment and rollback"
            detail="Nothing reaches the live environment without you."
          />
          <Row
            title="Memory deletion and guarded resources"
            detail="Databases, secrets and production servers."
          />
        </ul>
      </Glass>
      <Glass title="AYRA asks first" note="Switch one off to let AYRA do it on her own authority.">
        <ul>
          <SwitchRow
            title="Turning an agent on"
            on={rules.agentStart}
            onChange={(on) => set("agentStart", on, "turning an agent on")}
          />
          <SwitchRow
            title="Adding a task"
            on={rules.tasks}
            onChange={(on) => set("tasks", on, "adding a task")}
          />
          <SwitchRow
            title="Scheduling a meeting"
            on={rules.meetings}
            onChange={(on) => set("meetings", on, "scheduling a meeting")}
          />
        </ul>
      </Glass>
    </div>
  );
}
