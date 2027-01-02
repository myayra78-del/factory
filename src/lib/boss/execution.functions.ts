import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canDecide, canExecute, decisionInput, idInput, runInput } from "./execution";

export const listTaskRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("agent_task_runs")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(30);
    if (error) throw new Error("Unable to load task runs. Please try again.");
    return data;
  });

export const requestTaskRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => runInput.parse(data))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: run, error } = await supabaseAdmin
      .from("agent_task_runs")
      .insert({
        user_id: context.userId,
        task_id: data.taskId,
        title: data.title,
        agent_name: data.agentName,
        agent_role: data.agentRole,
        instructions: data.instructions,
      })
      .select()
      .single();
    if (error) throw new Error("Unable to request approval. Nothing was executed.");
    return run;
  });

export const decideTaskRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => decisionInput.parse(data))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const expected = data.decision === "reviewed" ? "completed" : "pending";
    if (!canDecide(expected, data.decision)) throw new Error("Invalid decision.");
    const { data: run, error } = await supabaseAdmin
      .from("agent_task_runs")
      .update({
        status: data.decision,
        ...(data.decision === "reviewed"
          ? {}
          : { decision_note: data.note, decided_at: new Date().toISOString() }),
      })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("status", expected)
      .select()
      .maybeSingle();
    if (error || !run)
      throw new Error("This request changed or is not yours. Refresh before deciding.");
    return run;
  });

export const executeTaskRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => idInput.parse(data))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: candidate } = await context.supabase
      .from("agent_task_runs")
      .select("status,decided_at")
      .eq("id", data.id)
      .maybeSingle();
    if (!candidate || !canExecute(candidate.status, candidate.decided_at))
      throw new Error(
        "Execution requires your approval from the last 24 hours. Submit a new request if expired.",
      );
    const { data: run, error } = await supabaseAdmin
      .from("agent_task_runs")
      .update({ status: "running", started_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("status", "approved")
      .gt("decided_at", new Date(Date.now() - 86400000).toISOString())
      .select()
      .maybeSingle();
    if (error || !run)
      throw new Error("This run has already started or no longer has valid approval.");
    try {
      const { writeTaskResult } = await import("./execution.server");
      const output = await writeTaskResult(run);
      const { error: saveError } = await supabaseAdmin
        .from("agent_task_runs")
        .update({ output, status: "completed", finished_at: new Date().toISOString() })
        .eq("id", run.id)
        .eq("user_id", context.userId)
        .eq("status", "running");
      if (saveError) throw new Error("Result could not be saved.");
      return { ok: true };
    } catch (error) {
      console.error(
        "Agent task execution failed",
        error instanceof Error ? error.name : "Unknown error",
      );
      const { error: saveError } = await supabaseAdmin
        .from("agent_task_runs")
        .update({
          status: "failed",
          error:
            error instanceof Error && error.name === "PaymentRequiredError"
              ? "AI Gateway needs additional credits before this task can run. No result was generated and no automatic retry occurred. Add credits before requesting a new approval."
              : "The AI run did not finish successfully. It was not retried automatically. Review AI request logs before authorizing a new run.",
          finished_at: new Date().toISOString(),
        })
        .eq("id", run.id)
        .eq("user_id", context.userId)
        .eq("status", "running");
      if (saveError)
        throw new Error(
          "Unable to save run status. Refresh to check before requesting another run.",
        );
      return { ok: false };
    }
  });
