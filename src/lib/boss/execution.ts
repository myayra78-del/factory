import { z } from "zod";

export const runInput = z.object({
  taskId: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(500),
  agentName: z.string().trim().min(1).max(100),
  agentRole: z.string().trim().min(1).max(200),
  instructions: z.string().trim().min(1).max(8000),
});
export const decisionInput = z.object({
  id: z.string().uuid(),
  decision: z.enum(["approved", "rejected", "reviewed"]),
  note: z.string().trim().max(1000),
});
export const idInput = z.object({ id: z.string().uuid() });
export function canDecide(status: string, decision: string) {
  return decision === "reviewed" ? status === "completed" : status === "pending";
}
export function canExecute(status: string, decidedAt: string | null, now = Date.now()) {
  return status === "approved" && !!decidedAt && now - Date.parse(decidedAt) < 86400000;
}
