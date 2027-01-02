import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useState } from "react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  decideTaskRun,
  executeTaskRun,
  listTaskRuns,
  requestTaskRun,
} from "@/lib/boss/execution.functions";
import { canExecute } from "@/lib/boss/execution";
import { useBoss } from "@/lib/boss/store";
import { Glass, Pill } from "./kit";
import { TaskSummary } from "./task-summary";

export function TaskExecution({ compact = false }: { compact?: boolean }) {
  const tasks = useBoss((s) => s.tasks);
  const agents = useBoss((s) => s.agents);
  const talkTo = useBoss((s) => s.talkTo);
  const power = useBoss((s) => s.power);
  const [taskId, setTaskId] = useState("");
  const [instructions, setInstructions] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const client = useQueryClient();
  const session = useQuery({
    queryKey: ["execution-account"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) return null;
      return data.user;
    },
  });
  const list = useServerFn(listTaskRuns);
  const request = useServerFn(requestTaskRun);
  const decide = useServerFn(decideTaskRun);
  const execute = useServerFn(executeTaskRun);
  const key = ["agent-task-runs", session.data?.id];
  const runs = useQuery({
    queryKey: key,
    queryFn: () => list(),
    enabled: !!session.data,
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.status === "running" || r.summary_status === "generating")
        ? 5000
        : false,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["agent-task-runs"] });
  const requestMutation = useMutation({ mutationFn: request, onSuccess: refresh });
  const decisionMutation = useMutation({ mutationFn: decide, onSuccess: refresh });
  const executeMutation = useMutation({ mutationFn: execute, onSettled: refresh });
  const selected = tasks.find((t) => t.id === taskId);
  const agent = agents.find((a) => a.id === (selected?.owner || talkTo));
  const paused = !power.system || power.emergency || !power.modules.factory || (agent && !agent.on);
  const dependency = tasks.find((t) => t.id === selected?.after);
  const summaryBusy = useIsMutating({ mutationKey: ["task-summary"] }) > 0;
  const busy =
    requestMutation.isPending ||
    decisionMutation.isPending ||
    executeMutation.isPending ||
    summaryBusy;
  const active = runs.data?.some(
    (r) => r.status === "running" || r.summary_status === "generating",
  );
  const error =
    requestMutation.error || decisionMutation.error || executeMutation.error || runs.error;

  async function signIn() {
    setSigningIn(true);
    setAuthError("");
    try {
      const result = await lovable.auth.signInWithOAuth("lovable", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      await client.invalidateQueries({ queryKey: ["execution-account"] });
    } catch {
      setAuthError("Sign-in did not complete. Please try again.");
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <section
      aria-label="Approved agent execution"
      className={compact ? "min-h-0 flex-1 overflow-y-auto px-4 pb-4" : "mb-5"}
    >
      <Glass
        title="Real agent task execution"
        note="AYRA coordinates written results. You approve the exact instructions before an agent runs."
      >
        <p className="mb-3 text-sm text-muted-foreground">
          Plans, analysis and code drafts only. No files are changed, messages sent, payments made
          or software deployed. AI runs use workspace credits. Results need your review.
        </p>
        {session.isPending ? (
          <p role="status">Checking your account…</p>
        ) : !session.data ? (
          <>
            <Button variant="outline" disabled={signingIn} onClick={signIn}>
              <LovableMark />
              {signingIn ? "Signing in…" : "Continue with Lovable"}
            </Button>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to keep your approvals and results private. Existing local tasks are not
              uploaded until you request execution.
            </p>
          </>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Pill tone="mint">Private account connected</Pill>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy || active}
                onClick={async () => {
                  await client.cancelQueries({ queryKey: ["agent-task-runs"] });
                  await supabase.auth.signOut();
                  client.removeQueries({ queryKey: ["agent-task-runs"] });
                  client.setQueryData(["execution-account"], null);
                }}
              >
                Sign out
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void refresh()}>
                Refresh runs
              </Button>
            </div>
            <div className="space-y-3">
              <Select
                value={taskId}
                onValueChange={(id) => {
                  setTaskId(id);
                  setInstructions(tasks.find((t) => t.id === id)?.title ?? "");
                }}
              >
                <SelectTrigger aria-label="Task to execute">
                  <SelectValue placeholder="Choose an existing task" />
                </SelectTrigger>
                <SelectContent>
                  {tasks
                    .filter((t) => t.status !== "done")
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {selected && (
                <p className="text-sm">
                  Agent: {agent?.name ?? "AYRA"} · {agent?.role ?? "Task coordinator"}
                </p>
              )}
              <Textarea
                aria-label="Execution instructions"
                placeholder="Exact instructions to approve"
                value={instructions}
                maxLength={8000}
                onChange={(e) => setInstructions(e.target.value)}
              />
              <Button
                disabled={
                  !selected ||
                  !instructions.trim() ||
                  !!paused ||
                  busy ||
                  active ||
                  (!!dependency && dependency.status !== "done")
                }
                onClick={() => {
                  if (!selected) return;
                  requestMutation.mutate({
                    data: {
                      taskId: selected.id,
                      title: selected.title,
                      agentName: agent?.name ?? "AYRA",
                      agentRole: agent?.role ?? "Task coordinator",
                      instructions,
                    },
                  });
                }}
              >
                {requestMutation.isPending ? "Requesting…" : "Request execution approval"}
              </Button>
              {paused && (
                <p className="text-sm text-muted-foreground">
                  System or agent is paused. New execution is disabled here; already-started AI
                  calls finish.
                </p>
              )}
              {dependency && dependency.status !== "done" && (
                <p className="text-sm text-muted-foreground">Finish “{dependency.title}” first.</p>
              )}
            </div>
            {runs.isPending && (
              <p role="status" className="mt-3">
                Loading execution requests…
              </p>
            )}
            {runs.data?.length === 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                No execution requests yet. Choose a task and submit its instructions.
              </p>
            )}
            <ul className="mt-4 space-y-3">
              {runs.data?.map((run) => (
                <li
                  key={run.id}
                  className="well rounded-xl p-3"
                  aria-label={`Execution: ${run.title}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 flex-1 font-medium break-words">{run.title}</h3>
                    <Pill
                      tone={
                        run.status === "pending" ? "lime" : run.status === "failed" ? "red" : "mint"
                      }
                    >
                      {run.status}
                    </Pill>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {run.agent_name} · {new Date(run.created_at).toLocaleString()} · AI Gateway
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm">Exact approved scope</summary>
                    <p className="mt-2 text-sm whitespace-pre-wrap break-words">
                      {run.instructions}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Written result only. Approval is valid for 24 hours and permits one run.
                    </p>
                  </details>
                  {run.decision_note && (
                    <p className="mt-2 text-sm">Decision note: {run.decision_note}</p>
                  )}
                  {run.status === "pending" && (
                    <div className="mt-3 space-y-2">
                      <Textarea
                        aria-label={`Decision note for ${run.title}`}
                        placeholder="Decision note (optional)"
                        maxLength={1000}
                        value={notes[run.id] ?? ""}
                        onChange={(e) => setNotes((n) => ({ ...n, [run.id]: e.target.value }))}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            decisionMutation.mutate({
                              data: { id: run.id, decision: "approved", note: notes[run.id] ?? "" },
                            })
                          }
                        >
                          Approve execution
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            decisionMutation.mutate({
                              data: { id: run.id, decision: "rejected", note: notes[run.id] ?? "" },
                            })
                          }
                        >
                          Reject execution
                        </Button>
                      </div>
                    </div>
                  )}
                  {run.status === "approved" && (
                    <div className="mt-3">
                      <Button
                        size="sm"
                        disabled={
                          busy || active || !!paused || !canExecute(run.status, run.decided_at)
                        }
                        onClick={() => executeMutation.mutate({ data: { id: run.id } })}
                      >
                        Run approved task
                      </Button>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Runs once using the saved instructions, even if the local task is later
                        edited. Expired approvals require a new request.
                      </p>
                    </div>
                  )}
                  {run.status === "running" && (
                    <p role="status" className="mt-3 text-sm">
                      Agent is writing the result. Do not start another run. If interrupted, refresh
                      to check the saved status; no automatic retry occurs.
                    </p>
                  )}
                  {run.error && (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      {run.error}
                    </p>
                  )}
                  {run.output && (
                    <div className="mt-3">
                      <h4 className="text-sm font-medium">Agent result</h4>
                      <p className="mt-2 text-sm whitespace-pre-wrap break-words">{run.output}</p>
                    </div>
                  )}
                  <TaskSummary run={run} />
                  {run.status === "completed" && (
                    <Button
                      className="mt-3"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        decisionMutation.mutate({
                          data: {
                            id: run.id,
                            decision: "reviewed",
                            note: "Result reviewed by its owner.",
                          },
                        })
                      }
                    >
                      Mark result reviewed
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Latest 30 runs. These private Cloud approvals are separate from local simulated
              release and financial requests. Reviewing a result does not mark a local task done.
            </p>
          </>
        )}
        {(authError || error) && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {authError ||
              (error instanceof Error ? error.message : "Unable to complete this action.")}
          </p>
        )}
      </Glass>
    </section>
  );
}
