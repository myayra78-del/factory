ALTER TABLE public.agent_task_runs
 ADD COLUMN summary text NOT NULL DEFAULT '',
 ADD COLUMN summary_status text NOT NULL DEFAULT 'none' CHECK (summary_status IN ('none','generating','draft','confirmed','rejected','failed')),
 ADD COLUMN summary_error text NOT NULL DEFAULT '',
 ADD COLUMN summary_generated_at timestamptz,
 ADD COLUMN summary_decided_at timestamptz,
 ADD COLUMN summary_decided_by uuid;
COMMENT ON COLUMN public.agent_task_runs.summary_status IS 'AI generation creates a draft only; the signed-in owner must explicitly confirm it.';