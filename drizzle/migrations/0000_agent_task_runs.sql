CREATE TABLE public.agent_task_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 task_id text NOT NULL,
 title text NOT NULL,
 agent_name text NOT NULL,
 agent_role text NOT NULL,
 instructions text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','running','completed','failed','reviewed')),
 decision_note text NOT NULL DEFAULT '',
 output text NOT NULL DEFAULT '',
 error text NOT NULL DEFAULT '',
 model text NOT NULL DEFAULT 'openai/gpt-6-astra',
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 started_at timestamptz,
 finished_at timestamptz
);
CREATE INDEX agent_task_runs_owner_date ON public.agent_task_runs (user_id, created_at DESC, id);
GRANT SELECT ON public.agent_task_runs TO authenticated;
GRANT ALL ON public.agent_task_runs TO service_role;
ALTER TABLE public.agent_task_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their execution requests" ON public.agent_task_runs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));