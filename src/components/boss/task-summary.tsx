import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Database } from "@/integrations/supabase/types";
import { canConfirmSummary, canSummarize } from "@/lib/boss/execution";
import { decideTaskSummary, generateTaskSummary } from "@/lib/boss/summary.functions";
import { Pill } from "./kit";

type Run = Database["public"]["Tables"]["agent_task_runs"]["Row"];

export function TaskSummary({ run }: { run: Run }) {
  const [checkedSummary, setCheckedSummary] = useState<string | null>(null);
  const client = useQueryClient();
  const generate = useServerFn(generateTaskSummary);
  const decide = useServerFn(decideTaskSummary);
  const refresh = () => client.invalidateQueries({ queryKey: ["agent-task-runs"] });
  const generation = useMutation({
    mutationKey: ["task-summary"],
    mutationFn: generate,
    onSettled: refresh,
  });
  const decision = useMutation({
    mutationKey: ["task-summary"],
    mutationFn: decide,
    onSuccess: refresh,
  });
  const busy = useIsMutating({ mutationKey: ["task-summary"] }) > 0;
  const checked = checkedSummary === run.summary;
  const error = generation.error || decision.error;
  if ((run.status !== "completed" && run.status !== "reviewed") || !run.output.trim()) return null;

  return (
    <section aria-label={`Summary for ${run.title}`} className="glass mt-3 rounded-xl p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="min-w-0 flex-1 text-sm font-medium">AI task summary</h4>
        {run.summary_status === "draft" && <Pill tone="lime">Unconfirmed draft</Pill>}
        {run.summary_status === "confirmed" && <Pill tone="mint">Human confirmed</Pill>}
        {run.summary_status === "rejected" && <Pill tone="red">Summary rejected</Pill>}
      </div>
      {canSummarize(run.status, run.output, run.summary_status) && (
        <>
          <p className="mt-2 text-xs text-muted-foreground">
            Generate a short summary of this result using AI Gateway credits. Generation does not
            confirm it or change the task.
          </p>
          <Button
            size="sm"
            className="mt-2"
            disabled={busy}
            onClick={() => generation.mutate({ data: { id: run.id } })}
          >
            {generation.isPending
              ? "Generating summary…"
              : run.summary_status === "failed"
                ? "Retry AI summary"
                : "Generate AI summary"}
          </Button>
          {run.summary_status === "failed" && (
            <p className="mt-2 text-xs text-muted-foreground">
              A previous call may have used credits. Check its request logs and resolve any credit
              issue before retrying.
            </p>
          )}
        </>
      )}
      {(run.summary_status === "generating" || generation.isPending) && (
        <p role="status" className="mt-2 text-sm">
          AYRA is summarizing the result. Human confirmation will still be required. Refresh if
          interrupted; do not start another generation.
        </p>
      )}
      {run.summary && <p className="mt-2 text-sm whitespace-pre-wrap break-words">{run.summary}</p>}
      {canConfirmSummary(run.summary_status, run.summary) && (
        <>
          <p className="mt-2 text-xs text-muted-foreground">
            Compare this draft with the full agent result above. Only your explicit confirmation
            accepts this summary.
          </p>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox
              checked={checked}
              disabled={busy}
              onCheckedChange={(value) => setCheckedSummary(value === true ? run.summary : null)}
            />
            I checked this summary against the full result
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={!checked || busy}
              onClick={() =>
                decision.mutate({
                  data: {
                    id: run.id,
                    decision: "confirmed",
                    expectedSummary: run.summary,
                    humanConfirmed: checked,
                  },
                })
              }
            >
              Confirm summary
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                decision.mutate({
                  data: {
                    id: run.id,
                    decision: "rejected",
                    expectedSummary: run.summary,
                    humanConfirmed: false,
                  },
                })
              }
            >
              Reject summary
            </Button>
          </div>
        </>
      )}
      {run.summary_decided_at && (
        <p className="mt-2 text-xs text-muted-foreground">
          {run.summary_status === "confirmed" ? "Confirmed" : "Rejected"} by the signed-in owner ·{" "}
          {new Date(run.summary_decided_at).toLocaleString()}
        </p>
      )}
      {run.summary_error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {run.summary_error}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error instanceof Error ? error.message : "Unable to update this summary."}
        </p>
      )}
    </section>
  );
}
