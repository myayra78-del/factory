import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  buildBlocker,
  bump,
  deployBlocker,
  emptyGates,
  ENVS,
  GATES,
  previousStable,
  releaseBlocker,
  startVersion,
} from "@/lib/boss/factory";
import { dayTime, nowIso, uid } from "@/lib/boss/fmt";
import { deployTo, useBoss } from "@/lib/boss/store";
import type { Check, EnvId, Product } from "@/lib/boss/types";

import {
  Choice,
  Empty,
  ExampleTag,
  FormDialog,
  Glass,
  Pill,
  Row,
  Stat,
  SureButton,
  type Tone,
} from "../kit";

const CHECK: Record<Check, { name: string; tone: Tone }> = {
  wait: { name: "Not run", tone: "plain" },
  pass: { name: "Passed", tone: "mint" },
  fail: { name: "Failed", tone: "red" },
};
const RELEASE: Record<Product["release"], { name: string; tone: Tone }> = {
  none: { name: "No release yet", tone: "plain" },
  candidate: { name: "Release candidate", tone: "lime" },
  approved: { name: "Approved", tone: "mint" },
  rejected: { name: "Rejected", tone: "red" },
};
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function ManufacturingView({ sub }: { sub: string; tab: string }) {
  const { products, projects, change } = useBoss();
  const [id, setId] = useState("");
  const p = products.find((x) => x.id === id) ?? products[0];
  const add = (
    <FormDialog
      title="New product"
      submit="Add product"
      trigger={<Button size="sm">New product</Button>}
      fields={[
        { name: "name", label: "Product name", required: true },
        { name: "version", label: "First version", value: "1.0.0", required: true },
        {
          name: "projectId",
          label: "Built by the project",
          type: "select",
          options: projects.map((x) => ({ value: x.id, label: x.name })),
        },
        { name: "spec", label: "What the software is and does", type: "textarea" },
      ]}
      onSubmit={(v) =>
        change(
          "manufacturing",
          `Added the product ${v["name"]}`,
          (s) =>
            void s.products.push({
              id: uid(),
              name: v["name"] ?? "",
              projectId: v["projectId"] ?? "",
              version: v["version"] || "1.0.0",
              spec: v["spec"] ?? "",
              modules: [],
              deps: [],
              assembled: false,
              build: "wait",
              gates: emptyGates(),
              packaged: false,
              release: "none",
              notes: "",
              env: { development: "", staging: "", production: "" },
              history: [],
            }),
        )
      }
    />
  );
  if (!p)
    return (
      <Empty action={add}>
        No product on the line yet. Add one to take it from verified source to a released package.
      </Empty>
    );
  const Page = PAGES[sub] ?? Blueprint;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice
          label="Product"
          value={p.id}
          onChange={setId}
          options={products.map((x) => ({ id: x.id, name: `${x.name} ${x.version}` }))}
        />
        {add}
      </div>
      <Line p={p} />
      <Page p={p} />
    </div>
  );
}

/** Where the product stands on the line, the same on every page. */
function Line({ p }: { p: Product }) {
  const gates = GATES.every((g) => p.gates[g.id] === "pass")
    ? "pass"
    : GATES.some((g) => p.gates[g.id] === "fail")
      ? "fail"
      : "wait";
  const steps: [string, Check][] = [
    ["Assembled", p.assembled ? "pass" : "wait"],
    ["Built", p.build],
    ["Quality gates", gates],
    ["Packaged", p.packaged ? "pass" : "wait"],
    ["Release", p.release === "approved" ? "pass" : p.release === "rejected" ? "fail" : "wait"],
    ["Production", p.env.production === p.version ? "pass" : "wait"],
  ];
  return (
    <ol className="glass grid grid-cols-2 gap-2 rounded-2xl p-3 @2xl:grid-cols-3 @5xl:grid-cols-6">
      {steps.map(([name, st], i) => (
        <li key={name} className="well flex items-center gap-2.5 rounded-xl px-3 py-2.5">
          <span className="numeral text-xl text-muted-foreground">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
          <span
            aria-label={CHECK[st].name}
            className={
              st === "pass"
                ? "size-2.5 rounded-full bg-mint"
                : st === "fail"
                  ? "size-2.5 rounded-full bg-destructive"
                  : "size-2.5 rounded-full bg-muted-foreground/50"
            }
          />
        </li>
      ))}
    </ol>
  );
}

function useEdit(p: Product) {
  const change = useBoss((s) => s.change);
  return (text: string, fn: (x: Product) => void, level?: "info" | "good" | "warn" | "critical") =>
    change(
      "manufacturing",
      text,
      (s) => {
        const x = s.products.find((y) => y.id === p.id);
        if (x) fn(x);
      },
      level,
    );
}

function Blocked({ why, children }: { why: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {children}
      {why && <p className="text-sm text-muted-foreground">{why}</p>}
    </div>
  );
}

function Blueprint({ p }: { p: Product }) {
  const edit = useEdit(p);
  const project = useBoss((s) => s.projects.find((x) => x.id === p.projectId));
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass
        title="Requirements & specification"
        action={
          <FormDialog
            title="Specification"
            submit="Save"
            trigger={
              <Button size="sm" variant="ghost">
                Edit
              </Button>
            }
            fields={[
              {
                name: "spec",
                label: "What the software is and does",
                type: "textarea",
                value: p.spec,
              },
            ]}
            onSubmit={(v) =>
              edit(`Updated the blueprint of ${p.name}`, (x) => void (x.spec = v["spec"] ?? ""))
            }
          />
        }
      >
        <div className="mb-3 flex flex-wrap gap-2">
          <Pill tone="mint">Version {p.version}</Pill>
          <ExampleTag show={p.example} />
        </div>
        <p className="leading-relaxed break-words whitespace-pre-line">
          {p.spec || "No specification written yet."}
        </p>
        <p className="mt-4 text-sm text-muted-foreground">
          Project: {project?.name ?? "none linked"}. {p.deps.length} technical dependencies.
        </p>
      </Glass>
      <Glass
        title="Features & module structure"
        action={
          <FormDialog
            title="Add a module"
            submit="Add module"
            trigger={<Button size="sm">Add module</Button>}
            fields={[{ name: "name", label: "Module or feature", required: true }]}
            onSubmit={(v) =>
              edit(
                `Added the module ${v["name"]} to ${p.name}`,
                (x) => void x.modules.push(v["name"] ?? ""),
              )
            }
          />
        }
      >
        {p.modules.length === 0 ? (
          <Empty>No modules listed yet.</Empty>
        ) : (
          <ul>
            {p.modules.map((m, i) => (
              <Row key={`${m}-${i}`} title={m}>
                <SureButton
                  onSure={() =>
                    edit(
                      `Removed the module ${m} from ${p.name}`,
                      (x) => void x.modules.splice(i, 1),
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
    </div>
  );
}

function Assembly({ p }: { p: Product }) {
  const edit = useEdit(p);
  const parts = [
    ["Verified source code", "Collected from development once its tasks are checked and done."],
    ["Frontend and backend", "Brought together into one tree."],
    ["Resources and configuration", "Images, settings and environment templates in their places."],
  ];
  return (
    <Glass
      title="Source assembly"
      note={`Everything version ${p.version} is built from.`}
      action={
        <Button
          size="sm"
          variant={p.assembled ? "secondary" : "default"}
          onClick={() =>
            edit(
              `${p.assembled ? "Took apart" : "Assembled"} the source of ${p.name} ${p.version}`,
              (x) => {
                x.assembled = !p.assembled;
                if (!x.assembled) {
                  x.build = "wait";
                  x.packaged = false;
                }
              },
            )
          }
        >
          {p.assembled ? "Assemble again" : "Assemble source"}
        </Button>
      }
    >
      <ul>
        {parts.map(([name, detail]) => (
          <Row
            key={name}
            title={name}
            detail={detail}
            tag={
              <Pill tone={p.assembled ? "mint" : "plain"}>
                {p.assembled ? "Collected" : "Waiting"}
              </Pill>
            }
          />
        ))}
        {p.modules.map((m, i) => (
          <Row
            key={`${m}-${i}`}
            title={m}
            detail="Module"
            tag={
              <Pill tone={p.assembled ? "mint" : "plain"}>
                {p.assembled ? "Integrated" : "Waiting"}
              </Pill>
            }
          />
        ))}
      </ul>
    </Glass>
  );
}

function Dependencies({ p }: { p: Product }) {
  const edit = useEdit(p);
  const bad = p.deps.filter((d) => !d.ok).length;
  return (
    <Glass
      title="Packages & libraries"
      note={
        bad
          ? `${bad === 1 ? "1 conflict stops" : `${bad} conflicts stop`} the build.`
          : "All versions are compatible."
      }
      action={
        <FormDialog
          title="Add a dependency"
          submit="Add"
          trigger={<Button size="sm">Add dependency</Button>}
          fields={[
            { name: "name", label: "Package", required: true },
            { name: "version", label: "Version", required: true },
          ]}
          onSubmit={(v) =>
            edit(
              `Added the dependency ${v["name"]} to ${p.name}`,
              (x) =>
                void x.deps.push({ name: v["name"] ?? "", version: v["version"] ?? "", ok: true }),
            )
          }
        />
      }
    >
      {p.deps.length === 0 ? (
        <Empty>No dependencies listed yet.</Empty>
      ) : (
        <ul>
          {p.deps.map((d, i) => (
            <Row
              key={`${d.name}-${i}`}
              title={d.name}
              detail={`Version ${d.version}`}
              tag={<Pill tone={d.ok ? "mint" : "red"}>{d.ok ? "Compatible" : "Conflict"}</Pill>}
            >
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  edit(
                    `${d.ok ? "Flagged a conflict in" : "Resolved the conflict in"} ${d.name}`,
                    (x) => {
                      const y = x.deps[i];
                      if (y) y.ok = !d.ok;
                    },
                  )
                }
              >
                {d.ok ? "Flag conflict" : "Mark resolved"}
              </Button>
              <SureButton
                onSure={() =>
                  edit(`Removed the dependency ${d.name}`, (x) => void x.deps.splice(i, 1))
                }
              >
                Remove
              </SureButton>
            </Row>
          ))}
        </ul>
      )}
    </Glass>
  );
}

function Build({ p }: { p: Product }) {
  const edit = useEdit(p);
  const why = buildBlocker(p);
  const record = (result: Check) =>
    edit(
      `Build of ${p.name} ${p.version} ${result === "pass" ? "passed" : "failed"}`,
      (x) => {
        x.build = result;
        x.gates = emptyGates();
        x.packaged = false;
        x.release = "none";
      },
      result === "pass" ? "good" : "critical",
    );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Build & compilation">
        <p className="numeral text-6xl">{CHECK[p.build].name}</p>
        <p className="mt-3 max-w-[52ch] text-muted-foreground">
          Real compiling starts when a build server is connected. Until then, record the result of
          each build here.
        </p>
        <div className="mt-5">
          <Blocked why={why}>
            <Button disabled={!!why} onClick={() => record("pass")}>
              Record a passed build
            </Button>
            <Button disabled={!!why} variant="destructive" onClick={() => record("fail")}>
              Record a failed build
            </Button>
          </Blocked>
        </div>
      </Glass>
      <Glass title="Build artifacts">
        {p.build === "pass" ? (
          <ul>
            <Row title={`${slug(p.name)}-${p.version}/`} detail="Compiled application" />
            <Row title="build.log" detail="Full output with errors and warnings" />
          </ul>
        ) : (
          <Empty>Artifacts appear after a passed build.</Empty>
        )}
      </Glass>
    </div>
  );
}

function Gates({ p }: { p: Product }) {
  const edit = useEdit(p);
  const why = releaseBlocker(p);
  const locked = p.build !== "pass";
  return (
    <div className="space-y-4">
      <Glass>
        <div className="flex flex-wrap items-center gap-3">
          <Pill tone={why ? "red" : "mint"}>{why ? "Release blocked" : "Clear to release"}</Pill>
          <p className="text-muted-foreground">
            {why ?? "Every check passed and the package is ready."}
          </p>
        </div>
      </Glass>
      <Glass title="Quality gates" note="One failed check stops the release.">
        <ul>
          {GATES.map((g) => (
            <Row
              key={g.id}
              title={g.name}
              detail={g.detail}
              tag={<Pill tone={CHECK[p.gates[g.id]].tone}>{CHECK[p.gates[g.id]].name}</Pill>}
            >
              <Choice
                small
                disabled={locked}
                label={`Result of ${g.name}`}
                value={p.gates[g.id]}
                onChange={(v) =>
                  edit(
                    `${g.name} of ${p.name} ${p.version}: ${CHECK[v].name.toLowerCase()}`,
                    (x) => {
                      x.gates[g.id] = v;
                      if (v !== "pass" && x.release !== "approved") x.release = "none";
                    },
                    v === "fail" ? "critical" : v === "pass" ? "good" : "info",
                  )
                }
                options={[
                  { id: "wait", name: "Not run" },
                  { id: "pass", name: "Pass" },
                  { id: "fail", name: "Fail" },
                ]}
              />
            </Row>
          ))}
        </ul>
        {locked && (
          <p className="mt-4 text-sm text-muted-foreground">
            The checks open once the build has passed.
          </p>
        )}
      </Glass>
    </div>
  );
}

function Packaging({ p }: { p: Product }) {
  const edit = useEdit(p);
  const why = p.build === "pass" ? null : "The build has to pass first.";
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Package">
        <p className="numeral text-6xl">{p.version}</p>
        <p className="mt-3 text-muted-foreground">
          {p.packaged
            ? "Packaged. The same source always gives the same package."
            : "Not packaged yet."}
        </p>
        <div className="mt-5">
          <Blocked why={why}>
            <Button
              disabled={!!why || p.packaged}
              onClick={() =>
                edit(`Packaged ${p.name} ${p.version}`, (x) => void (x.packaged = true), "good")
              }
            >
              {p.packaged ? "Packaged" : "Create package"}
            </Button>
          </Blocked>
        </div>
      </Glass>
      <Glass title="Deployment artifacts">
        {p.packaged ? (
          <ul>
            <Row title={`${slug(p.name)}-${p.version}.tar.gz`} detail="Production-ready package" />
            <Row title={`${slug(p.name)}:${p.version}`} detail="Docker image" />
            <Row title="checksums.txt" detail="Proof the build can be reproduced" />
          </ul>
        ) : (
          <Empty>The package, Docker image and checksums appear here.</Empty>
        )}
      </Glass>
    </div>
  );
}

function Releases({ p }: { p: Product }) {
  const edit = useEdit(p);
  const { request, approvals } = useBoss();
  const why = releaseBlocker(p);
  const asked = approvals.some(
    (a) => a.status === "pending" && a.effect?.type === "release" && a.effect.productId === p.id,
  );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title={`Release ${p.version}`}>
        <Pill tone={RELEASE[p.release].tone}>{RELEASE[p.release].name}</Pill>
        <p className="mt-4 max-w-[52ch] text-muted-foreground">
          A release candidate needs a passed build, all four quality gates and a package. It then
          goes to the Approval Center.
        </p>
        <div className="mt-5">
          <Blocked why={p.release === "approved" ? null : why}>
            {p.release === "none" || p.release === "rejected" ? (
              <Button
                disabled={!!why}
                onClick={() =>
                  edit(
                    `Made ${p.name} ${p.version} a release candidate`,
                    (x) => void (x.release = "candidate"),
                  )
                }
              >
                Create release candidate
              </Button>
            ) : p.release === "candidate" ? (
              <Button
                disabled={asked || !!why}
                onClick={() =>
                  request({
                    title: `Release ${p.name} ${p.version}`,
                    kind: "critical",
                    area: "deployment",
                    from: "Atlas",
                    detail: p.notes || "All quality gates passed and the package is verified.",
                    effect: { type: "release", productId: p.id },
                  })
                }
              >
                {asked ? "Waiting for approval" : "Send for approval"}
              </Button>
            ) : (
              <p className="font-medium">Approved. Deploy it from Deployment Management.</p>
            )}
          </Blocked>
        </div>
      </Glass>
      <Glass
        title="Release notes"
        action={
          <FormDialog
            title="Release notes"
            submit="Save"
            trigger={
              <Button size="sm" variant="ghost">
                Edit
              </Button>
            }
            fields={[
              {
                name: "notes",
                label: "What is new in this version",
                type: "textarea",
                value: p.notes,
              },
            ]}
            onSubmit={(v) =>
              edit(
                `Updated the release notes of ${p.name}`,
                (x) => void (x.notes = v["notes"] ?? ""),
              )
            }
          />
        }
      >
        {p.notes ? (
          <p className="leading-relaxed break-words whitespace-pre-line">{p.notes}</p>
        ) : (
          <Empty>No release notes yet.</Empty>
        )}
      </Glass>
    </div>
  );
}

function Deploy({ p }: { p: Product }) {
  const { change, request, approvals } = useBoss();
  const asked = (env: EnvId) =>
    approvals.some(
      (a) =>
        a.status === "pending" &&
        a.effect?.type === "deploy" &&
        a.effect.productId === p.id &&
        a.effect.env === env,
    );
  const edit = useEdit(p);
  const setup = p.setup ?? { domain: "", vars: "", migrations: "" };
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass
        title="Environments"
        note="Production only takes an approved release, and asks the Boss again before it goes live."
      >
        <ul>
          {ENVS.map((e) => {
            const why = deployBlocker(p, e.id);
            return (
              <Row
                key={e.id}
                title={e.name}
                detail={why ?? `Ready to take version ${p.version}.`}
                tag={
                  <Pill tone={p.env[e.id] ? "mint" : "plain"}>
                    {p.env[e.id] ? `Running ${p.env[e.id]}` : "Empty"}
                  </Pill>
                }
              >
                <Button
                  size="sm"
                  disabled={!!why || asked(e.id)}
                  onClick={() => {
                    if (e.id === "production") {
                      request({
                        title: `Deploy ${p.name} ${p.version} to production`,
                        kind: "critical",
                        area: "deployment",
                        from: "Atlas",
                        detail: p.notes || "The release is approved and verified on staging.",
                        effect: { type: "deploy", productId: p.id, env: "production" },
                      });
                      return;
                    }
                    change("manufacturing", `Started deploying ${p.name} to ${e.id}`, (s) => {
                      const x = s.products.find((y) => y.id === p.id);
                      if (x) deployTo(s, x, e.id);
                    });
                  }}
                >
                  {asked(e.id) ? "Waiting for approval" : `Deploy ${p.version}`}
                </Button>
              </Row>
            );
          })}
        </ul>
      </Glass>
      <Glass
        title="Server setup"
        note="Written down here so it is ready. It is applied when a server is connected."
        action={
          <FormDialog
            title="Server setup"
            submit="Save setup"
            trigger={
              <Button size="sm" variant="secondary">
                Edit setup
              </Button>
            }
            fields={[
              {
                name: "domain",
                label: "Domain",
                value: setup.domain,
                placeholder: "app.example.com",
              },
              {
                name: "vars",
                label: "Environment variable names, separated by commas",
                value: setup.vars,
                placeholder: "API_URL, MAIL_FROM",
              },
              {
                name: "migrations",
                label: "Database migrations to run",
                type: "textarea",
                value: setup.migrations,
              },
            ]}
            onSubmit={(v) =>
              edit(`Changed the server setup of ${p.name}`, (x) => {
                x.setup = {
                  domain: v["domain"] ?? "",
                  vars: v["vars"] ?? "",
                  migrations: v["migrations"] ?? "",
                };
              })
            }
          />
        }
      >
        <ul>
          <Row title="Domain" detail={setup.domain || "Not set"} />
          <Row title="SSL certificate" tag={<Pill>Not connected</Pill>} />
          <Row title="Docker containers" tag={<Pill>Not connected</Pill>} />
          <Row
            title="Environment variables"
            detail={setup.vars || "None listed. Only names are kept here, never values."}
          />
          <Row title="Database migrations" detail={setup.migrations || "None planned"} />
        </ul>
      </Glass>
    </div>
  );
}

function Health({ p }: { p: Product }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 @xl:gap-4 @2xl:grid-cols-3">
        {ENVS.map((e) => (
          <Stat
            key={e.id}
            name={e.name}
            value={p.env[e.id] || "Empty"}
            note={p.env[e.id] ? "Deployed" : "Nothing deployed"}
          />
        ))}
      </div>
      <Glass
        title="Health checks"
        note="Live readings start when a server is connected. Nothing here is estimated."
      >
        <ul>
          {["Application health", "Errors", "Performance", "Service availability"].map((c) => (
            <Row key={c} title={c} tag={<Pill>Not connected</Pill>} />
          ))}
        </ul>
      </Glass>
    </div>
  );
}

function Rollback({ p }: { p: Product }) {
  const { request, approvals } = useBoss();
  const edit = useEdit(p);
  const backups = [...(p.backups ?? [])].reverse();
  const back = previousStable(p);
  const asked = approvals.some(
    (a) => a.status === "pending" && a.effect?.type === "rollback" && a.effect.productId === p.id,
  );
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass title="Roll back production">
        <p className="text-muted-foreground">Running now</p>
        <p className="numeral mt-1 text-6xl">{p.env.production || "Empty"}</p>
        <p className="mt-4 max-w-[52ch] text-muted-foreground">
          {back
            ? `The last stable version before it was ${back}. Going back needs the Boss's approval.`
            : "There is no earlier production version to go back to."}
        </p>
        <Button
          className="mt-5"
          variant="destructive"
          disabled={!back || asked}
          onClick={() =>
            request({
              title: `Roll ${p.name} back to ${back} in production`,
              kind: "critical",
              area: "deployment",
              from: "Atlas",
              detail: `Production runs ${p.env.production}. This restores ${back}.`,
              effect: { type: "rollback", productId: p.id },
            })
          }
        >
          {asked ? "Waiting for approval" : back ? `Restore ${back}` : "Nothing to restore"}
        </Button>
      </Glass>
      <Glass title="Deployment & recovery records">
        {p.history.length === 0 ? (
          <Empty>Every deployment and rollback is recorded here.</Empty>
        ) : (
          <ul>
            {[...p.history].reverse().map((h, i) => (
              <Row
                key={`${h.at}-${i}`}
                title={`${h.version} to ${h.env}`}
                detail={dayTime(h.at)}
                tag={<Pill tone={h.note === "Rolled back" ? "lime" : "plain"}>{h.note}</Pill>}
              />
            ))}
          </ul>
        )}
      </Glass>
      <div className="@3xl:col-span-2">
        <Glass
          title="Backup records"
          note="A note that a backup was taken. Real backups and restores start when a server is connected."
          action={
            <Button
              size="sm"
              variant="secondary"
              disabled={!p.env.production}
              onClick={() =>
                edit(`Recorded a backup of ${p.name} ${p.env.production}`, (x) => {
                  x.backups = [...(x.backups ?? []), { version: x.env.production, at: nowIso() }];
                })
              }
            >
              Record a backup
            </Button>
          }
        >
          {backups.length === 0 ? (
            <Empty>
              {p.env.production
                ? "No backup recorded yet."
                : "Backups are recorded once a version runs in production."}
            </Empty>
          ) : (
            <ul>
              {backups.map((b) => (
                <Row key={b.at} title={`Production ${b.version}`} detail={dayTime(b.at)} />
              ))}
            </ul>
          )}
        </Glass>
      </div>
    </div>
  );
}

function Maintenance({ p }: { p: Product }) {
  const edit = useEdit(p);
  const kinds: { part: "patch" | "minor" | "major"; name: string; detail: string }[] = [
    { part: "patch", name: "Bug-fix release", detail: "Fixes only. Nothing new for users." },
    { part: "patch", name: "Security patch", detail: "Closes a weakness as fast as possible." },
    {
      part: "minor",
      name: "Software update",
      detail: "New features that keep everything working.",
    },
    { part: "major", name: "Major version", detail: "Big changes that may need users to adapt." },
  ];
  const versions = [...new Set(p.history.map((h) => h.version))].reverse();
  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <Glass
        title="Start the next version"
        note={`Now on ${p.version}. A new version goes down the whole line again.`}
      >
        <ul>
          {kinds.map((k) => {
            const next = bump(p.version, k.part);
            return (
              <Row key={k.name} title={k.name} detail={k.detail}>
                <SureButton
                  variant="secondary"
                  onSure={() =>
                    edit(`Started ${k.name.toLowerCase()} ${next} of ${p.name}`, (x) =>
                      startVersion(x, next),
                    )
                  }
                >
                  Start {next}
                </SureButton>
              </Row>
            );
          })}
        </ul>
      </Glass>
      <Glass title="Version history">
        {versions.length === 0 ? (
          <Empty>Versions that reach an environment are listed here.</Empty>
        ) : (
          <ul>
            {versions.map((v) => (
              <Row
                key={v}
                title={v}
                tag={v === p.env.production ? <Pill tone="mint">In production</Pill> : undefined}
              />
            ))}
          </ul>
        )}
      </Glass>
    </div>
  );
}

const PAGES: Record<string, (props: { p: Product }) => ReactNode> = {
  blueprint: Blueprint,
  assembly: Assembly,
  dependencies: Dependencies,
  build: Build,
  gates: Gates,
  packaging: Packaging,
  releases: Releases,
  deploy: Deploy,
  health: Health,
  rollback: Rollback,
  maintenance: Maintenance,
};
