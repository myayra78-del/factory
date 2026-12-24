import type { Assist, EngineId, State } from "./types";

/** Places the Boss can sign in to from an agent's KEY. An empty address has no login page of its own. */
export const PROVIDERS = [
  { id: "google", name: "Google", url: "https://accounts.google.com" },
  { id: "github", name: "GitHub / Copilot", url: "https://github.com/login" },
  { id: "claude", name: "Claude", url: "https://claude.ai/login" },
  { id: "codex", name: "Codex", url: "https://chatgpt.com/auth/login" },
  { id: "cloud", name: "Cloud", url: "" },
] as const;

/** The AIs an agent can think with, and the login each one needs first. */
export const ENGINES: { id: EngineId; name: string; needs: string }[] = [
  { id: "copilot", name: "Copilot", needs: "github" },
  { id: "local", name: "Local", needs: "" },
  { id: "claude", name: "Claude", needs: "claude" },
  { id: "codex", name: "Codex", needs: "codex" },
  { id: "cloud", name: "Cloud", needs: "cloud" },
];

export const assistOf = (s: Pick<State, "assist">, id: string): Assist =>
  s.assist[id] ?? { mode: "auto", running: false, engine: "" };

/** An agent's AI brain is connected once an AI is chosen and its login, if it needs one, is approved. */
export function brainReady(engine: EngineId | "", connected: string[]) {
  const e = ENGINES.find((x) => x.id === engine);
  return !!e && (!e.needs || connected.includes(e.needs));
}

type Power = Pick<State, "power" | "agents">;

/** Why an agent may not be started, or null when it may. AYRA has no switch of her own. */
export function startBlocker(s: Power, id: string): string | null {
  if (s.power.emergency) return "The emergency stop is on. Restart the system first.";
  if (!s.power.system) return "The system is switched off.";
  const agent = s.agents.find((a) => a.id === id);
  if (agent && !agent.on) return `${agent.name} is switched off.`;
  return null;
}

/** The dot beside an agent's name: working on its own, ready, or waiting for the Boss. */
export function agentStatus(s: Power, id: string, a: Assist): "ready" | "working" | "paused" {
  if (startBlocker(s, id) || a.mode === "manual") return "paused";
  return a.running ? "working" : "ready";
}
