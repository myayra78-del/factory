import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canSummarize, idInput, summaryDecisionInput } from "./execution";

export const generateTaskSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => idInput.parse(data))
  .handler(async ({ context, data }) => {
    const { data: source, error: readError } = await context.supabase
      .from("agent_task_runs")
      .select("status,output,summary_status")
      .eq("id", data.id)
      .maybeSingle();
    if (readError || !source || !canSummarize(source.status, source.output, source.summary_status))
      throw new Error(
        "Only completed task results without an existing summary draft can be summarized.",
      );
    if (source.output.length > 60000)
      throw new Error(
        "This result is too long to summarize safely. The original result is unchanged.",
      );
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: run, error: claimError } = await supabaseAdmin
      .from("agent_task_runs")
      .update({ summary_status: "generating", summary_error: "" })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .in("status", ["completed", "reviewed"])
      .eq("summary_status", source.summary_status)
      .select("id,title,output")
      .maybeSingle();
    if (claimError || !run)
      throw new Error("This summary changed or already started. Refresh before trying again.");
    try {
      const { summarizeTaskResult } = await import("./execution.server");
      const summary = await summarizeTaskResult(run);
      const { data: saved, error } = await supabaseAdmin
        .from("agent_task_runs")
        .update({
          summary,
          summary_status: "draft",
          summary_generated_at: new Date().toISOString(),
        })
        .eq("id", run.id)
        .eq("user_id", context.userId)
        .eq("summary_status", "generating")
        .select("id")
        .maybeSingle();
      if (error || !saved) throw new Error("Summary could not be saved.");
      return { ok: true };
    } catch (error) {
      console.error(
        "Task summary generation failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      const message =
        error instanceof Error && error.name === "PaymentRequiredError"
          ? "AI Gateway needs additional credits to summarize this result. No summary was confirmed and no automatic retry occurred."
          : "The summary did not finish successfully. It was not confirmed or retried automatically. Check AI request logs before starting another generation.";
      const { error: saveError } = await supabaseAdmin
        .from("agent_task_runs")
        .update({ summary_status: "failed", summary_error: message })
        .eq("id", run.id)
        .eq("user_id", context.userId)
        .eq("summary_status", "generating");
      if (saveError)
        throw new Error(
          "Unable to save summary status. Refresh before requesting another summary.",
        );
      return { ok: false };
    }
  });

export const decideTaskSummary = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => summaryDecisionInput.parse(data))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: run, error } = await supabaseAdmin
      .from("agent_task_runs")
      .update({
        summary_status: data.decision,
        summary_decided_at: new Date().toISOString(),
        summary_decided_by: context.userId,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("summary_status", "draft")
      .eq("summary", data.expectedSummary)
      .in("status", ["completed", "reviewed"])
      .select("id")
      .maybeSingle();
    if (error || !run)
      throw new Error(
        "The summary changed, is already decided or is not yours. Refresh and review it again.",
      );
    return { ok: true };
  });
